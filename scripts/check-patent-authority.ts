#!/usr/bin/env tsx
/**
 * 专利规则权威性门禁（P0-1，CI-only）。
 *
 * 做三件事：
 * 1. 规则依据可核验：`rules/patent/*.yaml` 中每条规则的 `legalBasis` 里出现的法条引用
 *    必须能在 knowledge.db 的法条索引里成立（条号未超界、命题不 mismatch）；
 * 2. 法律时效：引用到的法律若版本元数据标记「已废止」即报错；
 * 3. manifest 阶段完整性：内置专利 manifest 通过 `validateWorkflowManifest`，且必须
 *    至少有一个 HITL 审批/复核阶段（无审批门的自动管线会把结论直接交付）。
 *
 * 三态输出（**降级不静默**，AGENTS 规则 11）：
 * - `verified`（退出码 0）：全部依据核验通过，无问题；
 * - `issues`（退出码 1）：发现需要修的问题；
 * - `unverified`（退出码 2）：知识库/版本元数据不可用，引用**未经核验**——CI 应把它
 *   标注为 warning 而不是 pass（见 .github/workflows/ci.yml 的退出码处理）。
 *
 * 用法：pnpm check:patent-authority [--json]
 */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";
import {
  auditPatentAuthority,
  type AuthorityAuditResult,
  type AuthorityIssue,
  type AuthorityRule,
} from "../src/knowledge/legal/authority-audit.js";
import { loadLawIndex } from "../src/knowledge/legal/law-index.js";
import {
  defaultLawVersionMetaPath,
  loadLawVersionMeta,
  type LawVersionMeta,
} from "../src/knowledge/legal/version-meta.js";
import { builtinPatentManifests, validateWorkflowManifest } from "../src/patent/workflow.js";

const RULES_DIR_REL = "rules/patent";

/** 从 YAML 文档里提取规则表（支持 `rules: []` 与 `rules: {}` 两种既有形态）。 */
function extractRules(doc: unknown): AuthorityRule[] {
  if (typeof doc !== "object" || doc === null) return [];
  const rules = (doc as { rules?: unknown }).rules;
  if (Array.isArray(rules)) {
    return rules.filter((rule): rule is AuthorityRule => typeof rule === "object" && rule !== null);
  }
  if (typeof rules === "object" && rules !== null) {
    return Object.values(rules as Record<string, unknown>).filter(
      (rule): rule is AuthorityRule => typeof rule === "object" && rule !== null,
    );
  }
  return [];
}

/** 读取 rules/patent 下全部 YAML 的规则表；解析失败记为一个 error 级问题。 */
function loadRuleSources(cwd: string): {
  ruleSources: Array<{ file: string; rules: AuthorityRule[] }>;
  parseIssues: AuthorityIssue[];
} {
  const dir = join(cwd, RULES_DIR_REL);
  const ruleSources: Array<{ file: string; rules: AuthorityRule[] }> = [];
  const parseIssues: AuthorityIssue[] = [];
  let files: string[] = [];
  try {
    files = readdirSync(dir).filter(file => file.endsWith(".yaml") || file.endsWith(".yml"));
  } catch (error) {
    parseIssues.push({
      severity: "error",
      code: "missing_basis",
      subject: RULES_DIR_REL,
      message: `无法读取规则目录：${error instanceof Error ? error.message : String(error)}`,
    });
    return { ruleSources, parseIssues };
  }
  for (const file of files.sort()) {
    try {
      const rules = extractRules(parseYaml(readFileSync(join(dir, file), "utf8")));
      if (rules.length > 0) ruleSources.push({ file, rules });
    } catch (error) {
      parseIssues.push({
        severity: "error",
        code: "missing_basis",
        subject: `${RULES_DIR_REL}/${file}`,
        message: `YAML 解析失败：${error instanceof Error ? error.message : String(error)}`,
      });
    }
  }
  return { ruleSources, parseIssues };
}

/** manifest 阶段完整性：结构合法 + 至少一个 HITL 审批/复核阶段。 */
function auditManifests(): AuthorityIssue[] {
  const issues: AuthorityIssue[] = [];
  for (const builtin of builtinPatentManifests) {
    const manifest = builtin.manifest;
    try {
      validateWorkflowManifest(manifest);
    } catch (error) {
      issues.push({
        severity: "error",
        code: "manifest_invalid",
        subject: manifest.id,
        message: error instanceof Error ? error.message : String(error),
      });
      continue;
    }
    const hasGate = manifest.stages.some(
      (stage: (typeof manifest.stages)[number]) => stage.atom === "approval-gate" || /approval|review/i.test(stage.id),
    );
    if (!hasGate) {
      issues.push({
        severity: "error",
        code: "manifest_missing_gate",
        subject: manifest.id,
        message: "manifest 没有人工审批/复核阶段（approval-gate 或 approval/review 阶段）——自动管线会把结论直接交付",
      });
    }
  }
  return issues;
}

function printReport(
  result: AuthorityAuditResult,
  parseIssues: AuthorityIssue[],
  dbPath: string | undefined,
  json: boolean,
): void {
  const allIssues = [...parseIssues, ...result.issues];
  const status: AuthorityAuditResult["status"] = allIssues.some(issue => issue.severity === "error")
    ? "issues"
    : result.status;
  if (json) {
    console.log(
      JSON.stringify(
        {
          status,
          checkedRules: result.checkedRules,
          citedRules: result.citedRules,
          nonCitationRules: result.nonCitationRules,
          laws: result.laws,
          knowledgeDb: dbPath ?? null,
          issues: allIssues,
        },
        null,
        2,
      ),
    );
    return;
  }
  console.log(`check-patent-authority: ${status}`);
  console.log(
    `规则 ${result.checkedRules} 条（含法条引用 ${result.citedRules} / 自由文本依据 ${result.nonCitationRules}）；` +
      `法名 ${result.laws.length} 部${result.laws.length > 0 ? `: ${result.laws.join("、")}` : ""}`,
  );
  console.log(`知识库: ${dbPath ?? "不可用（SATI_KNOWLEDGE_DIR 未配置或 knowledge.db 打不开）"}`);
  if (allIssues.length === 0) {
    console.log("问题: 0");
  } else {
    const errors = allIssues.filter(issue => issue.severity === "error").length;
    console.log(`问题: ${allIssues.length}（error ${errors} / warn ${allIssues.length - errors}）`);
    for (const issue of allIssues) {
      console.log(`- [${issue.severity}] ${issue.subject}: ${issue.message}`);
    }
  }
  if (status === "unverified") {
    console.log("⚠️ 本次**未完成核验**：知识库或版本元数据不可用。不要把这条输出当作「已核验且无问题」。");
  }
}

function main(): void {
  const json = process.argv.includes("--json");
  const cwd = process.cwd();
  const { ruleSources, parseIssues } = loadRuleSources(cwd);
  const loaded = loadLawIndex();
  const metaPath = defaultLawVersionMetaPath();
  const versionMeta = existsSync(metaPath) ? loadLawVersionMeta(metaPath) : new Map<string, LawVersionMeta>();

  const result = auditPatentAuthority({
    ruleSources,
    ...(loaded !== undefined ? { index: loaded.index } : {}),
    versionMeta,
  });
  const manifestIssues = auditManifests();
  const allIssues = [...parseIssues, ...result.issues, ...manifestIssues];
  const hasError = allIssues.some(issue => issue.severity === "error");
  const status: AuthorityAuditResult["status"] = hasError ? "issues" : result.status;
  printReport({ ...result, issues: [...result.issues, ...manifestIssues], status }, parseIssues, loaded?.dbPath, json);

  if (status === "issues") process.exitCode = 1;
  else if (status === "unverified") process.exitCode = 2;
  else process.exitCode = 0;
}

main();

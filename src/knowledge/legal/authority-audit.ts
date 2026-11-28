/**
 * 专利规则权威性审计（P0-1，CI 门禁的纯判定层）。
 *
 * 背景：`rules/patent/compliance.yaml` 等规则资产用自由文本 `legalBasis` 声明依据，
 * 但没有任何门禁保证「依据里的法条真的在知识库里、条号没超界、法律没过期」。竞品
 * （DSH patent-law）把法规索引做成随包资产并在构建期校验；Sati 的索引来自
 * knowledge.db（现算），因此校验必须在数据可用时做，数据不可用时**显式报 unverified**，
 * 绝不允许把「没核成」呈现成「已核验且无问题」。
 *
 * 本模块只做判定（可注入索引/版本元数据），文件读取与退出码在
 * `scripts/check-patent-authority.ts`。
 */

import { extractLawReferences, verifyCitation, type CitationFinding } from "./law-verify.js";
import { normalizeLawName, type LawIndex } from "./law-index.js";
import type { LawVersionMeta } from "./version-meta.js";

/** 规则资产里与审计相关的最小字段集（YAML 反序列化产物；兼容 ruleId 写法）。 */
export type AuthorityRule = {
  id?: unknown;
  ruleId?: unknown;
  legalBasis?: unknown;
  name?: unknown;
  domain?: unknown;
};

export type AuthorityIssue = {
  severity: "error" | "warn";
  /** 机器可读分类：missing_id / missing_basis / citation / law_superseded / law_meta_unknown。 */
  code:
    | "missing_id"
    | "missing_basis"
    | "citation_out_of_range"
    | "citation_mismatch"
    | "citation_not_indexed"
    | "citation_unverified"
    | "law_superseded"
    | "law_meta_unknown"
    | "manifest_invalid"
    | "manifest_missing_gate";
  /** 规则/法律的定位标签。 */
  subject: string;
  message: string;
};

export type AuthorityAuditInput = {
  /** 已解析的规则（文件名 + 规则表）。 */
  ruleSources: Array<{ file: string; rules: AuthorityRule[] }>;
  /** 法条索引；`undefined` = 知识库不可用（审计降级为 unverified）。 */
  index?: LawIndex;
  /** 版本沿革元数据；缺省空 map（freshness 记为 unknown，不误判为过期）。 */
  versionMeta?: Map<string, LawVersionMeta>;
};

export type AuthorityAuditResult = {
  /** verified = 全部依据核验通过；issues = 发现问题；unverified = 知识库不可用/依据未收录。 */
  status: "verified" | "issues" | "unverified";
  issues: AuthorityIssue[];
  checkedRules: number;
  /** 有法条引用的规则数。 */
  citedRules: number;
  /** 未发现法条引用（执业规范/质量门禁等自由文本依据）的规则数。 */
  nonCitationRules: number;
  /** 参与核验的法名（去重）。 */
  laws: string[];
};

/** 判定一条引用的严重度（对齐 law-verify 的 DECISION_SEVERITY，但区分错误/告警）。 */
function citationIssues(finding: CitationFinding, subject: string): AuthorityIssue[] {
  const base = `《${finding.reference.law}》第 ${finding.reference.article} 条`;
  switch (finding.decision) {
    case "valid":
      return [];
    case "out-of-range":
      return [{ severity: "error", code: "citation_out_of_range", subject, message: `${base}：${finding.reason}` }];
    case "mismatch":
      return [{ severity: "error", code: "citation_mismatch", subject, message: `${base}：${finding.reason}` }];
    case "not-indexed":
      return [{ severity: "warn", code: "citation_not_indexed", subject, message: `${base}：${finding.reason}` }];
    case "unverified":
      return [{ severity: "warn", code: "citation_unverified", subject, message: `${base}：${finding.reason}` }];
  }
}

/** 归一化法律名后查找版本元数据（库里的标题可能带「中华人民共和国」/括号后缀）。 */
function findLawMeta(law: string, versionMeta: Map<string, LawVersionMeta>): LawVersionMeta | undefined {
  const target = normalizeLawName(law);
  for (const meta of versionMeta.values()) {
    if (normalizeLawName(meta.name) === target) return meta;
  }
  return undefined;
}

/** 法名（未带条号）的引用：只核「是否收录」，不伪造条号判定。 */
function lawNameReferences(basis: string, index: LawIndex): string[] {
  return index.lawNames.filter(name => basis.includes(name));
}

/** 执行审计（纯函数，无 IO）。 */
export function auditPatentAuthority(input: AuthorityAuditInput): AuthorityAuditResult {
  const issues: AuthorityIssue[] = [];
  const laws = new Set<string>();
  let checkedRules = 0;
  let citedRules = 0;
  let nonCitationRules = 0;
  let anyUnverified = input.index === undefined;
  const versionMeta = input.versionMeta ?? new Map<string, LawVersionMeta>();
  // 同一部法的时效结论只报一次（否则每条规则重复刷屏，真实问题被噪声淹没）。
  const freshnessNoted = new Set<string>();

  const noteLawFreshness = (law: string, subject: string): void => {
    laws.add(law);
    if (freshnessNoted.has(law)) return;
    freshnessNoted.add(law);
    const meta = findLawMeta(law, versionMeta);
    if (meta === undefined) {
      // 版本元数据是可选的离线缓存；缺失不等于法律过期，但也不等于已核验。
      issues.push({
        severity: "warn",
        code: "law_meta_unknown",
        subject,
        message: `《${law}》未找到版本沿革元数据（无法判定是否现行有效；运行 scripts/extract-law-version-meta.ts 生成缓存）`,
      });
      anyUnverified = true;
      return;
    }
    if (meta.status === "已废止") {
      issues.push({
        severity: "error",
        code: "law_superseded",
        subject,
        message: `《${law}》已废止（${meta.promulgatedDate || "日期未知"}），引用须改为现行法规`,
      });
    }
  };

  for (const source of input.ruleSources) {
    for (const [key, rule] of source.rules.entries()) {
      checkedRules += 1;
      const rawId = rule.id ?? rule.ruleId;
      const id = typeof rawId === "string" && rawId.trim() !== "" ? rawId.trim() : key;
      const subject = `${source.file}#${id}`;
      if (typeof rawId !== "string" || rawId.trim() === "") {
        issues.push({ severity: "error", code: "missing_id", subject, message: "规则缺少 id / ruleId" });
      }
      if (typeof rule.legalBasis !== "string" || rule.legalBasis.trim() === "") {
        // 并非所有规则都需引法（格式/占位符拦截等合规规则）；无依据记为自由文本，不报错。
        nonCitationRules += 1;
        continue;
      }
      const basis = rule.legalBasis.trim();
      if (input.index === undefined) {
        // 知识库不可用：无法核验任何引用；结构检查结果仍保留，最终状态为 unverified。
        continue;
      }
      const references = extractLawReferences(basis, input.index.lawNames);
      if (references.length === 0) {
        const named = lawNameReferences(basis, input.index);
        if (named.length === 0) {
          nonCitationRules += 1;
          continue;
        }
        citedRules += 1;
        for (const law of named) noteLawFreshness(law, subject);
        continue;
      }
      citedRules += 1;
      for (const reference of references) {
        laws.add(reference.law);
        const finding = verifyCitation(reference, input.index);
        issues.push(...citationIssues(finding, subject));
        if (finding.decision === "not-indexed" || finding.decision === "unverified") anyUnverified = true;
        noteLawFreshness(reference.law, subject);
      }
    }
  }

  const hasError = issues.some(issue => issue.severity === "error");
  const status: AuthorityAuditResult["status"] = hasError ? "issues" : anyUnverified ? "unverified" : "verified";
  return {
    status,
    issues,
    checkedRules,
    citedRules,
    nonCitationRules,
    laws: [...laws],
  };
}

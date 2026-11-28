import assert from "node:assert/strict";
import test from "node:test";
import { auditPatentAuthority, type AuthorityRule } from "../../../src/knowledge/legal/authority-audit.js";
import type { LawEntry, LawIndex } from "../../../src/knowledge/legal/law-index.js";
import type { LawVersionMeta } from "../../../src/knowledge/legal/version-meta.js";

/**
 * 专利规则权威性审计（P0-1 纯判定层）。
 *
 * 覆盖三态：verified / issues / unverified，以及条号越界、法律废止、
 * 版本元数据缺失（降级为 unverified 而非通过）、自由文本依据（非引用）。
 */

function makeIndex(articles: number[], source = "raw"): LawIndex {
  const map = new Map(articles.map(n => [n, { number: n, text: `专利法第${n}条的正文内容` }]));
  const entry: LawEntry = {
    law: "专利法",
    documentId: "doc-1",
    documentTitle: "中华人民共和国专利法（2020年修正）",
    source,
    maxArticle: Math.max(...articles),
    articles: map,
    candidates: [],
  };
  return { entries: new Map([["专利法", entry]]), lawNames: ["专利法"] };
}

function rule(overrides: Partial<AuthorityRule> & Record<string, unknown> = {}): AuthorityRule {
  return {
    id: "PAT-T-001",
    name: "测试规则",
    legalBasis: "专利法第二十二条",
    ...overrides,
  };
}

function meta(status: LawVersionMeta["status"]): Map<string, LawVersionMeta> {
  return new Map([
    ["中华人民共和国专利法", { name: "中华人民共和国专利法", status, promulgatedDate: "2020-10-17", events: [] }],
  ]);
}

test("verified：条号在界内 + 法律现行有效", () => {
  const result = auditPatentAuthority({
    ruleSources: [{ file: "compliance.yaml", rules: [rule()] }],
    index: makeIndex([1, 2, 22]),
    versionMeta: meta("现行有效"),
  });
  assert.equal(result.status, "verified");
  assert.equal(result.issues.length, 0);
  assert.equal(result.checkedRules, 1);
  assert.equal(result.citedRules, 1);
  assert.deepEqual(result.laws, ["专利法"]);
});

test("issues：条号越界报 error", () => {
  const result = auditPatentAuthority({
    ruleSources: [{ file: "x.yaml", rules: [rule({ legalBasis: "专利法第九十九条" })] }],
    index: makeIndex([1, 2, 22]),
    versionMeta: meta("现行有效"),
  });
  assert.equal(result.status, "issues");
  assert.ok(result.issues.some(issue => issue.code === "citation_out_of_range" && issue.severity === "error"));
});

test("issues：缺 id 报错；缺 legalBasis 记为自由文本依据（不报错）", () => {
  const result = auditPatentAuthority({
    ruleSources: [
      {
        file: "x.yaml",
        rules: [{ name: "无 id" }, { id: "R2", name: "无依据", legalBasis: "  " }],
      },
    ],
    index: makeIndex([22]),
    versionMeta: meta("现行有效"),
  });
  assert.equal(result.status, "issues");
  assert.ok(result.issues.some(issue => issue.code === "missing_id"));
  assert.ok(!result.issues.some(issue => issue.code === "missing_basis"));
  assert.equal(result.nonCitationRules, 2);
});

test("ruleId 写法被识别为 id（兼容 evidence-rules.yaml）", () => {
  const result = auditPatentAuthority({
    ruleSources: [{ file: "evidence-rules.yaml", rules: [{ ruleId: "EVI-001", legalBasis: "专利法第二十二条" }] }],
    index: makeIndex([22]),
    versionMeta: meta("现行有效"),
  });
  assert.equal(result.status, "verified");
  assert.equal(result.issues.length, 0);
});

test("同一部法的时效告警只报一次（避免每条规则刷屏）", () => {
  const result = auditPatentAuthority({
    ruleSources: [
      {
        file: "x.yaml",
        rules: [rule({ id: "R1" }), rule({ id: "R2" }), rule({ id: "R3" })],
      },
    ],
    index: makeIndex([22]),
    versionMeta: new Map(),
  });
  assert.equal(result.issues.filter(issue => issue.code === "law_meta_unknown").length, 1);
});

test("issues：引用已废止法律报 error", () => {
  const result = auditPatentAuthority({
    ruleSources: [{ file: "x.yaml", rules: [rule()] }],
    index: makeIndex([22]),
    versionMeta: meta("已废止"),
  });
  assert.equal(result.status, "issues");
  assert.ok(result.issues.some(issue => issue.code === "law_superseded" && issue.severity === "error"));
});

test("unverified：知识库不可用时不假装通过", () => {
  const result = auditPatentAuthority({
    ruleSources: [{ file: "x.yaml", rules: [rule()] }],
    versionMeta: meta("现行有效"),
  });
  assert.equal(result.status, "unverified");
  assert.equal(result.checkedRules, 1);
});

test("unverified：版本元数据缺失只降级为 warn + unverified，不误判过期", () => {
  const result = auditPatentAuthority({
    ruleSources: [{ file: "x.yaml", rules: [rule()] }],
    index: makeIndex([22]),
    versionMeta: new Map(),
  });
  assert.equal(result.status, "unverified");
  assert.ok(result.issues.some(issue => issue.code === "law_meta_unknown" && issue.severity === "warn"));
  assert.ok(!result.issues.some(issue => issue.code === "law_superseded"));
});

test("非引用依据（执业规范/质量门禁）不计入 citedRules，也不报错", () => {
  const result = auditPatentAuthority({
    ruleSources: [
      {
        file: "compliance.yaml",
        rules: [rule({ legalBasis: "执业规范：AI 输出不构成正式法律意见" })],
      },
    ],
    index: makeIndex([22]),
    versionMeta: meta("现行有效"),
  });
  assert.equal(result.status, "verified");
  assert.equal(result.citedRules, 0);
  assert.equal(result.nonCitationRules, 1);
});

test("not-indexed（法名未收录）降级为 warn + unverified", () => {
  const result = auditPatentAuthority({
    ruleSources: [{ file: "x.yaml", rules: [rule({ legalBasis: "《商标法》第三十条" })] }],
    index: makeIndex([22]),
    versionMeta: meta("现行有效"),
  });
  assert.equal(result.status, "unverified");
  assert.ok(result.issues.some(issue => issue.code === "citation_not_indexed" && issue.severity === "warn"));
});

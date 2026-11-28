import assert from "node:assert/strict";
import test from "node:test";
import {
  queryWritingPatterns,
  selectWritingPatterns,
  WRITING_PATTERNS,
  WRITING_PATTERN_SECTIONS,
} from "../../src/patent/writing/index.js";
import { makeToolContext } from "../tool/context-fixture.js";
import { createQueryWritingPatternsTool } from "../../src/tool/builtin/queryWritingPatterns.js";
import { createBuiltinRegistry } from "../../src/tool/registry/createBuiltinRegistry.js";

/**
 * 写作范式语料（P1-1）：
 * 语料完整性（id 唯一/章节合法）、确定性选择（章节加权/关键词计分/limit 夹取）、
 * 无命中回退、工具渲染与注册。
 */

test("语料：至少 10 条、id 唯一、章节合法", () => {
  assert.ok(WRITING_PATTERNS.length >= 10);
  const ids = WRITING_PATTERNS.map(pattern => pattern.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const pattern of WRITING_PATTERNS) {
    assert.ok(WRITING_PATTERN_SECTIONS.includes(pattern.section), pattern.id);
    assert.ok(pattern.structure.length > 0, pattern.id);
    assert.ok(pattern.avoid.length > 0, pattern.id);
  }
});

test("选择：章节匹配优先", () => {
  const picked = selectWritingPatterns(WRITING_PATTERNS, { section: "claims", limit: 2 });
  assert.equal(picked.length, 2);
  assert.ok(picked.every(pattern => pattern.section === "claims"));
});

test("选择：关键词计分 + 同分按 id 升序（确定性）", () => {
  const a = selectWritingPatterns(WRITING_PATTERNS, { keywords: ["A33", "超范围"], limit: 3 });
  const b = selectWritingPatterns(WRITING_PATTERNS, { keywords: ["A33", "超范围"], limit: 3 });
  assert.deepEqual(
    a.map(pattern => pattern.id),
    b.map(pattern => pattern.id),
  );
  assert.equal(a[0]!.id, "oa-amendment-basis");
});

test("选择：limit 夹取 1..10；无命中回退全量", () => {
  assert.equal(selectWritingPatterns(WRITING_PATTERNS, { limit: 0 }).length, 1);
  assert.equal(selectWritingPatterns(WRITING_PATTERNS, { limit: 99 }).length, WRITING_PATTERNS.length);
  const fallback = selectWritingPatterns(WRITING_PATTERNS, { keywords: ["完全不存在的词"], limit: 2 });
  assert.equal(fallback.length, 2);
});

test("queryWritingPatterns：缺省返回前 3 条（按 id）", () => {
  const picked = queryWritingPatterns();
  assert.equal(picked.length, 3);
  const ids = picked.map(pattern => pattern.id);
  assert.deepEqual(
    ids,
    [...ids].sort((x, y) => x.localeCompare(y)),
  );
});

test("工具：渲染骨架与反例，data.patterns 与选择一致", async () => {
  const tool = createQueryWritingPatternsTool();
  const result = await tool.execute({ section: "oa_response", limit: 1 }, makeToolContext({ cwd: process.cwd() }));
  const text = result.content.map(block => (block.type === "text" ? block.text : "")).join("");
  assert.match(text, /写作范式（1 条）/);
  assert.match(text, /反例:/);
  assert.equal(result.data?.patterns.length, 1);
  assert.equal(result.data?.patterns[0]!.section, "oa_response");
});

test("注册表：query_writing_patterns 为 opt-in（默认不注册，开启后 domain: patent）", () => {
  assert.equal(createBuiltinRegistry({}).get("query_writing_patterns"), undefined);
  const registry = createBuiltinRegistry({ writingPatterns: true });
  const tool = registry.get("query_writing_patterns");
  assert.ok(tool);
  assert.equal(tool.domain, "patent");
});

test("注册表：patent_docket 默认基础 schema（保 replay fixture），opt-in 暴露扩展字段", () => {
  const base = createBuiltinRegistry({}).get("patent_docket");
  assert.ok(base);
  const baseGap = (
    base.inputSchema as unknown as { properties: { gaps: { items: { properties: Record<string, unknown> } } } }
  ).properties.gaps.items.properties;
  assert.equal(baseGap.kind, undefined);
  const extended = createBuiltinRegistry({ patentDocketTaxonomy: true }).get("patent_docket");
  assert.ok(extended);
  const extendedProps = extended.inputSchema as unknown as { properties: Record<string, unknown> };
  assert.ok(extendedProps.properties.summary);
  const extendedGap = (
    extended.inputSchema as unknown as { properties: { gaps: { items: { properties: Record<string, unknown> } } } }
  ).properties.gaps.items.properties;
  assert.ok(extendedGap.kind);
});

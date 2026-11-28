import assert from "node:assert/strict";
import test from "node:test";
import {
  CLAIM_ERROR_TAXONOMY,
  DETECTABLE_CLAIM_ERROR_CODES,
  detectClaimErrorSignals,
} from "../../src/patent/claim-lint/taxonomy.js";

/**
 * 权利要求错误分类学（P1-2）：
 * 18 子类完整性、机械信号命中（自引/前向/成环/概括/相对词/效果限定/载体/附图/商标）、
 * 干净权项不误报。
 */

test("分类学：18 个子类、code 唯一、manual 项带漏检说明", () => {
  assert.equal(CLAIM_ERROR_TAXONOMY.length, 18);
  const codes = CLAIM_ERROR_TAXONOMY.map(entry => entry.code);
  assert.equal(new Set(codes).size, codes.length);
  for (const entry of CLAIM_ERROR_TAXONOMY) {
    if (entry.kind === "manual") assert.ok(entry.note && entry.note.length > 0, entry.code);
  }
  assert.equal(DETECTABLE_CLAIM_ERROR_CODES.length, 16);
});

test("自引 / 前向引用 / 成环", () => {
  const self = detectClaimErrorSignals([
    "1. 一种方法，其特征在于，包括A。",
    "2. 根据权利要求2所述的方法，其特征在于，包括B。",
  ]);
  assert.ok(self.some(signal => signal.code === "self_dependency" && signal.claimNo === 2));

  const forward = detectClaimErrorSignals([
    "1. 根据权利要求3所述的方法，其特征在于，包括A。",
    "2. 一种装置，其特征在于，包括B。",
    "3. 根据权利要求2所述的装置，其特征在于，包括C。",
  ]);
  assert.ok(forward.some(signal => signal.code === "forward_dependency" && signal.claimNo === 1));

  const cycle = detectClaimErrorSignals([
    "1. 根据权利要求2所述的方法，其特征在于，包括A。",
    "2. 根据权利要求1所述的方法，其特征在于，包括B。",
  ]);
  assert.ok(cycle.some(signal => signal.code === "dependency_cycle"));
});

test("概括 / 相对词 / 效果限定", () => {
  const omnibus = detectClaimErrorSignals(["1. 一种方法，其特征在于，包括A等。"]);
  assert.ok(omnibus.some(signal => signal.code === "omnibus_expression"));

  const relative = detectClaimErrorSignals(["1. 一种方法，其特征在于，采用较大的压力。"]);
  assert.ok(relative.some(signal => signal.code === "relative_term"));

  const result = detectClaimErrorSignals(["1. 一种方法，其特征在于，使得处理效率提高。"]);
  assert.ok(result.some(signal => signal.code === "result_to_be_attained"));
});

test("独权缺其特征在于 / 缺技术载体 / 附图标记 / 商标", () => {
  const noChar = detectClaimErrorSignals(["1. 一种方法，包括步骤A。"]);
  assert.ok(noChar.some(signal => signal.code === "missing_characterizing_part"));

  const noCarrier = detectClaimErrorSignals(["1. 一种纯商业规则。"]);
  assert.ok(noCarrier.some(signal => signal.code === "no_technical_feature"));

  const figure = detectClaimErrorSignals(["1. 一种装置，其特征在于，包括壳体(1)。"]);
  assert.ok(figure.some(signal => signal.code === "figure_label_in_claim"));

  const mark = detectClaimErrorSignals(["1. 一种装置，其特征在于，采用 Acme® 模块。"]);
  assert.ok(mark.some(signal => signal.code === "trademark_mark"));
});

test("干净权项不误报", () => {
  const clean = detectClaimErrorSignals([
    "1. 一种数据处理方法，其特征在于，包括：获取输入数据；对所述输入数据进行处理得到结果。",
    "2. 根据权利要求1所述的数据处理方法，其特征在于，所述处理包括降噪。",
  ]);
  assert.deepEqual(clean, []);
});

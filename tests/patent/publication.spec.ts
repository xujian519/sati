import assert from "node:assert/strict";
import test from "node:test";
import {
  createPublication,
  dedupeByFamily,
  defaultPublicationProviderConfigs,
  normalizePublicationNumber,
  QuotaExceededError,
  RollingWindowQuota,
} from "../../src/patent/data/publication.js";

/**
 * 官方数据源抽象（P1-5）：号规范化、同族去重（来源优先级）、滚动窗口配额。
 */

test("normalizePublicationNumber：拆国别与种类码", () => {
  assert.deepEqual(normalizePublicationNumber("CN 2023 1234567.8 A"), {
    number: "CN202312345678",
    country: "CN",
    kind: "A",
  });
  assert.deepEqual(normalizePublicationNumber("US 11,234,567 B2"), {
    number: "US11234567",
    country: "US",
    kind: "B2",
  });
  assert.deepEqual(normalizePublicationNumber("CN123456789"), { number: "CN123456789", country: "CN" });
});

test("createPublication：number/familyId 自洽，同名不同种类码同族", () => {
  const a = createPublication({ source: "nuo", rawNumber: "CN2023100001A", title: "A 文献" });
  const b = createPublication({ source: "cnipa", rawNumber: "CN 2023100001 B", title: "同族 B 文献" });
  assert.equal(a.number, "CN2023100001");
  assert.equal(a.kind, "A");
  assert.equal(a.familyId, b.familyId);
});

test("dedupeByFamily：保留来源优先级更高的一条（cnipa > nuo）", () => {
  const nuo = createPublication({ source: "nuo", rawNumber: "CN2023100001A", title: "nuo" });
  const cnipa = createPublication({ source: "cnipa", rawNumber: "CN2023100001B", title: "cnipa" });
  const other = createPublication({ source: "nuo", rawNumber: "US2024000001A", title: "other" });
  const deduped = dedupeByFamily([nuo, cnipa, other]);
  assert.equal(deduped.length, 2);
  assert.equal(deduped.find(item => item.familyId === nuo.familyId)?.title, "cnipa");
});

test("RollingWindowQuota：窗口内限额，超窗重置", () => {
  let ts = 0;
  const quota = new RollingWindowQuota({ limit: 2, windowMs: 1000 }, () => ts);
  assert.equal(quota.tryAcquire(), true);
  assert.equal(quota.tryAcquire(), true);
  assert.equal(quota.tryAcquire(), false);
  assert.throws(() => quota.acquire(), QuotaExceededError);
  ts = 1000;
  assert.equal(quota.tryAcquire(), true);
  assert.deepEqual(quota.snapshot(), { used: 1, windowStart: 1000 });
});

test("RollingWindowQuota：非法配置 fail-closed", () => {
  assert.throws(() => new RollingWindowQuota({ limit: 0, windowMs: 1000 }), /limit/);
  assert.throws(() => new RollingWindowQuota({ limit: 1, windowMs: 0 }), /windowMs/);
});

test("默认配置：官方源全部关闭（零网络/零凭据）", () => {
  const configs = defaultPublicationProviderConfigs();
  assert.ok(configs.length > 0);
  assert.ok(configs.every(config => config.enabled === false));
  assert.ok(configs.every(config => config.quota !== undefined));
});

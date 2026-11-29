/**
 * 离线快照 → 法规索引（`buildLawIndexFromSnapshot` / `loadSnapshotLawIndex`）。
 *
 * 这层让无私库环境（CI）也能做**结构级**引用核验（条号存在/超界、法名收录）；
 * 由于快照 `source ≠ "raw"`，条文本身仍判「未经核验」，整体状态不因此变成 verified。
 * 断言聚焦三件事：索引形状与知识库路径一致（条号连续上界 / 选源 / 法名归一化）、
 * 来源可复核、快照损坏时**返回 undefined 而不是空索引**（否则「没核验」会被
 * 读成「没发现问题」）。
 */

import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { gzipSync } from "node:zlib";
import { buildLawIndexFromSnapshot, SNAPSHOT_LAW_SOURCE } from "../../../src/knowledge/legal/law-index.js";
import { loadSnapshotLawIndex, readLegalSnapshot } from "../../../src/knowledge/legal/offline-snapshot/index.js";
import type { LegalSnapshotLaw } from "../../../src/knowledge/legal/offline-snapshot/index.js";

/** 构造一部快照法规。 */
function law(name: string, document: string, articles: Array<[number, string]>): LegalSnapshotLaw {
  return { n: name, d: document, a: articles };
}

describe("buildLawIndexFromSnapshot", () => {
  it("条号连续上界：缺号即截断，且条文正文原样保留", () => {
    const index = buildLawIndexFromSnapshot([
      law("专利法", "中华人民共和国专利法", [
        [1, "为了保护专利权人的合法权益，制定本法。"],
        [2, "本法所称的发明创造是指发明、实用新型和外观设计。"],
        [4, "申请专利的发明创造涉及国家安全或者重大利益需要保密的，按照国家有关规定办理。"],
      ]),
    ]);
    const entry = index.entries.get("专利法");
    assert.ok(entry, "应能按归一化法名取到条目");
    assert.equal(entry.maxArticle, 2, "缺第 3 条 ⇒ 上界只能到 2");
    assert.equal(entry.articles.get(1)?.text, "为了保护专利权人的合法权益，制定本法。");
    assert.equal(entry.source, SNAPSHOT_LAW_SOURCE);
    assert.equal(entry.documentId, "snapshot:中华人民共和国专利法");
  });

  it("法名归一化：国名前缀/书名号/括号后缀都归一，法名列表按长度降序", () => {
    const index = buildLawIndexFromSnapshot([
      law("专利法", "中华人民共和国专利法", [[1, "第一条 …"]]),
      law("《专利法实施细则》", "中华人民共和国专利法实施细则（2023年修订）", [[1, "第一条 …"]]),
    ]);
    assert.ok(index.entries.has("专利法"));
    assert.ok(index.entries.has("专利法实施细则"));
    assert.deepEqual(index.lawNames, ["专利法实施细则", "专利法"], "长名优先，避免「专利法」抢走实施细则");
  });

  it("同名多条目取连续上界大者，落选者仍留在 candidates", () => {
    const index = buildLawIndexFromSnapshot([
      law("专利法", "中华人民共和国专利法（碎片）", [[1, "第一条 碎片"]]),
      law(
        "专利法",
        "中华人民共和国专利法",
        Array.from({ length: 5 }, (_, i) => [i + 1, `第${i + 1}条 正文`] as [number, string]),
      ),
    ]);
    const entry = index.entries.get("专利法");
    assert.ok(entry);
    assert.equal(entry.maxArticle, 5);
    assert.equal(entry.documentTitle, "中华人民共和国专利法");
    assert.equal(entry.candidates.length, 2, "落选候选必须留档，选源过程可复核");
  });

  it("非法规形态的法名不进 lawNames（避免语料片段冒充法规）", () => {
    const index = buildLawIndexFromSnapshot([law("条文与解读", "条文与解读", [[1, "正文"]])]);
    assert.ok(index.entries.has("条文与解读"), "条目保留，便于区分「未收录」与「已收录但不可引用」");
    assert.equal(index.lawNames.includes("条文与解读"), false);
  });

  it("非法条号（0 / 非整数）被跳过", () => {
    const index = buildLawIndexFromSnapshot([
      law("专利法", "中华人民共和国专利法", [
        [0, "第0条 非法"],
        [1.5, "第一条之一 非法"],
        [1, "第一条 正文"],
      ]),
    ]);
    const entry = index.entries.get("专利法");
    assert.ok(entry);
    assert.deepEqual([...entry.articles.keys()], [1]);
  });
});

describe("readLegalSnapshot / loadSnapshotLawIndex", () => {
  let dir: string;

  before(() => {
    dir = mkdtempSync(join(tmpdir(), "sati-snapshot-index-"));
    writeFileSync(
      join(dir, "manifest.json"),
      JSON.stringify({
        schemaVersion: 1,
        snapshotAt: "2026-10-31",
        source: "deepseek-harness legal-law",
        license: "MIT",
        format: "jsonl.gz",
        file: "legal-articles.jsonl.gz",
        lawCount: 1,
        articleCount: 2,
        byteSize: 0,
        sha256: "",
      }),
    );
    const lines = [
      JSON.stringify({
        n: "专利法",
        d: "中华人民共和国专利法",
        a: [
          [1, "第一条 正文"],
          [2, "第二条 正文"],
        ],
      }),
      JSON.stringify({ n: "商标法", d: "中华人民共和国商标法", a: [[1, "第一条 正文"]] }),
    ];
    writeFileSync(join(dir, "legal-articles.jsonl.gz"), gzipSync(`${lines.join("\n")}\n`));
  });

  after(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("readLegalSnapshot 返回清单与法规条目", () => {
    const { manifest, laws } = readLegalSnapshot(dir);
    assert.equal(manifest.snapshotAt, "2026-10-31");
    assert.equal(laws.length, 2);
    assert.equal(laws[0]!.n, "专利法");
  });

  it("loadSnapshotLawIndex 用 SATI_LEGAL_SNAPSHOT_DIR 定位并构建索引", () => {
    const loaded = loadSnapshotLawIndex({ SATI_LEGAL_SNAPSHOT_DIR: dir });
    assert.ok(loaded, "显式指定快照目录时应可用");
    assert.equal(loaded.manifest.snapshotAt, "2026-10-31");
    const entry = loaded.index.entries.get("专利法");
    assert.ok(entry);
    assert.equal(entry.maxArticle, 2);
    assert.ok(loaded.index.lawNames.includes("专利法"));
  });

  it("快照损坏（数据文件缺失）时返回 undefined，不返回空索引", () => {
    const broken = mkdtempSync(join(tmpdir(), "sati-snapshot-broken-"));
    try {
      writeFileSync(
        join(broken, "manifest.json"),
        JSON.stringify({ schemaVersion: 1, snapshotAt: "2026-10-31", file: "legal-articles.jsonl.gz" }),
      );
      assert.equal(loadSnapshotLawIndex({ SATI_LEGAL_SNAPSHOT_DIR: broken }), undefined);
    } finally {
      rmSync(broken, { recursive: true, force: true });
    }
  });
});

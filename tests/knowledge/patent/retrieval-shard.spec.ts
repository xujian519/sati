import assert from "node:assert/strict";
import test from "node:test";
import {
  explainSnippet,
  ipcSection,
  shardByIpc,
  twoStageRerank,
  type RerankDoc,
} from "../../../src/knowledge/patent/retrieval-shard.js";

/**
 * 语义检索增强（P1-6）：IPC 分片、两阶段重排、可解释片段（纯函数）。
 */

test("ipcSection：A–H 大类，其余归 unknown", () => {
  assert.equal(ipcSection("H01M 10/052"), "H");
  assert.equal(ipcSection("a61k"), "A");
  assert.equal(ipcSection("Z99"), "unknown");
});

test("shardByIpc：按大类分片，空 ipc 归 unknown", () => {
  const shards = shardByIpc([
    { id: "d1", ipc: ["H01M 10/052"] },
    { id: "d2", ipc: ["A61K 9/00"] },
    { id: "d3" },
    { id: "d4", ipc: ["H02J 7/00"] },
  ]);
  assert.deepEqual(shards.get("H"), ["d1", "d4"]);
  assert.deepEqual(shards.get("A"), ["d2"]);
  assert.deepEqual(shards.get("unknown"), ["d3"]);
});

test("twoStageRerank：标题短语与 IPC 偏好加分，可解释", () => {
  const docs: RerankDoc[] = [
    { id: "d1", text: "一种锂电池负极材料，包括硅碳复合颗粒。", title: "锂电池负极材料", ipc: ["H01M 4/38"] },
    { id: "d2", text: "一种负极材料的制备方法，涉及硅碳复合。", title: "负极材料制备", ipc: ["H01M 4/36"] },
    { id: "d3", text: "一种图像识别方法。", title: "图像识别", ipc: ["G06K"] },
  ];
  const hits = twoStageRerank(docs, { query: "锂电池负极材料", queryIpc: ["H01M"], limit: 3 });
  assert.equal(hits[0]!.id, "d1");
  assert.ok(hits[0]!.boosts.some(boost => boost.startsWith("title:phrase+3")));
  assert.ok(hits[0]!.boosts.some(boost => boost === "ipc:H+2"));
  assert.ok(hits[0]!.matchedTerms.length > 0);
  assert.ok(hits[0]!.snippet.includes("锂电池") || hits[0]!.snippet.includes("负极"));
});

test("twoStageRerank：无词面命中返回空；同分按 id 升序", () => {
  assert.deepEqual(twoStageRerank([{ id: "x", text: "完全无关" }], { query: "锂电池" }), []);
  const tie = twoStageRerank(
    [
      { id: "b", text: "锂电池" },
      { id: "a", text: "锂电池" },
    ],
    { query: "锂电池", limit: 2 },
  );
  assert.deepEqual(
    tie.map(hit => hit.id),
    ["a", "b"],
  );
});

test("twoStageRerank：coarseTopN 截断一阶段候选", () => {
  const docs: RerankDoc[] = Array.from({ length: 5 }, (_, index) => ({
    id: `d${index}`,
    text: `锂电池 第 ${index} 篇`,
  }));
  const hits = twoStageRerank(docs, { query: "锂电池", coarseTopN: 2, limit: 10 });
  assert.equal(hits.length, 2);
});

test("explainSnippet：首个命中词前后截取并加省略号", () => {
  const text = `${"前".repeat(100)}锂电池${"后".repeat(100)}`;
  const snippet = explainSnippet(text, ["锂电池"], 40);
  assert.ok(snippet.includes("锂电池"));
  assert.ok(snippet.startsWith("…"));
  assert.ok(snippet.endsWith("…"));
  assert.ok(snippet.length <= 42);
  // 无命中时截断到 maxChars
  assert.equal(explainSnippet("短文本", ["不存在"], 40), "短文本");
});

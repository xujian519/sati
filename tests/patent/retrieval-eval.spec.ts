import assert from "node:assert/strict";
import test from "node:test";
import {
  aggregateScores,
  bm25Rank,
  evaluateRetrieval,
  parseJsonl,
  scoreRanking,
  tokenize,
  type CorpusDoc,
  type RetrievalQuery,
} from "../../src/patent/retrieval/eval.js";

/**
 * 检索质量评测（P1-3）：指标口径、空集、BM25 基线、JSONL 解析。
 */

const query: RetrievalQuery = { id: "q1", query: "真空 保温", relevant: ["d1", "d3"] };

test("scoreRanking：首个相关名次 / RR / nDCG", () => {
  const score = scoreRanking(query, ["d2", "d1", "d4"], 10);
  assert.equal(score.rankOfFirstRelevant, 2);
  assert.equal(score.reciprocalRank, 0.5);
  // DCG = 1/log2(3)；IDCG = 1/log2(2) + 1/log2(3)
  const dcg = 1 / Math.log2(3);
  const idcg = 1 / Math.log2(2) + 1 / Math.log2(3);
  assert.ok(Math.abs(score.ndcgAtK - dcg / idcg) < 1e-9);
});

test("scoreRanking：无相关结果命中为 null/0", () => {
  const score = scoreRanking(query, ["d2", "d4"], 10);
  assert.equal(score.rankOfFirstRelevant, null);
  assert.equal(score.reciprocalRank, 0);
  assert.equal(score.ndcgAtK, 0);
});

test("完美排序 nDCG=1；aggregate 空集不产生 NaN", () => {
  assert.equal(scoreRanking(query, ["d1", "d3"], 10).ndcgAtK, 1);
  const empty = aggregateScores([]);
  assert.deepEqual([empty.hitRate, empty.mrr, empty.ndcg, empty.queries], [0, 0, 0, 0]);
});

test("tokenize：中文 bigram + ascii 词", () => {
  const tokens = tokenize("真空泵 vacuum pump");
  assert.ok(tokens.includes("真空"));
  assert.ok(tokens.includes("空泵"));
  assert.ok(tokens.includes("vacuum"));
});

test("bm25Rank：相关文档排前，空语料返回空", () => {
  const corpus: CorpusDoc[] = [
    { docId: "a", text: "一种双层真空保温容器，包括真空层。" },
    { docId: "b", text: "一种图像识别方法，采用卷积神经网络。" },
    { docId: "c", text: "一种保温杯，包括杯体和杯盖。" },
  ];
  assert.equal(bm25Rank(corpus, "真空 保温 容器", 3)[0], "a");
  assert.deepEqual(bm25Rank([], "任意", 3), []);
});

test("evaluateRetrieval：可注入 ranker，指标聚合正确", () => {
  const corpus: CorpusDoc[] = [];
  const queries: RetrievalQuery[] = [
    { id: "a", query: "x", relevant: ["d1"] },
    { id: "b", query: "y", relevant: ["d2"] },
  ];
  const report = evaluateRetrieval(corpus, queries, {
    ranker: q => (q === "x" ? ["d1"] : ["d9"]),
  });
  assert.equal(report.queries, 2);
  assert.equal(report.hitRate, 0.5);
  assert.equal(report.mrr, 0.5);
});

test("parseJsonl：空行跳过，非法行报错（不静默丢样例）", () => {
  assert.deepEqual(parseJsonl<{ a: number }>('{"a":1}\n\n{"a":2}\n', "t"), [{ a: 1 }, { a: 2 }]);
  assert.throws(() => parseJsonl("{bad}", "t"), /第 1 行不是合法 JSON/);
});

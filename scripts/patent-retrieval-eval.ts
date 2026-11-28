#!/usr/bin/env tsx
/**
 * 专利检索质量评测（P1-3，离线基线）。
 *
 * 读取 `benchmarks/patent-retrieval/{corpus,queries}.jsonl`，用确定性 BM25 基线
 * 对每条查询排序，计算 rank-of-first-relevant / MRR / nDCG@10 / hit-rate。
 *
 * 定位：**回归基线**，不是生产检索路径（生产走 nuo 多源 + quality-gate + LLM 精排）。
 * 用途：改检索/精排/向量索引后，跑本脚本对比指标是否退化（同一金标集、同一基线）。
 *
 * 三态（降级不静默）：
 * - 退出 0：评测完成（打印指标）；
 * - 退出 1：金标文件存在但解析失败；
 * - 退出 2：金标文件缺失，**未评测**（不得当作通过）。
 *
 * 用法：pnpm tsx scripts/patent-retrieval-eval.ts [--json] [--k 10] [--dir <dir>]
 */

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { evaluateRetrieval, parseJsonl, type CorpusDoc, type RetrievalQuery } from "../src/patent/retrieval/eval.js";

const DEFAULT_DIR = "benchmarks/patent-retrieval";

function argValue(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index === -1 ? undefined : process.argv[index + 1];
}

function main(): void {
  const dir = argValue("--dir") ?? DEFAULT_DIR;
  const json = process.argv.includes("--json");
  const k = Number(argValue("--k") ?? "10");
  const corpusPath = join(dir, "corpus.jsonl");
  const queriesPath = join(dir, "queries.jsonl");
  if (!existsSync(corpusPath) || !existsSync(queriesPath)) {
    console.error(`patent-retrieval-eval: 未找到金标文件（${corpusPath} / ${queriesPath}）——**本次未评测**`);
    process.exitCode = 2;
    return;
  }

  let corpus: CorpusDoc[];
  let queries: RetrievalQuery[];
  try {
    corpus = parseJsonl<CorpusDoc>(readFileSync(corpusPath, "utf8"), "corpus.jsonl");
    queries = parseJsonl<RetrievalQuery>(readFileSync(queriesPath, "utf8"), "queries.jsonl");
  } catch (error) {
    console.error(`patent-retrieval-eval: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
    return;
  }
  if (corpus.length === 0 || queries.length === 0) {
    console.error("patent-retrieval-eval: 语料或查询为空——本次未评测");
    process.exitCode = 1;
    return;
  }

  const report = evaluateRetrieval(corpus, queries, { k });
  if (json) {
    console.log(JSON.stringify({ corpus: corpus.length, k, ...report }, null, 2));
    return;
  }
  console.log(`patent-retrieval-eval: corpus=${corpus.length} queries=${report.queries} k=${k}`);
  console.log(`hitRate=${report.hitRate.toFixed(3)} MRR=${report.mrr.toFixed(3)} nDCG@${k}=${report.ndcg.toFixed(3)}`);
  for (const item of report.cases) {
    console.log(
      `- ${item.queryId}: rankFirst=${item.rankOfFirstRelevant ?? "miss"} rr=${item.reciprocalRank.toFixed(3)} ndcg=${item.ndcgAtK.toFixed(3)}`,
    );
  }
}

main();

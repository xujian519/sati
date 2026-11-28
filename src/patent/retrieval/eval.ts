/**
 * 专利检索质量评测（P1-3）。
 *
 * 背景：Sati 有检索链（search-recall + quality-gate + LLM 精排），但没有**离线可回归**
 * 的检索质量指标。竞品用固定金标集算 rank-of-first-relevant / MRR / nDCG；本模块把
 * 指标与一个确定性 BM25 基线（零网络、零 LLM）落成纯函数，供
 * `scripts/patent-retrieval-eval.ts` 在 CI/本地跑回归。
 *
 * 指标定义（与 TREC/ir_measures 同口径）：
 * - rankOfFirstRelevant：第一个相关结果的名次（1 基）；无相关结果返回 null；
 * - reciprocalRank：1/rank；
 * - nDCG@K：二值相关（relevance=1）的归一化折损累计增益。
 */

export type RetrievalQuery = {
  id: string;
  query: string;
  /** 相关文献 id 金标（二值）。 */
  relevant: string[];
};

export type RetrievalCaseScore = {
  queryId: string;
  /** 首个相关结果名次（1 基）；无命中为 null。 */
  rankOfFirstRelevant: number | null;
  reciprocalRank: number;
  ndcgAtK: number;
};

export type RetrievalReport = {
  cases: RetrievalCaseScore[];
  /** 命中率（至少一个相关结果进入 top-K）。 */
  hitRate: number;
  mrr: number;
  ndcg: number;
  queries: number;
};

/** 中文按字 bigram + ASCII 词切分（确定性，不依赖分词器）。 */
export function tokenize(text: string): string[] {
  const tokens: string[] = [];
  const ascii = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  tokens.push(...ascii);
  const cjkChunks = text.match(/[\u4e00-\u9fff]+/g) ?? [];
  for (const chunk of cjkChunks) {
    if (chunk.length === 1) {
      tokens.push(chunk);
      continue;
    }
    for (let i = 0; i + 2 <= chunk.length; i += 1) tokens.push(chunk.slice(i, i + 2));
  }
  return tokens;
}

/** 给单个查询的排序结果打分。 */
export function scoreRanking(query: RetrievalQuery, rankedIds: readonly string[], k = 10): RetrievalCaseScore {
  const relevant = new Set(query.relevant);
  let rankOfFirstRelevant: number | null = null;
  for (let i = 0; i < rankedIds.length; i += 1) {
    if (relevant.has(rankedIds[i]!)) {
      rankOfFirstRelevant = i + 1;
      break;
    }
  }
  const reciprocalRank = rankOfFirstRelevant === null ? 0 : 1 / rankOfFirstRelevant;
  // 二值 nDCG@K：IDCG = sum_{i=1..min(|rel|,K)} 1/log2(i+1)
  let dcg = 0;
  const topK = rankedIds.slice(0, k);
  topK.forEach((docId, index) => {
    if (relevant.has(docId)) dcg += 1 / Math.log2(index + 2);
  });
  const idealCount = Math.min(relevant.size, k);
  let idcg = 0;
  for (let i = 1; i <= idealCount; i += 1) idcg += 1 / Math.log2(i + 1);
  const ndcgAtK = idcg === 0 ? 0 : dcg / idcg;
  return { queryId: query.id, rankOfFirstRelevant, reciprocalRank, ndcgAtK };
}

/** 汇总（空集返回 0 指标而非 NaN）。 */
export function aggregateScores(cases: readonly RetrievalCaseScore[]): RetrievalReport {
  if (cases.length === 0) return { cases: [], hitRate: 0, mrr: 0, ndcg: 0, queries: 0 };
  const hits = cases.filter(item => item.rankOfFirstRelevant !== null).length;
  const mrr = cases.reduce((sum, item) => sum + item.reciprocalRank, 0) / cases.length;
  const ndcg = cases.reduce((sum, item) => sum + item.ndcgAtK, 0) / cases.length;
  return { cases: [...cases], hitRate: hits / cases.length, mrr, ndcg, queries: cases.length };
}

export type CorpusDoc = { docId: string; text: string };

/**
 * 确定性 BM25 基线（k1=1.5, b=0.75）。返回按分数降序的 docId（同分按 docId 升序）。
 * 这是**基线**不是生产检索路径：生产链路（nuo 多源 + 精排）不经此函数。
 */
export function bm25Rank(corpus: readonly CorpusDoc[], query: string, limit = 10): string[] {
  const docs = corpus.map(doc => ({ docId: doc.docId, tokens: tokenize(doc.text) }));
  const docCount = docs.length;
  if (docCount === 0) return [];
  const avgLength = docs.reduce((sum, doc) => sum + doc.tokens.length, 0) / docCount || 1;
  const queryTerms = [...new Set(tokenize(query))];
  const df = new Map<string, number>();
  for (const doc of docs) {
    const seen = new Set(doc.tokens);
    for (const term of queryTerms) if (seen.has(term)) df.set(term, (df.get(term) ?? 0) + 1);
  }
  const k1 = 1.5;
  const b = 0.75;
  const scored = docs.map(doc => {
    const freq = new Map<string, number>();
    for (const token of doc.tokens) freq.set(token, (freq.get(token) ?? 0) + 1);
    let score = 0;
    for (const term of queryTerms) {
      const tf = freq.get(term) ?? 0;
      if (tf === 0) continue;
      const n = df.get(term) ?? 0;
      const idf = Math.log(1 + (docCount - n + 0.5) / (n + 0.5));
      score += idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * doc.tokens.length) / avgLength)));
    }
    return { docId: doc.docId, score };
  });
  return scored
    .filter(entry => entry.score > 0)
    .sort((a, b2) => b2.score - a.score || a.docId.localeCompare(b2.docId))
    .slice(0, limit)
    .map(entry => entry.docId);
}

/** 跑完整评测（对每个查询用给定 ranker）。 */
export function evaluateRetrieval(
  corpus: readonly CorpusDoc[],
  queries: readonly RetrievalQuery[],
  options: { k?: number; limit?: number; ranker?: (query: string) => string[] } = {},
): RetrievalReport {
  const k = options.k ?? 10;
  const limit = options.limit ?? 10;
  const ranker = options.ranker ?? ((query: string) => bm25Rank(corpus, query, limit));
  const cases = queries.map(query => scoreRanking(query, ranker(query.query), k));
  return aggregateScores(cases);
}

/** JSONL 解析（空行/非法行报错，避免静默丢样例）。 */
export function parseJsonl<T>(text: string, what: string): T[] {
  const rows: T[] = [];
  text.split("\n").forEach((line, index) => {
    const trimmed = line.trim();
    if (trimmed === "") return;
    try {
      rows.push(JSON.parse(trimmed) as T);
    } catch (error) {
      throw new Error(
        `${what} 第 ${index + 1} 行不是合法 JSON：${error instanceof Error ? error.message : String(error)}`,
      );
    }
  });
  return rows;
}

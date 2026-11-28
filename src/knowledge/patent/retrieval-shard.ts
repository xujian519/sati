/**
 * 语义检索增强（P1-6）：IPC/CPC 分片 + 两阶段重排 + 可解释片段。
 *
 * 定位：`WikiCardVectorIndex` 负责**向量召回**；本模块负责召回之后的**重排与解释**，
 * 且保持纯函数（零网络/零模型），可作为可插拔后处理接入检索链。
 *
 * ⚠️ 上线门槛：本模块不改变生产检索路径。是否默认启用须由 P1-3 的离线评测
 *（`scripts/patent-retrieval-eval.ts` 的 MRR / nDCG）证明有提升后再切，否则只是
 * 增加复杂度。
 */

import { tokenize } from "../../patent/retrieval/eval.js";

/** IPC 大类字母（A–H）；无法识别归入 unknown。 */
export function ipcSection(ipc: string): string {
  const first = ipc.trim().charAt(0).toUpperCase();
  return /^[A-H]$/.test(first) ? first : "unknown";
}

/** 按 IPC 大类分片（同片内保持输入顺序；空 ipc 归 unknown）。 */
export function shardByIpc(entries: ReadonlyArray<{ id: string; ipc?: string[] }>): Map<string, string[]> {
  const shards = new Map<string, string[]>();
  for (const entry of entries) {
    const section = entry.ipc !== undefined && entry.ipc.length > 0 ? ipcSection(entry.ipc[0]!) : "unknown";
    const bucket = shards.get(section);
    if (bucket === undefined) shards.set(section, [entry.id]);
    else bucket.push(entry.id);
  }
  return shards;
}

export type RerankDoc = {
  id: string;
  text: string;
  title?: string;
  ipc?: string[];
};

export type RerankOptions = {
  query: string;
  /** 查询侧的 IPC 偏好（来自案卷/检索式）；命中加分。 */
  queryIpc?: string[];
  /** 一阶段保留的候选数（默认 50）。 */
  coarseTopN?: number;
  /** 最终返回条数（默认 10）。 */
  limit?: number;
  /** 片段目标长度（默认 120 字符）。 */
  snippetChars?: number;
};

export type RerankHit = {
  id: string;
  /** 二阶段总分。 */
  score: number;
  /** 一阶段词面分。 */
  coarseScore: number;
  /** 命中的加分项（可解释）。 */
  boosts: string[];
  /** 命中的查询词（去重）。 */
  matchedTerms: string[];
  /** 证据片段（首个命中词前后截取）。 */
  snippet: string;
  /** 该文档的 IPC 分片。 */
  ipcShard: string;
};

function countOccurrences(haystack: string, needle: string): number {
  if (needle === "") return 0;
  let count = 0;
  let index = haystack.indexOf(needle);
  while (index !== -1) {
    count += 1;
    index = haystack.indexOf(needle, index + needle.length);
  }
  return count;
}

/** 截取首个命中词附近的片段（带省略号）。 */
export function explainSnippet(text: string, terms: readonly string[], maxChars = 120): string {
  const normalizedText = text;
  let firstIndex = -1;
  let firstTerm = "";
  for (const term of terms) {
    const index = normalizedText.indexOf(term);
    if (index !== -1 && (firstIndex === -1 || index < firstIndex)) {
      firstIndex = index;
      firstTerm = term;
    }
  }
  if (firstIndex === -1) {
    return text.length <= maxChars ? text : `${text.slice(0, maxChars)}…`;
  }
  const half = Math.max(0, Math.floor((maxChars - firstTerm.length) / 2));
  const start = Math.max(0, firstIndex - half);
  const end = Math.min(text.length, firstIndex + firstTerm.length + half);
  return `${start > 0 ? "…" : ""}${text.slice(start, end)}${end < text.length ? "…" : ""}`;
}

/**
 * 两阶段重排：
 * 1. 一阶段：词面重合打分（查询 token 在正文中的出现次数加权），保留粗排 topN；
 * 2. 二阶段：标题短语命中 / IPC 分片偏好的加分，输出可解释命中。
 *
 * 同分按 id 升序（确定性，可重放）。
 */
export function twoStageRerank(docs: readonly RerankDoc[], options: RerankOptions): RerankHit[] {
  const coarseTopN = Math.max(1, options.coarseTopN ?? 50);
  const limit = Math.max(1, options.limit ?? 10);
  const snippetChars = Math.max(20, options.snippetChars ?? 120);
  const terms = [...new Set(tokenize(options.query))];
  const queryIpcSections = new Set((options.queryIpc ?? []).map(ipcSection));

  const coarse = docs
    .map(doc => {
      const lowerText = doc.text.toLowerCase();
      let coarseScore = 0;
      const matched: string[] = [];
      for (const term of terms) {
        const occurrences = countOccurrences(lowerText, term.toLowerCase());
        if (occurrences > 0) {
          matched.push(term);
          // 词越长越有区分度（bigram 权重 1，ascii 词按长度）。
          coarseScore += occurrences * Math.max(1, term.length);
        }
      }
      return { doc, coarseScore, matched };
    })
    .filter(entry => entry.coarseScore > 0)
    .sort((a, b) => b.coarseScore - a.coarseScore || a.doc.id.localeCompare(b.doc.id))
    .slice(0, coarseTopN);

  const hits: RerankHit[] = coarse.map(({ doc, coarseScore, matched }) => {
    const boosts: string[] = [];
    let score = coarseScore;
    const title = doc.title?.toLowerCase() ?? "";
    if (title !== "" && title.includes(options.query.toLowerCase())) {
      score += 3;
      boosts.push("title:phrase+3");
    }
    for (const term of matched) {
      if (title.includes(term.toLowerCase())) {
        score += 1;
        boosts.push(`title:${term}+1`);
      }
    }
    const shard = doc.ipc !== undefined && doc.ipc.length > 0 ? ipcSection(doc.ipc[0]!) : "unknown";
    if (queryIpcSections.has(shard)) {
      score += 2;
      boosts.push(`ipc:${shard}+2`);
    }
    return {
      id: doc.id,
      score,
      coarseScore,
      boosts,
      matchedTerms: matched,
      snippet: explainSnippet(doc.text, matched, snippetChars),
      ipcShard: shard,
    };
  });

  return hits.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).slice(0, limit);
}

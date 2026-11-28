/**
 * `query_writing_patterns` — 专利写作范式检索（P1-1）。
 *
 * 只读、确定性（不调模型），按章节/关键词从 `src/patent/writing` 的种子语料中选范式。
 * 与 slop-engine 互补：前者给正向骨架，后者抓负向套话。
 */

import {
  queryWritingPatterns,
  WRITING_PATTERN_SECTIONS,
  type WritingPattern,
  type WritingPatternSection,
} from "../../patent/writing/index.js";
import type { SatiToolDefinition } from "../protocol/types.js";

export type QueryWritingPatternsInput = {
  /** 目标章节（缺省不按章节加权）。 */
  section?: WritingPatternSection;
  /** 关键词（如「创造性」「A33」「从权」），每命中一处计分。 */
  keywords?: string[];
  /** 返回条数（默认 3，1..10）。 */
  limit?: number;
};

export type QueryWritingPatternsOutput = {
  patterns: WritingPattern[];
};

function renderPattern(pattern: WritingPattern, index: number): string {
  const lines = [
    `${index + 1}. [${pattern.id}] ${pattern.title}（${pattern.section}）`,
    `   何时用: ${pattern.intent}`,
    `   句式骨架:`,
    ...pattern.structure.map(step => `     - ${step}`),
    `   反例: ${pattern.avoid.join("；")}`,
    `   标签: ${pattern.tags.join(" / ")}`,
  ];
  return lines.join("\n");
}

export function createQueryWritingPatternsTool(): SatiToolDefinition<
  QueryWritingPatternsInput,
  QueryWritingPatternsOutput
> {
  return {
    name: "query_writing_patterns",
    title: "Query Writing Patterns",
    description:
      "检索专利写作正向范式（句式骨架 + 使用场景 + 反例）：按章节（背景/发明内容/实施方式/权利要求/摘要/OA 答复）" +
      "或关键词确定性选取。只读、不调模型。与 slop 门禁互补（正向范式 vs 负向套话）。",
    kind: "session",
    domain: "patent",
    outputSchema: {
      type: "object",
      required: ["patterns"],
      properties: {
        patterns: { type: "array" },
      },
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        section: {
          type: "string",
          enum: [...WRITING_PATTERN_SECTIONS],
          description: "Target section (background/summary/embodiments/claims/abstract/oa_response/general).",
        },
        keywords: {
          type: "array",
          items: { type: "string" },
          description: "Keywords (e.g. 创造性, A33, 从权).",
        },
        limit: { type: "number", description: "Max patterns (default 3, 1..10)." },
      },
    },
    isReadOnly: () => true,
    isConcurrencySafe: () => true,
    async execute(input: QueryWritingPatternsInput) {
      const patterns = queryWritingPatterns({
        ...(input.section !== undefined ? { section: input.section } : {}),
        ...(input.keywords !== undefined ? { keywords: input.keywords } : {}),
        ...(input.limit !== undefined ? { limit: input.limit } : {}),
      });
      const text =
        patterns.length === 0
          ? "query_writing_patterns: 没有匹配的范式（可放宽 section/keywords）。"
          : `写作范式（${patterns.length} 条）:\n${patterns.map(renderPattern).join("\n\n")}`;
      return { content: [{ type: "text", text }], data: { patterns } };
    },
  };
}

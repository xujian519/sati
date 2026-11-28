/**
 * src/patent/writing — 专利写作范式语料（P1-1）。
 *
 * 与 slop-engine 互补：slop-engine 抓**负向**套话，本模块提供**正向**可复用范式。
 */

export {
  queryWritingPatterns,
  selectWritingPatterns,
  WRITING_PATTERNS,
  WRITING_PATTERN_SECTIONS,
  type WritingPattern,
  type WritingPatternQuery,
  type WritingPatternSection,
} from "./patterns.js";

/**
 * 专利写作范式语料（P1-1）。
 *
 * 竞品（DSH `writing-patterns`，源自 MIT Mady `domains/writing`）验证了一个缺口：
 * Sati 只有**负向**语料（slop-engine 抓套话/绝对化），没有**正向**可复用写作范式。
 * 本模块提供小而精的正向范式集（句式骨架 + 使用场景 + 反例），由
 * `query_writing_patterns` 工具按章节/关键词确定性检索。
 *
 * 语料来源：范式概念参考 Mady/DSH 的 writing-patterns 设计（MIT），文本为本项目
 * 面向中国专利实务重写（非逐字移植；见 NOTICE-writings 说明）。
 */

/** 范式适用章节。 */
export const WRITING_PATTERN_SECTIONS = [
  "background",
  "summary",
  "embodiments",
  "claims",
  "abstract",
  "oa_response",
  "general",
] as const;
export type WritingPatternSection = (typeof WRITING_PATTERN_SECTIONS)[number];

export type WritingPattern = {
  /** 稳定 id（跨轮次复用，供引用）。 */
  id: string;
  section: WritingPatternSection;
  title: string;
  /** 何时使用（触发场景）。 */
  intent: string;
  /** 句式骨架（按顺序可拼接）。 */
  structure: string[];
  /** 反例（写出来会扣分的形态）。 */
  avoid: string[];
  /** 检索标签（同义词/法条/场景）。 */
  tags: string[];
};

/** 种子范式（首批 10 条；新增请追加并补 id 唯一性测试）。 */
export const WRITING_PATTERNS: readonly WritingPattern[] = [
  {
    id: "bg-problem-chain",
    section: "background",
    title: "背景技术：问题链递进",
    intent: "背景技术需要说明「现有方案为何不够」，而不是堆砌行业概况。",
    structure: [
      "现有技术中，[技术领域]通常采用[方案 A]……",
      "然而，[方案 A]存在[缺陷 1]，导致[后果 1]。",
      "为解决[缺陷 1]，出现了[方案 B]……，但其仍然[缺陷 2]。",
      "因此，如何[本发明要解决的问题]，成为亟待解决的技术问题。",
    ],
    avoid: ["大段行业规模/市场数据", "只罗列文献而不落到缺陷", "把本发明特征提前写进背景"],
    tags: ["背景", "问题", "现有技术", "缺陷", "递进"],
  },
  {
    id: "summary-problem-solution-effect",
    section: "summary",
    title: "发明内容：问题-方案-效果闭环",
    intent: "发明内容要让审查员一眼看到「技术问题 → 技术手段 → 技术效果」的因果闭合。",
    structure: [
      "本发明的目的在于提供[方案名称]，以解决[技术问题]。",
      "为实现上述目的，本发明采用如下技术方案：[必要技术特征]。",
      "进一步地，[附加技术特征]，[带来的附加效果]。",
      "与现有技术相比，本发明的有益效果在于：[效果 1]、[效果 2]。",
    ],
    avoid: ["效果与特征无对应关系", "使用「显著提高」等无数据支撑的绝对化表述", "把从权特征写进独权必要特征"],
    tags: ["发明内容", "技术问题", "技术方案", "有益效果", "A26.3"],
  },
  {
    id: "embodiment-parameter-instantiation",
    section: "embodiments",
    title: "具体实施方式：参数实例化",
    intent: "把上位概括落到可实施的参数/步骤，满足充分公开。",
    structure: [
      "本实施例中，[部件/步骤]可采用[具体材料/型号/参数范围]。",
      "优选地，[参数]为[取值]，此时[效果表现]。",
      "在一个可选的实施方式中，[变体]，其与[主方案]的区别在于[差异]。",
      "需要说明的是，上述参数仅为示例，本领域技术人员可根据实际需求调整。",
    ],
    avoid: ["只有功能描述没有实现路径", "参数范围无端点依据", "实施例之间互相矛盾"],
    tags: ["实施方式", "参数", "充分公开", "A26.3", "实施例"],
  },
  {
    id: "claims-independent-minimum",
    section: "claims",
    title: "独立权利要求：必要特征最小集",
    intent: "独权只写解决技术问题不可缺少的特征，避免把区别特征以外的限定写死。",
    structure: [
      "一种[主题名称]，其特征在于，包括[必要特征 A]和[必要特征 B]；",
      "[必要特征 A]用于[功能]，[必要特征 B]与[必要特征 A]通过[连接关系]连接。",
    ],
    avoid: ["把优选参数写进独权", "功能性限定缺少结构支撑", "前序与主题名称不一致"],
    tags: ["权利要求", "独立权利要求", "必要特征", "A26.4", "清楚"],
  },
  {
    id: "claims-dependent-ladder",
    section: "claims",
    title: "从属权利要求：层级递进",
    intent: "从权按「进一步限定 → 更优选择」逐层收窄，形成清晰的退守梯度。",
    structure: [
      "根据权利要求 1 所述的[主题]，其特征在于，[进一步限定 1]。",
      "根据权利要求 2 所述的[主题]，其特征在于，[对限定 1 的优选]。",
      "根据权利要求 1 所述的[主题]，其特征在于，[并列的替代方案]。",
    ],
    avoid: ["多项从权引用多项从权", "引用编号跳跃", "从权限定与独权矛盾"],
    tags: ["从属权利要求", "引用", "多项引用", "层级"],
  },
  {
    id: "abstract-one-sentence",
    section: "abstract",
    title: "摘要：一句话技术方案",
    intent: "摘要只写技术方案要点，不写效果宣传与法律结论。",
    structure: ["本发明公开了一种[主题名称]，包括[核心特征]。", "本发明能够[技术效果]，适用于[应用场景]。"],
    avoid: ["出现「最佳」「突破性」等评价词", "超过 300 字", "写入未在权利要求出现的特征"],
    tags: ["摘要", "300字", "技术方案"],
  },
  {
    id: "oa-admit-then-distinguish",
    section: "oa_response",
    title: "OA 答复：先承认再区分",
    intent: "对审查员指出的对比文件事实，先承认公开内容，再论证区别特征与技术效果。",
    structure: [
      "审查员指出对比文件 1 公开了[特征 X]，申请人对此不持异议。",
      "但对比文件 1 并未公开[区别特征 Y]，其[对应手段]是[不同手段]。",
      "区别特征 Y 在本申请中带来[技术效果]，对比文件 1 无法实现该效果。",
      "因此，本申请权利要求 1 相对于对比文件 1 具备[新颖性/创造性]。",
    ],
    avoid: ["笼统否认对比文件公开内容", "只重复权项文字不给技术分析", "回避审查员的核心质疑"],
    tags: ["OA", "答复", "区别特征", "创造性", "三步法"],
  },
  {
    id: "oa-amendment-basis",
    section: "oa_response",
    title: "OA 答复：修改必须有原文依据",
    intent: "任何权项修改都要指明原说明书/权利要求书的段落依据，避免 A33 超范围。",
    structure: [
      "申请人将权利要求 1 中的[原特征]修改为[新特征]。",
      "该修改的依据见于原说明书第[段]（或原权利要求[项]）：「[原文摘录]」。",
      "该修改未引入新的技术内容，符合专利法第三十三条的规定。",
    ],
    avoid: ["以「显而易见」代替原文依据", "从附图概括出未记载的特征", "修改后特征与原申请技术问题脱节"],
    tags: ["OA", "修改", "A33", "超范围", "原文依据"],
  },
  {
    id: "general-hedged-assertion",
    section: "general",
    title: "限定性表述：可验证的结论",
    intent: "用可验证的范围/条件替代绝对化断言，降低审查与诉讼风险。",
    structure: ["在[条件]下，[方案]通常能够[效果]；", "当[参数]处于[范围]时，[效果]较为明显。"],
    avoid: ["绝对/必然/百分百/毫无疑问", "无测试条件的性能断言", "把推测写成事实"],
    tags: ["限定", "绝对化", "表述", "风险"],
  },
  {
    id: "general-numeral-consistency",
    section: "general",
    title: "附图标记：图文双向一致",
    intent: "说明书中的附图标记必须与附图、权项引用一一对应，避免图文矛盾。",
    structure: [
      "如图[图号]所示，[部件名称][标记编号]……",
      "所述[部件名称][标记编号]与[另一部件][标记编号]通过[连接方式]连接。",
    ],
    avoid: ["同一标记指向不同部件", "说明书出现附图中没有的标记", "标记编号跳号"],
    tags: ["附图", "标记", "一致", "细则"],
  },
];

export type WritingPatternQuery = {
  section?: WritingPatternSection;
  keywords?: string[];
  /** 返回条数上限（默认 3，最大 10）。 */
  limit?: number;
};

/** 关键词命中计分（标题/意图/骨架/标签/反例）。 */
function scorePattern(pattern: WritingPattern, keywords: readonly string[]): number {
  if (keywords.length === 0) return 0;
  const haystack = [pattern.title, pattern.intent, ...pattern.structure, ...pattern.tags, ...pattern.avoid]
    .join("\n")
    .toLowerCase();
  let score = 0;
  for (const keyword of keywords) {
    const needle = keyword.trim().toLowerCase();
    if (needle !== "" && haystack.includes(needle)) score += 1;
  }
  return score;
}

/**
 * 确定性选择：章节匹配 +3；关键词每命中一处 +1；同分按 id 升序。
 * 不调用模型（可重放、可测试）；无 query 时按 id 升序返回前 limit 条。
 */
export function selectWritingPatterns(
  patterns: readonly WritingPattern[],
  query: WritingPatternQuery = {},
): WritingPattern[] {
  const limit = Math.min(Math.max(query.limit ?? 3, 1), 10);
  const keywords = (query.keywords ?? []).filter(keyword => keyword.trim() !== "");
  const scored = patterns.map(pattern => {
    const sectionScore = query.section !== undefined && pattern.section === query.section ? 3 : 0;
    return { pattern, score: sectionScore + scorePattern(pattern, keywords) };
  });
  scored.sort((a, b) => b.score - a.score || a.pattern.id.localeCompare(b.pattern.id));
  const filtered =
    query.section === undefined && keywords.length === 0 ? scored : scored.filter(entry => entry.score > 0);
  // 无任何命中时回退到全量（按 id），避免工具返回空让调用方误以为语料不存在。
  const pool = filtered.length > 0 ? filtered : scored;
  return pool.slice(0, limit).map(entry => entry.pattern);
}

/** 便捷入口（种子语料）。 */
export function queryWritingPatterns(query: WritingPatternQuery = {}): WritingPattern[] {
  return selectWritingPatterns(WRITING_PATTERNS, query);
}

/**
 * 案卷轮次状态机（docket，P0-1：案卷级迭代循环）。
 *
 * 与 flexible-plan 分层：flexible-plan 管理**阶段**生命周期（确认/回退），
 * docket 管理**案卷轮次**——缺口问题清单 → 修订派工 → 轮次上限 → 定稿门控。
 * 竞品调研（patent-docket 类纯文本技能）验证了"缺口最多改 N 轮，超轮升级人工"
 * 是专利代理实务的真实节奏；纯文本方案无强制力，这里落成状态机。
 *
 * 纯函数 + 守卫（对齐 flexible-plan.ts 风格）：所有方法接收当前 state 返回新
 * state（stateless）；非法操作抛 DocketError（fail-closed）。执行归 flexible_plan
 * 工具（run/confirm/rollback 回流），本层只管理案卷状态。
 */

import { SAFE_ID_PATTERN } from "../persist-utils.js";

/** 案卷阶段：open 在办 / finalized 已定稿 / abandoned 已放弃。 */
export type DocketPhase = "open" | "finalized" | "abandoned";

/**
 * 缺口类型（P0-2 缺口分类学）。
 *
 * 来源是对手库（DSH patent-docket）的实践：把「缺口」当同质清单会导致两类错误——
 * 把纯格式问题（缺签名/编号）当成需要代理人决策的实质问题（浪费轮次），
 * 又把范围策略分歧（是否扩大保护范围）当成机器可修项自动改掉（越权）。
 * 分类学把处置方式前移到登记时刻，让分诊可机械执行。
 */
export const GAP_KINDS = ["machine_format", "scope_strategy", "substantive", "noise"] as const;
export type GapKind = (typeof GAP_KINDS)[number];

/** 缺口处置方式（由 kind 推导默认值，可显式覆盖）。 */
export const GAP_DISPOSITIONS = ["application_fix", "ask_human", "ignore"] as const;
export type GapDisposition = (typeof GAP_DISPOSITIONS)[number];

/**
 * 阻断层级（三层语义）：
 * - non_blocking：记录在案但不阻塞定稿（如范围策略分歧，默认交人但不卡流程）；
 * - blocking：必须解决才能继续（实质缺陷/机器可修但未修）；
 * - escalate_terminal：出现即升级人工并终止自动派工（不得再 dispatch）。
 */
export const GAP_BLOCKING_LEVELS = ["non_blocking", "blocking", "escalate_terminal"] as const;
export type GapBlocking = (typeof GAP_BLOCKING_LEVELS)[number];

/** 缺口问题（修订轮次的驱动单元；resolved 后保留审计）。 */
export type GapQuestion = {
  /** 案卷内唯一标识（setGapQuestions 按 id 或原文匹配置位）。 */
  id: string;
  question: string;
  /** 问题来源（检索缺证据 / 交底缺参数 / 审查意见质疑……）。 */
  source?: string;
  resolved: boolean;
  /** 缺口类型（缺省 substantive，兼容旧快照）。 */
  kind: GapKind;
  /** 处置方式（缺省由 kind 推导）。 */
  disposition: GapDisposition;
  /** 阻断层级（缺省由 kind/disposition 推导）。 */
  blocking: GapBlocking;
  /** 登记该缺口的轮次（create 为 0，setGapQuestions 重开时为当前 round）。 */
  roundOpened: number;
  /** 解决该问题的修订轮次号（recordRevision 写入）。 */
  resolvedRound?: number;
};

/**
 * 轮次修订摘要（P0-3：交付轮强制）。
 *
 * 竞品要求每轮交付都回答「改了什么/为什么改/对保护范围的影响」，否则下一个
 * 接手者只能从 diff 反推意图。三项都非空才视为完整摘要。
 */
export type RevisionSummary = {
  /** 改了什么（具体到权项/段落）。 */
  changed: string;
  /** 为什么改（法条/审查意见/检索证据）。 */
  why: string;
  /** 对保护范围/后续程序的影响。 */
  impact: string;
};

/** 单轮修订记录（答案摘要 + 阶段产物归档路径）。 */
export type RevisionRecord = {
  round: number;
  at: string;
  /** 本轮回答的缺口问题 id 列表。 */
  answered: string[];
  /** 答案摘要（自由文本，供代理人回看）。 */
  notes?: string;
  /** 本轮修订摘要（交付轮必填；缺省视为非交付轮）。 */
  summary?: RevisionSummary;
  /** 被本轮取代的上一轮（首轮缺省）。旧稿不覆盖，仅逻辑取代。 */
  supersedes?: number;
  /** 归档目录（revisions/round-N/，相对/绝对由工具层解析）。 */
  archiveDir?: string;
  /** 本轮纳入归档的产物名列表。 */
  artifacts: string[];
};

/** kind → 默认处置方式（显式 disposition 优先）。 */
export function defaultGapDisposition(kind: GapKind): GapDisposition {
  switch (kind) {
    case "machine_format":
      return "application_fix";
    case "scope_strategy":
      return "ask_human";
    case "noise":
      return "ignore";
    case "substantive":
      return "ask_human";
  }
}

/**
 * kind/disposition → 默认阻断层级。
 *
 * 关键取舍：`scope_strategy` 默认**非阻断**（交人决策但不卡自动修订），
 * 因为范围策略分歧的正解通常是「等代理人确认暂缓」，而不是无限重试到轮次上限。
 */
export function defaultGapBlocking(kind: GapKind, disposition: GapDisposition): GapBlocking {
  if (disposition === "ignore") return "non_blocking";
  if (kind === "scope_strategy") return "non_blocking";
  return "blocking";
}

export type DocketState = {
  caseId: string;
  caseType: string;
  /** 已完成的修订轮次数。 */
  round: number;
  /** 修订轮次上限（默认 3；create 可覆盖）。 */
  maxRounds: number;
  phase: DocketPhase;
  /** 关联 flexible-plan 的 caseId（缺省与 caseId 相同）。 */
  linkedPlanCaseId?: string;
  gaps: GapQuestion[];
  revisions: RevisionRecord[];
  /** 创建时记录案件摘要（可选，展示用）。 */
  notes?: string;
  /** abandon 时记录原因（审计）。 */
  abandonReason?: string;
  /** finalize 时间（审计）。 */
  finalizedAt?: string;
  createdAt: string;
  updatedAt: string;
};

export class DocketError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DocketError";
  }
}

const now = (): string => new Date().toISOString();

/** 默认修订轮次上限（竞品同款经验值；create 可覆盖）。 */
export const DEFAULT_MAX_ROUNDS = 3;

/** 缺口登记输入（分类字段缺省时由 kind 推导，见 defaultGapDisposition）。 */
export type GapInput = {
  id: string;
  question: string;
  source?: string;
  kind?: GapKind;
  disposition?: GapDisposition;
  blocking?: GapBlocking;
};

export type CreateDocketOptions = {
  maxRounds?: number;
  linkedPlanCaseId?: string;
  notes?: string;
  /** 初始缺口问题（resolved 字段由状态机强制置 false）。 */
  gaps?: GapInput[];
  /** 可注入时钟（测试用）。 */
  now?: () => string;
};

/** 创建案卷：phase=open、round=0；缺口全部置未解决。 */
export function createDocket(caseId: string, caseType: string, options: CreateDocketOptions = {}): DocketState {
  if (caseId.trim() === "") throw new DocketError("caseId 不能为空");
  if (caseType.trim() === "") throw new DocketError("caseType 不能为空");
  // 与 flexible-plan 同款字符集校验：caseId 直接拼入文件路径，fail-closed 前移。
  if (!SAFE_ID_PATTERN.test(caseId)) {
    throw new DocketError(`caseId ${JSON.stringify(caseId)} 含非法字符（仅允许 [A-Za-z0-9._-] 且不以点开头）`);
  }
  const maxRounds = options.maxRounds ?? DEFAULT_MAX_ROUNDS;
  if (!Number.isInteger(maxRounds) || maxRounds < 1) {
    throw new DocketError(`maxRounds 必须为正整数（收到 ${String(options.maxRounds)}）`);
  }
  const ts = (options.now ?? now)();
  const gaps = (options.gaps ?? []).map(g => gapOrThrow(g, 0));
  assertUniqueGapIds(gaps);
  return {
    caseId,
    caseType,
    round: 0,
    maxRounds,
    phase: "open",
    ...(options.linkedPlanCaseId !== undefined ? { linkedPlanCaseId: options.linkedPlanCaseId } : {}),
    gaps,
    revisions: [],
    ...(options.notes !== undefined && options.notes.trim() !== "" ? { notes: options.notes } : {}),
    createdAt: ts,
    updatedAt: ts,
  };
}

/**
 * 设置/合并缺口问题清单（intake 与每轮修订后刷新）。
 * 合并语义：同 id 视为重开/更新问题文本（resolved 重置为 false——已确认的缺口
 * 再次出现就是新缺口）；未提到的既有问题保持原状态；新 id 追加为未解决。
 * 分类字段：显式传入者覆盖既有值，未传者沿用既有值（新缺口按 kind 推导）。
 */
export function setGapQuestions(state: DocketState, gaps: GapInput[]): DocketState {
  assertOpen(state);
  // 输入内部重复 id：两条不同问题撞同一键会静默后者覆盖前者（丢数据），fail-closed。
  assertUniqueGapIds(gaps.map(g => gapOrThrow(g, state.round)));
  const next = [...state.gaps];
  for (const incoming of gaps) {
    const g = gapOrThrow(incoming, state.round);
    const idx = next.findIndex(s => s.id === g.id);
    if (idx === -1) {
      next.push(g);
    } else {
      const prev = next[idx]!;
      const kind = incoming.kind ?? prev.kind;
      const disposition = incoming.disposition ?? defaultGapDisposition(kind);
      // 重开：文本/分类更新 + resolved 置回（保留历史轮次号无意义，清掉）。
      const reopened: GapQuestion = {
        ...prev,
        question: g.question,
        kind,
        disposition,
        blocking: incoming.blocking ?? defaultGapBlocking(kind, disposition),
        roundOpened: state.round,
        resolved: false,
      };
      if (g.source !== undefined) reopened.source = g.source;
      delete reopened.resolvedRound;
      next[idx] = reopened;
    }
  }
  assertUniqueGapIds(next);
  return { ...state, gaps: next, updatedAt: now() };
}

/** 修订派工单（triageDocket 产物：下一轮该做什么）。 */
export type TriageNext =
  | { kind: "draft"; note?: string }
  | { kind: "revise"; round: number; openGaps: GapQuestion[] }
  | { kind: "finalize_ready"; nonBlockingOpen: GapQuestion[] }
  | { kind: "escalate_human"; openGaps: GapQuestion[]; reason: "round_cap" | "terminal" };

/** 该缺口是否参与自动派工（ignore / non_blocking 不驱动修订轮次）。 */
export function drivesRevision(gap: GapQuestion): boolean {
  return !gap.resolved && gap.disposition !== "ignore" && gap.blocking !== "non_blocking";
}

/** 是否存在 escalate_terminal 未决缺口（出现即禁止任何自动派工/定稿）。 */
export function hasTerminalGap(state: DocketState): boolean {
  return state.gaps.some(g => !g.resolved && g.blocking === "escalate_terminal");
}

/**
 * 分诊：只读推导下一步动作，不改状态。
 *
 * 三层语义（P0-2）：
 * - 任一未决缺口为 escalate_terminal → escalate_human(terminal)，**优先于轮次判断**；
 * - 驱动型未决缺口（blocking 且非 ignore）为空 → finalize_ready（未决的非阻断缺口一并交出）；
 * - 有驱动型缺口且 round < maxRounds → revise(round+1, 驱动型未决清单)；
 * - 有驱动型缺口且 round >= maxRounds → escalate_human(round_cap)（不静默继续）。
 *
 * 未决缺口清零前禁止 finalize 的强制点在 finalizeDocket() 里，不在这里。
 */
export function triageDocket(state: DocketState): { docket: DocketState; next: TriageNext } {
  assertOpen(state);
  const openGaps = state.gaps.filter(g => !g.resolved);
  if (hasTerminalGap(state)) {
    return { docket: state, next: { kind: "escalate_human", openGaps, reason: "terminal" } };
  }
  const actionable = openGaps.filter(drivesRevision);
  if (actionable.length === 0) {
    // 尚未跑过任何一轮且从未登记缺口：先起草（draft），起草后经 setGapQuestions 补缺口。
    if (state.round === 0 && state.gaps.length === 0) {
      return { docket: state, next: { kind: "draft" } };
    }
    return { docket: state, next: { kind: "finalize_ready", nonBlockingOpen: openGaps } };
  }
  if (state.round >= state.maxRounds) {
    return { docket: state, next: { kind: "escalate_human", openGaps: actionable, reason: "round_cap" } };
  }
  return { docket: state, next: { kind: "revise", round: state.round + 1, openGaps: actionable } };
}

export type RecordRevisionInput = {
  /** 本轮回答的缺口问题（id 或问题原文均可匹配）。 */
  answered: string[];
  notes?: string;
  /** 本轮阶段产物（内容由归档层处理；本层只记录名称）。 */
  artifacts?: string[];
  /**
   * 本轮修订摘要（P0-3）。**有产物（交付轮）时必填**：交付而不说明
   * 「改了什么/为什么改/对保护范围的影响」，轮次记录对后续接手者无审计价值。
   */
  summary?: RevisionSummary;
};

/** 摘要三项都必须非空（缺一项即视为不完整）。 */
export function isCompleteRevisionSummary(summary: RevisionSummary | undefined): summary is RevisionSummary {
  return (
    summary !== undefined && summary.changed.trim() !== "" && summary.why.trim() !== "" && summary.impact.trim() !== ""
  );
}

/**
 * 记录一轮修订：round+1，被回答的缺口置 resolved（记录轮次号），未回答缺口保留。
 * 轮次已达上限时抛 DocketError（fail-closed，由 triageDocket 的 escalate_human 兜住话术）。
 * 交付轮（带产物）必须带完整 summary；supersedes 自动指向上一轮（旧稿不覆盖）。
 */
export function recordRevision(state: DocketState, input: RecordRevisionInput): DocketState {
  assertOpen(state);
  if (state.round >= state.maxRounds) {
    throw new DocketError(
      `案卷 ${state.caseId} 修订轮次已达上限 ${state.maxRounds}，请升级人工处理（triageDocket → escalate_human）`,
    );
  }
  if (input.answered.length === 0) {
    throw new DocketError("recordRevision: answered 不能为空（本轮没有回答任何缺口？）");
  }
  const artifacts = [...new Set(input.artifacts ?? [])];
  if (artifacts.length > 0 && !isCompleteRevisionSummary(input.summary)) {
    throw new DocketError(
      "recordRevision: 交付轮（带 artifacts）必须提供完整 summary（changed / why / impact 均非空）——" +
        "只交产物不说明变更理由与保护范围影响，后续轮次无从审计",
    );
  }
  const round = state.round + 1;
  const answerKeys = new Set(input.answered.map(a => a.trim()).filter(a => a !== ""));
  if (answerKeys.size === 0) throw new DocketError("recordRevision: answered 全部为空白项");
  const gaps = state.gaps.map(g => {
    if (g.resolved) return g;
    if (answerKeys.has(g.id) || answerKeys.has(g.question.trim())) {
      return { ...g, resolved: true, resolvedRound: round };
    }
    return g;
  });
  const answeredIds = gaps.filter(g => g.resolved && g.resolvedRound === round).map(g => g.id);
  if (answeredIds.length === 0) {
    throw new DocketError(`recordRevision: answered 与案卷 ${state.caseId} 的未决缺口均不匹配`);
  }
  const revisions: RevisionRecord[] = [
    ...state.revisions,
    {
      round,
      at: now(),
      answered: answeredIds,
      ...(input.notes !== undefined && input.notes.trim() !== "" ? { notes: input.notes } : {}),
      ...(input.summary !== undefined
        ? {
            summary: {
              changed: input.summary.changed.trim(),
              why: input.summary.why.trim(),
              impact: input.summary.impact.trim(),
            },
          }
        : {}),
      // 旧稿不覆盖：supersedes 只是逻辑取代指针，归档文件仍在 revisions/round-N/。
      ...(round > 1 ? { supersedes: state.round } : {}),
      artifacts,
    },
  ];
  return { ...state, round, gaps, revisions, updatedAt: now() };
}

/**
 * 派工前置断言（P0-2）：出现 escalate_terminal 缺口或案卷非 open 时禁止 dispatch。
 * 供工作流执行器在「自动修订」入口调用——分诊给话术，这里给硬门。
 */
export function assertDispatchAllowed(state: DocketState): void {
  assertOpen(state);
  if (hasTerminalGap(state)) {
    throw new DocketError(`案卷 ${state.caseId} 存在 escalate_terminal 未决缺口，禁止自动派工（先升级人工处理）`);
  }
}

/**
 * 案卷不变量（机器可检，docketFromJSON 与测试共用）：
 * - 缺口 id 唯一；
 * - finalized ⇒ 无未决缺口（含非阻断）；
 * - round ≤ maxRounds，修订轮次按 1..N 连续。
 * 返回违规描述（空数组 = 无违规）；调用方决定 fail-closed 或仅告警。
 * 注：交付轮 summary 的强制点在 recordRevision（新写入）——不在反序列化里重判，
 * 以免旧快照（P0-3 之前录制、无 summary 字段）无法加载。
 */
export function validateDocketInvariants(state: DocketState): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const g of state.gaps) {
    if (seen.has(g.id)) problems.push(`重复的缺口 id: ${g.id}`);
    seen.add(g.id);
  }
  if (state.round > state.maxRounds) problems.push(`round(${state.round}) 超过 maxRounds(${state.maxRounds})`);
  state.revisions.forEach((revision, index) => {
    if (revision.round !== index + 1) problems.push(`修订轮次不连续：第 ${index + 1} 条记录 round=${revision.round}`);
  });
  if (state.phase === "finalized" && state.gaps.some(g => !g.resolved)) {
    problems.push("finalized 快照仍有未决缺口（违反定稿门控）");
  }
  return problems;
}

/**
 * 定稿门控：缺口未清零禁止定稿（fail-closed）。定稿保留 revisions/gaps 快照审计。
 */
export function finalizeDocket(state: DocketState, notes?: string): DocketState {
  assertOpen(state);
  const openGaps = state.gaps.filter(g => !g.resolved);
  if (openGaps.length > 0) {
    throw new DocketError(
      `finalize: 案卷 ${state.caseId} 仍有 ${openGaps.length} 个未决缺口（${openGaps
        .slice(0, 3)
        .map(g => g.id)
        .join(", ")}${openGaps.length > 3 ? " …" : ""}），缺口清零后方可定稿`,
    );
  }
  if (state.round === 0 && state.revisions.length === 0) {
    // 一轮修订都没有：直接"定稿"通常是绕过流程，fail-closed 提示走 confirm 计划收尾。
    throw new DocketError(`finalize: 案卷 ${state.caseId} 尚未记录任何修订轮次（round=0）`);
  }
  // 不变量（P0-3：交付轮缺 summary / 轮次不连续 / 非阻断未决缺口等）在定稿时刻一次性核对。
  const problems = validateDocketInvariants({ ...state, phase: "finalized" });
  if (problems.length > 0) {
    throw new DocketError(`finalize: 案卷 ${state.caseId} 不变量校验失败：${problems.join("；")}`);
  }
  return {
    ...state,
    phase: "finalized",
    finalizedAt: now(),
    ...(notes !== undefined && notes.trim() !== "" ? { notes: notes.trim() } : {}),
    updatedAt: now(),
  };
}

/** 放弃案卷：记录原因（审计），终态不可再变更。 */
export function abandonDocket(state: DocketState, reason: string): DocketState {
  assertOpen(state);
  if (reason.trim() === "") {
    throw new DocketError("abandonDocket: reason 不能为空");
  }
  return { ...state, phase: "abandoned", abandonReason: reason.trim(), updatedAt: now() };
}

/** 序列化（检查点持久化）。 */
export function docketToJSON(state: DocketState): string {
  return JSON.stringify(state, null, 2);
}

/** 反序列化（轻量守卫，对齐 flexible-plan fromJSON 风格：非法快照抛 DocketError）。 */
export function docketFromJSON(text: string): DocketState {
  const data = JSON.parse(text) as DocketState;
  if (typeof data.caseId !== "string" || data.caseId.trim() === "") {
    throw new DocketError("docketFromJSON: 非法案卷快照（caseId 缺失）");
  }
  if (!SAFE_ID_PATTERN.test(data.caseId)) {
    throw new DocketError(
      `docketFromJSON: caseId ${JSON.stringify(data.caseId)} 含非法字符（仅允许 [A-Za-z0-9._-] 且不以点开头）`,
    );
  }
  if (typeof data.caseType !== "string" || data.caseType.trim() === "") {
    throw new DocketError("docketFromJSON: 非法案卷快照（caseType 缺失）");
  }
  if (data.phase !== "open" && data.phase !== "finalized" && data.phase !== "abandoned") {
    throw new DocketError(`docketFromJSON: 未知案卷阶段 "${String(data.phase)}"`);
  }
  if (!Number.isInteger(data.round) || data.round < 0) {
    throw new DocketError(`docketFromJSON: round 非法（${String(data.round)}）`);
  }
  if (!Number.isInteger(data.maxRounds) || (data.maxRounds as number) < 1) {
    throw new DocketError(`docketFromJSON: maxRounds 非法（${String(data.maxRounds)}）`);
  }
  if (data.round > data.maxRounds) {
    throw new DocketError(`docketFromJSON: round(${data.round}) 超过 maxRounds(${data.maxRounds})`);
  }
  if (!Array.isArray(data.gaps)) throw new DocketError("docketFromJSON: 非法案卷快照（gaps 缺失）");
  const gaps: GapQuestion[] = data.gaps.map(raw => {
    if (typeof raw?.id !== "string" || raw.id.trim() === "") throw new DocketError("docketFromJSON: gap.id 非法");
    if (typeof raw.question !== "string" || raw.question.trim() === "") {
      throw new DocketError(`docketFromJSON: 缺口 ${raw.id} 缺少 question`);
    }
    if (raw.resolved !== undefined && typeof raw.resolved !== "boolean") {
      throw new DocketError(`docketFromJSON: 缺口 ${raw.id} 的 resolved 非法`);
    }
    const roundOpened =
      typeof (raw as { roundOpened?: unknown }).roundOpened === "number" &&
      Number.isInteger((raw as { roundOpened?: number }).roundOpened) &&
      ((raw as { roundOpened: number }).roundOpened as number) >= 0
        ? (raw as { roundOpened: number }).roundOpened
        : 0;
    const g = gapOrThrow(
      raw as GapInput & { resolved?: boolean },
      roundOpened,
      typeof (raw as { resolvedRound?: unknown }).resolvedRound === "number" &&
        Number.isInteger((raw as { resolvedRound: number }).resolvedRound)
        ? (raw as { resolvedRound: number }).resolvedRound
        : undefined,
    );
    return g;
  });
  assertUniqueGapIds(gaps);
  if (!Array.isArray(data.revisions)) throw new DocketError("docketFromJSON: 非法案卷快照（revisions 缺失）");
  for (const r of data.revisions) {
    if (!Number.isInteger(r?.round) || (r.round as number) < 1) {
      throw new DocketError(`docketFromJSON: 修订记录 round 非法（${String(r.round)}）`);
    }
    if (!Array.isArray(r.answered)) throw new DocketError(`docketFromJSON: 修订轮 ${r.round} 的 answered 非法`);
    if (!Array.isArray(r.artifacts)) throw new DocketError(`docketFromJSON: 修订轮 ${r.round} 的 artifacts 非法`);
  }
  const normalized: DocketState = { ...data, gaps };
  const problems = validateDocketInvariants(normalized);
  if (problems.length > 0) {
    throw new DocketError(`docketFromJSON: 非法案卷快照（${problems.join("；")}）`);
  }
  return normalized;
}

// ---------------------------------------------------------------------------
// 内部守卫
// ---------------------------------------------------------------------------

function assertOneOf<T extends string>(value: unknown, allowed: readonly T[], field: string): T | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !allowed.includes(value as T)) {
    throw new DocketError(`gap.${field} 非法（${String(value)}；可选 ${allowed.join(" / ")}）`);
  }
  return value as T;
}

function gapOrThrow(g: GapInput & { resolved?: boolean }, roundOpened: number, resolvedRound?: number): GapQuestion {
  if (g.id.trim() === "") throw new DocketError("gap.id 不能为空");
  if (g.question.trim() === "") throw new DocketError(`缺口 ${g.id} 的 question 不能为空`);
  const kind = assertOneOf(g.kind, GAP_KINDS, "kind") ?? "substantive";
  const disposition = assertOneOf(g.disposition, GAP_DISPOSITIONS, "disposition") ?? defaultGapDisposition(kind);
  const blocking = assertOneOf(g.blocking, GAP_BLOCKING_LEVELS, "blocking") ?? defaultGapBlocking(kind, disposition);
  return {
    id: g.id.trim(),
    question: g.question.trim(),
    ...(g.source !== undefined && g.source.trim() !== "" ? { source: g.source.trim() } : {}),
    resolved: g.resolved ?? false,
    kind,
    disposition,
    blocking,
    roundOpened,
    ...(resolvedRound !== undefined ? { resolvedRound } : {}),
  };
}

function assertUniqueGapIds(gaps: readonly GapQuestion[]): void {
  const seen = new Set<string>();
  for (const g of gaps) {
    if (seen.has(g.id)) throw new DocketError(`重复的缺口 id: ${g.id}`);
    seen.add(g.id);
  }
}

function assertOpen(state: DocketState): void {
  if (state.phase !== "open") {
    throw new DocketError(`案卷 ${state.caseId} 状态为 "${state.phase}"，仅 open 可变更`);
  }
}

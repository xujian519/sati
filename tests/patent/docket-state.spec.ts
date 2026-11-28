import assert from "node:assert/strict";
import test from "node:test";
import {
  abandonDocket,
  assertDispatchAllowed,
  createDocket,
  DEFAULT_MAX_ROUNDS,
  defaultGapBlocking,
  defaultGapDisposition,
  docketFromJSON,
  docketToJSON,
  DocketError,
  finalizeDocket,
  hasTerminalGap,
  recordRevision,
  setGapQuestions,
  triageDocket,
  validateDocketInvariants,
} from "../../src/patent/docket/index.js";

/**
 * 案卷轮次状态机（docket）纯函数测试（P0-1）。
 *
 * 覆盖：立案守卫、缺口合并/重开、分诊四分支（draft/revise/finalize_ready/
 * escalate_human）、修订轮次上限强制、定稿门控（未决缺口/零轮拒绝）、
 * 终态不可变、序列化往返守卫。
 */

const base = () => createDocket("case-1", "drafting");

test("createDocket：默认 maxRounds、round=0、phase=open", () => {
  const d = base();
  assert.equal(d.round, 0);
  assert.equal(d.maxRounds, DEFAULT_MAX_ROUNDS);
  assert.equal(d.phase, "open");
  assert.equal(d.gaps.length, 0);
});

test("createDocket：caseId 空白 / 非法字符 / maxRounds 非法均 fail-closed", () => {
  assert.throws(() => createDocket("", "drafting"), DocketError);
  assert.throws(() => createDocket("case", ""), DocketError);
  assert.throws(() => createDocket("../evil", "drafting"), /非法字符/);
  assert.throws(() => createDocket("c", "drafting", { maxRounds: 0 }), /maxRounds 必须为正整数/);
  assert.throws(() => createDocket("c", "drafting", { maxRounds: 1.5 }), /maxRounds/);
});

test("createDocket：初始 gaps 强制 resolved=false", () => {
  const d = createDocket("c", "drafting", {
    gaps: [{ id: "g1", question: "缺少实验数据", source: "交底" }],
  });
  assert.equal(d.gaps[0]!.resolved, false);
  assert.equal(d.gaps[0]!.source, "交底");
});

test("setGapQuestions：新 id 追加，同 id 重开并清 resolvedRound", () => {
  let d = base();
  d = setGapQuestions(d, [
    { id: "g1", question: "问题一" },
    { id: "g2", question: "问题二" },
  ]);
  assert.equal(d.gaps.length, 2);
  // g1 回答一轮后重开：resolved 应回到 false。
  d = recordRevision(d, { answered: ["g1"] });
  assert.equal(d.gaps.find(g => g.id === "g1")!.resolved, true);
  d = setGapQuestions(d, [{ id: "g1", question: "问题一（复现）" }]);
  const g1 = d.gaps.find(g => g.id === "g1")!;
  assert.equal(g1.resolved, false);
  assert.equal(g1.resolvedRound, undefined);
  assert.equal(g1.question, "问题一（复现）");
  // 未提到的 g2 保持未决。
  assert.equal(d.gaps.find(g => g.id === "g2")!.resolved, false);
});

test("setGapQuestions：重复 id 抛错", () => {
  assert.throws(
    () =>
      setGapQuestions(base(), [
        { id: "g", question: "a" },
        { id: "g", question: "b" },
      ]),
    /重复的缺口 id/,
  );
});

test("triageDocket：draft（无缺口且 round=0）", () => {
  const { next } = triageDocket(base());
  assert.equal(next.kind, "draft");
});

test("triageDocket：revise 派工带未决清单与轮次", () => {
  let d = base();
  d = setGapQuestions(d, [{ id: "g1", question: "问题一" }]);
  const { next } = triageDocket(d);
  assert.equal(next.kind, "revise");
  if (next.kind === "revise") {
    assert.equal(next.round, 1);
    assert.equal(next.openGaps.length, 1);
  }
});

test("triageDocket：finalize_ready（缺口全部解决）", () => {
  let d = createDocket("c", "drafting", { gaps: [{ id: "g1", question: "a" }] });
  d = recordRevision(d, { answered: ["g1"] });
  assert.equal(triageDocket(d).next.kind, "finalize_ready");
});

test("triageDocket：escalate_human（达上限仍有缺口）不静默继续", () => {
  let d = createDocket("c", "drafting", { maxRounds: 2, gaps: [{ id: "g1", question: "a" }] });
  d = recordRevision(d, { answered: ["g1"] }); // round 1，g1 解决
  d = setGapQuestions(d, [{ id: "g1", question: "a" }]); // 重开
  d = recordRevision(d, { answered: ["g1"] }); // round 2，达上限
  d = setGapQuestions(d, [{ id: "g2", question: "新缺口" }]);
  const { next } = triageDocket(d);
  assert.equal(next.kind, "escalate_human");
});

test("recordRevision：按原文匹配 answered，round 递增并记修订", () => {
  let d = createDocket("c", "drafting", { gaps: [{ id: "g1", question: "缺少保温实验数据" }] });
  d = recordRevision(d, { answered: ["缺少保温实验数据"], notes: "补充了三组数据" });
  assert.equal(d.round, 1);
  assert.equal(d.gaps[0]!.resolved, true);
  assert.equal(d.gaps[0]!.resolvedRound, 1);
  assert.equal(d.revisions.length, 1);
  assert.equal(d.revisions[0]!.notes, "补充了三组数据");
});

test("recordRevision：达 maxRounds 上限抛错", () => {
  let d = createDocket("c", "drafting", { maxRounds: 1, gaps: [{ id: "g1", question: "a" }] });
  d = recordRevision(d, { answered: ["g1"] });
  d = setGapQuestions(d, [{ id: "g2", question: "b" }]);
  assert.throws(() => recordRevision(d, { answered: ["g2"] }), /修订轮次已达上限/);
});

test("recordRevision：answered 空 / 全空白 / 不匹配均抛错", () => {
  const d = createDocket("c", "drafting", { gaps: [{ id: "g1", question: "a" }] });
  assert.throws(() => recordRevision(d, { answered: [] }), /answered 不能为空/);
  assert.throws(() => recordRevision(d, { answered: ["   "] }), /全部为空白/);
  assert.throws(() => recordRevision(d, { answered: ["不存在的缺口"] }), /均不匹配/);
});

test("finalizeDocket：未决缺口 / 零轮次均拒绝", () => {
  let d = createDocket("c", "drafting", { gaps: [{ id: "g1", question: "a" }] });
  assert.throws(() => finalizeDocket(d), /仍有 1 个未决缺口/);
  // 缺口解决但没记修订（round=0）：setGapQuestions 后立即 record 才有 round。
  const fresh = createDocket("c2", "drafting");
  assert.throws(() => finalizeDocket(fresh), /尚未记录任何修订轮次/);
  d = recordRevision(d, { answered: ["g1"] });
  const done = finalizeDocket(d, "定稿");
  assert.equal(done.phase, "finalized");
  assert.equal(done.notes, "定稿");
  assert.ok(done.finalizedAt);
});

test("abandonDocket：缺 reason 抛错，终态不可再变更", () => {
  const d = base();
  assert.throws(() => abandonDocket(d, ""), /reason 不能为空/);
  const gone = abandonDocket(d, "客户撤回");
  assert.equal(gone.phase, "abandoned");
  assert.equal(gone.abandonReason, "客户撤回");
  assert.throws(() => setGapQuestions(gone, [{ id: "g", question: "x" }]), /仅 open 可变更/);
});

test("docketToJSON / docketFromJSON 往返保留状态", () => {
  let d = createDocket("c", "drafting", { gaps: [{ id: "g1", question: "a" }] });
  d = recordRevision(d, { answered: ["g1"] });
  const round = docketFromJSON(docketToJSON(d));
  assert.deepEqual(round, d);
});

test("docketFromJSON：非法快照守卫", () => {
  assert.throws(
    () =>
      docketFromJSON(
        JSON.stringify({ caseId: "", caseType: "x", phase: "open", round: 0, maxRounds: 3, gaps: [], revisions: [] }),
      ),
    /caseId/,
  );
  assert.throws(
    () =>
      docketFromJSON(
        JSON.stringify({ caseId: "c", caseType: "x", phase: "weird", round: 0, maxRounds: 3, gaps: [], revisions: [] }),
      ),
    /未知案卷阶段/,
  );
  assert.throws(
    () =>
      docketFromJSON(
        JSON.stringify({ caseId: "c", caseType: "x", phase: "open", round: 5, maxRounds: 3, gaps: [], revisions: [] }),
      ),
    /超过 maxRounds/,
  );
  // finalized 但有未决缺口 → 违反门控。
  assert.throws(
    () =>
      docketFromJSON(
        JSON.stringify({
          caseId: "c",
          caseType: "x",
          phase: "finalized",
          round: 1,
          maxRounds: 3,
          gaps: [{ id: "g1", question: "a", resolved: false }],
          revisions: [{ round: 1, at: "t", answered: [], artifacts: [] }],
        }),
      ),
    /违反定稿门控/,
  );
});

// ---------------------------------------------------------------------------
// P0-2 缺口分类学与三层语义
// ---------------------------------------------------------------------------

test("P0-2 分类学：kind → 默认 disposition / blocking", () => {
  assert.equal(defaultGapDisposition("machine_format"), "application_fix");
  assert.equal(defaultGapDisposition("scope_strategy"), "ask_human");
  assert.equal(defaultGapDisposition("noise"), "ignore");
  assert.equal(defaultGapDisposition("substantive"), "ask_human");

  assert.equal(defaultGapBlocking("machine_format", "application_fix"), "blocking");
  // 关键取舍：范围策略交人但不阻断自动流程。
  assert.equal(defaultGapBlocking("scope_strategy", "ask_human"), "non_blocking");
  assert.equal(defaultGapBlocking("noise", "ignore"), "non_blocking");
  assert.equal(defaultGapBlocking("substantive", "ask_human"), "blocking");
});

test("P0-2 create/set_gaps：缺省 kind=substantive，显式分类可覆盖", () => {
  const d = createDocket("c", "drafting", {
    gaps: [
      { id: "g1", question: "缺附图标记" },
      { id: "g2", question: "是否扩大范围", kind: "scope_strategy" },
      { id: "g3", question: "排版噪声", kind: "noise", blocking: "blocking" },
    ],
  });
  const g1 = d.gaps.find(g => g.id === "g1")!;
  assert.equal(g1.kind, "substantive");
  assert.equal(g1.disposition, "ask_human");
  assert.equal(g1.blocking, "blocking");
  assert.equal(g1.roundOpened, 0);
  const g2 = d.gaps.find(g => g.id === "g2")!;
  assert.equal(g2.disposition, "ask_human");
  assert.equal(g2.blocking, "non_blocking");
  // 显式 blocking 覆盖推导值。
  assert.equal(d.gaps.find(g => g.id === "g3")!.blocking, "blocking");
});

test("P0-2 triage：只剩非阻断未决缺口 → finalize_ready 并交出清单", () => {
  let d = createDocket("c", "drafting", {
    gaps: [{ id: "g1", question: "是否扩大范围", kind: "scope_strategy" }],
  });
  d = setGapQuestions(d, [{ id: "g1", question: "是否扩大范围", kind: "scope_strategy" }]);
  // 非阻断缺口不驱动修订：直接 finalize_ready，但未决项随结果交出（不静默丢弃）。
  const { next } = triageDocket(d);
  assert.equal(next.kind, "finalize_ready");
  if (next.kind === "finalize_ready") {
    assert.equal(next.nonBlockingOpen.length, 1);
    assert.equal(next.nonBlockingOpen[0]!.id, "g1");
  }
});

test("P0-2 triage：escalate_terminal 优先于轮次判断", () => {
  const d = createDocket("c", "drafting", {
    maxRounds: 5,
    gaps: [{ id: "g1", question: "权属存在争议", kind: "substantive", blocking: "escalate_terminal" }],
  });
  assert.equal(hasTerminalGap(d), true);
  const { next } = triageDocket(d);
  assert.equal(next.kind, "escalate_human");
  if (next.kind === "escalate_human") assert.equal(next.reason, "terminal");
});

test("P0-2 assertDispatchAllowed：terminal 缺口 / 非 open 状态禁止派工", () => {
  const terminal = createDocket("c", "drafting", {
    gaps: [{ id: "g1", question: "权属争议", blocking: "escalate_terminal" }],
  });
  assert.throws(() => assertDispatchAllowed(terminal), /escalate_terminal/);
  const closed = createDocket("c2", "drafting", {
    gaps: [{ id: "g1", question: "缺附图" }],
  });
  assert.doesNotThrow(() => assertDispatchAllowed(closed));
  assert.throws(() => assertDispatchAllowed(abandonDocket(closed, "客户撤回")), /仅 open 可变更/);
});

test("P0-2 set_gaps：重开缺口刷新 roundOpened 并重算分类", () => {
  let d = createDocket("c", "drafting", { gaps: [{ id: "g1", question: "a", kind: "machine_format" }] });
  d = recordRevision(d, { answered: ["g1"] });
  d = setGapQuestions(d, [{ id: "g1", question: "a 复现", kind: "scope_strategy" }]);
  const g1 = d.gaps.find(g => g.id === "g1")!;
  assert.equal(g1.resolved, false);
  assert.equal(g1.roundOpened, 1);
  assert.equal(g1.kind, "scope_strategy");
  assert.equal(g1.blocking, "non_blocking");
});

// ---------------------------------------------------------------------------
// P0-3 supersedes + 强制轮次摘要
// ---------------------------------------------------------------------------

test("P0-3 交付轮缺 summary 被拒绝；完整 summary 接受并记录 supersedes", () => {
  let d = createDocket("c", "drafting", {
    gaps: [
      { id: "g1", question: "a" },
      { id: "g2", question: "b" },
    ],
  });
  assert.throws(() => recordRevision(d, { answered: ["g1"], artifacts: ["claims.md"] }), /必须提供完整 summary/);
  assert.throws(
    () =>
      recordRevision(d, {
        answered: ["g1"],
        artifacts: ["claims.md"],
        summary: { changed: "改", why: "  ", impact: "影响" },
      }),
    /完整 summary/,
  );
  d = recordRevision(d, {
    answered: ["g1"],
    artifacts: ["claims.md"],
    summary: { changed: "独权限定 A", why: "对比文件 D1", impact: "范围收窄" },
  });
  assert.equal(d.revisions[0]!.supersedes, undefined);
  d = recordRevision(d, {
    answered: ["g2"],
    artifacts: ["claims.md"],
    summary: { changed: "补从权", why: "审查意见", impact: "范围不变" },
  });
  assert.equal(d.revisions[1]!.supersedes, 1);
  // 非交付轮（无产物）不强制 summary。
  const e = createDocket("e", "drafting", { gaps: [{ id: "g", question: "x" }] });
  assert.doesNotThrow(() => recordRevision(e, { answered: ["g"] }));
});

test("P0-3 validateDocketInvariants：轮次不连续/超上限/finalized 未决均报出", () => {
  const base = createDocket("c", "drafting", { gaps: [{ id: "g1", question: "a" }] });
  const done = recordRevision(base, { answered: ["g1"] });
  assert.deepEqual(validateDocketInvariants(done), []);
  const broken = {
    ...done,
    revisions: [{ ...done.revisions[0]!, round: 2 }],
    phase: "finalized" as const,
    gaps: [{ ...done.gaps[0]!, resolved: false }],
  };
  const problems = validateDocketInvariants(broken);
  assert.ok(
    problems.some(p => p.includes("不连续")),
    problems.join("；"),
  );
  assert.ok(
    problems.some(p => p.includes("违反定稿门控")),
    problems.join("；"),
  );
});

test("P0-2/P0-3 快照往返：分类字段与 summary 保留；旧快照缺分类字段按缺省归一", () => {
  let d = createDocket("c", "drafting", { gaps: [{ id: "g1", question: "a", kind: "noise" }] });
  d = recordRevision(d, {
    answered: ["g1"],
    artifacts: ["x.md"],
    summary: { changed: "改", why: "因", impact: "响" },
  });
  const round = docketFromJSON(docketToJSON(d));
  assert.deepEqual(round, d);

  const legacy = docketFromJSON(
    JSON.stringify({
      caseId: "legacy",
      caseType: "drafting",
      phase: "open",
      round: 0,
      maxRounds: 3,
      gaps: [{ id: "g1", question: "旧快照缺口", resolved: false }],
      revisions: [],
      createdAt: "t",
      updatedAt: "t",
    }),
  );
  const g1 = legacy.gaps[0]!;
  assert.equal(g1.kind, "substantive");
  assert.equal(g1.disposition, "ask_human");
  assert.equal(g1.blocking, "blocking");
  assert.equal(g1.roundOpened, 0);
  assert.throws(
    () =>
      docketFromJSON(
        JSON.stringify({
          caseId: "bad",
          caseType: "drafting",
          phase: "open",
          round: 0,
          maxRounds: 3,
          gaps: [{ id: "g1", question: "x", kind: "unknown" }],
          revisions: [],
        }),
      ),
    /kind 非法/,
  );
});

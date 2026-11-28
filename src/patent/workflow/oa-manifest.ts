/**
 * src/patent/workflow — 审查意见答复 manifest（P0-4 对抗式管线）。
 *
 * 从 manifests.ts 拆出（文件体积门禁）：纯数据常量，零执行依赖。
 */

import { disputeFramingStage } from "./shared-stages.js";
import type { WorkflowManifest } from "./types.js";

/**
 * 内置：审查意见答复 manifest（OA 答复场景，P0-4 升级为对抗式管线）。
 *
 * dispute_framing → parse → claim-chart → classify_grounds → **adversary_model**
 * （先站在审查员立场构造最强反驳）→ **response_plan**（逐条理由定策略）→
 * **tighten**（拟定收紧方案）→ amendment_diff（修改基础机检）→ **adversary_review**
 * （用对手模型攻击自己的草稿）→ **response_check**（逐条理由闭环核对）→
 * **amendment_basis**（修改是否有原文连续支撑）→ **legal_gaps**（法条/程序缺口清单）→
 * draft（意见陈述草稿）→ approval。
 *
 * 竞品（DSH patent-workflow）把 OA 答复拆成十余个带对抗环节的阶段，理由是代理实务
 * 的最大失败模式不是「写得不好」，而是「没预判审查员下一轮会怎么打」。上述对抗三阶段
 * 无 atom（输出为文本契约，由主代理按阶段描述产出），机检部分复用 amendment-diff。
 */
export const patentOaResponseManifest: WorkflowManifest = {
  id: "patent_oa_response_v1",
  name: "审查意见答复",
  caseType: "oa_response",
  stages: [
    disputeFramingStage(),
    {
      id: "parse",
      strategy: "chain",
      description:
        "解析审查意见与权利要求（消费 dispute_framing 过滤；审查意见通知书的程序理由保留全量解析，" +
        "不得因争点范围漏掉程序缺陷）",
    },
    {
      id: "claim-chart",
      strategy: "chain",
      description: "权利要求要素级映射到审查员引用对比文件（mode=oa-response）",
      atom: "claim-chart",
      params: { chart_mode: "oa-response" },
    },
    {
      id: "classify_grounds",
      strategy: "chain",
      description: "按法条与常用表述识别审查意见理由（新颖性/创造性/清楚/公开/超范围/单一性）",
      atom: "oa-grounds",
    },
    {
      id: "adversary_model",
      strategy: "chain",
      description:
        "对抗建模：站在审查员立场，对每条理由构造最强的下一轮反驳（若这是审查员，最可能追加哪条法条/" +
        "哪个对比文件组合/哪处公开不充分），输出「攻击点 → 依据 → 我方脆弱处」清单（收口模式）",
    },
    {
      id: "response_plan",
      strategy: "chain",
      description:
        "答复方案：逐条理由决定 争辩/修改/争辩+修改/接受，写明取舍与对保护范围的影响（收口模式；" +
        "方案须覆盖 classify_grounds 的每一条理由，不得遗漏程序性缺陷）",
    },
    {
      id: "tighten",
      strategy: "chain",
      description:
        "收紧方案：按 response_plan 拟定权项修改限定（落到具体权项与文字），标注每条限定的修改依据段落" +
        "（收口模式；不在此阶段断言修改有原文支撑，交给 amendment_diff 机检）",
    },
    {
      id: "amendment_diff",
      strategy: "chain",
      description:
        "逐条核对拟修改限定能否在原申请文本中连续命中（输入须含 original_application 与 proposed_limitations 两段；缺段记未核对）",
      atom: "amendment-diff",
    },
    {
      id: "adversary_review",
      strategy: "chain",
      description:
        "对抗复核：用 adversary_model 的攻击点逐条攻击 tighten 的修改与 response_plan 的论证，" +
        "标出「会被驳回/会被质疑超范围/论证不成立」的条目并给出修正建议（收口模式）",
    },
    {
      id: "response_check",
      strategy: "chain",
      description:
        "答复闭环核对：逐条核对 classify_grounds 的每条理由是否都有明确处置（争辩/修改/接受），" +
        "遗漏项必须显式标出，不得以「已答复」概称（收口模式）",
    },
    {
      id: "amendment_basis",
      strategy: "chain",
      description:
        "修改基础结论：汇总 amendment_diff 的命中/未命中，判定每条修改是否满足「原说明书和权利要求书记载的范围」" +
        "（专利法 A33）；未命中项必须标为不可用而非建议改用（收口模式）",
    },
    {
      id: "legal_gaps",
      strategy: "chain",
      description:
        "法律/程序缺口清单：列出仍需补充的法条依据、证据或程序动作（如手续文件、期限），" +
        "供 patent_docket 的 set_gaps 登记（收口模式）",
    },
    {
      id: "draft",
      strategy: "chain",
      description: "汇编意见陈述草稿（消费对照表、缺口、理由分型、修改差分与对抗复核结论，不重新检索）",
      atom: "draft-oa",
    },
    { id: "approval", strategy: "chain", description: "人工确认答复书" },
  ],
  validation: { requireAllSteps: true, maxRetries: 2 },
};

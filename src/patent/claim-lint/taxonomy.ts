/**
 * 权利要求错误分类学（P1-2）。
 *
 * 背景：PatentEval 把权利要求缺陷拆成约 18 个子类（缺必要特征/清楚性/引用基础/
 * 功能性限定/超范围……）。纯 LLM 评测只能给「像不像」，无法在 CI 回归。本模块把
 * 其中**可机械判定**的子类落成确定性信号（零 LLM、零 I/O），其余显式标为
 * `manual`（降级不静默：谁因此漏了什么，见 `note`）。
 *
 * 与 `lintClaims` 的关系：`lintClaims` 是交付门禁（error 阻断），本模块是**评测/
 * 归因层**（更细的子类标签 + 证据片段），不改变既有通过/阻断契约。
 */

import type { ClaimLintRuleId, ParsedClaim } from "./types.js";
import { parseClaim } from "./index.js";

/** 子类判定方式：可机械检 / 需人工或 LLM。 */
export type ClaimErrorSignalKind = "detectable" | "manual";

export type ClaimErrorCode =
  | "missing_essential_feature"
  | "unclear_term"
  | "lacks_antecedent_basis"
  | "multiple_dependent_on_multiple"
  | "numbering_gap"
  | "functional_limitation_no_structure"
  | "inconsistent_subject_matter"
  | "unsupported_broadening"
  | "self_dependency"
  | "forward_dependency"
  | "dependency_cycle"
  | "omnibus_expression"
  | "relative_term"
  | "result_to_be_attained"
  | "missing_characterizing_part"
  | "no_technical_feature"
  | "figure_label_in_claim"
  | "trademark_mark";

export type ClaimErrorTaxonomyEntry = {
  code: ClaimErrorCode;
  /** 中文标签（报告面）。 */
  label: string;
  /** 可机械判定的信号说明；manual 时说明为什么不能机械判定。 */
  signal: string;
  kind: ClaimErrorSignalKind;
  /** 与 claim-lint 既有规则的对齐（可空）。 */
  rule?: ClaimLintRuleId;
  /** manual 项的漏检说明（AGENTS 规则 11）。 */
  note?: string;
};

/** 18 个子类的单一权威表（改分类先改这里）。 */
export const CLAIM_ERROR_TAXONOMY: readonly ClaimErrorTaxonomyEntry[] = [
  {
    code: "missing_essential_feature",
    label: "独权缺少必要技术特征",
    signal: "独权未覆盖解决技术问题所需的全部必要特征",
    kind: "manual",
    note: "「必要」依赖技术问题与方案的整体判断，机械规则只能看字面；本项漏检交由 claim-breadth/LLM 复核。",
  },
  {
    code: "unclear_term",
    label: "术语不清楚",
    signal: "命中不确定用语（约/等/适当/可以……）",
    kind: "detectable",
    rule: "uncertain-term",
  },
  {
    code: "lacks_antecedent_basis",
    label: "缺少引用基础",
    signal: "「所述 X」的 X 未在前文出现",
    kind: "detectable",
    rule: "reference-basis",
  },
  {
    code: "multiple_dependent_on_multiple",
    label: "多项从权引用多项从权",
    signal: "从权引用了一个多项引用型从权，且未用择一表述",
    kind: "detectable",
    rule: "multiple-dependent-basis",
  },
  {
    code: "numbering_gap",
    label: "权项编号不连续",
    signal: "权项编号非 1..N 连续",
    kind: "detectable",
    rule: "numbering-continuity",
  },
  {
    code: "functional_limitation_no_structure",
    label: "纯功能性限定",
    signal: "权项只有「用于……」而无结构/步骤支撑",
    kind: "detectable",
    rule: "functional-limitation",
  },
  {
    code: "inconsistent_subject_matter",
    label: "主题名称不一致",
    signal: "从权主题与所引用独权主题不兼容",
    kind: "detectable",
    rule: "antecedent-consistency",
  },
  {
    code: "unsupported_broadening",
    label: "概括超出说明书支持",
    signal: "权项上位概括缺少实施例支撑",
    kind: "manual",
    note: "需要说明书全文比对，机械层只能查「权项特征是否在实施例出现」；本项漏检交由 claim_coverage 覆盖矩阵。",
  },
  {
    code: "self_dependency",
    label: "从权引用自身",
    signal: "从权引用编号包含自身",
    kind: "detectable",
  },
  {
    code: "forward_dependency",
    label: "从权引用在后权项",
    signal: "从权引用编号大于自身编号",
    kind: "detectable",
  },
  {
    code: "dependency_cycle",
    label: "引用关系成环",
    signal: "沿引用关系追踪回到起点",
    kind: "detectable",
  },
  {
    code: "omnibus_expression",
    label: "使用「等/类似物」概括",
    signal: "权项出现「等」「或类似物」等开放式概括",
    kind: "detectable",
  },
  {
    code: "relative_term",
    label: "相对性用语",
    signal: "权项出现「较大/较高/高温/大约」等相对词",
    kind: "detectable",
  },
  {
    code: "result_to_be_attained",
    label: "以效果限定方案",
    signal: "权项出现「以实现……为目的」「使得……」等结果性表述",
    kind: "detectable",
  },
  {
    code: "missing_characterizing_part",
    label: "独权缺「其特征在于」",
    signal: "独权文本没有「其特征在于」过渡",
    kind: "detectable",
  },
  {
    code: "no_technical_feature",
    label: "缺少技术特征",
    signal: "权项没有 包括/包含/步骤/装置/方法/系统 等技术载体",
    kind: "detectable",
  },
  {
    code: "figure_label_in_claim",
    label: "权项夹带附图标记",
    signal: "权项出现「(数字)」形式的附图标记",
    kind: "detectable",
  },
  {
    code: "trademark_mark",
    label: "权项含商标/商品名",
    signal: "权项出现 ® / ™ / 「商标」",
    kind: "detectable",
  },
] as const;

export type ClaimErrorSignal = {
  code: ClaimErrorCode;
  label: string;
  /** 1 基权项号。 */
  claimNo: number;
  severity: "error" | "warning";
  /** 证据片段（可定位）。 */
  evidence: string;
};

const OMNIBUS = /等(?!同|于|价|级|式|效|距|待)|或类似物|等等/;
const RELATIVE = /较大|较小|较高|较低|较厚|较薄|高温|低温|大约|左右|适当|足够/;
const RESULT_ATTAINED = /以实现.{0,12}(为目的|目的)|使得.{0,20}(提高|改善|降低|增强)/;
const TECHNICAL_CARRIER = /包括|包含|步骤|装置|方法|系统|设备|介质|模块|单元|机构|组件/;
const FIGURE_LABEL = /[（(]\s*\d+\s*[)）]/;
const TRADEMARK = /[®™]|商标/;

function evidenceOf(text: string, pattern: RegExp): string {
  const match = pattern.exec(text);
  return match?.[0] ?? "";
}

/** 沿引用关系检测环（返回参与环的权项号）。 */
function findDependencyCycles(claims: readonly ParsedClaim[]): Set<number> {
  const byNo = new Map(claims.map(claim => [claim.claimNo, claim]));
  const inCycle = new Set<number>();
  for (const claim of claims) {
    const seen = new Set<number>();
    let current: ParsedClaim | undefined = claim;
    while (current !== undefined) {
      if (seen.has(current.claimNo)) {
        inCycle.add(current.claimNo);
        break;
      }
      seen.add(current.claimNo);
      const next: number | undefined = current.dependsOn[0];
      current = next === undefined ? undefined : byNo.get(next);
    }
  }
  return inCycle;
}

/**
 * 检测可机械判定的子类信号（数组顺序即权项顺序；同一权项多信号按 code 排序）。
 * 入参为原始权项文本数组（与 lintClaims 同口）。
 */
export function detectClaimErrorSignals(rawClaims: readonly string[]): ClaimErrorSignal[] {
  const claims = rawClaims.map((raw, index) => parseClaim(raw, index + 1));
  const cycles = findDependencyCycles(claims);
  const signals: ClaimErrorSignal[] = [];
  for (const claim of claims) {
    const push = (code: ClaimErrorCode, severity: ClaimErrorSignal["severity"], evidence: string): void => {
      const entry = CLAIM_ERROR_TAXONOMY.find(item => item.code === code);
      if (entry === undefined) return;
      signals.push({ code, label: entry.label, claimNo: claim.claimNo, severity, evidence });
    };

    if (claim.dependsOn.includes(claim.claimNo)) push("self_dependency", "error", `权利要求${claim.claimNo}引用自身`);
    if (claim.dependsOn.some(target => target > claim.claimNo)) {
      push("forward_dependency", "error", `引用 ${Math.max(...claim.dependsOn)}（在后权项）`);
    }
    if (cycles.has(claim.claimNo)) push("dependency_cycle", "error", "引用关系成环");
    if (OMNIBUS.test(claim.text)) push("omnibus_expression", "warning", evidenceOf(claim.text, OMNIBUS));
    if (RELATIVE.test(claim.text)) push("relative_term", "warning", evidenceOf(claim.text, RELATIVE));
    if (RESULT_ATTAINED.test(claim.text))
      push("result_to_be_attained", "warning", evidenceOf(claim.text, RESULT_ATTAINED));
    if (claim.independent && !claim.text.includes("其特征在于")) {
      push("missing_characterizing_part", "warning", "独权缺少「其特征在于」");
    }
    if (!TECHNICAL_CARRIER.test(claim.text)) push("no_technical_feature", "error", "未见技术载体");
    if (FIGURE_LABEL.test(claim.text)) push("figure_label_in_claim", "warning", evidenceOf(claim.text, FIGURE_LABEL));
    if (TRADEMARK.test(claim.text)) push("trademark_mark", "warning", evidenceOf(claim.text, TRADEMARK));
  }
  return signals.sort((a, b) => a.claimNo - b.claimNo || a.code.localeCompare(b.code));
}

/** 机械可判定的子类数（供文档/评测断言）。 */
export const DETECTABLE_CLAIM_ERROR_CODES = CLAIM_ERROR_TAXONOMY.filter(entry => entry.kind === "detectable").map(
  entry => entry.code,
);

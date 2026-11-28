/**
 * src/patent/workflow — 多场景共用的阶段片段。
 *
 * 从 manifests.ts 拆出（P0-4 令该文件越过 file-size 上限）：纯数据，零执行依赖。
 */

import { DISPUTE_FRAMING_OUTPUT_CONTRACT } from "./disputeFraming.js";
import type { WorkflowStage } from "./types.js";

/**
 * 三场景共用的争点粗定位阶段（无 atom：输出是文本契约，由 disputeFraming.ts 解析）。
 * 只给 OA 答复 / 无效 / 侵权——这些场景的「争议边界」决定 parse 的提取面；
 * 新颖性/创造性/撰写不是围绕对方主张展开的，不插。
 */
export function disputeFramingStage(): WorkflowStage {
  return {
    id: "dispute_framing",
    strategy: "chain",
    description:
      "粗定争议范围：先列争议法条/理由与涉及权项，供 parse 过滤（先定争点再解析，避免无关事实展开）。" +
      DISPUTE_FRAMING_OUTPUT_CONTRACT,
  };
}

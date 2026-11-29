/**
 * 离线快照 → 法规索引（供**无私库环境**做结构级引用核验使用）。
 *
 * 背景：`check:patent-authority` 的索引原先只能由 knowledge.db 现算；CI 无私库 ⇒
 * 一条引用都不检查，直接 `unverified`（退出码 2）。随包快照
 * （`assets/legal-snapshot`，7 900+ 部 / 33 万+ 条真实转录条文）可以先顶上，
 * 让「条号是否存在 / 是否超界 / 法名是否收录」在 CI 上真的被检查。
 *
 * **能力边界（不要误读）**：快照条目的 `source` 记为 `offline-snapshot`，
 * 而 `verifyCitation` 只把 `source === "raw"`（管道全文）视为条文可核验；
 * 因此快照索引下每条引用仍会得到「条号成立，但条文未经核验」的 warn，
 * 整体状态**仍是 `unverified`**。这是有意的：转录音频/OCR 的条文不能冒充全文，
 * 更不能据此声称「命题匹配通过」。
 *
 * 失败语义：快照缺失或损坏一律返回 `undefined`（调用方据此保持 `unverified`），
 * **绝不**返回空索引——空索引会让「没有发现问题」与「没核验」混为一谈。
 */

import { buildLawIndexFromSnapshot, type LawIndex } from "../law-index.js";
import { readLegalSnapshot } from "./engine.js";
import { resolveLegalSnapshotDir } from "./locate.js";
import type { LegalSnapshotManifest } from "./types.js";

/** 快照索引 + 其来源清单（报告里要写清「核验用的是哪一版快照」）。 */
export type SnapshotLawIndex = { index: LawIndex; manifest: LegalSnapshotManifest };

/**
 * 从离线快照构建法规索引。
 *
 * @returns 快照目录不可定位、清单/数据文件缺失或损坏时为 `undefined`。
 */
export function loadSnapshotLawIndex(env: NodeJS.ProcessEnv = process.env): SnapshotLawIndex | undefined {
  const dir = resolveLegalSnapshotDir(env);
  if (dir === undefined) return undefined;
  try {
    const { manifest, laws } = readLegalSnapshot(dir);
    return { index: buildLawIndexFromSnapshot(laws), manifest };
  } catch {
    // 快照损坏（schema 不符 / 解压失败 / 非法 JSON）→ 不可用；由调用方降级为 unverified，
    // 不在此吞掉后返回空索引。
    return undefined;
  }
}

# Agent Note: 专利权威门禁在无私库环境下的结构级核验（离线快照索引）

Status: implemented

## Problem

`pnpm check:patent-authority`（P0-1 门禁）需要一份 `LawIndex` 才能核验
`rules/patent/*.yaml` 里 `legalBasis` 的法条引用，而这份索引原先只能从
`knowledge.db` 现算（`loadLawIndex`）。CI 没有私库 ⇒ `index === undefined` ⇒
`anyUnverified = true` ⇒ 退出码 2（`unverified`，CI 只打 warning）。

后果不是「绿了」，而是**一条引用都没被检查**：条号写错（如《专利法》第 999 条）、
法名写错（未收录法），CI 同样只给一个笼统的 warning，与「确实没问题」在输出上无法区分。
这正是 AGENTS 规则 11 想消除的那类「未量测」。

## Decision

**给 `law-index.ts` 增加「从随包离线快照构建索引」的入口，门禁在无私库时回退使用。**

1. `src/knowledge/legal/law-index.ts` 新增 `buildLawIndexFromSnapshot(laws)`：纯函数，
   把快照 `{n,d,a}` 映射为与知识库路径**同形状**的 `LawIndex`（条号连续上界、
   `isLawLikeName` 过滤、同名多条目按 `maxContig` 选源并留档 candidates）。
   条形差异只有两处且由数据决定：`documentId = snapshot:<文档名>`、
   `source = "offline-snapshot"`。
2. `offline-snapshot` 增加 `readLegalSnapshot(dir)` 与 `loadSnapshotLawIndex(env)`：
   后者定位目录、解压解析、构建索引；快照缺失/损坏返回 `undefined`（**不返回空索引**）。
3. `scripts/check-patent-authority.ts`：`loadLawIndex()` 为 `undefined` 时回退快照，
   报告与 `--json` 都写明 `indexSource`（`knowledge-db` / `offline-snapshot` / `unavailable`）。

### 明确的能力边界（不要误读为「CI 变 verified」）

`verifyCitation` 只把 `source === "raw"`（管道全文）视为条文可核验；快照条目
`source = "offline-snapshot"`，因此每条引用仍得到「条号成立，但条文未经核验」的 warn，
整体状态**仍是 `unverified`**（另有版本沿革元数据缓存缺失这一独立原因）。

所以本改动的收益是**兜底从「零检查」提升到「结构级检查」**：
- 条号超界 / 法名未收录 → 变成可定位的 error/warn，CI 上真的会报；
- 命题是否 mismatch、时效是否已废止 → 仍判未核验，维持保守。
把快照 `source` 写成 `"raw"` 可以让灯变绿，但那是**把未核验说成通过**，故不做。

## Alternatives considered

1. **在 CI 里生成 knowledge.db（跑管道/下载数据）**：需要外部数据与较长耗时，
   CI 无凭据、也不应依赖上游抓取；且 `docs/notes/implemented/2026-10-29-law-offline-snapshot.md`
   已裁决「不在构建/CI 期向上游抓取」。
2. **把快照条目标成 `source: "raw"` 让门禁转绿**：掩盖「条文未经核验」的事实，
   等价于改断言让灯变绿（AGENTS 规则 11 明令禁止）。
3. **新增第四态 `partially-verified`**：语义更精确，但要同时改 CI 退出码处理、
   门禁脚本、`authority-audit` 的状态类型与既有调用方；当前收益（结构级检查已生效、
   报告里已写明来源与 warn 明细）不足以支撑这次接口扩张。若将来 CI 需要区分
   「结构级通过」与「全文级通过」两类红灯策略，可作为后续独立变更。
4. **继续维持「无私库即 unverified」**：等于放弃在 CI 上发现条号/法名错误的机会，
   本改动已证明这类错误现在是可检出的。

## Tests

- `tests/knowledge/legal/law-index-snapshot.spec.ts`（8 条）：条号连续上界、法名归一化与
  长名优先、同名多条目选源留档、非法规名不进 `lawNames`、非法条号跳过、
  `readLegalSnapshot` 解析、`loadSnapshotLawIndex` 定位构建、损坏快照返回 `undefined`。
- 手工核验：`SATI_KNOWLEDGE_DIR=<空目录> pnpm check:patent-authority` → 索引来源显示
  `offline-snapshot`，8 条引用逐条给出「条号成立、条文未经核验」的 warn，状态仍
  `unverified`（退出码 2），与上述边界一致。

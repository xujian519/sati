# Agent Note: 专利域 P0/P1 对齐（权威门禁 / 案卷分类学 / 修订摘要 / OA 对抗管线 / 写作范式 / 评测基线）

Status: implemented

## Problem

对照 `deepseek-harness` 专利域后发现，Sati 在数据与 UI 上更完整，但在「过程严谨性」上缺五类可机械执行的东西：

1. 规则资产的 `legalBasis` 无人核验（法条是否存在、条号是否超界、法律是否废止）；
2. 案卷缺口是同质清单，格式问题与范围策略分歧被同等对待，导致白耗轮次或机器越权改范围；
3. 修订轮次只有自由文本 notes，没有「改了什么/为什么/对保护范围的影响」，也没有显式取代关系；
4. OA 答复只有 7 个阶段，缺对抗预判（审查员下一轮会怎么打）；
5. 只有负向语料（slop-engine），没有正向写作范式；检索没有可离线回归的质量指标。

## Decision

- **P0-1 权威门禁**：`scripts/check-patent-authority.ts` + 纯判定层 `src/knowledge/legal/authority-audit.ts`。核验规则 `legalBasis` 的法条引用（复用 `extractLawReferences`/`verifyCitation`）、法律时效（版本元数据）与内置 manifest 的审批门完整性。三态退出码：0 已核验无问题 / 1 发现问题 / 2 知识库或版本元数据不可用**未完成核验**；CI 把 2 标为 warning 而非绿（AGENTS 规则 11）。
- **P0-2 案卷分类学**：`GapQuestion` 增加 `kind`（machine_format / scope_strategy / substantive / noise）、`disposition`、`blocking`（non_blocking / blocking / escalate_terminal）、`roundOpened`；`kind→disposition→blocking` 默认推导（scope_strategy 默认 ask_human 且**非阻断**）。`triageDocket` 只让驱动型缺口决定 revise/escalate；`escalate_terminal` 优先升级；新增 `assertDispatchAllowed` 硬门与 `validateDocketInvariants`。
- **P0-3 修订摘要**：`RevisionRecord` 增加 `summary{changed,why,impact}` 与 `supersedes`；交付轮（带 artifacts）缺完整 summary 由 `recordRevision` 直接拒绝；`supersedes` 自动指向上一轮，旧稿文件不覆盖（revisions/round-N 归档不变）。
- **P0-4 OA 对抗管线**：`patent_oa_response_v1` 在 parse 后插入 adversary_model / response_plan / tighten，在 amendment_diff 后插入 adversary_review / response_check / amendment_basis / legal_gaps（对抗阶段无 atom，输出文本契约）。
- **P1**：写作范式语料 `src/patent/writing` + `query_writing_patterns` 工具；权利要求 18 子类分类学 `src/patent/claim-lint/taxonomy.ts`（16 可机械检、2 显式 manual）；检索评测 `src/patent/retrieval/eval.ts` + `scripts/patent-retrieval-eval.ts` + `benchmarks/patent-retrieval`；撰写前分段规划阶段 `spec_outline` + HITL `spec_outline_approval`；官方数据源 seam/配额/同族 `src/patent/data/publication.ts`；检索重排 `src/knowledge/patent/retrieval-shard.ts`（默认不接入生产路径，须由 P1-3 指标证明提升后再切）。

## Alternatives considered

- **把权威门禁塞进 `pnpm check`/lint** — 本地无 `knowledge.db` 时会长期红或长期绿；两种都把「未核验」伪装成结论。改为独立脚本 + CI 三态处理。
- **缺口仍用单层 `resolved`** — 无法表达「范围分歧该人决策但不该卡流程」，会在轮次上限内反复重试策略问题；故引入 kind/blocking 三层。
- **summary 只做规则提示、不做硬拒绝** — 竞品实践与轮次审计都依赖它；软提示在压力下必然被跳过，故放在 `recordRevision` 写入点 fail-closed。
- **整体移植 DSH 16 包架构** — 会引入重复的法规/费用索引与 Python 撰写引擎，和 Sati 的 knowledge.db 单一数据源冲突；只吸收其过程纪律。
- **重排/分片直接接入生产检索** — 无 A/B 指标即改召回路径属于不可回归变更；先用 P1-3 离线基线量化，再决定是否启用。

## Consequences

- `patent_docket` 的扩展 schema（P0-2/P0-3 字段）与 `query_writing_patterns` 都走网关 opt-in（`patentDocketTaxonomy` / `writingPatterns`）：默认注册表保持录制时的 schema 与工具集，llm-replay fixture **无需重录**（重放已验证通过）。代价是默认注册表口径的专利工具计数不含 `query_writing_patterns`（网关启用后才是完整集）。
- 交付轮多了一道摘要门槛，历史无 summary 的旧快照仍可加载（反序列化不做 summary 重判）。
- OA 管线从 7 阶段变 14 阶段，单次答复的模型调用增加；换取对抗预判与答复闭环核对。
- `check:patent-authority` 需要版本元数据缓存（`scripts/extract-law-version-meta.ts` 产物，位于 `~/.sati/knowledge/`，不入库）才能返回 `verified`；缺失时稳定返回 2（unverified）。

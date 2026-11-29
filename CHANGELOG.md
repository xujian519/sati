# Changelog

本文件按版本记录 Sati 的重要变更。桌面端版本号（`release(desktop)`）与根 `package.json` 由 `scripts/bump-version.mjs` 同步维护。

## v0.5.1 - 2026-11-29

> **版本目标（2026-11-29）**：0.5.0 之后完成两轮 patent 域对齐与一轮上游 parity 修复——附图能力按 deepseek-harness 分批补齐到 A–B-3（新工具、新图型、栅格化与交付清单），patent 域按 P0/P1 补齐权威性闸门、docket 缺口分类、OA 对抗链与检索评测；同期修掉网络请求响应体丢失超时/取消、Cron 项目存储串扰两类稳定性问题。

### Feat

- feat(patent): 附图能力对齐 deepseek-harness（批次 A–B-3）——新增 annotate / compare / manifest 三个工具与 5 类 per-call 入参，补齐 SVG→PNG 栅格化与 docx 嵌图、标号一致性归一、每图一页、渲染不变式护栏、矢量量测输出与多视图拼版；新增时序图、电路图、多面板、二维剖视四种图型（#866）
- feat(patent): P0/P1 对齐 DSH patent 域——权威性闸门（法条引用 / 时效 / 清单审批三态）、docket 缺口分类与分诊不变量、修订摘要与 supersedes、OA 对抗链 7→14 阶段、撰写范式语料、权要错误 taxonomy（18 子类，16 可机器校验）、检索评测（MRR / nDCG / BM25 基线）、说明书大纲 HITL 闸门、公开 provider 接缝、IPC 分片二段重排（#880）

### Fix

- fix(network): 响应体读取阶段延续 `timeoutMs` 与父级取消，响应头返回后对端停滞不再无限挂起；保留流式读取、响应 metadata 与递归 clone 语义（#882）
- fix(cron): 项目身份改为 realpath + SHA256 的 `v2~` 目录，Unicode / Windows drive / 路径别名不再共享存储；v1 迁移支持中断恢复，跨项目同 ID 删除返回 `cron_task_ambiguous` 与 HTTP 409（#882）

### Docs

- docs(patent): 外观设计二维视图明确不做，关闭 TD-PATENT-N39（#867）
- docs(patent): patent 域描述预算重排（TD-PATENT-N38 处置）（#868）

### Chore

- chore(deps): 批量合并 dependabot 依赖升级（#869–#878）（#879）
- test(patent): `~/` 展开用例改用临时 HOME，避免写真实 home 目录（#881）

## v0.5.0 - 2026-11-09

> **版本目标（2026-11-09）**：专利制图从「能画得出」走向「生产可用」——引线择位改为评分加有界回溯、CAD 走 strict，附图核验的 V7 断言与投影签名口径收紧；撰写侧 A26.4 判定与权要 lint 门真正接入起草管线，锚点证据落到 A26.3 充分公开。**0.5.0 阶段目标：使专利制图达到生产可用。** 同期完成 AgentLoop 回合阶段外置与浏览器侧可选 content 旁路。

### Feat

- feat(patent): 引线择位改为评分加有界回溯，CAD 走 strict——12 个相位方向乘至多 4 档环距，硬拒绝后按长度、方向偏离、擦边和拥挤评分；放不下时最多回溯 3 轮；CAD 抛 `LeaderPlacementError` 并列出放不下的 id，示意图仍可退化（#844）
- feat(patent): #830 撰写增强接线收口（A26.4 判定 / 权要 lint 门 / 锚点证据）——新增零 LLM 零 I/O 的 `claim-lint` 原子（严格 JSON 含 `gaps[]`/`consistent`，error 回退 `draft_claims` 重跑有界 1 次并注入证据型修订提示）与 `claim-breadth` 子图原子（起草管线两阶段接线：`claim_breadth_preview` → `claim_breadth_review`）；A26.3 enablement 新增 `anchor_evidence` 确定性节点，提示词显式声明「未命中≠不能实现」；金标 20 件 signals 由 `scripts/patent-golden-signals.ts` 按确定性规则生成入库（#830, #846）
- feat(browser): 新增可选 Lightpanda content 后端与 Markdown / 结构化内容抓取——默认级联仍为 ego、BrowserOS neo、browser-use 与 playwright，Lightpanda 仅 content 旁路且登录、PDF、反爬、真截图与 handoff 任务跳过；内容失败不吞掉，继续交给级联里下一个已探测成功的后端（#853）

### Fix

- fix(patent): 附图核验 V7 断言只匹配 finding 行，避免临时目录名误命中；投影签名纳入 inode 与纳秒 mtime，避免同毫秒替换漏检（#845）
- fix(patent): #847 三项口径债逐项还清——pairwise fixture 字段口径按实现更正文档并加口径锚点（若要度量「文本序 vs 人工偏好」须另立字段名）；流式请求下发 `stream_options.include_usage` 以能量测 token，端点不认时降级重试一次；金标 signals 标注 `source: "recorded"`，报告单列 `recordedDimensions` 与当场输出并列不互相冒充（#850）
- fix(knowledge): 修复草稿刷新用例在 Linux 上的毫秒级落点抖动——重建文件 mtime 改为落在目标毫秒内部（亚毫秒偏移 0.25 / 0.5ms），规避 `utimes(2)` 微秒截断导致的整毫秒归属漂移

### Refactor

- refactor(agent): 抽出 AgentLoop 回合阶段到 `phases/` 模块（`modelCall` / `streamResponse` / `finishTurn` / `turnGuards` / `circuitBreaker` / `steering` / `syntheticPrompt`），主类只保留编排与恢复决策（#809, #843）

### Docs

- docs(adr): 落地 ADR-Sati-001《Lightpanda 仅 content 旁路》（Status: Accepted）——Lightpanda 永不默认盖过 ego 级联（#851）
- docs(techdebt): 登记 TD-PATENT-N37（#830 收口遗留三项口径待办），条目含位置证据与还债触发条件，并与 issue #847 互为索引（#847, #849）

## v0.4.3 - 2026-11-07

> **版本目标（2026-11-07）**：专利起草从「能出稿」走到「有规则、有布局、有评测」——补齐 A26.4 权要清楚/支持子图、权要布局策略与 `claim_lint` 规则引擎，并以五维 rubric + 20 件金标语料建立可复现基线与 live 口径；同期完成一轮技术债务清扫（初始化期循环归零、质量门禁、UI 巨型组件拆分）与运行时、技能开关等能力。

### Feat

- feat(patent): #830 M2/M3/M4——新增 A26.4 `claim_breadth` 子图、`claim-strategy` 权要布局原子与 `claim_lint` 六条纯函数规则；`patent_workflow_run` 开放 `graph=claim_breadth`（`claimText` = 权利要求、`input` = 说明书）
- feat(patent): #830 M5——起草质量五维 rubric（100 分）与 20 件金标语料，`pnpm eval:patent-drafting` 输出 BatchReport 与非零退出码；新增 `--live` 真实模型基线与 usage 可见性（token 未返回时不按 0 计）
- feat(patent): #831 补齐答复、检索补检、证据模式与程序清单执行链
- feat(context): #836 模型上下文只读快照检查器
- feat(runtime): #837 Python 运行时感知与解释器配置
- feat(skills): #838 按技能持久开关

### Fix

- fix(tool): #834 权限改写后复核输入，并限制并发调度上限
- fix: #835 PilotDeck 2026-11 parity 八项修复

### Refactor

- refactor(ui): #806 拆分 Top 5 巨型组件函数，拆分后各文件 ≤236 行
- refactor(agent): #809 `AgentLoop` 阶段外置为生成器，主类只保留编排与恢复决策

### Chore

- chore(tech-debt): #807/#808/#810–#817 解除 `permission ↔ tool` 初始化期循环依赖，新增 `check:runtime-cycles` / `check:debt-ledger` 门禁、配置校验原语与 IM 会话文案单点化、会话标识命名规范

## v0.4.2 - 2026-10-30

> **版本目标（2026-10-30）**：法律域从「有技能」走到「有数据底座且有评分口径」——legal 技能包与规则层入库，`law_search` 离线快照三级兜底并对覆盖规模如实回报，`evaluate_legal_evidence` 按八类法定证据 × 三性打分；附图侧把渲染门禁前移到生成期（RC6/RC7、部署级字号、跨调用占用核对），并按图型排除不适用判据，使「量不到」与「查出问题」在报告里始终可区分。

### Feat

- feat(legal): 引入法律技能包（130 个 `legal-*` 技能、`rules/legal` 与第三方许可档案），`<available-skills>` 按域分组渲染（`legal/*` 与 `patent` 为 compact），新增 `list_skills` 工具按组展开（#793）
- feat(legal): 新增 `evaluate_legal_evidence` 八类证据三性评分；`law_search` 增加离线快照兜底（`knowledge.db` → `laws-full.db` → 快照，7,908 部 / 339,189 条），来源/时点/降级原因均为可选字段（#793）
- feat(legal): `law_search` 离线分支回报 `snapshotLawCount` / `snapshotArticleCount`，工具描述与 `legal-agent` 技能明示在线/离线行为（先看 `source` 再下结论、规模以输出字段为准、快照不支持 level/category/asOf）（#801）
- feat(figure): 生成期渲染门禁——新增 RC6 元素重叠与 RC7 跨调用占用核对，字号按部署级口径取值，生成完即看图面而非交付后才查（#795）

### Fix

- fix(figure): 渲染复核缺陷数不再混入 RC0 未量测说明——`warn`/`fail` 计缺陷，`info` 单列为「未量测说明（覆盖盲区）」（#797）
- fix(figure): RC6 元素重叠改用轮廓边真相交，包围盒仅作预筛，相邻 45° 辐条不再因包围盒套叠误报（#798）
- fix(figure): 曲线图按 `data-dsh-kind="chart"` 跳过 RC4/RC6 并显式记 `not-measured`，散点图虚假重叠归零（#800）

### Test

- test(legal): 补齐八类法定证据 × 三性矩阵用例（10 → 20 条），含覆盖完整性守卫与类型驱动的强弱序断言（#794）
- test(legal): `law-verify` 集成层改用内存 sqlite 夹具库，消除 3 条本机 `knowledge.db` 依赖的 skip（#801）
- test(model): 放宽 Google 空闲看门狗用例时间尺度（块间隔 8→250ms、空闲超时 10→400ms），消除 CI 调度抖动误触发（#803）

### Docs

- docs(compliance): `THIRD_PARTY_NOTICES.md` 新增 deepseek-harness 法律域 MIT 独立条目与随附 LICENSE（#801）
- docs(prompt): `LEGAL_COMPACT` 开关的触发条件落档——观察到具体选错案例才改 false（#801）

### Chore

- chore(test-support): 新增 `scripts/record-drafting-fixture.ts` 真实录制脚本；drafting spec 记录「轨迹结构性不可重放」结论并写明解阻塞路径（#801）

## v0.4.1 - 2026-10-27

> **版本目标（2026-10-27）**：专利附图从「能画出来」走向「交付即读得出」——制图侧的标号字框、引线止点与图号注记同一套几何口径，识图侧的编号词法与标记取值统一，交付门禁同权消费 V/PX/RC/C 四族证据并以交付文件实测画幅为准；同期完成 ink 8 迁移、依赖升级与 better-sqlite3 构建提速。

### Fix

- fix(patent): 附图标注与引线收口——择位与复核共用 `glyphBox`，引线止点按「射线与字框首个进入点再退间隙」求解；CAD 引线标 `data-dsh-role="leader"`，不再被渲染复核误报为贯穿（#791）
- fix(patent): 新增 V22 校验附图标记必须为正整数，入参层拒绝 0/负数/小数；`numeral.ts` 统一编号词法（回看窗口 24 字符、单字编号词要求左侧边界），`图20`/`式(20)`/`步骤20`/`密封条(20)` 不再被误判为标记提及（#791）
- fix(patent): CAD 图号注记纳入标号择位障碍，新增 C12 报告注记压盖；曲线图刻度与图例间隙 4px → 6px，无描边白填充不再计作图线（#791）
- fix(patent): V7 改为实测交付 SVG 的纸面尺寸，字高由 `sourceCharHeightMm` 单点给出（graphviz 14pt / 边标签 12pt、CAD 3.0mm CNIPA 与 3.5mm PCT·US、内置 14px）；量不到显式宽高时回落布局重排并在报告与 `figure-check.json` 标为「未实测」（#791）
- fix(patent): 附图交付门禁同权消费四族证据——V 结构规则、PX 像素门禁、RC 渲染复核（文字贯穿/越界 fail）与 C 投影几何，阻断结论与原始发现一并留痕；`inputs_hash` 并入渲染器、矢量图内容哈希与 C 结论（#791）
- fix(patent): 跨层重复观测去重——`C9↔RC5`、`C11↔RC1` 按图合并计数（取两侧较小值），阻断仍用 rawFail，合并理由单列「跨层重复观测」；CAD 标号字号按法域取值（#791）
- fix(build): 停止为 better-sqlite3 触发 node-gyp 重建（#790）

### Refactor

- refactor(patent): `render-check.ts` 1639 行拆为 types/scan/geometry/findings 四个模块，主文件保留公共 API，架构基线的 file-size 豁免随之删除（#791）

### Test

- test(patent): 补齐附图门禁单测——跨层合并、CAD 字号与 V7 联动、编号词法、字高辖区参数、渲染复核与工具入参（#791）

### Chore

- chore(deps): ink 7 → 8.0.0 迁移并适配 stdout 类型（#781）、`@aiden0z/pptx-renderer` 1.4.0（#779）、lucide-react 1.61.0（#780）、express 5.3.0（#782）、tree-sitter-bash 0.25.1（#783）、sharp 0.35.5（#784）、tailwind-merge 3.7.0（#785）、react-dropzone 20.1.4（#786）、node-gyp 13.1.0（#787）、`@radix-ui/react-slot` 1.5.0（#788）、univerjs 组 13 项（#778）
- ci(release): 远程打包后统一发布 GitHub Release——校验版本与 tag 一致，产出固定链接与 SHA256SUMS（#775）

## v0.4.0 - 2026-10-26

> **版本目标（2026-10-26）**：专利论证从自由文本走向可引用的结构化证据——先定争点、`ArgumentRef` 三向指针、规则评估三态、run 规则包指纹，使每份意见都能回答「依据哪条、跑过哪些、哪次运行、用了哪套规则」；同期完成专利工具集审计整改（编排 5 合 3、契约 ≤40k 字符）、写路径 TOCTOU/硬链接加固、默认绑定环回、UI 可维护性 sweep B1.1–B3.1 与远程安装包构建流水线。

### Feat

- feat(patent): 论证结构收敛为 `ArgumentRef` 三向指针——claim-chart 缺口、三段论、未支撑主张共用一套引用，缺口可跨来源去重（#766）
- feat(patent): OA/无效/侵权三场景先定争点再 parse（`dispute_framing` 两段契约），未识别争点时显式标注，不回显原文冒充争点（#765）
- feat(patent): run 记录规则包指纹与图 run 摘要——每次 run 重算指纹，中断与异常路径同样留痕（#764）
- feat(patent): quality-gate 按启用的检索源数调整门槛，单源检索时报告注明「阈值已调整」（#770）
- feat(patent): W-02 citation-check 注册为独立子图、W-03 化学阶段自动触发原子、W-08 多 judge 缺 `modelHints` 时输出退化提示（#741）
- feat(agent): 对抗审查席位落成——补 worker 契约（主张/前提/脆弱点/反驳钩子四段必填 + 引用强制），工具面从 `*` 收为 20 项只读白名单（#767）
- feat(knowledge): `law_search` 新增 `asOf` 时点检索（exact/approximate 双口径 + `unknownDateCount`），并新增 `time-baseline` 原子产出可确定性消费的截止日（#763）
- feat(knowledge): 法律面强制核验与检索分层——`law_verify` 列为强制动作，检索按法条 → 核验 → 案例分层（#768）
- feat(ui): HTML 标注写入门控默认开启，`VITE_ENABLE_HTML_ANNOTATION=false` 可关闭（#747）

### Fix

- fix(permission): 写路径 TOCTOU 与硬链接复核——落盘前重解析真实路径（`O_NOFOLLOW`/`O_EXCL`）、`fstat` dev/ino 对拍并复查词法路径，新建失败按 inode 回滚；`nlink > 1` 的写目标一律拒绝，`edit_notebook` 同覆盖（#750）
- fix(ui): 默认绑定环回 `127.0.0.1`，局域网访问须显式 `HOST=0.0.0.0`；非环回 Host 信任收窄（#749）
- fix(rule): 规则评估补 `assessed`/`skipped`/`not_assessed` 三态——「一条规则都没跑」不再被当成通过（#760）
- fix(knowledge): 法条效力未知状态不再伪造成现行有效，逐条携带 `statusSource`，未知标「待核验」（#754）
- fix(patent): claim-chart 缺口补 `unevaluated` 第四档并枚举「要素 × 目标」全组合，pin-cite 缺源降级登记入库（#761）
- fix(patent): 一致性回路改结构化触发（`retry.whenOutputGaps`）并记录 `RevisionRecord`，manifest 与图两条路径共用 `needsRedo`（#762）
- fix(patent): 工具集审计整改 R-02/R-04/R-05/R-08——著录项缺字段可见、名称归一化、空壳 `outputSchema` 注册期拒绝、KG 类型/分数过滤与可选 LLM 精排（#759）
- fix(patent): `patent_search` 修复 JSON 主路径与静默 0 命中——`PARSE_ERROR` 与真 0 命中分离，解析失败不缓存，输出带 `dataSource`/`cache`（#717）
- fix(tool): 说明书章节识别兼容纯文本与编号标题，附图说明边界与 Markdown 标题语义修正（#756）
- fix(tool): 工具引用门禁扩面（调用式写法）、扫描面缺失 fail-loud、清除幽灵工具名并校验角色（#755）

### Refactor

- refactor(ui): 可维护性 sweep B1.1–B3.1——session store、实时事件 handler、项目状态、MessagesPane、Composer、消息行、提交与斜杠命令、ChatInterfaceV2、SidebarV2 逐簇拆分（#742/#743/#744/#745/#746/#751/#752/#753/#757/#758）
- refactor(knowledge): 专利知识图谱模块深度优化（P0/P1/P2 共 10 项）（#729）
- refactor(patent): inventiveness 子图 Schema 与提示词拆分（#772）、evidence engine 职责拆分（#771）、`DOMAIN_INPUT_DECLARATIONS` 改显式 lazy-init（#769）
- refactor(patent): 编排工具面收敛为 `patent_workflow_assemble` / `patent_workflow_run` / `patent_docket` 三入口，旧名保留 alias；manifest 清单由内置清单动态生成，专利面契约压到 ≤40k 字符（#759）

### Test

- test(patent): 评测基准扩充至 25 个用例（#773）

### CI

- ci(release): 新增远程构建 macOS/Windows 安装包工作流——GitHub 托管 runner 并行构建，只调用既有发布脚本，产物为未签名 artifacts（#706）

### Docs

- docs(notes): 本版本新增 36 条决策记录（ArgumentRef 收敛、争点先行、规则三态、写路径复核、环回默认、UI 各簇拆分、远程安装包等）

## v0.3.8 - 2026-10-22

> **版本目标（2026-10-22）**：专利业务闭环 + IM/权限安全加固——专利期限、官费、法条核验与申请文件 docx 五件套/成品核验全部落地；同步上游 PilotDeck #654/#645/#665，堵住 bash 跨命令授权、飞书未鉴权 webhook，补齐 IM 回复节流/编辑预算与频道生命周期，并恢复可选 IM 渠道；同期完成可维护性 sweep P2.8–P2.10。

### Feat

- feat(patent): 申请文件 docx 输出——按模板自带的 Word 母版出五件套（#684）
- feat(patent): 申请文件 docx 成品核验——写完读回来对一遍（#685）
- feat(patent): `patent_deadlines` 法定期限计算——期限第一次可以机械核算（#687）
- feat(patent): `patent_fees` 官费计价——把「该缴多少钱」变成对带出处的费率表做算术（#688）
- feat(legal): `law_verify` 法条引用核验——条号是否成立第一次有了机械判据（#686）
- feat(agent): 子代理窗口按模型能力解析，`agent` 工具支持 `max_turns`/`max_tool_calls`/`timeout_ms` 复核预算并返回 `partial` 部分结果（#701）

### Fix

- fix(permission): bash 权限按解析树判定，堵住换行只读绕过与 `git *` 跨命令授权（上游 #654）
- fix(feishu): webhook 强制校验 `verifyToken`/`encryptKey`（至少其一，未通过 401），REST 按 `domainName` 切换飞书/Lark 域名（上游 #645）
- fix(im): 回复控制器改非阻塞合并编辑，飞书编辑预算用尽前换新消息，按格式化长度切分且不拆代码围栏；`stop()` 中止在途回合/REST/定时器并丢弃迟到事件（上游 #645）
- fix(im): 可选频道改用 `createRequire(import.meta.url)`，恢复 discord/matrix/dingtalk/slack/email/sms/telegram 与 `ws` 的惰性加载（上游 #645）
- fix(router): 压缩摘要与 tokenSaver judge 不再强制 `thinking: false`，继承模型默认策略，避免不支持关闭推理的模型被拒绝（上游 #665）
- fix(security): ui/server 跨站来源收窄——CORS 与 WebSocket Origin 统一判定，拒止第三方网页跨域读写本机 API（#680）
- fix(ui): 项目文件 root 只认项目注册表、`edit_file` 按字面量写入、工作区创建失败不递归删除；`git`/`taskmaster` 写面与 Host/Origin 守卫收口（上游 #620/#626/#648）（#689）
- fix(ui): 全局注册 testing-library cleanup，消除测试收尾 `window` 未定义 flake（#700）
- fix(ci): corepack 安装 pnpm 增加有界重试（#703）

### Refactor

- refactor(techdebt): sweep P2.8——TuiApp render/input/state 三层拆分（god fn ≥400 25→24）（#679）
- refactor(arch): sweep P2.9/P2.10——`applyWebGatewayEvent` 383→11 行、`ToolRuntime.execute` 388→16 行、`buildInventivenessGraph` 342→21 行（#702）

### Docs

- docs(port): PilotDeck 2026-10-22 批次方案与五份决策记录（bash 权限、飞书鉴权、thinking 策略、IM 生命周期、ESM require）（#704）
- docs(techdebt): sweep P2.8–P2.10 台账回填与技术债/架构基线刷新（#679 #702）

### Chore

- chore(deps): 升级 univerjs 组（13 项）、react 组（2 项）、shell-quote 1.12.0、katex 0.19.0、postcss 8.5.30、juice 12.2.0、react-i18next 17.0.19、react-syntax-highlighter 16.1.2、globals 17.13.0、simple-git-hooks 2.14.0（#690–#699）

## v0.3.7 - 2026-10-15

> **版本目标（2026-10-15）**：知识工作流收口 + 凭据/日志加固——知识草稿链路（召回日志 → 草稿闸门 → 确认面板）与运行期笔记迁出 `knowledge.db` 至 Sati 自有 `sati-notes.db` 全部落地；同期收紧日志与 URL 票据两处凭据面，并继续可维护性 sweep 的 P2.3–P2.7 五个批次（单体入口与 god function 再降一档）。

### Feat

- feat(knowledge): 知识草稿链路——召回日志与保守引用回填（WS1，#670）、`knowledge_note_save` 草稿闸门（WS2，#672）、知识草稿确认面板（WS2 收尾，#674）
- feat(knowledge): 运行期写入迁出 `knowledge.db` 至 Sati 自有 `sati-notes.db`（WS2.1，#672）

### Fix

- fix(security): 日志中的 token 脱敏——WS 握手 / git stderr / IM 渠道 URL（#676）
- fix(ui): 退役 URL 会话 JWT，统一由短期 url-ticket 覆盖无头载体，`purpose` 钉死票据载体端点防跨载体 bearer 复用（#681）

### Refactor

- refactor(techdebt): sweep P2.3 `emitSessionTelemetry` 333 行 switch → required Record 打点映射表（#666）
- refactor(techdebt): sweep P2.4 `dispatchRequest` 353 行 switch → `methodDispatchers` 查表（#667）
- refactor(techdebt): sweep P2.5 patentFigure 三工具 `execute` 收敛到共享装配与分层（#668）
- refactor(techdebt): sweep P2.6 `executeRouterDecision` 449→273 行三段分层（#677）
- refactor(techdebt): sweep P2.7 `sati.ts` 1034→14 行分发表化 + 项目运行时装配分层（#678）

### Docs

- docs(techdebt): 台账回填——§38.1 勾选与 §38.2 承接、BF-27 脱表、TD-GOD-002 进展、TD-ROUTER-009 关闭
- docs(notes): WS3 压制语义提案 + XiaoNuo 产物整体替换的契约发现

## v0.3.6 - 2026-10-12

> **版本目标（2026-10-12）**：本版本聚焦性能优化——整体响应速度与资源占用改进，具体优化项见下方 Perf 小节。

### Perf

- perf: 整体性能优化——响应速度与资源占用改进

## v0.3.5 - 2026-10-08

> **版本目标（2026-10-08）**：HTML 交付物补上「可标注」这一块——HTML 标注面（沙箱内脚本 + 注入桥接快照锚定）从契约、桥接到发送通路全链路落地，前置的预览凭据收窄与项目文档 CSP 沙箱化修掉 P0 凭据外泄；同期并入专利附图工具链批次 A（核验阻断 / 矢量源复核 / 字体导路径 / 所有者角色化）与上游 PilotDeck 增量移植批次。

### Feat

- feat(ui): HTML 标注全链路——契约层（`kind:"html"` + `selector` + 发布门控，默认关闭）→ 沙箱桥接注入与预览 cookie 回退（H2）→ 标注面（双模式 + 快照锚定 + 滚动同步）→ 发送通路与提示纪律；父页不信任桥接输出、`selector` 由源文件字节复核（#618 #619 #620 #622 #623）
- feat(patent): 附图工具链批次 A——栅格像素门禁参与核验阻断、矢量源渲染复核（RC 规则族）、字体独立导出（Inkscape 文本转路径，默认关）、`patent-illustrator` 成为可调度角色、WASM 渲染后端规模护栏（#598）
- feat: 上游 PilotDeck 增量移植——配置写盘原子化 + CAS 收口、`web_search` 补齐 6 家 provider 并与设置页对齐、上传限额单一事实源、CLI 会话标题采用会话路由模型（#610）

### Fix

- fix(ui): 预览凭据收窄与项目文档沙箱化——项目预览专用凭据（scope 绑定项目、15 分钟过期）、预览响应 CSP/sandbox 头、文档类响应统一策略（P0 凭据外泄修复）（#615）
- fix(ui): 标注桥定时器在窗口销毁后不再触发（#623）
- fix(ui): 预览与侧栏三处交互缺陷（#610）
- fix(patent): CAD 投影失败带出真因（脚本失败出口 + 消费侧诊断）（#597）
- fix(patent): 旧版 graphviz 的 `stroke="transparent"` 归一化为 `none`（#598）

### Test

- test(patent): 附图预处理补测试入口、三工具 sheet 入参一致、输出契约用例（#598）
- ci: CI 安装 graphviz 并加外部依赖信号守卫——缺依赖整组 skip 不再被误读为通过（#598）

### Docs

- docs(notes): 七份决策记录（CAD 失败诊断、栅格门禁与输出契约、graphviz 透明描边、矢量源渲染复核、字体文本转路径、HTML 标注、预览凭据与 CSP）
- docs(html-annotation): 实施计划与 H0–H5 实测、验收与收尾记录（#615 #617 #619 #621 #623）
- docs: 立「降级但不静默」为根级纪律；回填技术债台账、架构基线、度量基线与文档事实层

### Chore

- chore(deps): 升级 univerjs 组（13 项）、electron 44.5.1、pdfjs-dist 6.3.289、@biomejs/biome 2.5.15、typescript-eslint 8.71.0、@larksuiteoapi/node-sdk 1.74.0、ws 8.22.0 + @types/ws 8.18.2、@codemirror/state 6.7.6、@types/node 26.6.4、shell-quote 1.11.0

## v0.3.4 - 2026-09-30

> **版本目标（2026-09-30）**：专利代理链路补上「多轮返工」的硬约束与检索精排——案卷轮次状态机把缺口清单变成 triage 派工与有界修订轮次，检索候选接 LLM 摘要精排，并配一套回归评测集（`pnpm eval:patent-agent`）。同期并入上游同步批次（桌面退出保护、配置写盘加固、cron 日字段 / 插件 skills / 工作区上传等修复）与一批依赖升级。

### Feat

- feat(patent): 案卷轮次状态机 `patent_docket`——缺口清单 triage 派工、修订轮次上限（默认 3）、`escalate_human` 不静默继续、`finalize` 未决缺口 fail-closed（#591）
- feat(patent): 检索候选摘要 LLM 精排 `patent_candidate_rerank`（≥10 条候选必做；终失败降级原序 + `degraded=true` 不阻断检索）（#591）
- feat(desktop): 退出前确认（上游 #606 的退出保护切片）（#593）

### Fix

- fix(config): 配置写盘四点加固（软链目标 / fsync / 提交后抑制 watcher / 稳定读）（#593）
- fix(cron): 日字段按 Unix cron 的 OR 语义匹配（计算版本 3）（#593）
- fix(extension): 插件 skills/ 目录只把 SKILL.md 注册为技能（#593）
- fix(ui): 工作区文件上传拒绝覆盖同名文件并回报冲突（#593）
- fix(ui): 交互式表格预览前归一 xlsx 绘图的 XML 命名空间（#593）
- fix(onboarding): 连接测试改为可选，保存只看表单是否齐备（#593）
- fix(patent): `record_revision` 产物读取限制在工作区内、精排 prompt 的 query/标题输入显式截断（#591）

### Test

- test(patent): 专利代理回归评测集（四轴种子语料 + 私有 rubric）与 `pnpm eval:patent-agent --replay|--live` 入口，工具面扩到 28 后按铁律重录 llm-replay fixture（#591）
- test(ui): jsdom 升级后修正 Annotator 用例的 Blob URL 打桩

### Docs

- docs(design-qa): 上游同步批次的视觉验证证据（#593）
- docs(techdebt): 修正 `src` 行数基线并刷新指标基线

### Chore

- chore(deps): 升级 univerjs 组、react-error-boundary、@uiw/react-codemirror、react-i18next、@google/genai、slice-ansi、react-dropzone、@aiden0z/pptx-renderer、string-width、jsdom

## v0.3.3 - 2026-09-28

> **版本目标（2026-09-28）**：附图标注从「一个面板」走向「通用标注面」——`.svg` 附图标注面板上线并把区域引用出口补回（顺带修好四条通路共用的截图引擎），随后把通用标注内核与 SVG 专有装配解耦，栅格图片也接管进标注器，标注契约升到 v2（sidecar 带扩展名、逐条记录绘制基线）。同期是四条热路径的读放大收敛（团队面板 / hook 信任门 / 文件树与 commits / 记忆检索）与债务账本实施台账回写。

### Feat
- feat(patent): 附图标注面板——`.svg` 预览内圈画，产出标注图并把图元锚定交给智能体
- feat(ui): 附图标注器给出「区域引用」出口，恢复原 `ImagePreview` 的框选引用能力（#574）
- feat(ui): 标注面通用化——通用标注内核与 SVG 图面装配解耦，图片接管进标注器，标注契约升级 v2
- feat(scripts): 门禁棘轮化 file-size 上限与「越少越好」指标（#527 #530）

### Fix
- fix(ui): 区域引用截图交给浏览器渲染，修掉 `oklch()` 解析失败导致四条引用通路整条不通（#576）
- fix(ui): 标注 sidecar 文件名带上扩展名，同名不同后缀不再互相覆盖
- fix(ui): sidecar 异步读回不再覆盖用户已画内容
- fix(ui): 标注锚定跳过隐形图元；非安全上下文用非加密指纹兜底并记录算法名
- fix(ui): 附图标注固有尺寸按 CSS 长度解析，带单位/百分比回退 viewBox
- fix(ui): 标注逐条记录绘制基线，提示块带「非本版图」告警；引用不再声明「source path 是编辑目标」
- fix(ui): 附图标注面板评审修复（shadow 隔离、命名空间、i18n 摘要与交互）
- fix(tool): 派生注册表透传 `outputSchema` 严格位 + MCP 工具按 kind 豁免（#532）

### Perf
- perf(agent): 团队热路径读放大收敛——`TeamShare` 实例缓存 + 面板退休集一次查回（#531）
- perf(extension): 信任门整树哈希按可见性/强制路径分流 memo + blocked 原因结构化（#538）
- perf(ui-server): 文件树跳过 `.pnpm-store` + `/commits` 单次 `git log --stat` + bridge 缓存 FIFO 上限（#533 #534 #529）
- perf(memory): 记忆检索非阻塞注入（注入预算 + 后台预热 + abort 竞速）（#536）

### Refactor
- refactor: 历史重建克隆复用共享 `cloneMessage` + 删两处零消费 `lookup()` 死方法（#535 #541）
- refactor(session): 账本快照周期锚点 + note 增量重放（#537）

### Docs
- docs(notes): 附图标注面板、区域引用入口与截图引擎修复、标注面推广三份决策记录
- docs(techdebt): 回填债务活账本状态与影响描述（#528）
- docs(technical-debt): 回填 P1 / P2 实施台账（PR #557 #558）与全部开放议题实施方案（14 条 · 9 批次）

## v0.3.2 - 2026-09-24

> **版本目标（2026-09-24）**：专利附图链路的缺陷收敛与结构收敛——制图工具五类缺陷修复（标号 id 重复静默丢弃、曲线图退化轴产 NaN、结构化错误码被折叠、svg_paths 回读误判 V7、A4 版式标题未转义）与两处内部重构（附图核验拆规则注册表、figuregen 重复谓词收敛），无新功能。配套债务账本回写。

### Fix
- fix(patent): 标注 id 重复改 fail-loud，不再静默丢弃落位（#544）
- fix(patent): 曲线图退化轴不产 NaN，并在入参处直接拒绝（#542）
- fix(patent): 制图工具透传结构化错误码，不再折叠为 `invalid_tool_input`（#545）
- fix(patent): `svg_paths` 回读不按重排画幅判 V7，逐图排除骨架（#543）
- fix(patent): A4 版式 HTML 的 `title`/`h1` 转义发明名称（#546）

### Refactor
- refactor(patent): 附图核验拆为规则注册表，产物装配抽共享（#539）
- refactor(patent): 收敛 figuregen 内重复的转义/取整/几何谓词（#540）

### Docs
- docs(techdebt): 回写 2026-09-23 复扫结果，账本新增「最后复核」字段
- docs(issue-management): 债务账本补进 §6.1 回填载体清单（#528 收尾项）

## v0.3.1 - 2026-09-22

> **版本目标（2026-09-22）**：项目级 hook 信任的门禁化落地（报告期 → 强制期 + CLI/Web 双审批入口 + 遥测），上下文装配精细化（系统提示分桶、非用户来源护栏抬头、压缩与摘要的两处反向选择/熔断修正），专利附图链路扩面（Graphviz WASM 渲染后端、法域档案与落版页、图外引线标号择位引擎、状态图/层级图/曲线图/坐标图四类新图型），以及两项新门禁（架构边界、基线新鲜度）。

### Feat
- feat(extension): 项目级 hook 信任报告期（#511，只报告不阻断）→ 强制期（#512，未评审不装载 + CLI 审批），协议 1.11
- feat(ui): 项目级 hook 信任的 Web 审批入口（REST + 应用级横幅）
- feat(telemetry): 项目 hook 信任的装配期与决策遥测
- feat(permission): 工具级 alwaysAsk 硬门——自动放行抹不掉的确认
- feat(gateway): `permission_request` 增可选 `origin`，子代理请求授权在父界面标出来源（协议 1.11）
- feat(context): 系统提示分桶——逐轮可变注入下沉到消息尾部；非用户来源文本加护栏抬头
- feat(patent): Graphviz WASM 渲染后端（`SATI_FIGURE_RENDERER=graphviz-wasm`）+ 渲染器对比脚本与度量口径护栏（默认渲染器维持 builtin）
- feat(patent): 附图法域档案 + 落版页 + 图号条件化 + 逐法域字高；制图工具入参增 `pct`/图幅/页码/落版（inputSchema 变更 + fixture 重录）
- feat(patent): 图外引线标号择位引擎（候选锚点 / 碰撞规避 / 退化告警）+ CAD 通路换装
- feat(patent): 图型扩展——状态图与组件层级图、曲线图与坐标图（矢量通路）；外部 SVG 安全门与图面用语规则 V12–V14
- feat(tooling): 架构边界门禁（并修复空转的 `ui/server`→`src` 门禁）；开工前基线新鲜度门禁（`check:freshness` 挂 `pnpm check` 首位）

### Fix
- fix(context): 摘要请求自身超窗时反向重选（保留更多原文，而非压得更狠）；全量压缩补「空转」熔断（两次压缩之间无工具轮即停）
- fix(patent): graphviz 通路按解码 `title` 定位节点分组（含连字符的节点 id 不再 fail-closed）
- fix(cli): 知识库路径解析透传调用方 env
- fix(vendor): 修复 Windows 下 nuo-patent checksum 校验的路径与行尾失配
- fix(ci): dependabot 去掉重复工作区目录、给 univer 分组，门禁豁免 bot PR
- fix(deps): react 家族整体升 19.3.0（补 react-dom 同版）

### Test
- test(patent): 图型扩展工具级端到端 + 入参枚举与类型同步守卫；曲线图单测与端到端（刻度取整 / 标记分配 / 规则命中 / 通路冲突）
- test(context): 非 PTL 结构化错误不得触发摘要反向重选

### Chore
- chore(deps): better-sqlite3 13.0.3、vite 8.3.0、i18next 26.4.2、lucide-react 1.47.0 等依赖升级；rdkit 2026.3.6 / univer 0.25.2（修复 rdkit 深路径导致的 WASM 静默降级）

## v0.3.0 - 2026-09-20

> **版本目标（2026-09-20）**：工具面按项目配置裁剪（#451/#452）、模型上下文窗口覆盖层与 UI 生效窗口显示（#449/#453/#454）、patent 域工作区判据（#450）、文档↔代码一致性审计与文档事实层门禁，以及 #159 聊天链路 hook 拆解续作（N01/N03/N08/N15/TD-UI-CHAT-N02）。

### Feat
- feat(tool): 工具面按项目配置裁剪（#451）；工具描述瘦身，操作细节交给技能（#452）
- feat(model): 窗口覆盖层——探测/实测窗口参与解析与持久回写（#449 第 1 步）
- feat(ui): 上下文用量分列显示固定开销与对话用量（#453）；设置页显示生效窗口与来源，去掉硬编码的 200k 提示（#454）
- feat(pilot): patent 域工作区判据与默认裁剪（#450）
- feat(tooling): 文档↔代码一致性审计、文档事实层门禁与 i18n/事件矩阵修复

### Fix
- fix(session): 压缩快照崩溃安全——边界与替换上下文单记录落盘（上游 PilotDeck 599）；压缩 legacy 边界重放改判双轨口径（旧记录沿用旧语义，#473）
- fix(ui): 聊天滚动跟随的两处时序缺陷（首屏落底 flag / 已排队跟随帧，#468）；首屏落底的延时回调须重检用户意图（#468 回归加固）；在途取数返回时会话已切换则丢弃结果（#476）
- fix(ui): UI 目录数值对齐引擎目录，并加门禁拦住漂移
- fix(network): 代理连不上时 networkFetch 回退直连
- fix(skills): 检索脚本默认代理改由环境变量链决定，去掉硬编码 9981

### Refactor
- refactor(ui): useChatComposerState 拆成六层 hook（#159 N01）；MessagesPaneV2 抽出虚拟化层与占位子组件（#159 N03）
- refactor(ui): useChatSessionState 分页与滚动定位外置（#159 TD-UI-CHAT-N02）与全量分解（#467，主 hook 与子 hook 均降到 god 阈值以下）
- refactor(ui): useSessionStore 与 PdfDocumentPreview 拆分（#159 UI-APP-N02 / TD-UI-CHAT-N07）；CodeEditorBinaryFile 拆成 binary-file feature-folder（#159 UI-CHAT-N08）；DiffLine 收敛到权威类型，8 处副本归零（#159 UI-CHAT-N15）
- refactor(skills): ImportFromFolder 拆成 skills/ feature-folder（#159 UI-APP-N01）

### Test
- test(gateway): 工具面用例只断言无可用性检查的工具

### Chore
- chore(docs): 文档事实层门禁相关注释与指标口径修正；技术债台账 TD-UI-CHAT-N02 条目口径刷新与收官记录更正

## v0.2.2 - 2026-09-18

> **版本目标（2026-09-18）**：专利附图链路加固与 CAD 扩展（FreeCAD 无头投影、栅格像素级门禁、附图标记括号按面判定、V4/V7 判据修正）、#159 巨型组件拆解专项（MessageComponent / PdfDocumentPreview）、ui-server 死面清退（#356）与对外 API 缺陷集中修复（#411/#414/#415/#416/#425），以及技术债清算（#338/#353/#354/#359/#406）。

### Feat
- feat(patent): CAD 结构图投影（`patent_figure_project`，FreeCAD 无头，阶段一）与剖视图/附图标记标注（边表 v2）
- feat(patent): 栅格附图像素级门禁——`patent_figure_check` 新增 `image_paths`；`figure_generate` 阶段接入 figure-gate 原子，附图核验不再可选
- feat(patent): 分析轨↔核验轨桥接（数字型标记词法 + 多图一致性生产接线）；附图产物 sidecar（FigureSpec 留痕，供定稿期重跑全量规则）
- feat(patent): 附图标记括号规则按面判定（V10 权利要求漏括号 / V11 正文多括号）
- feat(issue): 「严重级」勾选节与 priority 半自动化（#406）；tech_debt 模板补「影响 scope」与「契约影响」节；status/priority 取值枚举门禁

### Fix
- fix(ui): POST /api/agent 四项对外 API 缺陷（#414）；edit/regenerate-last-turn 回答流改走会话广播（#411）
- fix(ui): git `/status` 不再丢弃 rename/copy 条目（#415）；`/test-connection` 识别掩码 API key 并回落到已存密钥（#416）
- fix(ui/server): PTY 会话竞态、stale 高优先级豁免与 bridge 记账清退（#425）
- fix(patent): V4 名称归一化消除括号形/裸数字形假阳性；V7 判据由画幅像素改为纸面毫米（A4 可印区锚定）；附图盒宽按字符类别度量（CJK 1em / Latin 0.5em）；LR 布局画幅与副轴步进按方向取轴
- fix(cli): 团队成员扫描整体失败不再静默（TD-TEAM-N11 / #353）

### Refactor
- refactor(chat): MessageComponent 拆出工具结果块（#159 N04）；删除不可达的 legacy 子代理渲染器（#159 N05）
- refactor(editor): PdfDocumentPreview 抽出纯逻辑与搜索状态机（#159 N07 逻辑半边）
- refactor(ui): 删除聊天页恒 false 的死状态与它养着的孤儿（#159 N02）
- refactor(ui-server): 清退零消费路由、模块与死帧监听（#356）
- refactor(adapters): 删除 13 个渠道 SessionMapper 薄壳并补接线判据（#351）
- refactor(timeouts): 内联毫秒字面量集中为三张注册表（#354 超时半）；渠道端口默认值集中到 channel-defaults（#354 端口半）
- refactor(catch): 无注释无参 catch 补意图注释（#353 · ui/server 72 处 + src 36 + ui/src 6）

### Test
- test(patent): 附图生成侧合规基准（入库基线 + 语义锚点的回归护栏）
- test(scripts): 附图打印校准页（档位取自源码常量的标定仪器）
- test(ui-server): 活路由表快照与 express 路由清单固定

### Chore
- chore(docs): 附图链路加固与 CAD 扩展实施方案（P0/P1/P2）、ui-server #356 triage 记录、计划文档悬空勾选回收与防复发约定（#359）、memory-core 拆分验收状态（#148）
- chore(docs): 议题治理规范漂移修正与 documentation 模板（#338）
- chore(techdebt): 指标基线多次重算与台账销项/状态修正

## v0.2.1 - 2026-09-16

> **版本目标（2026-09-16）**：网关协议 1.9 活跃 turn 绝对投影（长回答刷新不再丢开头）、可选功能「未配置 = 关闭」判据收敛、PilotDeck 2026-09 上游切片分批移植（#574/#587/#588/#590/#593）、issue #147 AgentLoop 拆解第二批六模块收尾，以及技术债集中清算（#334/#339/#340/#341/#343/#346/#348/#352/#355/#357/#358/#362/#363/#365/#366/#376）。
> **版本说明**：本次由 v0.1.13 直接发布 v0.2.1（0.2.0 未单独发版），条目涵盖 v0.1.13 以来的全部变更。
> **上游同步（2026-09）**：PilotDeck 2026-09 上游引入方案（`docs/pilotdeck-2026-09-upstream-port-plan.md`，6 项分批含非目标清单）中与本仓库现状不冲突的切片——活跃 turn 绝对投影、可选功能默认关闭、推理强度不静默夹取、shell 卡片展示层解信封、token 计数放行特殊 token 字面量；非目标清单列明的项不在本期范围。

### Feat
- feat(gateway): 活跃 turn 绝对投影（协议 MINOR 1.9）——长回答进行中刷新会话不再丢失开头，投影载荷抽成具名方法（上游 #593 切片）
- feat(gateway): 协议方法版本台账化——`PROTOCOL_METHOD_VERSION` 覆盖 `WsGatewayMethod` 每个成员，`SATI_GATEWAY_PROTOCOL_VERSION` 由其派生，新增 `check:protocol-version` 门禁（#362）
- feat(config): 可选功能「未配置 = 关闭」——未配置的可选能力不再默认启用，判定收敛为单一谓词（上游 #588 裁剪版）
- feat(scripts): 技术债指标基线加新鲜度校验门禁（issue #340）

### Fix
- fix(rule): 分层规则包缓存键改为**规则包内容指纹**——长驻进程改层规则文件后即时重载，消除陈旧规则（#355）
- fix(rule): 规则资产语义增强 3 项——全角字符漏报、安防场景误伤、重复条目去重（#357）
- fix(patent): 输出门禁审批放行改为**门粒度**，并补跨链路一致性 fixture（#358）
- fix(agent): 请求重建对拍改在**派发点**执行——未声明的请求改写 fail-loud，替换原先在 AgentLoop 内自比对的假保证
- fix(agent): 压缩终态可见——降级/中断/失败不再一律显示为「已压缩」
- fix(context): token 计数放行特殊 token 字面量（上游 #574 移植）
- fix(model): 推理强度不再静默夹取（上游 #587 判据切片）
- fix(ui): shell 卡片只显示命令输出，展示层解掉 `BASH_RESULT` 信封（上游 #590 切片）
- fix(ui): Search 面板切换 provider 不再抹掉 `tools.paperSearch`
- fix(ui): `/api/commands/load` 改用与 `/execute` 相同的路径白名单（#365）
- fix(knowledge): 诊断判据改为施效侧上报，消除三处「假 ready」（#376 A6/A8）
- fix(knowledge): 诊断显式化「可用性」与「自动注入」两项语义（#366）
- fix(always-on): `DiscoveryFire` 会话清理失败不再静默，并接线此前死掉的 logger（#346）
- fix(pilot): 配置校验异常统一汇入诊断通道
- fix(methodology): TRIZ 数据读取加 fail-safe，注入链收口处兜底
- fix(desktop): Windows 打包补回 `dist/assets`、`skills`、`rules` 并统一资产复制清单
- fix(desktop): Windows 验证脚本补齐 vstore 借用语义并加跨实现判据（#348）
- fix(metrics): 债务指标口径修正——`catch` 纳入 `ui/server`、vendored 子包单列（#341）
- fix(scripts): 指标文件清单改 git 感知，修不可复现的口径缺陷（issue #340）
- fix(scripts): 债务度量补 `as unknown as` 双重断言口径（issue #339）
- fix(session): 账本读取改尾部衔接游标扫描（J-Space 读取路径专项），读取失败不再静默
- fix(ci): 作用域词表单一事实源与 scope 投影语义统一（#334）
- fix(ci): issue-triage 标签传输改行协议，修标签名含空格被拆坏
- fix(ci): PR 追溯门禁剥离渲染后不可见内容（issue #332）

### Refactor
- refactor(agent): issue #147 拆解收尾——AgentLoop 第二批六模块外迁（终止出口与恢复策略、模型错误恢复链、响应装配与异常处置、请求装配与压缩执行器），循环由 4685 行降至约 1133 行
- refactor(agent): `TurnRunner` 四条提前终止路径统一收口
- refactor(router): `createRouterRuntime` 巨型闭包按职责拆为模块，并补齐 #343 特征化测试
- refactor(tool): `read_file` 巨型 execute 按读取类型拆分（TD-TOOL-001）；`patent_workflow_run` 按模式拆分、`patent_pdf_download` 按职责拆分（#152）
- refactor(patent): 两个索引存储收敛为单一实现并清退 upsert 队列（#352）；graph/workflow 双轨阶段执行原语合一
- refactor(team): 通用团队层与专利域解耦，worker 校验改经 `WorkerGate` 注入（#363）
- refactor(adapters): 渠道单轮处理循环与入站分派前置抽为共享实现（#149）
- refactor(always-on): `DiscoveryFire` 的 run/rerunPlan 收口到共用管线（#346）
- refactor(desktop): 运行时布局接线抽到可直测的 `runtime-layout` 模块，shell 侧布局铺陈收敛为一份实现（#348）
- refactor(ui): 压缩终态展示分支改查表与 if/else 链；shell 正文装配收敛为 `joinShellSections`
- refactor(config): 可选功能判据改为类型谓词，去掉不可达分支
- refactor(model): 三档厂商映射收敛为 `threeTierEffort`
- refactor(gateway): 活跃 turn 快照的投影载荷抽成具名方法

### Test
- test(rule): 规则包内容指纹单元测试与长驻进程缓存失效回归（#355）
- test(gateway): 协议台账纯函数与两处弱断言换成强断言（#362）
- test(gateway): 落盘断言改有界轮询，消除固定 sleep 导致的 CI 偶发失败
- test(router): 补齐 #343 decide/execute 特征化测试并收窄断言与类型标注
- test(agent): 清理 `responseAssembly` 测试里未使用的 fixture 辅助

### Chore
- chore(docs): 各批次决策记录落盘（`docs/notes/implemented/2026-09-16-*.md`），技术债台账销项与指标基线重算（多批）
- chore(docs): 重新生成事件矩阵（AgentLoop 拆解导致行号位移）
- ci: pr-tooling 门禁测试整体挂进 quality job
- docs: PilotDeck 2026-09 上游引入方案（6 项分批，含非目标清单）；修正 `CLAUDE.md`、community-agent-teams 调研文档等的过时表述与失效引用

## v0.1.13 - 2026-09-14

> **版本目标（2026-09-14）**：提示日期语义收口（冻结以保护 prompt cache + 会话内锚定 + 跨日通知，上游 #569/#571）、PilotDeck `v2026.09.10` 可独立部分移植、C40–C42 技术债清算（`any` 收敛 / 无参 `catch` 意图注释 / 指标口径对齐）、P4a 的 `createLocalGateway` 十刀拆分收尾、P6 收敛（删除零消费 DAG 引擎 + policy-bridge 接线）、渠道契约测试与跨渠道共享去重，以及议题治理体系与 CI 稳定性加固。
> **上游同步（2026-09-10）**：移植 PilotDeck `v2026.09.10`（PR #568）中可独立落地且与 Sati 现状不冲突的部分——会话/项目删除排空（消除迟到写入把已删文件写回）、标题生成与回合收尾解耦、长会话 UI 响应性、桌面端渲染进程恢复。依赖未同步基座（#550/#552/#562）的模型选择记忆/输入队列/侧栏指示器/设置对话框不在本期范围，取舍明细见 `docs/notes/implemented/2026-09-10-upstream-568-port.md`。

### Feat
- feat(gateway): 新增可选方法 `close_project_sessions`（协议 MINOR 1.8）——删除项目/会话前显式排空在跑 turn 与转录写入；服务端未实现时抛错而非静默降级
- feat(rule): policy-bridge 接线工具拦截 —— `action: block` 经 `PermissionRule(source:"policy")` 拦截工具调用，`SATI_RULE_POLICY_BRIDGE_ENABLED` 门控（默认关）
- feat(issue): 议题治理体系落地 —— `.github/labels.yml` 标签单一事实源 + `check:issue-labels` 双向门禁、新议题自动打 `scope:*` 与 `status: triage`、90+30 天过期治理

### Fix
- fix(gateway): 项目关闭时排空会话与转写写入 —— `SessionRouter` 项目级关闭/恢复与代数校验、`AgentSession.dispose()`、`AgentTranscriptWriter.close()` 契约
- fix(agent): 标题生成与回合收尾解耦 —— 后台标题不再阻塞 `turn_completed` 与转录收尾，会话销毁后不再回写标题
- fix(ui): 删除项目/会话时先经 gateway 排空，读取会话消息失败改显式报错（不再以空历史掩盖）
- fix(ui): 长会话渲染修复 —— 移除全局 HTML 反转义（保 LaTeX/代码/路径）、打字机降频、侧栏拖拽按帧合并、空视口检测与告警条
- fix(desktop): 渲染进程崩溃/无响应时提供重载恢复对话框
- fix(context): 提示日期语义收口 —— 冻结系统提示日期以保护 prompt cache（上游 #569）、会话内锚定并追加跨日通知（上游 #571）、按 UTC 自然日刷新（上游 #571）、中止装配时不提交提示时间状态
- fix(router): 任务分类忽略跨日日期通知（上游 #571）；`parseTier` 改精确匹配消除多 tier 歧义翻转（上游 #538）；token-saver 降级事件带出判官诊断（上游 #478）；provider 错误信息复用统一凭证脱敏原语
- fix(channel): api-server 非法 `content` 请求显式返回 400（上游 #561）；企微入站附件补 `channelKey`（上游 #545）
- fix(mcp): 归一化 MCP 服务名段（上游 #539）
- fix(desktop): 桌面更新按架构正确筛选安装包（上游 #544）；更新状态与安装包资产选择同口径
- fix(ui): 上下文窗口标签口径对齐（上游 #522）；上下文百分比与用量比值统一窗口分母
- fix(agent): 路由判官调用透传 `abortSignal`

### Refactor
- refactor(cli): P4a 十刀拆分 `createLocalGateway`（模块级 helper → `gatewayRuntimeOptions` → `ProjectRuntimeRegistry` → `teamSubsystem` → `provisionSessionTools` → `patentOutputGateFactory` → `sessionDependencyAssembly` → `agentSessionConfig` → `projectRuntimeFactory` → `sessionLifecycle`）
- refactor(patent): 删除零消费的 DAG 引擎及其桥接（workflow 引擎收敛，P6）
- refactor(adapters): 渠道共享化 —— 13 个渠道共用 `ChatSessionMapper` 薄壳；HTTP 请求体读取与「新会话回执」收敛为 `protocol/` 共享实现
- refactor(extension): `SkillManager` 的 frontmatter 解析族与 bundle 校验族拆出为独立模块
- refactor(ui): C40 收敛工具渲染注册表 `any` 至 `unknown` 视图；C41 修正 TODO 审计误报
- refactor(catch): C41 为真静默的无参 `catch` 补 fail-safe 意图注释
- refactor(scripts): C42 对齐 `measure-techdebt` 指标口径（`any` 改 TS AST 精确统计、无参 catch 拆分总数与无注释数）
- refactor(router): 精简 tier 解析与降级事件构造的重复逻辑

### Test
- test(adapters): 企微回调渠道契约测试（P3 第一卡）
- test(rule): 覆盖 policy-bridge 的 phase 门、deny 优先级与规则 id 报文
- test(ci): 消除两处时序脆弱用例 —— 2000 行 SQLite 种子改单事务批量插入（I/O 放大降约 250×）、固定 sleep 改有界轮询；修复 CI 上 60s 超时偶发

### Chore
- 依赖升级：multer 2.3.0、katex 0.18.7、@codemirror/state 6.7.4（含根 overrides 同步）、node-gyp 13.0.2、lint-staged 17.5.1
- chore(biome): 忽略本地 harness 状态目录

## v0.1.12 - 2026-09-09

> **版本目标（2026-09-09）**：修复桌面端打开文件（含 md）时编辑器崩溃的关键回归（CodeMirror 双实例），外链协议白名单门控，agent 工具循环守卫 / 输出上限自愈 / 凭据脱敏加固，genoffice P0 采用，以及 TypeScript 7 / jsdom 30 / react-i18next 17 等依赖升级。

### Fix
- fix(ui): pnpm overrides 钉住 @codemirror 核心包单版本 —— 修复 lockfile 重建后 `codemirror@6.0.2` 子树解析到 state@6.7.2/view@6.43.11 与直接依赖 6.7.1/6.43.8 并存导致 bundle 双实例、打开文件即崩溃（"Unrecognized extension value in extension set"）的回归
- fix(desktop): 外链统一经协议白名单门控（file:// 与自定义 scheme 不交给操作系统）
- fix(desktop): TS 7 迁移修复 —— 跨树 dist 输出标记 commonjs 以兼容根 ESM 测试
- fix(agent): 代码评审意见收口 + 近期守卫代码简化（无行为变化）

### Feat
- feat(agent): claim guard 重试与输出上限自愈
- feat(agent): 工具循环检测器感知输出
- feat(agent): 出站用户输入凭据脱敏
- feat(context): 压缩摘要中标记未验证附图

### Refactor
- refactor: 裸 console 收束至本地 wrapper（C38/C39 日常卡）

### Chore
- chore(deps): TypeScript 7.0.2（desktop / edgeclaw-memory-core / 根）、jsdom 30.0.1、react-i18next 17.0.13 升级
- chore: 重建 pnpm-lock.yaml 修复重复 undici snapshot key

## v0.1.11 - 2026-09-04

> **版本说明**：自 v0.1.9 以来的主仓库增量（含此前已 bump 为 0.1.10 但未发版的内容）。本版本不含未合并进 main 的在途功能分支（mid-turn steering / edit-last-turn 等）。
> **版本目标（2026-09-04）**：专利制图 figuregen 补图（P3 Graphviz 可选渲染器）、cron agentic 自动化、PR one-command 工具链、团队编排 P0/P1 优化，以及 C25–C33 日常卡批量清理与依赖升级。

### Feat
- feat(patent): figuregen P3 —— Graphviz 可选渲染器，支持复杂附图的确定性转换
- feat(cron): agentic automation —— modelRoute / retry / maxRuns / off-peak 调度
- feat(pr): one-command open-PR 脚本（gh URL / issue 号解析 + 溯源）
- feat(team): 团队编排 P0/P1 优化 —— 成员工具隔离 / 输出契约 / 审批冒泡 / 共享黑板 / 宽限窗参数化
- feat(ui): files tab 收起桌面侧栏并在退出时还原状态

### Fix
- fix(patent): feedback binding 加固、规则包解析、领域审计暴露的接线缺口
- fix(knowledge): kg-store LRU 批量插入包进事务

### Refactor
- refactor(ui): C25–C33 日常卡批量清理 —— main-content v2 / chat-v2 / chat hooks / stores / app-shell / code-editor 等
- refactor(web/workflow/telemetry/fs/network/shared/browser): 死代码精炼与 fallback catch 文档化

### Chore
- chore(release): v0.1.10 release commit（此前已 bump 未打 tag，并入本版）
- chore(deps): electron 39→44、vite、react-i18next、typescript-eslint、globals 升级

## v0.1.9 - 2026-08-28

> **版本目标（2026-08-28）**：本版本开始具备专利制图能力——figuregen 三批落地（P0 工具与规则骨架、P1 全规则集与 A4 HTML/PDF 输出、P2 USPTO 辖区与默认注册），配套 drafting 工作流阶段与 patent-illustrator 技能；同步收口技术债批次（src 运行时值循环切割、gateway 参数守卫、C19–C24 死代码精炼）。

### Feat
- feat(patent): 专利制图 figuregen 三批落地——P0：`patent_figure_generate`/`patent_figure_check` 工具、FigureSpec 契约、确定性分层布局、黑白合规 SVG 渲染器（细则第一部分第一章 4.3/4.6 为构造期不变量）、Rule-21 检查器 V1–V4、附图说明草稿与 patent-illustrator 技能
- feat(patent): figuregen P1——检查器全规则集（V5 注释式标注 / V7 画幅可辨 / V8 摘要附图指定 / V9 实用新型必须附图）、`svg_paths` 交付件回读、`format=html|both` 单文件 A4 打印 HTML（经 Chromium 打印管线出 PDF）、patent_drafting_v1 在 slop_clean 与 final_approval 间插入制图阶段
- feat(patent): figuregen P2——`jurisdiction: 'us'`（FIG. N 图注、跳过 CN-only 规则、引据 37 CFR 1.84 / MPEP 608.02、英文 BRIEF DESCRIPTION 模板）；细则 Art. 21(3) 与指南两处官方文本经 CNIPA 公布文本核实；`patent_figure_generate/check` 改为默认注册（llm-replay fixture 已重录，replay 绿）
- feat(gateway): 方法参数守卫表 + 编译期穷尽检查（TD-GATEWAY-002 待做半 · TD-GATEWAY-006）

### Fix
- fix(cron): run-now 任务调度改用注入时钟；启动失败回滚运行时注册以便后续重试
- fix(task): 输出切片读取对齐 UTF-8 码点边界；后台任务注册表设上限且仅统计存活任务
- fix(session): 遗留 transcript 缓存命中时拷贝 diagnostics 数组；文件历史 diff 统计对非 ENOENT 读取失败告警
- fix(pilot): 平铺 memory schedule 字段被 schedule 段遮蔽时告警
- fix(patent): 透出 nuo-patent 元数据 JSON 解析警告
- fix(ci): PR issue-link 门禁识别 TD-* 债务编号

### Refactor
- refactor(deps): 打破 src 三组运行时值循环（TD-BOUND-003 切割①②③）
- refactor(agent): 抽取 max-output 与空响应共享恢复策略（TD-AGENT-101 扩围收敛）
- refactor(knowledge): 删除嵌套重复 wiki 卡片树并新增逐字节重复守卫（TD-KNOWLEDGE-N08）
- refactor(ui): kanban useBoardState 卫生三合一（TD-UI-CHAT-N14）
- refactor: C19–C24 死代码精炼批次——router/always-on/cron/task/session/pilot/status/rule/mcp/literature/methodology/extension/permission/lifecycle/skills 死导出删除、兜底 catch 注释化、重复逻辑去重

### Test
- test(knowledge): 单事务批量插入向量夹具，消除 11000 条 autocommit 的 60s 超时
- test(patent): figuregen 新增 45 个测试（检查器表驱动、布局/渲染不变量、工具层、US 模式）

### Docs
- docs(technical-debt): debt-batch2 落地登记与 2026-08-27 复扫审计报告；C19–C24 日卡登记
- docs(browser): 记录 macOS ego-primary 策略

## v0.1.8 - 2026-08-26

> **版本目标（2026-08-26）**：DeepSeek V4 思考模式默认接入 agent 主循环与自进化基准回路、会话 transcript 写入加固（单写 + 截尾恢复），并落地项目看板（Project Kanban Board，Phase 5）与 C17/C18 代码精炼批次。

### Feat
- feat(model): agent 主循环默认开启 deepseek-v4 thinking；默认模式显式关闭 thinking 以恢复正文内容（二者互补，附全局修复计划 note）
- feat(patent): 新增自进化基准回路（self-evolution benchmark loop）并配 DeepSeek thinking-off workaround
- feat(session): transcript writer 加固——单写（single-write）与截尾（torn-tail）恢复
- feat(ui): 项目看板（Project Kanban Board）——数据层 + gateway 协议 + agent 工具 + UI（Phase 5），含溯源回链、列拖拽排序、断线重连订阅与并发写串行化、undo 事件、includeArchived、工作区相对解析等评审修复（Phase 5.1/5.2）
- feat(ui): 看板运行时数据 `kanban-board.json` 纳入 .gitignore

### Refactor
- refactor(adapters): 为其余渠道与 protocol 无参 catch 补 fail-safe 意图注释（C17）
- refactor(knowledge): 为 9 处无参 catch 补 fail-safe 意图注释，删除 assemble 冗余 re-export（C18，#195）
- refactor(board): 看板代码精简——上提 id 助手为模块级函数、抽取 toIndex 夹取与未选项目错误帮助、去重 moveCardToStore 的 seq 手工计算（#195）

### Test
- test(ui): 修复文书排版导出 HTML 用例的异步竞态（等待导出按钮可用后再点击）
- test(ui): 看板自查评审整改（undo 锁竞争/跨项目死锁/拖拽索引空间/路径规范化）

### Docs
- docs(model): DeepSeek V4 thinking-default 全局修复计划与 proposed note
- docs: 记录 C17 代码精炼完成（adapters 其余渠道+protocol）；补充源码目录现状说明并清理 src 下 .DS_Store（#193）；事件矩阵再生（adapters 行偏移）

## v0.1.7 - 2026-08-25

> **版本目标（2026-08-25）**：知识库/法律域能力增强与工程质量提质——落地 A 档四项（LLM 抽取防注入护栏、法条/条款结构化解析、法律版本沿革建模、地方性法规标记不删除）并收口 code-review F1–F9；完成 C12/C14/C15/C16 代码精炼批次、lint 安全门禁（no-floating-promises + 禁 `child_process.exec`）与依赖升级。

### Feat
- feat(knowledge): 法条条款解析、版本沿革与地方性法规标记（#191）——article-parser 条款级确定性解析（第N条之M/归并/切款）+ version-meta 版本沿革（status/supersededBy 同名多版本标注、computeEffectiveStatus 活链路、documents.publish_date 映射）+ 地方性法规命中带 `localRegulation` 标记（不删除）+ 按层级派生 sourceConfidence
- feat(patent): 结构化抽取输入卫生（#191）——`</`→`<\/` 转义保住 claim-chart 逐字引用契约（"厚度<5mm" 不再失真），`</data>` 伪闭合符仍被 `</` 转义无法逃逸数据段
- feat(lint): 启用 type-aware no-floating-promises + 禁 `child_process.exec`（#173）

### Fix
- fix(patent): 收口 code-review F1–F9（#191）——law_search 同名多版本改「不同法律名」配额、LegalMemoryProvider 渲染补失效/地方性法规复核标注、computeEffectiveStatus/loadLawVersionMeta 检索侧真实接线、extract 死三元收敛（待核验）、cnToArabic 委托 parseCnNumber（万/亿 NaN fail-loud）、knowledge-law-search 8 处近似 SELECT 抽三列常量、零生产接线死导出删除
- fix(knowledge): 补 law_search 版本合并逻辑（同名版本沿革保留但不挤占不同法律）（#191）
- fix(lint): 负控锚定根配置 + ci: pull_request synchronize 刷新 PR 可追溯门禁（#173）

### Refactor
- refactor(patent): C14/C15 代码精炼落地——防御式 empty catch 注释 + 展平嵌套三元 + 查表（#184）
- refactor(patent): 丢弃死契约导出与 flexible-plan 冗余守卫（#172）/ 死类型 re-export（#184）
- refactor: 升级 86 处空泛 catch 注释为 C15 风格 fail-safe 意图注释（#162，#187）
- refactor(telemetry): 收束 B/D 类裸 console 到 createLogger wrapper（#162，#188）
- refactor(adapters): 为三渠道无参 catch 补 fail-safe 意图注释（C16，#189）
- refactor: 消除可移除类型断言（gateway + model，#170/#171）

### Chore
- chore(deps): chokidar 4→5（#179）、@google/genai 2.18.0
- chore(deps-dev): eslint-plugin-react-refresh、typescript-eslint、postcss

### Docs
- docs(techdebt): 记录 C12 workflow/flexible-plan/plantask refinement review（#172）
- docs(standards): 记录 lint safety gates 到 dev-standards（#173）
- docs(patent): 标注 GAP_REASON_LABELS 与 GAP_MAPPINGS 枚举同步约束（C14 审阅建议，#186）

## v0.1.6 - 2026-08-23

> **版本目标（2026-08-23）**：工程化与质量基线固化——development standards 体系落库（#140/#142/#145/#146/#154：`check:skills` 接线进 lint、治理门禁硬化、PR-issue 串联 CI 门禁与 issue 模板），技术债清理批次（P0/P1 修复 #155、i18n 清点 #156、always-on 执行上限接线 #157、不可达 Ollama warm 探针静默 #158、UI LLM 配置类型化 #165、knowledge FTS→LIKE 兜底统一抽取 #167），以及文档同步（gateway 协议 1.2→1.4 + performance review 快照 #166、技术债排期文档 #168）。注：本版面向用户无新增 map / session-graph 功能（v0.1.5 后的 map 插件 #140 与 session-graph 随 #141 一并回滚移除）。

### Feat
- feat(ci): PR-issue 串联门禁与 issue 模板（#154）——PR body/title 需关联 issue 或携带豁免标记
- feat(ui): Synapse-like map 插件（#140）——含 development standards 同步；随后 #141 回滚移除该 map 与 session-graph，故净效果为移除

### Fix
- fix(standards): `check:skills` 接线进 lint 并使其 green（#142）
- fix(standards): 治理门禁硬化与评审修订（#145/#146）——`@ts-ignore` 禁用门禁 + `pnpm check` 配置钉
- fix: 技术债台账 P0/P1 批次——安全与数据一致性修复 + 台账记账（#155）
- fix(ui): 删除弹窗与 LLM 设置提取到 i18n（#156）
- fix(always-on): 执行上限接线 + 未生效配置标记（#157）
- fix(model): 不可达 Ollama warm 探针拒绝静默（#158）

### Refactor
- refactor(ui): onboarding LLM 配置构建器类型化 + 模型加载 A/B effect 统一（#165）
- refactor(knowledge): 抽取共享 FTS→LIKE 兜底编排（FTS5 BM25 phrase → 分词 OR → LIKE 降级，统一 legal/case-law 检索）（#167）

### Docs
- docs(techdebt): 同步 gateway 协议版本（1.2→1.4）与 performance review 快照（#166）
- docs(techdebt): 落技术债后续批次排期文档并接线进台账（#168）

## v0.1.5 - 2026-08-21

> **版本目标（2026-08-21）**：v0.1.4 后的工程固化与能力增强——引入 J-Space workspace ledger 与元认知控制（metacognitive control）、团队成员角色提示注入（#135）、专利并行多源检索与图引擎耗时度量，并落实 C05/C06 代码精炼收口与 code-review 修复。

### Feat
- feat(agent): 引入 J-Space workspace ledger 与控制器工具——core slot 交换 + 不变式强制 + 工作区工具门禁；新增 metacognitive control、broadcast hub 与 bridge-reencode（bridge 重编码触发收窄）
- feat(tool): `workspace_note`/`workspace_ship` 控制器工具 + `scripts/validate-skills.mjs` 扩展（role frontmatter 一致性 + 无版本营销话术 + 同族角色结构化校验）
- feat(team): 成员回合注入角色 system prompt（#135）——角色立场指令进入成员 turn
- feat(patent): 多源并行检索（nuo + paper）+ 图引擎逐节点耗时度量 + 团队共享证据账本（team-shared evidence ledger + 跨成员冲突检测 + worker 契约绑定角色层级检查 + 归档材料摘要）

### Fix
- fix(agent): workspace ledger 与元认知控制 code-review 修复——core slot 不变式强制 + hasAttemptedMetacognitiveRetry 声明 + 工作区工具门禁收窄
- fix(gateway): 帧解析错误不逃逸 socket 回调（guard frame parse errors）
- fix(team): workerRegistry 经 builtin registry 接线（review findings）+ team-db-v2 迁移断言对齐 v4 基线
- fix(patent): 检索并行化与 ledger 的 code-review 修复（节点耗时聚合/字节序排序/跨库去重）

### Refactor
- refactor(agent): 简化 workspace ledger core slot 交换 + 修剪死 compaction helpers + 加固 ws handler + 丢弃未用诊断
- refactor(context/gateway): 移除死 compaction/budget helpers 与未用配置；清理死字段/冗余 cast；收紧导出
- refactor(patent): ledger 追加与冲突组构建去重 + 检索去重与节点耗时排序简化

### Docs
- docs: 记录 C05/C06 精炼进度 + 事件矩阵重生（gateway/context 行号漂移）

## v0.1.4 - 2026-08-21

> **版本目标（2026-08-21）**：团队编排层 M1-M4 全面落地——durable 成员底座 → 任务池协议 → 事件驱动调度器 → 团队工具面/活动面板/角色资产 → 失败自动转派与域缺口补全；专利决策溯源与实施例覆盖校验（provenance/claim-coverage）；模型层重构与性能优化批次（批 6 收尾）。

### Feat
- feat(agent/team): 团队编排层全链路落地——teams.db 存储层（v1/v2/v3 迁移：tasks/messages/archived_at）+ 成员注册/唤醒/冷恢复（wakeMember/scanTeamMembers/createTeamMember）+ 审批冒泡（TeamApprovalForwarder）+ 事件驱动调度器（锁内原子认领/邮箱优先/并发闸/失败回滚）+ 任务池协议（状态机白名单 + attempt 机制）+ 成员邮箱投递租约（未读/认领/过期释放）+ 失败任务自动转派（maxAttempts 防环）
- feat(tool): 注册 team_* 9 工具（team_create/team_add_member/team_remove_member/team_create_task/team_update_task/team_reassign_task/team_send_message/team_status/team_archive）+ ToolDomain 扩展 team/team:manage
- feat(gateway): 协议 1.4 panel_heartbeat——Web 下线判定接线 + SessionPresence 连接活跃追踪（宽限窗 60s）+ 面板数据/操作方法（team_panel_snapshot 快照 + team_tool_call 工具直调）
- feat(ui): 团队活动面板——对话伴随浮层（三态布局 + DAG）+ REST 路由（/api/teams panel/action/heartbeat）+ 概览/成员/任务/事件流视图 + i18n
- feat(agent): 团队角色资产——7 场景角色包与任务 DAG、12 岗 domains 缺口补全（5 岗补 literature、drafter 补 legal+literature）、7 个团队变体角色（domains 含 team）、composition 角色化、skills/patent-teams 嵌套目录角色装配
- feat(patent): 决策溯源与实施例覆盖——provenance 存储底座（PROVENANCE_DB）+ 图节点决策链溯源（wrapGraphBuilder）+ worker 执行溯源 + 审批门溯源旁路与 runId 实例化 + 审批审计全局库落盘（output_gate）+ provenance 审计导出（csv/json）+ claim-coverage 纯函数校验与实施例骨架解析 + claim-embodiment-mapper 原子 + drafting 链路实施例覆盖校验接入
- feat(patent): 文书排版 v2——模板升级 v2 typography spec + 文书排版调参面板（token 化 + style 覆盖 + 预设持久化 + StylePanelHost 挂载 + i18n）
- feat(model): DeepSeek prompt cache 命中量采集

### Fixed
- fix(agent/team): 团队编排 code-review 修复——C1 锁防御/I1 可观测/I2 task_failed 补发/I3 依赖环检测 + M2 最终审查（stranded 锁内 invalidate + re-claim 有界 + 冷恢复审批冒泡）+ 集成全链修复（回合内锁死锁/claimed→completed 迁移/warm 续派竞态）+ modelRoute 守卫收紧 + 自动转派重置 + 归档原子化
- fix(knowledge): 语义路 ready 门/判例召回回退/kg 守卫 + 判例 LIKE 兜底超长模式优雅降级
- fix(session): transcript 读/写/投影三模块回归修复
- fix(memory): 空 LLM 抽取响应跳过 dream steps
- fix(plugin): PluginCommandLoader frontmatter 改 yaml 解析（多行 systemPrompt/数组字段不再截断）+ 解析失败补 warn 与降级测试
- fix(tokenizer/win): 病态采样样本降至 512 字符 + Windows 平台兼容（路径分隔符统一/EBUSY 句柄释放/CRLF 容错/测试适配）（#128/#129）
- fix(weixin): 轮询失败指数退避 + 日志限流 + ChannelLogger debug 降噪级字段
- fix(test): llm-replay fixture 重录——document_style 工具条件注册 + 录制/重放工具集对齐（M3-T16 收尾）

### Perf
- perf(session): transcript 写缓冲合并落盘 + 投影/构建缓存与单调游标 + tail-append 增量读取 + 向量检索异步预热 + 会话摘要/重放零依赖优化
- perf(ui): P3 流式 tick 重派生消除（单调游标/有序归并/增量缓存/前缀和）+ 草稿持久化防抖 + 轮询降频
- perf(knowledge): 判例 LIKE 兜底两阶段化（title 直查 + 受限 content 扫描）
- perf(patent): activity 表补 case_id 索引（provenance 按案卷查询加速）
- perf: 批 6 收尾——DoomLoop 观测截断/扫描延迟/插件指纹缓存/事件总线缓冲/审计非阻塞/prepare 缓存

### Refactor
- refactor(shared): 统一环境变量解析/重试退避/路径工具 + prepareCached 收敛共享 + truncateUtf8 导出复用 + 合并重复 bounded int env 解析器
- refactor(model): 提取共享 OpenAI 模型目录/流式调试重试助手/统一 balanced JSON 解析 + 清理死导出/冗余 cast + thinking effort 映射 if/else 化
- refactor(patent/team): 溯源收集与覆盖矩阵简化 + 文书排版面板精简 + 团队编排层死代码清理与重复实现提取

### Test
- test(agent/team): 团队编排故障注入验证矩阵 8 场景 + 自动转派集成 + stress 场景 9/10 + 事件矩阵 task_retried + 事务回滚用例
- test(model): 锁定 parseTextToolCalls 解析行为
- test(shared): 锁定环境变量解析与重试退避等价性
- test(patent): 内置原子注册断言补 claim-embodiment-mapper（T7 遗留）
- test(gateway): 帧级 presence touch/close 接线测试

### Docs
- docs: 多智能体团队调研报告与 3 篇分题笔记 + 事件矩阵再生成 + C03/C04/C42 日常卡片/代码精炼终审报告 + 技术债报告 2026-08-20 注记 + bitfun integration plan + M1-M4 实施计划/设计文档

## v0.1.3 - 2026-08-19

> **版本目标（2026-08-19）**：v0.1.2 发布后的工程固化——落实 code-review 确认的 15 项发现（#123）、修复 patent workflow 一致性缺陷（#124）、引入多智能体团队编排设计文档（#125），为下一阶段大功能（agent teams）建立稳定基线。

### Fixed
- fix(agent): 落实 code-review 确认的 15 项发现（#123）——subagent 默认模型配置（上游 #510 移植：pilot config 解析 `subagents.default` + `SubAgentSession` 应用 subagentModel 覆盖并补 `isSubagent: true` + tokenCapManager subagent baseline）；长模型流中断恢复链（#511 移植：StreamingCheckpoint 中断元数据、两级恢复上限、半截工具调用/文本不回写、取消路径不暴露部分调用）；压缩保留用户请求锚点（#513 移植）+ OpenAI 计数修正（#497）；大附件会话边界加固（#499 摘取：元数据快照标记 + 分块扫描兜底）；压缩锚点查找函数统一（共享导出，移除未消费的 checkpoint summary 收集）
- fix(patent): 修复 disclosure consistency 原子缺失与 retry 回退缺陷（#124，code-review F1-F5）——`patent_disclosure_v1` manifest 补 consistency 原子、graph adapter 输出键对齐、`patent_workflow_run` retry 回退缺陷修复、新增 signal 与工作流回退测试

### Docs
- docs(research): 多智能体团队调研报告与 3 篇分题笔记（agent OS 开源生态 / DSH 生态 / 多智能体框架）
- docs(agent): 团队编排层设计文档（durable 成员底座 + 任务池协议 + 活动面板）+ 设计修订（评审 14 项问题：执行路径/转录隔离/审批转发层等）+ M1 durable 成员底座实施计划

### Chore
- chore: 忽略 superpowers 技能本地工作数据（.superpowers/）

## v0.1.2 - 2026-08-18

> **版本目标（2026-08-18）**：专利创造性判断（A22.3 三步法）质量优化 P0+P1+P2 落地（`docs/patent-inventiveness-optimization-plan.md`）——检索反思回路、LLM 节点韧性、对比文件公开日、D2 组合建模、引用真实性硬校验、结论方向指标与 a22.3 专属基准，以及 P2 批次的并行化/模型分层、IPC 领域注入、LLM Judge 双轨与 HITL 反馈回流。另含申请撰写 SOP 可执行化（#112-#115 四迭代，随本版发布，见条目末尾小节）。

### Feat
- feat(patent): 创造性图检索反思回路——`recall_check` 覆盖度检查 + `refine_query` 确定性补检（最多 2 次重检，降级/解析失败直接放行）+ union 多轮去重 + `converge_prior_art` top-N 收敛；`patent_workflow_run` 新增 `retrievalRounds`（缺省 2，0 = 关闭回路保持旧行为）
- feat(patent): `llmNode` 重试 + JSON required 校验——`maxAttempts`/`timeoutMs`（`Promise.race` 超时，不扩展 `callLLM` 接口），瞬时错误与结构化输出校验失败自动重试，耗尽才降级
- feat(patent): `prior_art` 携带公开日（`publication_date` 透传）+ `closest` 逐篇标注公开日并判断是否早于申请日/优先权日；`build_query` 检索式带申请日时间基准（`after:YYYYMMDD`）
- feat(patent): `combination`（D2 组合）节点——组合动机/技术障碍/反向教导（teaching away）显式建模，输出拼接 hint/conclude 论证
- feat(patent): `citation_gate` 引用真实性校验——结论引用（专利号/文档标识）与检索结果比对，未接地引用经 `ruleGateNode(precomputedFailures)` 并入规则门（既有 pass → needs_revision，blocked/needs_revision 保持；novelty/enablement 不传行为不变）
- feat(patent): `conclusion_direction` 结论方向指标（只认 `结论：具备创造性`/`结论：不具备创造性` 单行标记，旧 suite 恒为 1）+ a22.3 专属基准 fixture（10 条，具备/不具备各 ≥3）
- fix(patent): `patent-eval.mjs` graph 模式 provider 变量遮蔽 + 模型不支持 structured output 时降级为普通调用（prompt 内嵌 JSON 要求）
- feat(patent): P2-1 并行化 + 模型分层——hint/secondary 同超步并行（SuperStep fan-out）；9 个 LLM 节点 `modelHint` 标识（cheap×4 / strong×5）经 `StageProvider.callLLM` 透传，`buildWorkflowProvider({ modelHints })` 按节点映射模型，未配置时行为不变
- feat(patent): P2-2 IPC 领域知识注入——`domain_inject` 确定性节点经 `classifyIpc` 把命中部的 `inventivenessFocus`（化学"预料不到的技术效果"等）注入 closest/diff/hint 提示；领域规则包（medical/mechanical/inventiveness.yaml）复用不重复实现
- feat(patent): P2-3 LLM Judge 双轨——`patent_workflow_run({ judgeSamples })` 对结论报告打 0-1 分（N 次采样中位数）附结果尾部，仅参考不改变规则门判级，缺省关闭
- feat(patent): P2-4 HITL 反馈回流——读侧已接线：`patent_workflow_run`（graph=inventiveness + caseId）读取 `data/cases/<caseId>/inventiveness-feedback.jsonl` 历史反馈注入 conclude 提示（仅提示，不强制）；写侧为宿主接线点：`PatentOutputGate.onDecisionFeedback` 回调暴露审批 modified/rejected 的 `ApprovalRecord`（`feedback/inventiveness-feedback.ts` 纯函数 + paths 约定已就绪，gateway 审批上下文暂无 caseId，生产接线待宿主侧落地）

### Test
- 新增 44 个测试：`graph/llm-node.spec.ts`（重试/超时/校验/降级）、`graph/citation-check.spec.ts`（引用提取/接地/合并规则）、`patent/metrics.spec.ts`（结论方向指标）、`data/nuo/searchProvider.spec.ts`（公开日透传）、domains.spec/patentWorkflowRun.spec 增补回路与工具开关断言
- P2 新增：`feedback/inventiveness-feedback.spec.ts`（回流闭环）、output-gate 决策反馈回调、domains.spec 并行/模型分层/领域注入、patentWorkflowRun.spec Judge 双轨与反馈注入
- 重录 `tests/fixtures/llm-replay/deepseek-v4-flash-basic`（工具 schema 变更后按显式流程重录，重放测试恢复通过）

### Feat — 申请撰写 SOP 可执行化（#112-#115）
- feat(patent): `patent_drafting_v1` 撰写 manifest（22 阶段，映射 `prosecution-draft.yaml` 12 步 SOP）——PFE 提取→HITL 确认解构→检索→检索质量门→逐特征对比→充分公开审查→`draft-claims`→`draft-spec`→反套话门→HITL 定稿；`patent_workflow_run(manifestId="patent_drafting_v1")` 一键执行，工具收尾自动跑确定性规则门
- feat(patent): 新原子 `draft-spec`（说明书七部分 LLM 撰写 + `validateDraftSpec` 确定性校验：章节完整性/效果定量/数值范围端点+中间值/名称长度）、`quality-gate`（`checkSearchQuality` 检索门槛：对比文件≥3 篇/相关度 X·Y·A 标注/全文≥2 篇/布尔+IPC 检索式）、`slop-gate`（slop-engine 5 维评分，总分<35 判需修订）；内置原子 11→14
- feat(patent): manifest 路径 HITL 断点续跑——`JsonFileManifestCheckpointStore` 每阶段落盘（`<caseDir>/workflow-runs/`），`resumeCheckpointId` 续跑跳过已完成阶段（LLM 副作用不重放），`approveStageIds` 批准审批门后继续
- feat(patent): worker 契约接入执行引擎——`WorkflowStage.worker` 声明后产出经 `validateWorkerOutput` 校验（`workerValidation` 附结果，仅提示不改变 degraded 判定），`WorkerMonitor` 记录真实运行统计；撰写 manifest 的 search 阶段标注 `patent-search-commander` 契约
- feat(patent): subagent_type 别名映射 8 条（cap01 手册下划线名 `technical_analyzer` 等 → 真实注册 kebab 角色 `patent-analyzer` 等），旧命名照常可调度
- feat(patent): 新增 3 个 provision 条款角色 SKILL.md（`provision-disclosure` P-A05 / `provision-drafting-claims` P-D01 / `provision-drafting-spec` P-D02，type: role 可经 `agent` 调度）
- feat(patent): SOP 治理双门禁——`check:patent-sop`（`scripts/check-patent-sop-references.mjs` 校验手册/YAML 引用的工具/角色/worker/manifest/原子五类真实存在，幽灵引用即红）+ `check:patent-workflow-docs`（`scripts/gen-patent-workflow-docs.ts` 以 `builtinPatentManifests` 为唯一真相生成 `assets/workflows/patent/generated/*.yaml` 人读快照，幂等校验）；均挂根 lint
- docs(patent): CAP01 编排手册修订——§2 意图路由表加 manifestId 列（撰写→`patent_drafting_v1`）；§3.5 改 kebab 注册名+别名说明；6 个幽灵工具（`plan_workflow`/`suggest_checkers`/`run_checker_review`/`list_checkers`/`list_workers`/`run_patent_rules`/`tool_search`）替换为真实工具（`patent_workflow_run`/`flexible_plan`/`patent_eval`/`rule_check`/`mcp_status` 等）

### Test — 撰写 SOP 可执行化
- 新增 `tests/patent/drafting-sop.spec.ts`（17 用例：原子契约/行为/纯函数三态/manifest 结构/全链路跑通至审批门中断）、`tests/patent/workflow-resume.spec.ts`（7 用例：断点续跑不重放 LLM/审批门放行续跑/checkpoint 往返/worker 契约三态/monitor 统计）、`tests/patent/drafting-sop-fullrun.spec.ts`（2 用例：mock provider + 批准全部审批门 → 22 阶段完整跑通，撰写产物断言）
- `tests/test-support/llm-replay-drafting.spec.ts` 重放骨架（真实 key 录制 fixture 缺失时跳过，录制后自动生效；录制流程注释于文件头）
- `tests/skills/patent-roles.spec.ts` SKILLS_ROOT 路径修复（`findRepoRoot` 向上定位仓库根，兼容源/dist 双布局，18 个 ENOENT 失败转绿）
- 修复：工具 inputSchema 描述性改动不再破坏 llm-replay fixture 请求键（`resumeCheckpointId` 描述恢复原样，说明移入工具 description——`toolSchemaDigest` 含 inputSchema，改后须重录 fixture）

## v0.1.1 - 2026-08-17

> **版本目标（2026-08-17）**：首个 Beta（0.1.0）之后的工程质量与性能迭代版本——巨无霸函数拆解专项（轨道 A/B）全部收尾、edgeclaw-memory-core 拆解与 lint 开闸、`as never` 类型逃逸批量清理、性能两批卡点修复，另含专利搜索与下载模块优化 Sprint 1-3。

### Refactor
- 拆解专项轨道 A 收尾：workflow 目录化（signal/executor 下沉）、legal-search 拆 4 纯件、kg-store 3 子模块、McpClient 收口为纯门面（operations/connection/errors/toolSpec/transport 下沉）、InProcessGateway 四轮下沉（~2344→1057 行，toolResultSanitize / providerError / normalizers / eventMapping / telemetry / attachments 6 模块）
- 拆解专项轨道 B 收尾：`ui/server/index.js` 3845→244 行，12 个新模块（websocket/{broadcast,chat,shell}、services/{filesystem,uploads,projects-watcher,rate-limit,server-boot}、routes/{system,project-sessions,project-files,project-preview,project-uploads,token-usage}）；冒烟修复分片运行时缺陷后二次精简
- edgeclaw-memory-core：5 大文件拆解 + llm-extraction 类方法级拆分（G8）+ 孤儿导出清理 + lint 开闸（清 132 处未使用 import/死代码）+ 测试纳入 typecheck
- ui/server 深层 import 收口到 src barrel（14 处）+ 边界门禁脚本鲁棒性增强（`check-ui-server-boundary.mjs`：注释/字符串剥离 + .cjs 覆盖 + 白名单自检）
- 桌面端 verify-dmg / verify-installer 精简（端口函数统一 + 死代码/重复检查删除）

### Perf
- 第一批性能卡点修复：token 计数缓存 + 统计异步落盘 + 流式数组累积（#105）
- 第二、三批性能卡点修复：随机采样/LRU/token 增量/静态资产/重连清理/异步 IO/prepare 缓存/分页/日志/基准门禁（#106）

### Feat
- 专利搜索与下载模块优化 Sprint 1-3 全量落地（16 任务）（#101）

### Test
- 移除 `as never` 类型逃逸共 137 处（分散测试 20 + patent 域 31 + toolContext 10 + output-schema 8 + session 16 + file-memory 18 + edgeclaw 27 + egoBrowser 7）
- InProcessGateway 前置伪测试治理：submitTurn 核心路径盲区测试、prepare_weixin_login 伪测试改行为断言；memory.js 设计标注 + memory-core 测试增强（债务 Tier1 风险消除）

### Fixed
- ui/server 分片引入的运行时缺陷：缺 import / barrel 缺失导出 `isVisibleFailureAgentStatus`（ui/server 启动即崩）
- verify-dmg 检查 `SATI_DESKTOP` 守卫的新位置（server/services/server-boot.js）

### Docs
- 拆解专项计划/进度/收尾文档更新（轨道 A/B 完成注记、ui/server-unused-import-cleanup-plan、拆解专项残留引用清理）

## v0.1.0 - 2026-08-16

> **版本目标（2026-08-16）**：**首个测试版（Beta）里程碑**——版本号从 0.0.x 跃迁到 0.1.0，宣告功能面成型、进入公开测试阶段（原规划的 v0.0.30 内容并入本版）。本版落地 nuo 专利规则激活专项：把 96 条沉睡的确定性专利规则（XiaoNuo 移植）激活为生产能力，接入 `rule_check` 显式自检（A 链）与规则驱动输出门禁（B 链）；附 31 条 `action: block` 逐条评审与降级补丁。

### Added
- **nuo 规则激活评审**：31 条 `action: block` 逐条评审（样本验证实证 3 处 keyword 误伤）——2 保留 block（占位专利号/编造案号，零误伤）、1 降 review、15 降 warn（完整性提醒）、13 降 log（语义弱/过宽/重复）；48 warn + 17 log 批量复核全量接入。评审结论落 `rules/README.md`，机器可读权威落 `rules/patent/activation-overrides.yaml`（轻量补丁，加载时字段级覆盖 action）
- **A 链（`rule_check` 显式自检）**：新增 `scope=patent-full` = compliance + nuo 全量（100 条，经 override 降级后 2 block / 2 review / 66 warn / 30 log）；存量 `scope=patent` 保持 4 条不变；`loadPatentFullRuleSet()`（显式 nuo 清单，规避 evidence-rules/synonyms 等非宪法资产误加载）+ `loadActivationOverrides()` + `applyRuleOverrides()`（字段级合并，与整条覆盖的 `mergeRuleSets` 互补）
- **B 链（规则驱动输出门禁）**：`RuleOutputGate` 首次接入生产输出路径——`PatentOutputGate` 内部集成可选 `ruleGate`（两段式串接：关键词门禁 → 规则门禁），block/review 命中复用既有 `GatewayApprovalBus` 审批闭环（挂起可放行/拒绝），warn 命中追加合规提示；`selectGateRules()` 只保留「出现即违规」的 keyword_blocklist 规则（nuo 9 条，排除 compliance PAT-* 与 structural_analysis）；`PendingPatentMessage.ruleViolations` 供审批 UI 展示规则依据

### Docs
- `docs/nuo-rules-activation-plan.md`（专项实施计划：调研/评审/三链接线/实证修正/验收）
- `rules/README.md` 新增「nuo 规则激活评审（2026-08-16）」章节（31 条逐条结论表 + 样本验证记录 + 4 项遗留）
- `docs/technical-debt-report.md` 中期项 #9 勾选完成

### Test
- 新增 `tests/rule/patent-full-rule-set.spec.ts`（7 用例：规则数/降级生效/字段级合并/目录容错）+ `tests/patent/output-gate-rule.spec.ts`（6 用例：block 挂起/warn 提示/零污染/降级放行/两段式串接）；patent 域 355 + rule 域 104 用例全绿

## v0.0.29 - 2026-08-16

> **版本目标（2026-08-16）**：deepseek-harness 优秀设计引入进入阶段四并全部落地（两个迭代 T1–T10）——测试可验证性（LLM 重放）、请求可重建（request invariant）、凭证双码、工具 outputSchema 强制、durable 边界、跨进程任务续算；另落地专利文档渲染管线与 cron 加固。

### Added
- **阶段四迭代一（测试与请求可验证性）**：LLM 重放测试基础设施（`src/test-support/llm-replay/`：record/replay/sidecar 注入/`assertConsumed` + `scripts/record-llm-replay.ts`），无 API key 走完整 agent 回路；`request_header` 快照条目（log-only，记 digest 不记正文）+ `requestInvariant` 重建对拍器（`SATI_VERIFY_REQUEST_RECONSTRUCTION`）；凭证双错误码 `MISSING_CREDENTIAL` / `INVALID_CREDENTIAL`（`assertUsableCredential`）；工具 canonical `outputSchema` 强制校验（`TOOL_OUTPUT_SCHEMA_MISMATCH`）与注册表 `requireOutputSchema` 选项
- **阶段四迭代二（门禁与工具卫生）**：`resolveModelInfo` 统一能力解析（entry→catalog→默认 + 来源标注）+ `assertInputModality` 模态门禁（analyze_patent_figure 显式 image 门禁）；durable 边界检查点（`flushCheckpoint` + 工具副作用前 checkpoint fail-closed + 稳定 `retryId` + 孤儿 turn `interrupted` 收尾）；文件观测三态（`src/tool/builtin/filesystem/observation.ts`，稳定错误码 `file_not_observed` / `file_stale_version`）；工具超时强制（`SatiToolDefinition.timeoutMs` + signal 熔合 + `TOOL_TIMEOUT`）+ 连续重复工具软提醒（`repeatToolReminder`）；配置 last-good-facts 显式化 + 持续坏配置周期告警；事件生产者/消费者矩阵生成器（`scripts/gen-event-matrix.ts` + `--check` 挂 lint 门禁 + `docs/event-producer-consumer.md` 生成物）
- **T9 收尾（outputSchema 全覆盖）**：全部内置工具声明 `outputSchema` 成功契约（46 个默认工具 + 条件注册工具 memory×6/task×5/read_skill），`createBuiltinRegistry` 开启 `requireOutputSchema: true`（新工具未声明即注册期 fail-loud）
- **跨进程任务续算**：`TaskResumeScanner` 启动扫描 (a) 形态断点（`request_header` 后无 durable 消息）→ 经 `gateway.submitTurn` 自动续算；重试轨迹 `retry_schedule` 条目进 transcript 权威序列（log-only）+ `policyKey`；`SATI_TASK_RESUME_ENABLED` 开关（默认开）；详见 `docs/cross-process-retry-resume-plan.md`
- **真实模型 LLM-replay fixture**：DeepSeek v4 flash 真实会话录制（纯问答，无工具调用）入库 `tests/fixtures/llm-replay/deepseek-v4-flash-basic/`，CI 无 key 重放完整 AgentLoop 回路（`llm-replay-real.spec.ts`）
- **专利文档渲染管线**：`src/patent/document/`（templateResolver/brandInjector/pdfRenderer）+ `render_patent_document` 内置工具（domain: patent），5 个专利文书模板（可专利性意见/检索报告/OA答复/权利要求+说明书/无效意见），品牌 CSS 变量注入（theme.json 覆盖），HTML 落盘 + 可选 Chrome headless 打印 PDF；`assets/templates/patent/` 模板资产（build 拷贝）
- **cron 加固**：revision 乐观并发（写回 CAS 409 `CONFIG_CONFLICT`）+ 闰日调度 + cron turn 事件桥接 web chat + 编辑冲突错误本地化

### Changed
- `SatiJsonSchema.additionalProperties` 扩展支持 schema 对象（嵌套约束）
- skills：docx 技能采用上游 understand→build→review 工作流；pdf/pptx/spreadsheets 迁移 `SKILL_ROOT` 占位符；docx deliver 相对输出解析到 `.sati` workspace 布局；清理剩余 PilotDeck 品牌残留
- 事件矩阵启发式精化：消费者列补事件流消费点（`for await` 语汇流）、产/消同源重复归零、GatewayEvent 家族补入（43→62 行）

### Fixed
- 文档渲染管线错误加固（render 错误兜底 + 桌面打包对齐）
- UI：陈旧动态 chunk 崩溃恢复（reloadOnChunkError）、gateway 状态不可用时保持 active session、cron revision 编辑接线到 API 面
- 桌面端 L1 验证步骤 4b/4c/5 此前从未实际执行的问题
- 移除 UI 死文件并标注 v1/v2 命名；nanoid override 升级至 3.3.18

### Perf
- Windows 桌面打包从 40–90 分钟降至约 4 分钟（`apps/desktop/scripts/build-win.bat` 等，详见 `docs/windows-packaging-speed-plan.md`）

### Test
- 新增 phase4 测试 70+ 用例（llm-replay 8 + request-invariant 6 + credential-codes 6 + output-schema-validation 7 + output-schema-batch 5 + resolve-model-info + tool-timeout 6 + repeat-tool-reminder 4 + interrupted-turn 6 + retry-scope/state + env-hooks 等）+ 文档渲染（293 行 spec）+ 跨进程续算（T-A/T-B 9 + T-C 7）全绿；全量后端测试 2792 pass

### Docs
- `docs/deepseek-harness-phase4-plan.md`（阶段四实施文档：调研/任务/实施结果/Code Review 处置/遗留项落地）
- `docs/cross-process-retry-resume-plan.md`（跨进程续算专项计划 v0.2 + 实施结果）
- `docs/event-producer-consumer.md`（事件矩阵生成物，重新生成）
- 记录 2026-08-14 债务清理审计（`docs/technical-debt-report.md`）

## v0.0.28 - 2026-08-14

> **版本目标（2026-08-14）**：以内部工程质量迭代为主——AgentLoop 核心重构（模块化拆解 + 遮蔽式压缩重放 + Web 消息投影收敛）与权限守卫体系落地，spill 溢出存储运维补强，TRIZ 确定性查表与 claim-chart 校验收尾加固。

### Refactor
- AgentLoop 模块化拆解：4685 行巨型循环拆分为 8 个独立模块（messages / modelErrors / subagentExecutor / tokenCapManager / toolContext / toolFailure / turnRuntimeState / misc），各模块配套独立单测
- 遮蔽式压缩重放（shadowed compaction replay）：压缩历史完整重放 + Web 消息投影收敛（`injectWebMessages` / `readSessionMessages` / `webMessageFlatten`），UI 新增压缩边界渲染组件 `CompactBoundaryRow`
- 权限守卫体系：`ToolGuard` / `ToolGuardRegistry` 注册机制 + `PermissionRuntime` 接线

### Added
- spill 溢出存储补强：`ToolResultsCleanup` 孤儿目录回收（gateway 启动时清理无对应 transcript 且超 30 天 mtime 的 `.sati/tool-results/` 目录）+ `scripts/trim-tool-results.ts` 手动治理 + 直调路径 `maxResultBytes` 截断兜底

### Fixed
- MiniMax / Google provider 配置与官方文档对齐（含 onboarding 同步）
- 模型选择器空引用防护 + DeepSeek 默认模型修正
- claim-chart 三关校验加固（chart 原子字段级防御 / element-validator 空白剥离 / pin-cite 补强）与持久化完善
- TRIZ 确定性查表接入 execute 并收敛触发词（此前仅数据组件）
- 桌面端 L3 发布 gate 断链清理 + Windows 构建/签名脚本硬化（build-win / publish-win / verify-signature-win / release-l3）

### Docs
- `docs/agentloop-refactor-plan.md` + DeepSeek harness 两阶段计划（phase1 / phase2）

## v0.0.27 - 2026-08-13

> **版本目标（2026-08-13）**：继续增强专利业务处理能力——落地权利要求对照图（claim-chart）全链路与 TRIZ 方法论组件，精修附图/检索提示词，扩展多模态路由与国产模型支持。

### Added
- claim-chart 权利要求对照图全链路：协议层（要素/行/gap/模式）、要素校验器（verbatim 子串 + 编号连续性）、映射状态机（场景合法性 + 新颖性/区别特征推导）、gap 检测器（缺口聚合/排序/建议动作）、pin-cite 校验器（格式 + 段号存在性 + quote 子串）、`build-claim-chart` 原子（LLM 拆分 + 三关校验 + 打回重做 + gap 检测）、`claim_chart_build` 工具（domain: patent，落盘路径透出）、持久化与 markdown/json 双产物渲染
- 4 个内置 manifest 接入五场景（可专利性/OA答复/无效复审/侵权），`chart_mode`/审批断言补全（T12 收尾）
- TRIZ 方法论组件：40 发明原理 + 39×39 矛盾矩阵查表（Altshuller 经典矩阵，来源 kamil-szczepanik/TRIZ-Agents）+ 专利场景落点
- 路由设置新增多模态模型选择项 + 模型下拉图标标注；媒体重路由纯函数化 + `fallback.media` 多模态候选键
- 模型设置内置 DeepSeek/Kimi/GLM 等国产模型并置顶，onboarding 默认 DeepSeek

### Fixed
- claim-chart target 字段归一化（source_path/product）+ 引用完整性校验
- 附图提示词精修（标号谨慎/图面证据粒度）+ JSON 自愈 + 工具审计字段
- TRIZ 矩阵回归纯 XLS 1190 格（移除无来源单值格）+ prompt 行列语义修正 + 计数断言
- element-validator 剥离空白比较防换行误报；claim-chart store chartId 安全校验
- 桌面端：Windows 打包后重建 pnpm junction 修复本地服务启动失败；build-win.bat 编码与延迟展开 bug 修复；bundle 排除 `@sati` 冗余依赖

### Docs
- M-Cube 多模态深度研究 + 路由/提示词落地方案文档
- claim-chart + TRIZ 实现计划（12 任务 TDD）与内核/设计文档（按代码架构审阅修订）

## v0.0.26 - 2026-08-13

> **迭代基准（2026-08-13）**：v0.0.25 实测使用效果良好，作为体验基线；后续迭代版本须以不低于 v0.0.25 的稳定性与使用体验为基准。

### Added
- Cron 计划配置 UI（对齐 PilotDeck #482）：Recurring 支持每日/每周/每月/每年快捷计划（周几多选、每月几号、月份）与自定义五字段 cron 表达式（带校验）；任务编辑（表单回填 + 保存，running 任务禁止编辑）；删除增加行内两态确认；`cron_update` 网关方法（`src/cron` + gateway 桥 + `PUT /api/always-on/cron-jobs/:taskId`）

### Changed
- 品牌清理收尾：移除 pilotdeck 死代码桥/配置/hook（11 文件，4211 行）、历史消息 provider 标签统一为 "sati"、品牌前兼容 shim 标记 `legacy(pre-rebrand)`、清理注释与文档中过时 pilotdeck 引用
- pnpm overrides 加固传递依赖（audit 27 → 1）
- 桌面端日志超过 20MB 自动轮转归档

### Fixed
- 代理不可达时回退直连 fetch（`src/cli/proxy.ts` + `ui/server/utils/proxy.js` 双端）
- clawhub CLI 定位脱离桌面端最小 GUI PATH
- reasoning 模型显式 temperature 省略，修复会话标题与 Dream 400 错误
- always-on trigger 未启用时输出告警，避免常驻执行静默失效

### Perf
- 知识库检索优化与可观测性补齐（H1-H6 高优先级建议）
- always-on gate blocked 等调度噪音降 debug，SATI_DEBUG 门控
- router autoOrch/policy_skip/token-saver 噪音降 debug

### Test
- 新增 history-frame provider 契约测试（`tests/web/history-frame-provider.spec.ts`）

### Docs
- 修正计划文档计数与悬空 env.ts 引用；记录 2026-08-13 技术债清理与 ui-source keep 决策（`docs/technical-debt-report.md`）
- 知识库系统研究报告（架构/验证/性能/对标/建议）；删除高优先级建议重复标题

## v0.0.25 - 2026-08-12

### Added
- personal_note 语义召回 + embeddings int8 双格式 + chunks 压缩
- ego-browser 深度集成：egoSession 统一封装 + `patent_pdf_download` 下载拦截工具
- 跨平台浏览器后端抽象与级联降级路由
- google-patents learnings 站点包与安装脚本

### Fixed
- knowledge 审查修复：损坏 gzip 兜底 / 向量行防御 / 矩阵缓存失效 / 迁移原子化
- embedding 一致性自检不再阻塞 gateway 启动
- `patent_pdf_download` 统一拦截与 fetch 回退修复
- pdfjs-dist wasmUrl 配置（JBIG2/OpenJPEG/QCMS 解码）并同步测试 mock

### Docs
- 新增 THIRD_PARTY_NOTICES；项目文档同步至 v0.0.24 实际代码状态
- 专利检索与下载优先级统一为本地浏览器优先；跨平台浏览器自动化方案与 POC 报告
- CONTRIBUTING 增加测试运行指引

## v0.0.24 - 2026-08-11

### Added
- 输出门禁 HITL 审批闭环：审批门放行（`approvePendingOutput` / `rejectPendingOutput`）+ gateway 审批命令（`approvalDecide`，协议 1.2 新增可选方法）+ UI 审批卡片（`approval_pending` 事件）；`GatewayApprovalBus` 按 sessionKey 组织挂起条目
- HITL P1 收尾：`flexible_plan` 工具（阶段级计划增删改的显式工具入口）+ plantask 语义强制 + workflow 人工检查点

### Changed
- 移除 README 中过时的 WorkSpace 定位段落
- UI 统一 WebSocket 消息类型（`WsMessage`）并清理消费方 any；chat 工具渲染 / settings 配置聚合 any 清理
- rerank 默认 tei 风格遇到 oMLX 422 时自动降级 jina 重试；检索/点查加 LRU 缓存 + 并发合并，消除重复 ego-browser 调用

### Perf
- 批量下载改单会话提取 + 并发流式写盘

### Fixed
- 批量下载 tab 复用 URL 校验 + rerank 降级独立超时预算
- 排空测试遗留的 React setImmediate 调度任务，消除 CI unhandled error flake

### Docs
- 新增 THIRD_PARTY_NOTICES

## v0.0.23 - 2026-08-11

### Added
- Pregel graph engine（`src/patent/graph/`）：SuperStep 并行超步 + Reducer 确定性合并 + 条件边 + NodePolicy 重试/超时 + DegradationMark 数据降级 + 超步粒度检查点/resume；`manifestToGraph` 兼容既有 WorkflowManifest 与 10 个内置原子；`domains/` 提供三性领域子图（`buildNoveltyGraph` A22.2 / `buildInventivenessGraph` A22.3 / `buildEnablementGraph` A26.3）；`patent_workflow_run` 新增 `graph` 参数与 `resumeCheckpointId`；`scripts/patent-eval.mjs --mode graph` 跑图 + expected 打分（`pnpm test:patent-eval`）
- 原子化技术问题合规校验：`src/patent/problem/atomicChecker.ts` 四检验（不绑方案 / 单一因果 / 可测效果 / 手段可反推）+ 4 条 `INVENTIVENESS-PROBLEM-*` 规则接入创造性链路（`domain: patent_inventiveness` 双链路自动生效），详见 `docs/problem-atomization-minimal-plan.md`

### Changed
- UI 统一 WebSocket 消息类型（WsMessage）并清理消费方 any

### Fixed
- 语义索引预热关闭竞态收尾与重试

## v0.0.22 - 2026-08-10

### Added
- 补齐 Windows 桌面端（构建/托盘/验证/发布）
- 判例自动注入、知识声明、任务意图限额、项目偏好与笔记沉淀（`knowledge_note_save`）
- 吸收 PilotDeck docx skill（docxlib 全套 + 品牌适配）；专利技能补齐知识系统接线与校验规则
- 补齐零测试模块与纯函数层测试覆盖；cron/session/always-on 状态机与存储层测试

### Changed
- UI 依赖大版本升级：Express 4 → 5、React 18 → 19（含 react-i18next 14 → 17）、Tailwind CSS 3 → 4、UI libs / dev tools
- 会话标题跟随用户语言并宽容解析模型输出
- 品牌环境变量读取收敛到 `src/env.ts`（前缀推导 + 特例 override）；执行环境键中性化（WORK_DIR/SESSION_ID/TURN_ID、RPC_*）
- 聊天直连切默认后回退：移除浏览器直连 gateway 路径，聊天统一走 ui/server 中转；WebSocketContext 将 ws 提升为 state；TUI 启动加速（惰性加载 + 远端优先）

### Perf
- 流式帧 latestMessage 短路修复并缓存侧栏会话树；记忆检索 TTL 缓存 + 与 prompt 组装并行（TtlCache 提升至 src/shared）
- always-on run 事件按 runId 复用 fd 的 JSONL 写入器（JsonlRunWriter）；case-law-search 热路径 SQL 预编译
- 会话列表目录快照缓存 + transcript mtime 感知缓存；always-on dashboard 事件聚合 TTL 缓存
- 修复搜索空转与启动加载慢；消除每次 turn 的 ProjectRuntime 重建（Ollama 探测摆动）；KnowledgeEmbeddingSearch 实例缓存

### Fixed
- 新会话 sessionKey 与磁盘文件名编码对齐，修复追问无法发送
- desktop bundle 包含 vendor/ 并移除 zod/hono 排除项；容忍空 provider stub，修复桌面端 Gateway 启动失败
- 语义索引预热在服务关闭时静默退出

## v0.0.20 - 2026-08-07

### Added
- 分层规则包复用体系：`rules/base` + `rules/domains/*` 三层合并加载（base → domains → overrides），项目清单 `.sati/rules.yaml` 装配，`pack.yaml` 包清单 + JSON Schema 校验；`rule_check` 新增 `scope=pack`（缓存按清单 mtime 失效，输出附分层摘要与覆盖审计）；`evaluateText` 新增可选 `domain` 过滤参数
- 创造性判断样板规则入库：base 层 INV-METHOD-001 / INV-EVIDENCE-001，领域层 MECH-INV-001（机械）/ MED-INV-001（医疗）；判例画布全文入库 `assets/patent-rules/inventiveness-canvas.md`
- IPC 分类两级精注入与多重分类并行注入（部级关键词 + 高频大类二级匹配，大类置信度达标时精注入 ipcDetail 卡片）
- 电学附图深度分析（Step3 电学符号识别、校验器与附图说明增强）+ P2 多图一致性、PDF 提取与网表可视化
- 化学式识别能力（RDKit 校验 + VLM 三路流水线 + 防幻觉闭环），`recognize_chemical_structure` 工具
- 弹性计划技术领域基于 IPC 分类自动推断
- 专利能力串联进业务工作流：申请撰写新增附图分析/化学式核验条件步骤与规则门禁收尾步；审查意见答复 CAP02 步接入附图/化学核验、定稿前规则检查；无效答复新增对比文件附图证据固化与创造性论证规则核验；编排器提示词新增内置分析工具目录（§3.6）
- 压缩摘要意图隔离与 compactionId 贯通，UI 透传压缩关联标识
- 收敛后端 no-explicit-any 存量警告并复用共享类型

### Fixed
- judge 调用支持超时中止、失败脱敏诊断与 provider 兼容性

### Changed
- nuo-patent 改为 workspace vendor（`vendor/nuo-patent`），随 sati-main bundle 分发

### Docs
- macOS 打包调研结论入库（`docs/macos-packaging-research.md`）

## v0.0.19 - 2026-08-07

### Added
- 复用 XiaoNuo `knowledge.db` 统一知识库：知识图谱（21.5 万+ 节点）/ 法规 / 判例 / embeddings 语义召回（bge-m3，14.4 万向量）单库接入，零重新构建
- `scripts/trim-knowledge-db.ts`：knowledge.db 裁剪版生成器（默认去 embeddings 7G → ~4.2G，`--no-fts` → ~1.6G）

### Changed
- 默认知识库目录迁移至 `~/.sati/knowledge`（`SATI_KNOWLEDGE_DIR` / `SATI_KNOWLEDGE_DB` 可覆盖）
- 全库异味消债：收敛重复实现并修复运行时隐患
- 依赖版本对齐并新增权限模块测试

### Fixed
- 修复 wiki 语义索引首次全量 embed 阻塞检索
- 修复记忆托管文件路径解析，聊天引用可正确打开 MEMORY.md
- 修复 build-knowledge-vectors 未传输出路径导致写入临时库

### Docs
- 新增知识库复用与检索/反思相关设计文档（`docs/design/import-xiaonuo-*.md`）

## v0.0.18 - 2026-08-06

### Added
- 判例全文检索：`patent_case_search` 内置工具、knowledge.db 接入与 FTS5 共享工具，invalidity/oa-response/agent 接线
- 附图智能分析：`analyze_patent_figure` / `search_patent_figure` 工具与索引持久化，draft/validate 自动附图说明与图文一致性校验
- 本地真实附图基准测试运行器与 ground truth 清单
- 知识库运行时能力自检与 gateway 可观测性出口；知识库能力面板与 embedding 语义增强配置表单
- CLI 支持 --version/--help 参数，避免未知参数静默进入交互模式
- 无效宣告特征化逐特征检索方法论技能（无效证据收集场景）

### Changed
- 修正 CONTRIBUTING.md 桌面端平台支持声明

## v0.0.17 - 2026-08-05

### Added
- Gateway 协议升级至 **1.1**：discovery-plan 协议化（`always_on_list_plans` / `always_on_read_report` / `always_on_list_cycles` / `always_on_archive_cycle` / `always_on_apply_cycle`）+ 浏览器直连聊天（P2b）双轨
- 引入 flexible-plan 层：阶段级生命周期管理（增删改/确认/回退/法条判定挂接），经 `toManifest()` 交 workflow 执行
- `patent_kg_query` 知识图谱查询内置工具；kg-store 支持 OR 分词检索与 FTS LIKE 兜底
- 增强说明书实质校验并接入 wiki 知识检索；专利技能接入知识图谱与 wiki 卡片必查清单
- 专利业务评测集（196 用例，6 类业务）+ 可复用评测脚本 `patent-eval`（真实 LLM + 规则门收口）
- 模型目录与 thinking registry 对齐 2026-08 官方文档（DeepSeek V4、Kimi 等）

### Fixed
- 加固 flexible-plan 状态机与存储层（code review 11 项）、workflow-run 持久化与 Mermaid 转义
- FTS5 不可用时降级 LIKE，避免 law_search 崩溃
- 修复模型选择链路与 runtime-config 端点、恢复侧边栏折叠按钮

### Perf
- 白盒记忆 SQLite 索引与热路径语句缓存；KG 检索语句缓存、批量 IN、键集分页与 trigram 迁移
- 工具注册表排序缓存与工具名索引缓存；预算评估快速通道；工作流并行度上限；cron 精确调度
- literature GET 缓存 LRU 上限与 Accept 键隔离；网关事件流批量发送与认证前帧上限防护
- UI 首屏按需加载、渲染短路与死代码清理

### Changed
- 统一版本管理（`src/version.ts` 向上解析根 package.json，协议版本独立维度）

## v0.0.16 - 2026-08-04

### Added
- 接线 workflow-runs 持久化与 DAG 桥接；新增独立专利创造性 workflow
- 桌面端 UI 全面美化：品牌色体系（正念蓝 `#4f9cff`）+「正念智能体」品牌名统一、侧边栏与输入框交互打磨

### Fixed
- 修复 pnpm workspace 启动并消除 memory-core 构建竞态

### Changed
- 去重 IM 渠道渲染与命令样板
- 清除 PilotDeck 残留并补充项目来源说明；新增桌面端 UI 美化实施概览文档（`overview.md`）

### CI
- 加固依赖安装 fetch 重试，规避 node-gyp 头文件下载偶发超时

## v0.0.15 - 2026-08-03

### Added
- 引入 nuo-patent 数据引擎与专利检索/元数据/法律状态三个内置工具（`patent_search` / `patent_metadata` / `patent_legal_status`）
- 补全 dual-track 确定性规则检查器与 disclosure 管线
- patent-retriever 角色检索方法升级为结构化工具优先
- 引入免费无 key 学术论文检索 `paper_search` / `paper_list_sources`（arXiv / OpenAlex / Semantic Scholar / Crossref）
- 知识系统能力自检与启动诊断、语义召回熔断与检索结果短时缓存；短 query 检索回退最近用户消息
- 角色工具域一致性校验提示

### Fixed
- 加固专利输出门禁（pending 时序、否定语境、中文数字、审批守卫）
- 修复压缩后 token budget 在聊天历史中的展示；恢复 vite 8 (rolldown) 下的生产构建
- 移植上游压缩一致性重构

### Changed
- 拆分压缩引擎并去重 compact budget
- 清理 lint 债务、补充核心子系统测试、同步 i18n
- 依赖升级并加固 audit 配置；强制 Node 22 major runtime
- 移除 `.reasonix` 本地会话索引与死掉的 PilotDeck 遗留文件
- 新增 nuo-patent 数据引擎集成方案文档（`docs/patent-data-layer-integration.md`）

## v0.0.13 - 2026-08-03

### Added
- 内置专利技能迁移：patent-search、google-patents-search、cnipa-query、patent-download 进入 builtin skills
- 新增 ego_browser 内置工具并接入专利检索链路
- MCP 模块完善可运行性：resources/status 工具、instructions 接线与健壮性修复
- 迁移 Mady 专利工作流能力（含审查加固质量门禁）

### Fixed
- gateway spawn 前兜底释放被占用端口，避免端口冲突导致启动失败
- PDF 预览改用 pdfjs-dist legacy 构建，兼容缺少 ES2025 Map API 的环境
- react-dom 与 react 18 对齐，移除已废弃的 xterm 选项
- edgeclaw-memory-core 在 dev/server 入口前重建，避免加载旧产物
- gateway 默认端口从 18789 调整为 19789，避免与 openclaw 冲突

### Changed
- 依赖升级：vite 8.2.0、@vitejs/plugin-react v6、@xterm/xterm 6.0.0、react-dom、@fontsource-variable/inter 5.3.0、string-width 8.2.2 等

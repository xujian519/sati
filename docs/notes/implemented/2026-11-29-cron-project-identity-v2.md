# Agent Note: Cron 项目身份 v2 与跨项目删除保护

Status: implemented

## Problem

Cron 使用 legacy slug 作为项目存储目录。该 slug 会丢失 Unicode、路径分隔语义和 Windows drive，父子目录或不同项目可能共享 `tasks.json`、run history 与 events。共享 store 又缺少任务所有权过滤，导致：

- 一个项目能看到另一个项目的任务；
- 删除时可能先停止其他项目的运行任务；
- legacy 无 projectKey 删除遇到跨项目同 ID 时缺少稳定的 HTTP 冲突语义；
- case-only rename 或 realpath alias 会改变目录归属，单纯换 hash 会让旧任务“消失”。

上游 PilotDeck #764 修复了同一组问题，本次按 Sati 的 CronManager 启动回滚、路由和注册表结构移植。

## Decision

### 完整路径身份与可恢复迁移

Cron 单独使用 `resolveProjectIdentityPath()`：绝对化后经 `realpathSync.native` 解析实际路径，不存在的路径递归解析最近父级并拼回缺失段。存储目录改为 `v2~sha256(identity)`；全局 `createProjectId()` 和聊天存储保持不变。

v1 迁移升级为每次启动都执行的 v2 幂等 reconciliation，复用原有锁、快照和原子写：

- v2 marker 只记录完成时间，不作为跳过条件，因而 alias/case-only rename 后仍能再迁移。
- staging 只追加目标中尚未存在的记录，在目标与 events 落盘前保留源数据；下一次执行补齐缺失部分。
- events 按完整行序列识别已复制内容，保留顺序和合法重复行。
- 无明确 owner 的记录留在源目录；损坏或未知 schema 的 task store 继续 blocked。

### Runtime 与删除所有权

runtime map 以 identity 为 key，另以目录 `dev:ino:birthtimeNs` 索引复用 case-only rename 前已加载的 store；仅当候选目录当前 identity 与请求一致时复用，case-sensitive 文件系统上的不同目录不会合并。Sati 已有的启动失败回滚/重试逻辑保留。

Store 的 get/delete 接受 projectKey 并在 mutation 内校验 owner。Runtime list 过滤其他项目任务；delete 在任何 stop 之前验证归属，并始终使用 runtime 自身 projectKey。Manager 对无 projectKey 的跨项目同 ID 抛 `cron_task_ambiguous`，选定 runtime 后强制回传其 projectKey。

HTTP 的 delete 支持 body/query/legacy 无 projectKey：非法空 projectKey 返回 400，歧义返回 409 与稳定 code `cron_task_ambiguous`；同一映射覆盖 update / run-now / stop，避免同一种歧义在不同端点表现为 500。UI 的删除、立即运行与停止都显式携带所选任务 projectKey。注册表路径解析在 realpath alias 之间优先选择词法精确登记，扫描结束才回退 alias。

迁移在每次启动都执行，但其失败不阻止 cron 启动：锁被占用或上次迁移被强杀留下陈旧锁时，记录一条带后果说明的 warn 并按现有目录结构继续运行，下次启动再次尝试 reconciliation。

## Alternatives considered

- **只把 legacy slug 换成完整路径 SHA256** — 落选：已有任务会留在旧目录且启动后不可见，必须有可恢复迁移。
- **以 v2 marker 永久跳过迁移** — 落选：启动速度快一些，但 case-only rename 后无法发现旧 v2 alias。代价是每次启动都扫描 Cron stores；当前以幂等写入和序列识别控制成本。
- **只在 HTTP 层检查 projectKey** — 落选：工具与 Gateway 调用可绕过 HTTP，且停止发生在删除前，必须在 runtime/store 所有权边界内防护。
- **所有 realpath alias 都取第一个匹配登记** — 落选：case-only rename 后新增精确登记会被旧 alias 永久遮蔽；精确登记必须优先。
- **全局替换 `createProjectId()`** — 落选：会同时改变聊天等既有存储目录，扩大迁移面；本次仅改变 Cron。

## Consequences

Unicode、Windows drive、父子项目和路径别名获得独立且可恢复的 Cron 存储；误放任务不会被其他项目列出、停止或删除。每次 Cron 启动增加一次 reconciliation I/O，这是支持后续路径规范化和崩溃恢复的有意成本；若该次 reconciliation 失败，cron 仍会启动，但尚未迁移的 legacy 目录中的任务在迁移成功前不可见，由 warn 明确记录。大小写相关测试在不支持对应语义的文件系统上显式 skip，不把未实测平台分支呈现为通过。

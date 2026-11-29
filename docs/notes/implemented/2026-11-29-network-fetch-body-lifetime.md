# Agent Note: networkFetch 取消生命周期覆盖响应体

Status: implemented

## Problem

`networkFetch` 在 fetch 返回响应头后立即清理 attempt 的 timeout 与父 abort 转发。此后调用方读取流式 body 时，`timeoutMs` 和父 `AbortSignal` 都已失效；若对端保持连接却不再发送数据，读取可以无限挂起。该缺口影响模型流式请求及所有直接消费 `Response.body` 的调用方。

上游 PilotDeck #702 修复了同一生命周期缺口，本次按 Sati 的错误归一化、retry 和 undici 结构移植。

## Decision

将每次 attempt 的清理收敛为幂等操作：请求失败、重试和无 body 响应立即清理；有 body 且配置了 timeout 或父 signal 的最终响应，把清理权交给受跟踪的 body。

受跟踪 body 使用原 reader 逐块读取，不缓冲整个响应：

- 沿用同一 attempt 的总 timeout，不按 chunk 重置计时。
- timeout 或父 abort 时，以规范化 `NetworkFetchError` 终止外层 stream，并取消原 reader。
- 正常完成、消费者 cancel、原流 error 和 abort 都释放 timer、listener 与 reader lock。
- 以原 Response constructor 替换 body，保留 status/statusText/headers，并递归保留 url/redirected/type/headers/clone；分片、tee 和 backpressure 仍由原生 `clone()` 负责。

`tests/network/fetch.spec.ts` 使用注入 `fetchImpl` 与内存 `ReadableStream` 覆盖响应头后停滞、读取中取消、完成/取消/失败/无 body 清理、重试取消、递归 clone 和增量读取，不依赖外网或真实 HTTP 服务。

## Alternatives considered

- **仅延长 request timer，不包装 body** — 落选：signal abort 可以结束底层请求，但不同 fetch 实现对已返回 Response 的 body 取消语义不一致，也无法统一错误分类与资源释放。
- **只给 `json()` / `text()` 加 Promise race** — 落选：直接读取 `body` 的流式调用方仍无保护，而且 Promise race 本身不会取消上游读取。
- **缓冲完整 body 后返回** — 落选：破坏流式输出、增加内存占用，并让大响应的完成时间改变调用方可见行为。
- **按 chunk 重置 timeout** — 落选：慢速但持续传输的响应会无限延长总时限；本次保持调用方对整次 attempt 的原有预算语义。

## Consequences

响应头之后的停滞现在会按 `network_timeout` 失败，父取消会按 `network_abort` 或原 `NetworkFetchError` 原因传播，并真正取消上游 body。代价是最终 Response 经过一层流与 metadata 包装，必须持续由 clone/增量读取测试守住原生语义。

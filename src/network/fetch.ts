import { computeBackoffDelay } from "../shared/retry/index.js";
import { withDirectProxyFallback } from "./proxyFallback.js";

export type NetworkErrorCode =
  | "network_timeout"
  | "network_dns_error"
  | "network_connection_reset"
  | "network_connection_refused"
  | "network_tls_error"
  | "network_proxy_error"
  | "network_rate_limited"
  | "network_server_error"
  | "network_abort"
  | "network_fetch_failed";

export class NetworkFetchError extends Error {
  readonly name = "NetworkFetchError";

  constructor(
    readonly code: NetworkErrorCode,
    message: string,
    readonly cause?: unknown,
  ) {
    super(message);
  }
}

export type NetworkRetryOptions = {
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  retryOnPost?: boolean;
  retryStatuses?: readonly number[];
};

export type NetworkFetchOptions = {
  timeoutMs?: number;
  signal?: AbortSignal;
  retry?: NetworkRetryOptions;
  fetchImpl?: typeof fetch;
};

const DEFAULT_BASE_DELAY_MS = 1000;
const DEFAULT_MAX_DELAY_MS = 30_000;
const DEFAULT_RETRY_STATUSES = new Set([408, 409, 425, 429, 500, 502, 503, 504]);
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export async function networkFetch(
  input: string | URL | Request,
  init: RequestInit = {},
  options: NetworkFetchOptions = {},
): Promise<Response> {
  const retry = options.retry ?? {};
  const maxRetries = Math.max(0, retry.maxRetries ?? 0);
  const method = resolveMethod(input, init);
  const canRetryMethod = SAFE_METHODS.has(method) || retry.retryOnPost === true;
  const parentSignal = options.signal ?? (init.signal instanceof AbortSignal ? init.signal : undefined);
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const controller = new AbortController();
    const detachAbort = parentSignal ? forwardAbort(parentSignal, controller) : undefined;
    // 注意：不得 unref()——unref 的 timer 在事件循环空转（如 node:test
    // runner）时永不触发，await 会挂起（"Promise resolution is still
    // pending"）。请求完成路径有 clearTimeout 兜底，无需 unref。
    const timeout =
      options.timeoutMs && options.timeoutMs > 0
        ? setTimeout(
            () =>
              controller.abort(
                new NetworkFetchError("network_timeout", `Network request timed out after ${options.timeoutMs}ms.`),
              ),
            options.timeoutMs,
          )
        : undefined;
    const cleanup = () => {
      if (timeout) clearTimeout(timeout);
      detachAbort?.();
    };
    let bodyOwnsCleanup = false;

    try {
      const response = await performFetch(
        input,
        {
          ...init,
          signal: controller.signal,
        },
        options.fetchImpl,
      );

      if (canRetryMethod && attempt < maxRetries && shouldRetryStatus(response.status, retry.retryStatuses)) {
        // 丢弃旧响应体失败不影响重试路径（fail-safe）
        await response.body?.cancel().catch(() => undefined);
        cleanup();
        await delay(resolveRetryDelay(attempt, retry, response.headers.get("retry-after")), parentSignal);
        continue;
      }

      if (!response.body || (!parentSignal && !timeout)) return response;
      const result = trackResponseBody(response, controller.signal, parentSignal, cleanup);
      bodyOwnsCleanup = true;
      return result;
    } catch (error) {
      lastError = error;
      const normalized = normalizeNetworkError(error, controller.signal, parentSignal);
      if (!canRetryMethod || attempt >= maxRetries || !isRetryableNetworkCode(normalized.code)) {
        throw normalized;
      }
      cleanup();
      await delay(resolveRetryDelay(attempt, retry), parentSignal);
    } finally {
      if (!bodyOwnsCleanup) cleanup();
    }
  }

  throw normalizeNetworkError(lastError);
}

// fetch 在响应头到达后即 resolve；让同一次 attempt 的取消作用域延续到
// body 完成、失败或取消，同时保持流式读取，不缓冲整个响应体。
function trackResponseBody(
  response: Response,
  signal: AbortSignal,
  parentSignal: AbortSignal | undefined,
  cleanup: () => void,
): Response {
  const reader = response.body!.getReader();
  let finished = false;
  let streamController: ReadableStreamDefaultController<Uint8Array>;
  const finish = () => {
    if (finished) return;
    finished = true;
    signal.removeEventListener("abort", onAbort);
    cleanup();
  };
  const onAbort = () => {
    if (finished) return;
    const error = normalizeNetworkError(signal.reason, signal, parentSignal);
    streamController.error(error);
    finish();
    void reader
      .cancel(error)
      .catch(() => undefined)
      .then(() => reader.releaseLock());
  };
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      streamController = controller;
      signal.addEventListener("abort", onAbort, { once: true });
      if (signal.aborted) onAbort();
    },
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (finished) return;
        if (done) {
          controller.close();
          finish();
          reader.releaseLock();
        } else {
          controller.enqueue(value);
        }
      } catch (error) {
        if (finished) return;
        controller.error(normalizeNetworkError(error, signal, parentSignal));
        finish();
        reader.releaseLock();
      }
    },
    async cancel(reason) {
      finish();
      try {
        await reader.cancel(reason);
      } finally {
        reader.releaseLock();
      }
    },
  });
  const ResponseClass = response.constructor as typeof Response;
  return preserveResponseMetadata(
    new ResponseClass(body, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    }),
    response,
  );
}

function preserveResponseMetadata(response: Response, source: Response): Response {
  const clone = response.clone.bind(response);
  // 替换 body 不能丢 redirect metadata，也不能把 fetch 的只读 headers
  // 变成可写；clone 必须递归保留同样的元数据。
  Object.defineProperties(response, {
    url: { value: source.url },
    redirected: { value: source.redirected },
    type: { value: source.type },
    headers: { value: source.headers },
    clone: { value: () => preserveResponseMetadata(clone(), source) },
  });
  return response;
}

export function normalizeNetworkError(
  error: unknown,
  localSignal?: AbortSignal,
  parentSignal?: AbortSignal,
): NetworkFetchError {
  if (error instanceof NetworkFetchError) return error;
  if (parentSignal?.aborted) {
    if (parentSignal.reason instanceof NetworkFetchError) return parentSignal.reason;
    return new NetworkFetchError("network_abort", "Network request aborted by parent signal.", parentSignal.reason);
  }
  if (localSignal?.aborted) {
    const reason = localSignal.reason;
    if (reason instanceof NetworkFetchError) return reason;
    return new NetworkFetchError("network_timeout", "Network request timed out.", reason);
  }

  const message = error instanceof Error ? error.message : String(error ?? "Network request failed.");
  const code = readErrorCode(error);
  const combined = `${code ?? ""} ${message}`.toLowerCase();

  if (combined.includes("enotfound") || combined.includes("eai_again") || combined.includes("dns")) {
    return new NetworkFetchError("network_dns_error", message, error);
  }
  if (combined.includes("econnreset") || combined.includes("socket hang up") || combined.includes("terminated")) {
    return new NetworkFetchError("network_connection_reset", message, error);
  }
  if (combined.includes("econnrefused")) {
    return new NetworkFetchError("network_connection_refused", message, error);
  }
  if (combined.includes("etimedout") || combined.includes("timeout")) {
    return new NetworkFetchError("network_timeout", message, error);
  }
  if (combined.includes("certificate") || combined.includes("tls") || combined.includes("ssl")) {
    return new NetworkFetchError("network_tls_error", message, error);
  }
  if (combined.includes("proxy")) {
    return new NetworkFetchError("network_proxy_error", message, error);
  }
  if (combined.includes("abort")) {
    return new NetworkFetchError("network_abort", message, error);
  }
  return new NetworkFetchError("network_fetch_failed", message, error);
}

function isRetryableNetworkCode(code: NetworkErrorCode): boolean {
  return code !== "network_abort" && code !== "network_tls_error";
}

export function jitteredBackoff(
  attempt: number,
  retry: NetworkRetryOptions = {},
  retryAfterHeader?: string | null,
): number {
  return resolveRetryDelay(attempt, retry, retryAfterHeader);
}

async function performFetch(
  input: string | URL | Request,
  init: RequestInit,
  fetchImpl?: typeof fetch,
): Promise<Response> {
  if (fetchImpl) {
    return fetchImpl(input as Parameters<typeof fetch>[0], init);
  }
  // Undici is loaded lazily so that tests injecting fetchImpl never trigger
  // the undici module (avoids its global dispatcher conflicting with Node's
  // bundled undici on Node 22).
  const { fetch: undiciFetch } = await import("undici");
  // Proxy, NO_PROXY, keepalive and long transport timeouts are intentionally
  // owned by src/cli/proxy.ts and ui/server/utils/proxy.js via undici's global
  // dispatcher. Do not pass a per-request dispatcher here, or config hot-reload
  // of proxy.url/proxy.noProxy would be bypassed.
  //
  // 唯一例外是代理**连不上**时的一次直连重试（`withDirectProxyFallback`）：那条
  // 路径由代理层经 `registerProxyConnectionFallback` 显式注册后才生效，且只在连接
  // 建立阶段失败时触发。
  //
  // `as unknown as`：独立 undici 包的 Response 与全局 Response 是两套类型
  // （@types/node 26 起不再结构兼容），运行时靠鸭子类型互用，故显式中转。
  return withDirectProxyFallback(
    dispatcher =>
      undiciFetch(
        input as Parameters<typeof undiciFetch>[0],
        {
          ...(init as Parameters<typeof undiciFetch>[1]),
          ...(dispatcher ? { dispatcher } : {}),
        } as Parameters<typeof undiciFetch>[1],
      ) as unknown as Promise<Response>,
  );
}

function shouldRetryStatus(status: number, configured?: readonly number[]): boolean {
  if (configured) return configured.includes(status);
  return DEFAULT_RETRY_STATUSES.has(status);
}

function resolveRetryDelay(attempt: number, retry: NetworkRetryOptions, retryAfterHeader?: string | null): number {
  const cap = retry.maxDelayMs ?? DEFAULT_MAX_DELAY_MS;
  const base = retry.baseDelayMs ?? DEFAULT_BASE_DELAY_MS;
  return computeBackoffDelay(attempt, { baseMs: base, capMs: cap }, parseRetryAfterHeader(retryAfterHeader));
}

function parseRetryAfterHeader(headerValue: string | null | undefined): number | undefined {
  if (!headerValue) return undefined;
  const seconds = Number(headerValue.trim());
  if (Number.isFinite(seconds) && seconds >= 0) return Math.round(seconds * 1000);
  const date = Date.parse(headerValue);
  if (!Number.isNaN(date)) {
    const delta = date - Date.now();
    return delta > 0 ? delta : undefined;
  }
  return undefined;
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  // 不得 unref()：unref timer 在事件循环空转时永不触发，await 挂起
  if (!signal)
    return new Promise(resolve => {
      setTimeout(resolve, ms);
    });
  if (signal.aborted)
    return Promise.reject(new NetworkFetchError("network_abort", "Network retry aborted.", signal.reason));
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new NetworkFetchError("network_abort", "Network retry aborted.", signal.reason));
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function forwardAbort(source: AbortSignal, target: AbortController): () => void {
  if (source.aborted) {
    target.abort(source.reason);
    return () => {};
  }
  const onAbort = () => target.abort(source.reason);
  source.addEventListener("abort", onAbort, { once: true });
  return () => source.removeEventListener("abort", onAbort);
}

function resolveMethod(input: string | URL | Request, init: RequestInit): string {
  const method =
    init.method ?? (typeof Request !== "undefined" && input instanceof Request ? input.method : undefined) ?? "GET";
  return method.toUpperCase();
}

function readErrorCode(error: unknown): string | undefined {
  if (!error || typeof error !== "object") return undefined;
  const maybe = error as { code?: unknown; cause?: unknown };
  if (typeof maybe.code === "string") return maybe.code;
  if (maybe.cause && typeof maybe.cause === "object") {
    const causeCode = (maybe.cause as { code?: unknown }).code;
    if (typeof causeCode === "string") return causeCode;
  }
  return undefined;
}

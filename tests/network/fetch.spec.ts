import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import test from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { NetworkFetchError, jitteredBackoff, networkFetch, normalizeNetworkError } from "../../src/network/fetch.js";

function response(status: number, headers: Record<string, string> = {}): Response {
  return new Response("{}", { status, headers });
}

test("networkFetch retries retryable status responses and then succeeds", async () => {
  let calls = 0;
  const fetchImpl: typeof fetch = async () => {
    calls += 1;
    return calls === 1 ? response(500) : response(200);
  };

  const result = await networkFetch(
    "https://example.test",
    {},
    {
      fetchImpl,
      retry: { maxRetries: 1, baseDelayMs: 1, maxDelayMs: 1 },
    },
  );

  assert.equal(result.status, 200);
  assert.equal(calls, 2);
});

test("networkFetch uses retry-after when calculating retry delay", () => {
  assert.equal(jitteredBackoff(0, { baseDelayMs: 1, maxDelayMs: 10_000 }, "2"), 2000);
});

test("networkFetch caps retry-after delays with maxDelayMs", () => {
  assert.equal(jitteredBackoff(0, { baseDelayMs: 1, maxDelayMs: 5_000 }, "3600"), 5000);
});

test("networkFetch normalizes DNS and reset errors", () => {
  assert.equal(
    normalizeNetworkError(Object.assign(new Error("getaddrinfo ENOTFOUND api.test"), { code: "ENOTFOUND" })).code,
    "network_dns_error",
  );
  assert.equal(
    normalizeNetworkError(Object.assign(new Error("socket hang up"), { code: "ECONNRESET" })).code,
    "network_connection_reset",
  );
});

test("networkFetch times out requests", async () => {
  const fetchImpl: typeof fetch = async (_url, init) =>
    new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(init.signal?.reason), { once: true });
    });

  await assert.rejects(networkFetch("https://example.test", {}, { fetchImpl, timeoutMs: 1 }), {
    code: "network_timeout",
  });
});

test("networkFetch honors init.signal abort reasons without options.signal", async () => {
  const controller = new AbortController();
  const reason = new NetworkFetchError("network_timeout", "outer timeout");
  const fetchImpl: typeof fetch = async (_url, init) =>
    new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(init.signal?.reason), { once: true });
      controller.abort(reason);
    });

  await assert.rejects(networkFetch("https://example.test", { signal: controller.signal }, { fetchImpl }), {
    code: "network_timeout",
  });
});

test("networkFetch preserves parent NetworkFetchError reasons passed through options.signal", async () => {
  const controller = new AbortController();
  const reason = new NetworkFetchError("network_timeout", "configured timeout");
  const fetchImpl: typeof fetch = async (_url, init) =>
    new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(init.signal?.reason), { once: true });
      controller.abort(reason);
    });

  await assert.rejects(networkFetch("https://example.test", {}, { fetchImpl, signal: controller.signal }), {
    code: "network_timeout",
  });
});

test("networkFetch times out a response body stalled after headers and cancels the source", {
  timeout: 1000,
}, async () => {
  let cancelled = false;
  const fetchImpl: typeof fetch = async () =>
    new Response(
      new ReadableStream<Uint8Array>({
        pull() {},
        cancel() {
          cancelled = true;
        },
      }),
    );

  const result = await networkFetch("https://example.test", {}, { fetchImpl, timeoutMs: 10 });
  await assert.rejects(result.text(), { code: "network_timeout" });
  await sleep(0);
  assert.equal(cancelled, true);
});

test("networkFetch forwards parent cancellation while reading a streaming body", { timeout: 1000 }, async () => {
  const parent = new AbortController();
  let cancelled = false;
  const fetchImpl: typeof fetch = async () =>
    new Response(
      new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode("first"));
        },
        pull() {},
        cancel() {
          cancelled = true;
        },
      }),
    );

  const result = await networkFetch("https://example.test", {}, { fetchImpl, signal: parent.signal });
  const reader = result.body!.getReader();
  assert.equal(new TextDecoder().decode((await reader.read()).value), "first");
  const pending = reader.read();
  parent.abort(new NetworkFetchError("network_abort", "caller cancelled"));

  await assert.rejects(pending, { code: "network_abort" });
  await sleep(0);
  assert.equal(cancelled, true);
  assert.equal(getEventListeners(parent.signal, "abort").length, 0);
});

test("networkFetch releases cancellation resources after a body finishes", async () => {
  const parent = new AbortController();
  let requestSignal: AbortSignal | null | undefined;
  const result = await networkFetch(
    "https://example.test",
    {},
    {
      signal: parent.signal,
      timeoutMs: 20,
      fetchImpl: async (_url, init) => {
        requestSignal = init?.signal;
        return new Response('{"ok":true}');
      },
    },
  );

  assert.equal(getEventListeners(parent.signal, "abort").length, 1);
  assert.deepEqual(await result.json(), { ok: true });
  assert.equal(getEventListeners(parent.signal, "abort").length, 0);
  await sleep(35);
  assert.equal(requestSignal?.aborted, false);
});

test("networkFetch releases resources on body cancellation, failure, and bodyless responses", async () => {
  for (const mode of ["cancel", "error", "empty"] as const) {
    const parent = new AbortController();
    const failure = new Error("body failed");
    const result = await networkFetch(
      "https://example.test",
      {},
      {
        signal: parent.signal,
        timeoutMs: 1000,
        fetchImpl: async () =>
          mode === "empty"
            ? new Response(null, { status: 204 })
            : new Response(
                new ReadableStream<Uint8Array>({
                  pull(controller) {
                    if (mode === "error") controller.error(failure);
                  },
                }),
              ),
      },
    );

    if (mode === "cancel") await result.body!.cancel();
    if (mode === "error") await assert.rejects(result.text(), /body failed/);
    assert.equal(getEventListeners(parent.signal, "abort").length, 0, mode);
  }
});

test("networkFetch cancels retry bodies and keeps the final response readable", async () => {
  const parent = new AbortController();
  let calls = 0;
  let retryCancelled = false;
  const result = await networkFetch(
    "https://example.test",
    {},
    {
      signal: parent.signal,
      timeoutMs: 1000,
      retry: { maxRetries: 1, baseDelayMs: 1, maxDelayMs: 1 },
      fetchImpl: async () => {
        calls += 1;
        if (calls > 1) return new Response('{"ok":true}');
        return new Response(
          new ReadableStream<Uint8Array>({
            pull() {},
            cancel() {
              retryCancelled = true;
            },
          }),
          { status: 503 },
        );
      },
    },
  );

  assert.deepEqual(await result.json(), { ok: true });
  assert.equal(calls, 2);
  assert.equal(retryCancelled, true);
  assert.equal(getEventListeners(parent.signal, "abort").length, 0);
});

test("networkFetch preserves response metadata, recursive clones, and incremental reads", async () => {
  const parent = new AbortController();
  let sourceHeaders: Headers | undefined;
  const fetchImpl: typeof fetch = async () => {
    const source = new Response(
      new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode("first"));
          setTimeout(() => {
            controller.enqueue(new TextEncoder().encode("second"));
            controller.close();
          }, 1);
        },
      }),
      { status: 200, statusText: "OK", headers: { "content-type": "text/plain" } },
    );
    Object.defineProperties(source, {
      url: { value: "https://example.test/stream" },
      redirected: { value: true },
      type: { value: "basic" },
    });
    sourceHeaders = source.headers;
    return source;
  };

  const result = await networkFetch("https://example.test", {}, { signal: parent.signal, timeoutMs: 1000, fetchImpl });
  const clone = result.clone();
  for (const value of [result, clone, clone.clone()]) {
    assert.equal(value.url, "https://example.test/stream");
    assert.equal(value.redirected, true);
    assert.equal(value.type, "basic");
    assert.equal(value.statusText, "OK");
    assert.equal(value.headers, sourceHeaders);
  }

  const reader = result.body!.getReader();
  assert.equal(new TextDecoder().decode((await reader.read()).value), "first");
  assert.equal(new TextDecoder().decode((await reader.read()).value), "second");
  assert.equal((await reader.read()).done, true);
  assert.equal(await clone.text(), "firstsecond");
  assert.equal(getEventListeners(parent.signal, "abort").length, 0);
});

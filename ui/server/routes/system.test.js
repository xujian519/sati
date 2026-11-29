// @vitest-environment node
import express from "express";
import { afterEach, describe, expect, it, vi } from "vitest";
import router, { createCronDeleteHandler } from "./system.js";
import { getSatiGateway } from "../sati-bridge.js";

vi.mock("../sati-bridge.js", () => ({
  getRouterDashboardData: vi.fn(),
  getRouterSessionStats: vi.fn(),
  getRouterStatsSummary: vi.fn(),
  getSatiGateway: vi.fn(),
}));
vi.mock("../projects.js", () => ({ getProjectCronJobsOverview: vi.fn() }));
vi.mock("../middleware/auth.js", () => ({
  authenticateToken: (_req, _res, next) => next(),
  authenticateMemoryDashboard: (_req, _res, next) => next(),
}));
vi.mock("./memory.js", () => ({ MEMORY_DASHBOARD_DIR: "/tmp/sati-test-memory" }));

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Cron delete route", () => {
  const url = "/api/always-on/cron-jobs/task-1";
  const projectKey = "C:\\work\\演示";

  it.each([
    ["JSON body", url, JSON.stringify({ projectKey }), projectKey],
    ["query parameter", `${url}?${new URLSearchParams({ projectKey })}`, undefined, projectKey],
    ["legacy task ID only", url, undefined, undefined],
  ])("forwards the project from a %s request", async (_label, requestPath, body, expectedProjectKey) => {
    const cronDelete = vi.fn(async () => ({ deleted: true }));
    const response = await requestJson(createCronDeleteApp(cronDelete), requestPath, { method: "DELETE", body });

    expect(response).toEqual({ status: 200, body: { deleted: true } });
    expect(cronDelete).toHaveBeenCalledWith({ taskId: "task-1", projectKey: expectedProjectKey, stopRunning: true });
  });

  it.each(["", "   "])("rejects an empty projectKey", async value => {
    const cronDelete = vi.fn(async () => ({ deleted: true }));
    const response = await requestJson(createCronDeleteApp(cronDelete), url, {
      method: "DELETE",
      body: JSON.stringify({ projectKey: value }),
    });

    expect(response.status).toBe(400);
    expect(cronDelete).not.toHaveBeenCalled();
  });

  it.each([
    ["run-now", "POST", `${url}/run-now`, "cronRunNow", undefined],
    ["stop", "POST", `${url}/stop`, "cronStop", undefined],
    [
      "update",
      "PUT",
      url,
      "cronUpdate",
      JSON.stringify({ message: "hello", schedule: { type: "once", runAt: "2026-08-05T11:00:00.000Z" } }),
    ],
  ])(
    "returns the same 409 contract for an ambiguous %s request",
    async (_label, method, requestPath, methodName, body) => {
      vi.mocked(getSatiGateway).mockResolvedValue({
        [methodName]: vi.fn(async () => {
          throw Object.assign(new Error("Ambiguous task"), { code: "cron_task_ambiguous" });
        }),
      });
      const response = await requestJson(mountedRouterApp(), requestPath, { method, body });

      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ code: "cron_task_ambiguous" });
    },
  );

  it("returns a conflict when a legacy request matches several projects", async () => {
    const cronDelete = vi.fn(async () => {
      throw Object.assign(new Error("Ambiguous task"), { code: "cron_task_ambiguous" });
    });
    const response = await requestJson(createCronDeleteApp(cronDelete), url, { method: "DELETE" });

    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ code: "cron_task_ambiguous" });
  });
});

function mountedRouterApp() {
  const app = express();
  app.use(express.json());
  app.use(router);
  return app;
}

function createCronDeleteApp(cronDelete) {
  const app = express();
  app.use(express.json());
  app.delete(
    "/api/always-on/cron-jobs/:taskId",
    createCronDeleteHandler({ getGateway: vi.fn(async () => ({ cronDelete })) }),
  );
  return app;
}

async function requestJson(app, requestPath, init = {}) {
  const server = app.listen(0);
  try {
    await new Promise(resolve => server.once("listening", resolve));
    const { port } = server.address();
    const response = await fetch(`http://127.0.0.1:${port}${requestPath}`, {
      ...init,
      headers: { "content-type": "application/json", ...(init.headers ?? {}) },
    });
    return { status: response.status, body: await response.json() };
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

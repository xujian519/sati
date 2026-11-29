import assert from "node:assert/strict";
import { chmod, mkdtemp, mkdir, open, rename, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import type { Gateway } from "../../../src/gateway/index.js";
import { CronManager } from "../../../src/cron/runtime/CronManager.js";
import { resolveCronPaths } from "../../../src/cron/storage/CronPaths.js";
import { CronTaskStore } from "../../../src/cron/storage/CronTaskStore.js";
import { defaultCronConfig } from "../../../src/cron/config/parseCronConfig.js";
import { makeTask } from "../helpers.js";

const FIXED_NOW = new Date("2026-08-05T10:00:00.000Z");
const FUTURE_RUN_AT = "2026-08-05T11:00:00.000Z";

function makeFakeGateway(): Gateway {
  return {
    closeSession: async () => {},
    abortTurn: async () => {},
  } as unknown as Gateway;
}

type ManagerHandle = {
  manager: CronManager;
  pilotHome: string;
  cleanup: () => Promise<void>;
};

async function makeManager(overrides: { pilotHome?: string } = {}): Promise<ManagerHandle> {
  const pilotHome = overrides.pilotHome ?? (await mkdtemp(join(tmpdir(), "cron-manager-")));
  const manager = new CronManager({
    config: defaultCronConfig(),
    pilotHome,
    now: () => FIXED_NOW,
  });
  manager.bindGateway(makeFakeGateway());
  return {
    manager,
    pilotHome,
    cleanup: async () => {
      await manager.stop().catch(() => undefined);
      await rm(pilotHome, { recursive: true, force: true });
    },
  };
}

function createInput(projectKey: string) {
  return {
    projectKey,
    message: "hello cron",
    schedule: { type: "once" as const, runAt: FUTURE_RUN_AT },
  };
}

async function pathExists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}

test("start keeps cron available when the migration lock cannot be acquired", async t => {
  const pilotHome = await mkdtemp(join(tmpdir(), "cron-manager-"));
  const cronDir = join(pilotHome, "cron");
  await mkdir(cronDir, { recursive: true });
  const warnings: string[] = [];
  const manager = new CronManager({
    config: defaultCronConfig(),
    pilotHome,
    now: () => FIXED_NOW,
    logger: {
      info: () => {},
      warn: message => warnings.push(message),
    },
  });
  manager.bindGateway(makeFakeGateway());
  try {
    await chmod(cronDir, 0o500);
    const probe = await open(join(cronDir, "probe"), "wx").catch(() => null);
    if (probe) {
      await probe.close();
      t.skip("The test process can still write to a read-only directory (e.g. running as root)");
      return;
    }

    // 锁不可获取时迁移失败，但 cron 必须继续启动；降级通过 warn 显式可见。
    await manager.start();
    assert.equal(warnings.filter(message => message.includes("migration failed")).length, 1);
    assert.deepEqual(await manager.listTasks(), { tasks: [] });
  } finally {
    await chmod(cronDir, 0o700);
    await manager.stop().catch(() => undefined);
    await rm(pilotHome, { recursive: true, force: true });
  }
});

test("createTask requires a projectKey", async () => {
  const { manager, cleanup } = await makeManager();
  try {
    await assert.rejects(
      () => manager.createTask({ message: "x", schedule: { type: "once", runAt: FUTURE_RUN_AT } }),
      /projectKey/,
    );
  } finally {
    await cleanup();
  }
});

test("ensureRuntime rolls back after a failed start and retries on next call", async () => {
  const { manager, pilotHome, cleanup } = await makeManager();
  try {
    const projectKey = join(pilotHome, "proj-alpha");
    const paths = resolveCronPaths({ pilotHome, projectKey });
    await mkdir(paths.projectDir, { recursive: true });
    // 障碍：tasks.json 是目录 → runtime.start() 读 store 时以 EISDIR 失败。
    await mkdir(paths.tasksFile);

    await manager.start(); // started = true；无已发现项目

    // 首次 createTask：ensureRuntime 内 runtime.start() 失败 → 错误上抛。
    await assert.rejects(() => manager.createTask(createInput(projectKey)));

    // 回滚断言：故障 runtime 已移出注册表——全量 listTasks 不再触达坏 store
    // （修复前僵尸 runtime 残留，此处会抛 EISDIR 且后续调用永不重试）。
    const all = await manager.listTasks();
    assert.deepEqual(all.tasks, []);

    // 解除障碍后重建 runtime 并成功。
    await rm(paths.tasksFile, { recursive: true });
    const result = await manager.createTask(createInput(projectKey));
    assert.equal(result.task.message, "hello cron");
    assert.equal(result.task.projectKey, projectKey);
  } finally {
    await cleanup();
  }
});

test("createTask routes per projectKey and listTasks aggregates across projects", async () => {
  const { manager, cleanup } = await makeManager();
  try {
    const alpha = await manager.createTask(createInput("/tmp/proj-alpha"));
    const beta = await manager.createTask(createInput("/tmp/proj-beta"));
    assert.equal(alpha.task.projectKey, "/tmp/proj-alpha");
    assert.equal(beta.task.projectKey, "/tmp/proj-beta");

    const all = await manager.listTasks();
    assert.deepEqual(all.tasks.map(task => task.projectKey).sort(), ["/tmp/proj-alpha", "/tmp/proj-beta"]);

    const onlyAlpha = await manager.listTasks({ projectKey: "/tmp/proj-alpha" });
    assert.equal(onlyAlpha.tasks.length, 1);
    assert.equal(onlyAlpha.tasks[0]!.projectKey, "/tmp/proj-alpha");
  } finally {
    await cleanup();
  }
});

test("duplicate task IDs require a project and scoped deletion only removes the selected owner", async () => {
  const { manager, pilotHome, cleanup } = await makeManager();
  try {
    const alpha = join(pilotHome, "alpha");
    const beta = join(pilotHome, "beta");
    for (const projectKey of [alpha, beta]) {
      const store = new CronTaskStore(resolveCronPaths({ pilotHome, projectKey }));
      await store.putTask(
        makeTask({
          taskId: "shared",
          projectKey,
          schedule: { type: "once", runAt: FUTURE_RUN_AT },
          nextRunAt: FUTURE_RUN_AT,
        }),
      );
    }
    await manager.start();

    await assert.rejects(manager.deleteTask({ taskId: "shared" }), { code: "cron_task_ambiguous" });
    assert.equal((await manager.deleteTask({ taskId: "shared", projectKey: alpha })).deleted, true);
    assert.deepEqual(
      (await manager.listTasks()).tasks.map(task => task.projectKey),
      [beta],
    );
  } finally {
    await cleanup();
  }
});

test("case aliases share one runtime and allow scoped deletion", async t => {
  const { manager, pilotHome, cleanup } = await makeManager();
  try {
    const registered = join(pilotHome, "Workspace");
    const alias = join(pilotHome, "workspace");
    await mkdir(registered, { recursive: true });
    if (!(await pathExists(alias))) {
      t.skip("The test workspace uses case-sensitive paths");
      return;
    }
    await manager.start();

    const { task: original } = await manager.createTask(createInput(registered));
    assert.equal(
      (await manager.deleteTask({ taskId: original.taskId, projectKey: alias, stopRunning: true })).deleted,
      true,
    );

    const { task: created } = await manager.createTask(createInput(alias));
    assert.equal(created.projectKey, registered);
    assert.equal(
      resolveCronPaths({ pilotHome, projectKey: alias }).tasksFile,
      resolveCronPaths({ pilotHome, projectKey: registered }).tasksFile,
    );
    assert.deepEqual(
      (await manager.listTasks({ projectKey: alias })).tasks.map(task => task.taskId),
      [created.taskId],
    );
    assert.deepEqual(
      (await manager.listTasks()).tasks.map(task => task.taskId),
      [created.taskId],
    );
  } finally {
    await cleanup();
  }
});

test("case-only rename keeps the loaded store and reconciles it on restart", async t => {
  const { manager, pilotHome, cleanup } = await makeManager();
  try {
    const original = join(pilotHome, "Workspace");
    const renamed = join(pilotHome, "workspace");
    await mkdir(original, { recursive: true });
    if (!(await pathExists(renamed))) {
      t.skip("The test workspace uses case-sensitive paths");
      return;
    }
    await manager.start();
    const oldPaths = resolveCronPaths({ pilotHome, projectKey: original });
    const { task: existing } = await manager.createTask(createInput(original));

    const intermediate = join(pilotHome, "case-rename");
    await rename(original, intermediate);
    await rename(intermediate, renamed);
    const newPaths = resolveCronPaths({ pilotHome, projectKey: renamed });
    assert.notEqual(oldPaths.tasksFile, newPaths.tasksFile);
    for (const projectKey of [original, renamed]) {
      assert.deepEqual(
        (await manager.listTasks({ projectKey })).tasks.map(task => task.taskId),
        [existing.taskId],
      );
    }

    const { task: added } = await manager.createTask(createInput(renamed));
    assert.deepEqual(
      (await new CronTaskStore(oldPaths).listTasks()).map(task => task.taskId).sort(),
      [existing.taskId, added.taskId].sort(),
    );
    assert.equal(
      (await manager.deleteTask({ taskId: existing.taskId, projectKey: original, stopRunning: true })).deleted,
      true,
    );
    assert.deepEqual(
      (await manager.listTasks()).tasks.map(task => task.taskId),
      [added.taskId],
    );
    assert.equal((await new CronTaskStore(newPaths).listTasks()).length, 0);

    await manager.stop();
    await manager.start();
    assert.deepEqual(
      (await manager.listTasks({ projectKey: renamed })).tasks.map(task => task.taskId),
      [added.taskId],
    );
    assert.deepEqual(await new CronTaskStore(oldPaths).listTasks(), []);
    assert.deepEqual(
      (await new CronTaskStore(newPaths).listTasks()).map(task => task.taskId),
      [added.taskId],
    );
  } finally {
    await cleanup();
  }
});

test("case-distinct directories stay separate on case-sensitive filesystems", async t => {
  const { manager, pilotHome, cleanup } = await makeManager();
  try {
    const upper = join(pilotHome, "Workspace");
    const lower = join(pilotHome, "workspace");
    await mkdir(upper, { recursive: true });
    try {
      await mkdir(lower);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      t.skip("The test workspace uses case-insensitive paths");
      return;
    }
    await manager.start();
    const { task: upperTask } = await manager.createTask(createInput(upper));
    const { task: lowerTask } = await manager.createTask(createInput(lower));

    assert.equal(
      (await manager.deleteTask({ taskId: upperTask.taskId, projectKey: lower, stopRunning: true })).deleted,
      false,
    );
    assert.equal((await manager.deleteTask({ taskId: lowerTask.taskId, projectKey: lower })).deleted, true);
    assert.deepEqual(
      (await manager.listTasks()).tasks.map(task => task.taskId),
      [upperTask.taskId],
    );
  } finally {
    await cleanup();
  }
});

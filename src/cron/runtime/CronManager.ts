import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { statSync, type Dirent } from "node:fs";
import { resolve } from "node:path";
import type { SessionConfigOverrides } from "../../always-on/runtime/SessionConfigOverrides.js";
import { resolveProjectIdentityPath } from "../../shared/paths/index.js";
import type { Gateway } from "../../gateway/index.js";
import type { TelemetryClient } from "../../telemetry/index.js";
import type { SatiToolDefinition } from "../../tool/index.js";
import type { CronConfig } from "../config/parseCronConfig.js";
import type {
  CronCreateInput,
  CronCreateResult,
  CronDeleteInput,
  CronDeleteResult,
  CronListInput,
  CronListResult,
  CronRunNowInput,
  CronRunNowResult,
  CronRunRecord,
  CronResultDeliveryHandler,
  CronStopInput,
  CronStopResult,
  CronTask,
  CronUpdateInput,
  CronUpdateResult,
} from "../protocol/types.js";
import { createCronCreateTool } from "../tool/CronCreateTool.js";
import { createCronDeleteTool } from "../tool/CronDeleteTool.js";
import { createCronListTool } from "../tool/CronListTool.js";
import { createCronStopTool } from "../tool/CronStopTool.js";
import { migrateCronStores } from "../storage/CronStoreMigration.js";
import { CronRuntime, type CronRuntimeLogger } from "./CronRuntime.js";
import type { CronTurnEventHandler } from "./CronFire.js";

export type CreateCronManagerOptions = {
  config: CronConfig;
  pilotHome: string;
  sessionOverrides?: SessionConfigOverrides;
  now?: () => Date;
  uuid?: () => string;
  logger?: CronRuntimeLogger;
  telemetry?: TelemetryClient;
  onResultDelivery?: CronResultDeliveryHandler;
  onTurnEvent?: CronTurnEventHandler;
};

export class CronManager {
  readonly config: CronConfig;

  private readonly pilotHome: string;
  private readonly runtimes = new Map<string, CronRuntime>();
  private readonly runtimesByDirectory = new Map<string, CronRuntime>();
  private readonly starting = new Map<CronRuntime, Promise<void>>();
  private readonly tools: SatiToolDefinition[];
  private gateway?: Gateway;
  private started = false;

  constructor(private readonly options: CreateCronManagerOptions) {
    this.config = options.config;
    this.pilotHome = resolve(options.pilotHome);
    this.tools = [
      createCronCreateTool(this),
      createCronListTool(this),
      createCronDeleteTool(this),
      createCronStopTool(this),
    ];
  }

  getTools(): SatiToolDefinition[] {
    return this.config.enabled ? [...this.tools] : [];
  }

  bindGateway(gateway: Gateway): void {
    if (this.gateway) {
      throw new Error("CronManager.bindGateway already called.");
    }
    this.gateway = gateway;
  }

  async start(): Promise<void> {
    if (!this.config.enabled) {
      this.options.logger?.info("cron disabled in config; manager is a no-op.");
      return;
    }
    if (!this.gateway) {
      throw new Error("CronManager.start called before bindGateway.");
    }
    try {
      await migrateCronStores({
        pilotHome: this.pilotHome,
        logger: this.options.logger,
      });
    } catch (error) {
      // reconciliation 每次启动都抢锁；锁被占用或上次迁移被强杀留下陈旧锁时会失败。
      // 此时不能阻止 cron 启动（否则已排定任务静默停摆），先按现有目录结构运行，
      // 下次启动会再次尝试。降级必须可见：谁因此漏了什么写清楚。
      this.options.logger?.warn("cron store migration failed; starting with existing stores", {
        error: error instanceof Error ? error.message : String(error),
        consequence: "Tasks stored under a not-yet-migrated legacy directory stay invisible until migration succeeds.",
      });
    }
    this.started = true;
    const projectKeys = await discoverCronProjectKeys(this.pilotHome, this.options.logger);
    for (const projectKey of projectKeys) {
      await this.ensureRuntime(projectKey);
    }
    this.options.logger?.info("cron manager started", { projectCount: this.runtimes.size });
  }

  async stop(): Promise<void> {
    this.started = false;
    await Promise.all([...this.starting.values()].map(pending => pending.catch(() => undefined)));
    for (const runtime of this.runtimes.values()) {
      await runtime.stop();
    }
    this.runtimes.clear();
    this.runtimesByDirectory.clear();
    this.starting.clear();
  }

  async createTask(input: CronCreateInput): Promise<CronCreateResult> {
    const projectKey = requireProjectKey(input.projectKey);
    const runtime = await this.ensureRuntime(projectKey);
    return runtime.createTask({ ...input, projectKey: runtime.projectKey });
  }

  async updateTask(input: CronUpdateInput): Promise<CronUpdateResult> {
    const runtime = await this.resolveTaskRuntime(input.taskId, input.projectKey);
    if (!runtime) {
      throw new Error(`Cron task not found: ${input.taskId}`);
    }
    return runtime.updateTask(input);
  }

  async listTasks(input: CronListInput = {}): Promise<CronListResult> {
    if (input.projectKey) {
      const runtime = await this.ensureRuntime(input.projectKey);
      return runtime.listTasks(input);
    }
    const tasks: CronTask[] = [];
    const runs: CronRunRecord[] = [];
    for (const runtime of this.runtimes.values()) {
      const result = await runtime.listTasks(input);
      tasks.push(...result.tasks);
      if (result.recentRuns) runs.push(...result.recentRuns);
    }
    const result: CronListResult = {
      tasks: tasks.sort((left, right) => (left.nextRunAt ?? "").localeCompare(right.nextRunAt ?? "")),
    };
    if (input.includeHistory) {
      result.recentRuns = runs
        .sort((left, right) => right.startedAt.localeCompare(left.startedAt))
        .slice(0, input.limit ?? 50);
    }
    return result;
  }

  async deleteTask(input: CronDeleteInput): Promise<CronDeleteResult> {
    const runtime = await this.resolveTaskRuntime(input.taskId, input.projectKey);
    if (!runtime) return { deleted: false };
    return runtime.deleteTask({ ...input, projectKey: runtime.projectKey });
  }

  async stopTask(input: CronStopInput): Promise<CronStopResult> {
    const runtime = await this.resolveStopRuntime(input);
    if (!runtime) {
      return { stopped: false, taskId: input.taskId, runId: input.runId };
    }
    return runtime.stopTask(input);
  }

  async runTaskNow(input: CronRunNowInput): Promise<CronRunNowResult> {
    const runtime = await this.resolveTaskRuntime(input.taskId, input.projectKey);
    if (!runtime) return { started: false, reason: "not_found" };
    return runtime.runTaskNow(input);
  }

  /** Public for tests; runs one scheduler tick for one or all loaded projects. */
  async runTickOnce(projectKey?: string): Promise<void> {
    if (projectKey) {
      await (await this.ensureRuntime(projectKey)).runTickOnce();
      return;
    }
    for (const runtime of this.runtimes.values()) {
      await runtime.runTickOnce();
    }
  }

  private async ensureRuntime(projectKeyInput: string): Promise<CronRuntime> {
    const projectKey = resolve(projectKeyInput);
    const identity = resolveProjectIdentityPath(projectKey);
    const atPath = this.runtimes.get(identity);
    const directory = atPath ? undefined : getProjectDirectoryIdentity(identity);
    const atDirectory = directory ? this.runtimesByDirectory.get(directory) : undefined;
    // case-only rename 后 realpath 拼写会变化，但目录仍是同一个；仅当候选
    // 当前 identity 与请求一致时复用，避免把 case-sensitive 的不同项目合并。
    const existing =
      atPath ??
      (atDirectory && resolveProjectIdentityPath(atDirectory.projectKey) === identity ? atDirectory : undefined);
    if (existing) {
      await this.starting.get(existing);
      return existing;
    }

    const runtime = new CronRuntime({
      config: this.config,
      pilotHome: this.pilotHome,
      projectKey,
      sessionOverrides: this.options.sessionOverrides,
      now: this.options.now,
      uuid: this.options.uuid,
      logger: this.options.logger,
      telemetry: this.options.telemetry,
      onResultDelivery: this.options.onResultDelivery,
      onTurnEvent: this.options.onTurnEvent,
      activeRunCount: () => this.activeRunCount(),
      skipToolCreation: true,
    });
    if (this.gateway) runtime.bindGateway(this.gateway);
    this.runtimes.set(identity, runtime);
    if (directory) this.runtimesByDirectory.set(directory, runtime);
    try {
      const pending = writeProjectMarker(runtime.paths.projectDir, projectKey)
        .then(async () => {
          if (this.started) await runtime.start();
        })
        .finally(() => this.starting.delete(runtime));
      this.starting.set(runtime, pending);
      await pending;
    } catch (error) {
      // 启动失败必须回滚注册表：否则 runtime 留在 runtimes 里，后续 ensureRuntime
      // 命中 existing 分支拿到一个从未启动的 runtime，定时任务静默不触发且无重试。
      // 回滚后下次调用会重建并重试；stop() 兜底回收可能已部分启动的 scheduler。
      this.runtimes.delete(identity);
      if (directory && this.runtimesByDirectory.get(directory) === runtime) {
        this.runtimesByDirectory.delete(directory);
      }
      this.starting.delete(runtime);
      await runtime.stop().catch(() => undefined);
      throw error;
    }
    return runtime;
  }

  private activeRunCount(): number {
    let count = 0;
    for (const runtime of this.runtimes.values()) {
      count += runtime.getActiveRunCount();
    }
    return count;
  }

  private async resolveTaskRuntime(taskId: string, projectKey?: string): Promise<CronRuntime | undefined> {
    if (projectKey) {
      const runtime = await this.ensureRuntime(projectKey);
      return (await runtime.hasTask(taskId)) ? runtime : undefined;
    }
    const matches: CronRuntime[] = [];
    for (const runtime of this.runtimes.values()) {
      if (await runtime.hasTask(taskId)) {
        matches.push(runtime);
      }
    }
    if (matches.length > 1) {
      throw Object.assign(new Error(`Cron task id is ambiguous across projects: ${taskId}`), {
        code: "cron_task_ambiguous",
      });
    }
    return matches[0];
  }

  private async resolveStopRuntime(input: CronStopInput): Promise<CronRuntime | undefined> {
    if (input.projectKey) {
      return this.ensureRuntime(input.projectKey);
    }
    const matches: CronRuntime[] = [];
    for (const runtime of this.runtimes.values()) {
      const tasks = (await runtime.listTasks()).tasks;
      if (
        tasks.some(
          task => (input.taskId && task.taskId === input.taskId) || (input.runId && task.lastRunId === input.runId),
        )
      ) {
        matches.push(runtime);
      }
    }
    if (matches.length > 1) {
      throw Object.assign(
        new Error(`Cron run identifier is ambiguous across projects: ${input.runId ?? input.taskId}`),
        {
          code: "cron_task_ambiguous",
        },
      );
    }
    return matches[0];
  }
}

function getProjectDirectoryIdentity(projectPath: string): string | undefined {
  try {
    const info = statSync(projectPath, { bigint: true, throwIfNoEntry: false });
    if (info?.isDirectory() && info.ino !== 0n) return `${info.dev}:${info.ino}:${info.birthtimeNs}`;
  } catch {
    // 无法读取目录 identity 时退回 realpath key。
  }
  return undefined;
}

export function createCronManager(options: CreateCronManagerOptions): CronManager {
  return new CronManager(options);
}

function requireProjectKey(projectKey: string | undefined): string {
  if (!projectKey?.trim()) {
    throw new Error("Cron task creation requires a projectKey.");
  }
  return resolve(projectKey);
}

async function discoverCronProjectKeys(pilotHome: string, logger?: CronRuntimeLogger): Promise<string[]> {
  const projectsDir = resolve(pilotHome, "cron", "projects");
  let entries: Dirent<string>[];
  try {
    entries = await readdir(projectsDir, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  const projectKeys = new Set<string>();
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const projectDir = resolve(projectsDir, entry.name);
    try {
      const raw = await readFile(resolve(projectDir, "tasks.json"), "utf-8");
      const parsed = JSON.parse(raw) as { tasks?: Array<{ projectKey?: unknown }> };
      for (const task of parsed.tasks ?? []) {
        if (typeof task.projectKey === "string" && task.projectKey.trim()) {
          projectKeys.add(resolve(task.projectKey));
        }
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        logger?.warn("cron project discovery skipped unreadable task store", {
          projectDir: entry.name,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    try {
      const raw = await readFile(resolve(projectDir, "run-history.jsonl"), "utf-8");
      for (const line of raw.split("\n")) {
        if (!line.trim()) continue;
        try {
          const run = JSON.parse(line) as { projectKey?: unknown };
          if (typeof run.projectKey === "string" && run.projectKey.trim()) {
            projectKeys.add(resolve(run.projectKey));
          }
        } catch {
          // Preserve unreadable migration leftovers, but continue discovering
          // project keys from the remaining valid records.
        }
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        logger?.warn("cron project discovery skipped unreadable run history", {
          projectDir: entry.name,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    try {
      const marker = (await readFile(resolve(projectDir, ".cwd"), "utf-8")).trim();
      if (marker) projectKeys.add(resolve(marker));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
  return [...projectKeys].sort();
}

async function writeProjectMarker(projectDir: string, projectKey: string): Promise<void> {
  await mkdir(projectDir, { recursive: true });
  await writeFile(resolve(projectDir, ".cwd"), `${projectKey}\n`, "utf-8");
}

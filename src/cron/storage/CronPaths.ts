import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { resolveProjectIdentityPath } from "../../shared/paths/index.js";

const ROOT_DIR_NAME = "cron";

export type CronPaths = {
  pilotHome: string;
  projectKey: string;
  projectId: string;
  rootDir: string;
  projectDir: string;
  tasksFile: string;
  runsDir: string;
  runHistoryFile: string;
};

export function resolveCronPaths(input: { pilotHome: string; projectKey: string }): CronPaths {
  const pilotHome = resolve(input.pilotHome);
  const projectKey = resolve(input.projectKey);
  // legacy ID 会丢失 Unicode、路径分隔符和 Windows drive；tilde 前缀同时
  // 保证 v2 完整路径哈希不会与任何 legacy slug 同名。
  const projectId = `v2~${createHash("sha256").update(resolveProjectIdentityPath(projectKey)).digest("hex")}`;
  const rootDir = resolve(pilotHome, ROOT_DIR_NAME);
  const projectDir = resolve(rootDir, "projects", projectId);

  return {
    pilotHome,
    projectKey,
    projectId,
    rootDir,
    projectDir,
    tasksFile: resolve(projectDir, "tasks.json"),
    runsDir: resolve(projectDir, "runs"),
    runHistoryFile: resolve(projectDir, "run-history.jsonl"),
  };
}

export function cronRunEventsPath(paths: CronPaths, runId: string): string {
  return resolve(paths.runsDir, `${sanitizeId(runId)}.events.jsonl`);
}

function sanitizeId(value: string): string {
  return value.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "unnamed";
}

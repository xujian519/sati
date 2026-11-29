import { IS_PLATFORM } from "../constants/config";

const normalizePathForUrl = value => String(value || "").replace(/\\/g, "/");

const getProjectRelativePath = (filePath, projectRoot) => {
  const normalizedFilePath = normalizePathForUrl(filePath);
  const normalizedRoot = normalizePathForUrl(projectRoot).replace(/\/+$/, "");

  if (normalizedRoot && normalizedFilePath === normalizedRoot) {
    return "";
  }

  if (normalizedRoot && normalizedFilePath.startsWith(normalizedRoot + "/")) {
    return normalizedFilePath.slice(normalizedRoot.length + 1);
  }

  return normalizedFilePath.replace(/^\/+/, "");
};

const encodePathSegments = relativePath =>
  String(relativePath || "")
    .split("/")
    .filter(Boolean)
    .map(segment => encodeURIComponent(segment))
    .join("/");

/**
 * 为项目预览申请一份仅限该项目预览路由的短期凭据。
 *
 * @param {string} projectName - 项目名。
 * @returns {Promise<string>} 预览凭据。
 */
export const requestProjectPreviewToken = async projectName => {
  const response = await authenticatedFetch(`/api/projects/${encodeURIComponent(projectName)}/preview-token`, {
    method: "POST",
  });
  if (!response.ok) {
    throw new Error(`Failed to create preview token (${response.status})`);
  }
  const data = await response.json();
  if (typeof data?.token !== "string" || !data.token) {
    throw new Error("Preview token response is missing a token");
  }
  return data.token;
};

/**
 * 为「无法自定义头」的载体（`<iframe>`/`<img>`/EventSource/`<a download>`）申请一份短期 URL 票据（#626）。
 * 登录态经会话 Authorization 头 POST /api/url-ticket 换取；票据 scope 受限、短 TTL，即便落进 URL/日志
 * 也无法当完整会话调用其它 API，替代此前把会话 JWT 直接拼进 URL 的做法。
 */
export const requestUrlTicket = async (purpose, bindings = {}) => {
  const response = await authenticatedFetch("/api/url-ticket", {
    method: "POST",
    body: JSON.stringify({ purpose, ...bindings }),
  });
  if (!response.ok) {
    throw new Error(`Failed to create URL ticket (${response.status})`);
  }
  const data = await response.json();
  if (typeof data?.token !== "string" || !data.token) {
    throw new Error("URL ticket response is missing a token");
  }
  return data.token;
};

/** 申请票据并把 `?ticket=` 拼到端点 URL（端点自身不带凭据）。 */
const withUrlTicket = async (endpointUrl, purpose, bindings) => {
  const ticket = await requestUrlTicket(purpose, bindings);
  const separator = endpointUrl.includes("?") ? "&" : "?";
  return `${endpointUrl}${separator}ticket=${encodeURIComponent(ticket)}`;
};

// Utility function for authenticated API calls
export const authenticatedFetch = (url, options = {}) => {
  const token = localStorage.getItem("auth-token");
  const { suppressServerErrorToast = false, ...fetchOptions } = options;

  const defaultHeaders = {};

  // Only set Content-Type for non-FormData requests
  if (!(fetchOptions.body instanceof FormData)) {
    defaultHeaders["Content-Type"] = "application/json";
  }

  if (!IS_PLATFORM && token) {
    defaultHeaders["Authorization"] = `Bearer ${token}`;
  }

  return fetch(url, {
    ...fetchOptions,
    headers: {
      ...defaultHeaders,
      ...fetchOptions.headers,
    },
  }).then(response => {
    const refreshedToken = response.headers.get("X-Refreshed-Token");
    if (refreshedToken) {
      localStorage.setItem("auth-token", refreshedToken);
    }
    if (!suppressServerErrorToast && response.status >= 500) {
      window.dispatchEvent(
        new CustomEvent("sati:toast", {
          detail: {
            kind: "error",
            message: `Server error (${response.status}): ${response.statusText || "Internal Server Error"}`,
          },
        }),
      );
    }
    return response;
  });
};

export const createWebHttpAgentStatus = ({
  event = "web_http_request_failed",
  message,
  code,
  status,
  statusText,
  userHint,
  scope = "http",
  detail = {},
} = {}) => ({
  type: "agent_status",
  event,
  detail: Object.fromEntries(
    Object.entries({
      message: message || `Request failed${status ? ` (${status})` : ""}.`,
      code: code || event,
      severity: "error",
      visible: true,
      userHint: userHint || defaultWebHttpUserHint(status),
      scope,
      source: "web_http",
      status,
      statusText,
      ...detail,
    }).filter(([, value]) => value !== undefined),
  ),
});

export const extractAgentStatusFromBody = body => {
  if (!body || typeof body !== "object") return null;
  const status = body.agent_status || body.agentStatus;
  if (
    status &&
    status.type === "agent_status" &&
    typeof status.event === "string" &&
    status.detail &&
    typeof status.detail === "object"
  ) {
    return status;
  }
  return null;
};

export const readAgentStatusErrorFromResponse = async (response, options = {}) => {
  let body = null;
  try {
    body = await response.clone().json();
  } catch {
    // 响应体非 JSON 或已被消费 → body 保持 null（按无 body 提取错误信息）。
    body = null;
  }
  const status =
    extractAgentStatusFromBody(body) ||
    createWebHttpAgentStatus({
      event: options.event || "web_http_request_failed",
      code: options.code,
      message: options.message || response.statusText || `Request failed with HTTP ${response.status}.`,
      status: response.status,
      statusText: response.statusText,
      userHint: options.userHint,
      scope: options.scope || "http",
    });
  return {
    status,
    message: formatAgentStatusForDisplay(status),
  };
};

export const formatAgentStatusForDisplay = status => {
  const detail = status?.detail || {};
  const message =
    typeof detail.message === "string" && detail.message.trim() ? detail.message.trim() : "Request failed.";
  const hint = typeof detail.userHint === "string" && detail.userHint.trim() ? detail.userHint.trim() : "";
  return hint ? `${message}\n${hint}` : message;
};

function defaultWebHttpUserHint(status) {
  if (status === 401 || status === 403) return "Check authentication and permissions, then retry.";
  if (status === 429) return "Wait for the current request or rate limit to clear, then retry.";
  if (status === 413) return "Reduce the request size and retry.";
  if (status && status >= 500) return "The local server or gateway is unavailable. Retry after it recovers.";
  return "Check the request and retry.";
}

// API endpoints
export const api = {
  // Auth endpoints (no token required)
  auth: {
    status: () => fetch("/api/auth/status"),
    login: (username, password) =>
      fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      }),
    register: (username, password) =>
      fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      }),
    user: () => authenticatedFetch("/api/auth/user"),
    logout: () => authenticatedFetch("/api/auth/logout", { method: "POST" }),
  },

  // Protected endpoints
  // config endpoint removed - no longer needed (frontend uses window.location)
  projects: () => authenticatedFetch("/api/projects"),
  alwaysOnDashboardEvents: (limit = 200, since) =>
    authenticatedFetch(
      `/api/always-on/events?limit=${encodeURIComponent(limit)}${since ? `&since=${encodeURIComponent(since)}` : ""}`,
    ),
  allCronJobs: () => authenticatedFetch("/api/always-on/cron-jobs"),
  cronCreate: payload =>
    authenticatedFetch("/api/always-on/cron-jobs", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  cronUpdate: (taskId, payload) =>
    authenticatedFetch(`/api/always-on/cron-jobs/${encodeURIComponent(taskId)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  cronRunNow: (taskId, projectKey) =>
    authenticatedFetch(`/api/always-on/cron-jobs/${encodeURIComponent(taskId)}/run-now`, {
      method: "POST",
      ...(projectKey ? { body: JSON.stringify({ projectKey }) } : {}),
    }),
  cronStop: (taskId, projectKey) =>
    authenticatedFetch(`/api/always-on/cron-jobs/${encodeURIComponent(taskId)}/stop`, {
      method: "POST",
      ...(projectKey ? { body: JSON.stringify({ projectKey }) } : {}),
    }),
  cronDelete: (taskId, projectKey) =>
    authenticatedFetch(`/api/always-on/cron-jobs/${encodeURIComponent(taskId)}`, {
      method: "DELETE",
      ...(projectKey ? { body: JSON.stringify({ projectKey }) } : {}),
    }),
  projectDiscoveryPlans: projectName =>
    authenticatedFetch(`/api/projects/${encodeURIComponent(projectName)}/discovery-plans`),
  executeProjectDiscoveryPlan: (projectName, planId, body = {}) =>
    authenticatedFetch(
      `/api/projects/${encodeURIComponent(projectName)}/discovery-plans/${encodeURIComponent(planId)}/execute`,
      {
        method: "POST",
        body: JSON.stringify(body),
      },
    ),
  discoveryPlanReport: (projectName, planId) =>
    authenticatedFetch(
      `/api/projects/${encodeURIComponent(projectName)}/discovery-plans/${encodeURIComponent(planId)}/report`,
    ),
  projectWorkCycles: projectName => authenticatedFetch(`/api/projects/${encodeURIComponent(projectName)}/work-cycles`),
  applyWorkCycle: (projectName, cycleId) =>
    authenticatedFetch(
      `/api/projects/${encodeURIComponent(projectName)}/work-cycles/${encodeURIComponent(cycleId)}/apply`,
      {
        method: "POST",
      },
    ),
  archiveWorkCycle: (projectName, cycleId) =>
    authenticatedFetch(
      `/api/projects/${encodeURIComponent(projectName)}/work-cycles/${encodeURIComponent(cycleId)}/archive`,
      {
        method: "POST",
      },
    ),
  sessions: (projectName, limit = 5, offset = 0) =>
    authenticatedFetch(`/api/projects/${projectName}/sessions?limit=${limit}&offset=${offset}`),
  // Unified endpoint — all providers through one URL
  unifiedSessionMessages: (
    sessionId,
    provider = "claude",
    { projectName = "", projectPath = "", limit = null, offset = 0 } = {},
  ) => {
    const params = new URLSearchParams();
    params.append("provider", provider);
    if (projectName) params.append("projectName", projectName);
    if (projectPath) params.append("projectPath", projectPath);
    if (limit !== null) {
      params.append("limit", String(limit));
      params.append("offset", String(offset));
    }
    const queryString = params.toString();
    return authenticatedFetch(
      `/api/sessions/${encodeURIComponent(sessionId)}/messages${queryString ? `?${queryString}` : ""}`,
    );
  },
  // 模型上下文快照（按需读取 sidecar；mode=true 完整 / summary 只返回元信息）
  sessionModelContext: (
    sessionId,
    /** @type {{ projectName?: string, projectPath?: string, sessionKind?: string, parentSessionId?: string, relativeTranscriptPath?: string, mode?: string, signal?: AbortSignal }} */
    {
      projectName = "",
      projectPath = "",
      sessionKind,
      parentSessionId,
      relativeTranscriptPath,
      mode = "true",
      signal,
    } = {},
  ) => {
    const params = new URLSearchParams();
    params.append("includeModelContext", mode);
    if (projectName) params.append("projectName", projectName);
    if (projectPath) params.append("projectPath", projectPath);
    if (sessionKind) params.append("sessionKind", sessionKind);
    if (parentSessionId) params.append("parentSessionId", parentSessionId);
    if (relativeTranscriptPath) params.append("relativeTranscriptPath", relativeTranscriptPath);
    return authenticatedFetch(`/api/sessions/${encodeURIComponent(sessionId)}/messages?${params.toString()}`, {
      suppressServerErrorToast: true,
      ...(signal ? { signal } : {}),
    });
  },
  renameProject: (projectName, displayName) =>
    authenticatedFetch(`/api/projects/${projectName}/rename`, {
      method: "PUT",
      body: JSON.stringify({ displayName }),
    }),
  deleteSession: (projectName, sessionId, opts = {}) => {
    const params = new URLSearchParams();
    if (opts.sessionKind) params.append("sessionKind", opts.sessionKind);
    if (opts.parentSessionId) params.append("parentSessionId", opts.parentSessionId);
    if (opts.relativeTranscriptPath) params.append("relativeTranscriptPath", opts.relativeTranscriptPath);
    const query = params.toString();
    return authenticatedFetch(
      `/api/projects/${encodeURIComponent(projectName)}/sessions/${encodeURIComponent(sessionId)}${query ? `?${query}` : ""}`,
      {
        method: "DELETE",
      },
    );
  },
  renameSession: (sessionId, summary, provider) =>
    authenticatedFetch(`/api/sessions/${sessionId}/rename`, {
      method: "PUT",
      body: JSON.stringify({ summary, provider }),
    }),
  forkSession: (sessionId, { projectPath, fromEntryId }) =>
    authenticatedFetch(`/api/sessions/${encodeURIComponent(sessionId)}/fork`, {
      method: "POST",
      body: JSON.stringify({ projectPath, fromEntryId }),
    }),
  deleteProject: (projectName, force = false) =>
    authenticatedFetch(`/api/projects/${projectName}${force ? "?force=true" : ""}`, {
      method: "DELETE",
    }),
  createProject: path =>
    authenticatedFetch("/api/projects/create", {
      method: "POST",
      body: JSON.stringify({ path }),
    }),
  createWorkspace: workspaceData =>
    authenticatedFetch("/api/projects/create-workspace", {
      method: "POST",
      body: JSON.stringify(workspaceData),
    }),
  readFile: (projectName, filePath) =>
    authenticatedFetch(`/api/projects/${projectName}/file?filePath=${encodeURIComponent(filePath)}`),
  fileContentEndpoint: (projectName, filePath, options = {}) => {
    const params = new URLSearchParams({ path: filePath });
    if (options.download) params.set("download", "1");
    if (options.cacheKey !== undefined && options.cacheKey !== null) {
      params.set("_", String(options.cacheKey));
    }
    return `/api/projects/${encodeURIComponent(projectName)}/files/content?${params.toString()}`;
  },
  // 无 Authorization 头的载体（PDF iframe、下载导航）用短期 URL 票据（#626），不再拼会话 JWT。
  fileContentUrl: (projectName, filePath, options = {}) =>
    withUrlTicket(api.fileContentEndpoint(projectName, filePath, options), "file", {
      project: projectName,
      path: filePath,
    }),
  readFileBlob: (projectName, filePath) => authenticatedFetch(api.fileContentEndpoint(projectName, filePath)),
  fileContentSha256: (projectName, filePath) => {
    const params = new URLSearchParams({ path: filePath, sha256: "1" });
    return authenticatedFetch(`/api/projects/${encodeURIComponent(projectName)}/files/content?${params.toString()}`, {
      method: "HEAD",
      cache: "no-store",
    });
  },
  officePdfPreviewEndpoint: (projectName, filePath, options = {}) => {
    const params = new URLSearchParams({ path: filePath });
    if (options.force) {
      params.set("force", "1");
    }
    if (options.cacheKey !== undefined && options.cacheKey !== null) {
      params.set("_", String(options.cacheKey));
    }
    return `/api/projects/${encodeURIComponent(projectName)}/files/preview/pdf?${params.toString()}`;
  },
  // iframe 载体用短期 URL 票据；blob/preflight 走 Authorization 头的裸端点。
  officePdfPreviewUrl: (projectName, filePath, options = {}) =>
    withUrlTicket(api.officePdfPreviewEndpoint(projectName, filePath, options), "file", {
      project: projectName,
      path: filePath,
    }),
  readOfficePdfPreviewBlob: (projectName, filePath, options = {}) => {
    return authenticatedFetch(
      api.officePdfPreviewEndpoint(projectName, filePath, {
        force: options.force,
        cacheKey: options.force ? Date.now() : options.cacheKey,
      }),
      {
        cache: "no-store",
      },
    );
  },
  preflightOfficePdfPreview: (projectName, filePath, options = {}) =>
    authenticatedFetch(
      api.officePdfPreviewEndpoint(projectName, filePath, {
        force: options.force,
        cacheKey: options.cacheKey,
      }),
      {
        cache: "no-store",
        headers: {
          Range: "bytes=0-0",
        },
        signal: options.signal,
      },
    ),
  spreadsheetPreviewManifest: (projectName, filePath, options = {}) => {
    const params = new URLSearchParams({ path: filePath });
    if (options.force) params.set("force", "1");
    if (options.cacheKey !== undefined && options.cacheKey !== null) {
      params.set("_", String(options.cacheKey));
    }
    return authenticatedFetch(
      `/api/projects/${encodeURIComponent(projectName)}/files/preview/spreadsheet/manifest?${params.toString()}`,
      { cache: "no-store", signal: options.signal },
    );
  },
  spreadsheetInteractivePreview: (projectName, filePath, options = {}) => {
    const params = new URLSearchParams({ path: filePath });
    if (options.force) params.set("force", "1");
    if (options.cacheKey !== undefined && options.cacheKey !== null) {
      params.set("_", String(options.cacheKey));
    }
    return authenticatedFetch(
      `/api/projects/${encodeURIComponent(projectName)}/files/preview/spreadsheet/data?${params.toString()}`,
      { cache: "no-store", signal: options.signal },
    );
  },
  spreadsheetSheetPreviewEndpoint: (projectName, filePath, sheetIndex, options = {}) => {
    const params = new URLSearchParams({
      path: filePath,
      sheet: String(sheetIndex),
    });
    if (options.force) params.set("force", "1");
    if (options.cacheKey !== undefined && options.cacheKey !== null) {
      params.set("_", String(options.cacheKey));
    }
    return `/api/projects/${encodeURIComponent(projectName)}/files/preview/spreadsheet/sheet?${params.toString()}`;
  },
  // sheet 以 <img>/iframe 呈现，用短期 URL 票据；preflight 走 Authorization 头的裸端点。
  spreadsheetSheetPreviewUrl: (projectName, filePath, sheetIndex, options = {}) =>
    withUrlTicket(api.spreadsheetSheetPreviewEndpoint(projectName, filePath, sheetIndex, options), "file", {
      project: projectName,
      path: filePath,
    }),
  preflightSpreadsheetSheetPreview: (projectName, filePath, sheetIndex, options = {}) =>
    authenticatedFetch(
      api.spreadsheetSheetPreviewEndpoint(projectName, filePath, sheetIndex, {
        force: options.force,
        cacheKey: options.cacheKey,
      }),
      {
        cache: "no-store",
        headers: {
          Range: "bytes=0-0",
        },
        signal: options.signal,
      },
    ),
  officePreviewStatus: (options = {}) => {
    const params = new URLSearchParams();
    if (options.refresh) params.set("refresh", "1");
    const query = params.toString();
    return authenticatedFetch(`/api/office-preview/status${query ? `?${query}` : ""}`);
  },
  satiConfig: () => authenticatedFetch("/api/config"),
  saveFile: (projectName, filePath, content) =>
    authenticatedFetch(`/api/projects/${projectName}/file`, {
      method: "PUT",
      body: JSON.stringify({ filePath, content }),
    }),
  getFiles: (projectName, options = {}) => authenticatedFetch(`/api/projects/${projectName}/files`, options),

  // File operations
  createFile: (projectName, { path, type, name }) =>
    authenticatedFetch(`/api/projects/${projectName}/files/create`, {
      method: "POST",
      body: JSON.stringify({ path, type, name }),
    }),

  renameFile: (projectName, { oldPath, newName }) =>
    authenticatedFetch(`/api/projects/${projectName}/files/rename`, {
      method: "PUT",
      body: JSON.stringify({ oldPath, newName }),
    }),

  deleteFile: (projectName, { path, type }) =>
    authenticatedFetch(`/api/projects/${projectName}/files`, {
      method: "DELETE",
      body: JSON.stringify({ path, type }),
    }),

  uploadFiles: (projectName, formData) =>
    authenticatedFetch(`/api/projects/${projectName}/files/upload`, {
      method: "POST",
      body: formData,
      headers: {},
    }),

  // 预览 URL 只携带仅限该项目预览路由的短期凭据，不携带会话 JWT（见 project-preview 路由的鉴权）。
  projectPreviewUrl: async (projectName, filePath, projectRoot) => {
    const relativePath = getProjectRelativePath(filePath, projectRoot);
    const encoded = encodePathSegments(relativePath);
    const token = await requestProjectPreviewToken(projectName);
    return `/api/projects/${encodeURIComponent(projectName)}/preview/${encoded}?token=${encodeURIComponent(token)}`;
  },

  downloadProjectZip: projectName => authenticatedFetch(`/api/projects/${encodeURIComponent(projectName)}/download`),

  fileDownloadUrl: (projectName, filePath) => api.fileContentUrl(projectName, filePath, { download: true }),

  // TaskMaster endpoints
  taskmaster: {
    // Initialize TaskMaster in a project
    init: projectName =>
      authenticatedFetch(`/api/taskmaster/init/${projectName}`, {
        method: "POST",
      }),

    // Add a new task
    addTask: (projectName, { prompt, title, description, priority, dependencies }) =>
      authenticatedFetch(`/api/taskmaster/add-task/${projectName}`, {
        method: "POST",
        body: JSON.stringify({ prompt, title, description, priority, dependencies }),
      }),

    // Parse PRD to generate tasks
    parsePRD: (projectName, { fileName, numTasks, append }) =>
      authenticatedFetch(`/api/taskmaster/parse-prd/${projectName}`, {
        method: "POST",
        body: JSON.stringify({ fileName, numTasks, append }),
      }),

    // Get available PRD templates
    getTemplates: () => authenticatedFetch("/api/taskmaster/prd-templates"),

    // Apply a PRD template
    applyTemplate: (projectName, { templateId, fileName, customizations }) =>
      authenticatedFetch(`/api/taskmaster/apply-template/${projectName}`, {
        method: "POST",
        body: JSON.stringify({ templateId, fileName, customizations }),
      }),

    // Update a task
    updateTask: (projectName, taskId, updates) =>
      authenticatedFetch(`/api/taskmaster/update-task/${projectName}/${taskId}`, {
        method: "PUT",
        body: JSON.stringify(updates),
      }),
  },

  // Browse filesystem for project suggestions
  browseFilesystem: (dirPath = null) => {
    const params = new URLSearchParams();
    if (dirPath) params.append("path", dirPath);

    return authenticatedFetch(`/api/browse-filesystem?${params}`);
  },

  createFolder: folderPath =>
    authenticatedFetch("/api/create-folder", {
      method: "POST",
      body: JSON.stringify({ path: folderPath }),
    }),

  // User endpoints
  user: {
    gitConfig: () => authenticatedFetch("/api/user/git-config"),
    updateGitConfig: (gitName, gitEmail) =>
      authenticatedFetch("/api/user/git-config", {
        method: "POST",
        body: JSON.stringify({ gitName, gitEmail }),
      }),
    onboardingStatus: () => authenticatedFetch("/api/user/onboarding-status"),
    completeOnboarding: () =>
      authenticatedFetch("/api/user/complete-onboarding", {
        method: "POST",
      }),
  },

  // 项目看板（Kanban）：全部经 ui/server /api/kanban/* 转发到 gateway kanban_* 方法。
  // 各方法返回 gateway 原始结果（如 { columns, cards, ... } 或 { ok, error }）。
  kanban: {
    _post: async (endpoint, body) => {
      const response = await authenticatedFetch(`/api/kanban/${endpoint}`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        // 动态 import 避免静态依赖 i18n/config（后者又从本模块取 authenticatedFetch，
        // 静态 import 会形成 api.js ↔ config.js 模块加载期循环）。
        const { default: i18n } = await import("../i18n/config.js");
        throw new Error(payload?.error?.message || i18n.t("kanban:errors.requestFailed", { status: response.status }));
      }
      return payload;
    },
    get: body => api.kanban._post("get", body),
    subscribe: body => api.kanban._post("subscribe", body),
    unsubscribe: body => api.kanban._post("unsubscribe", body),
    addCard: body => api.kanban._post("add-card", body),
    updateCard: body => api.kanban._post("update-card", body),
    moveCard: body => api.kanban._post("move-card", body),
    archiveCard: body => api.kanban._post("archive-card", body),
    restoreCard: body => api.kanban._post("restore-card", body),
    purgeCard: body => api.kanban._post("purge-card", body),
    duplicateCard: body => api.kanban._post("duplicate-card", body),
    bulkArchiveCards: body => api.kanban._post("bulk-archive-cards", body),
    bulkMoveCards: body => api.kanban._post("bulk-move-cards", body),
    moveToProject: body => api.kanban._post("move-to-project", body),
    addColumn: body => api.kanban._post("add-column", body),
    renameColumn: body => api.kanban._post("rename-column", body),
    deleteColumn: body => api.kanban._post("delete-column", body),
    reorderColumns: body => api.kanban._post("reorder-columns", body),
    undo: body => api.kanban._post("undo", body),
  },

  // 项目级 hook 信任（协议 1.12）：ui/server /api/hook-trust/* → gateway hook_trust_* 方法。
  // list 返回 { workspaceIdentityKey, entries }；decide 返回 { applied, reason?, entry? }。
  hookTrust: {
    list: async projectKey => {
      const response = await authenticatedFetch(`/api/hook-trust?projectKey=${encodeURIComponent(projectKey)}`);
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        const { default: i18n } = await import("../i18n/config.js");
        throw new Error(
          payload?.error?.message || i18n.t("hookTrust:errors.requestFailed", { status: response.status }),
        );
      }
      return payload;
    },
    decide: async (projectKey, pluginId, verdict) => {
      const response = await authenticatedFetch("/api/hook-trust/decide", {
        method: "POST",
        body: JSON.stringify({ projectKey, pluginId, verdict }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        const { default: i18n } = await import("../i18n/config.js");
        throw new Error(
          payload?.error?.message || i18n.t("hookTrust:errors.requestFailed", { status: response.status }),
        );
      }
      return payload;
    },
  },

  // 知识草稿确认（WS2）：ui/server /api/knowledge-drafts/* → gateway HTTP 面透传。
  // list 返回 { drafts }；confirm 返回 { ok, documentId }；reject 返回 { ok }；
  // gateway 的 404/409/500 语义原样透传（降级不静默）。
  knowledgeDrafts: {
    list: async limit => {
      const query = limit === undefined ? "" : `?limit=${encodeURIComponent(String(limit))}`;
      const response = await authenticatedFetch(`/api/knowledge-drafts${query}`);
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        const { default: i18n } = await import("../i18n/config.js");
        throw new Error(
          payload?.error?.message || i18n.t("knowledgeDrafts:errors.requestFailed", { status: response.status }),
        );
      }
      return payload;
    },
    confirm: async id => {
      const response = await authenticatedFetch("/api/knowledge-drafts/confirm", {
        method: "POST",
        body: JSON.stringify({ id }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        const { default: i18n } = await import("../i18n/config.js");
        throw new Error(
          payload?.error?.message || i18n.t("knowledgeDrafts:errors.requestFailed", { status: response.status }),
        );
      }
      return payload;
    },
    reject: async id => {
      const response = await authenticatedFetch("/api/knowledge-drafts/reject", {
        method: "POST",
        body: JSON.stringify({ id }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        const { default: i18n } = await import("../i18n/config.js");
        throw new Error(
          payload?.error?.message || i18n.t("knowledgeDrafts:errors.requestFailed", { status: response.status }),
        );
      }
      return payload;
    },
  },

  // Generic GET method for any endpoint
  get: endpoint => authenticatedFetch(`/api${endpoint}`),

  // Generic POST method for any endpoint
  post: (endpoint, body) =>
    authenticatedFetch(`/api${endpoint}`, {
      method: "POST",
      ...(body instanceof FormData ? { body } : { body: JSON.stringify(body) }),
    }),

  // Generic PUT method for any endpoint
  put: (endpoint, body) =>
    authenticatedFetch(`/api${endpoint}`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),

  // Generic DELETE method for any endpoint
  delete: (endpoint, options = {}) =>
    authenticatedFetch(`/api${endpoint}`, {
      method: "DELETE",
      ...options,
    }),
};

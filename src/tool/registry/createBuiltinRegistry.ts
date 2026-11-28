import type { EdgeClawMemoryService } from "edgeclaw-memory-core";
import type { BackgroundTaskRuntime } from "../../task/runtime/BackgroundTaskRuntime.js";
import { KanbanBoardManager } from "../../gateway/kanban/KanbanBoardManager.js";
import { createAgentTool, type CreateAgentToolOptions } from "../builtin/agent.js";
import { createAskUserQuestionTool } from "../builtin/askUserQuestion.js";
import { createBashTool, type CreateBashToolOptions } from "../builtin/bash.js";
import { createEditFileTool } from "../builtin/editFile.js";
import { createEgoBrowserTool, type CreateEgoBrowserToolOptions } from "../builtin/egoBrowser.js";
import { createPatentPdfDownloadTool, type CreatePatentPdfDownloadToolOptions } from "../builtin/patentPdfDownload.js";
import { createEditNotebookTool } from "../builtin/editNotebook.js";
import { createExecuteCodeTool } from "../builtin/executeCode.js";
import { createGlobTool } from "../builtin/glob.js";
import { createGrepTool } from "../builtin/grep.js";
import { createGetCurrentTimeTool } from "../builtin/getCurrentTime.js";
import { createReadFileTool } from "../builtin/readFile.js";
import { createSendAttachmentTool } from "../builtin/sendAttachment.js";
import { createEnterPlanModeTool, createExitPlanModeTool } from "../builtin/planMode.js";
import { createStructuredOutputTool } from "../builtin/structuredOutput.js";
import { createTodoWriteTool } from "../builtin/todoWrite.js";
import { createWorkspaceNoteTool } from "../builtin/workspace/WorkspaceNoteTool.js";
import { createWorkspaceShipTool } from "../builtin/workspace/WorkspaceShipTool.js";
import {
  createTaskCreateTool,
  createTaskListTool,
  createTaskOutputTool,
  createTaskStopTool,
  createTaskWaitTool,
} from "../builtin/taskTools.js";
import {
  createMemoryDreamTool,
  createMemoryFlushTool,
  createMemoryGetTool,
  createMemoryListTool,
  createMemoryOverviewTool,
  createMemorySearchTool,
} from "../builtin/memoryTools.js";
import { createWebFetchTool, type CreateWebFetchToolOptions } from "../builtin/webFetch.js";
import { createWebSearchTool, type CreateWebSearchToolOptions } from "../builtin/webSearch.js";
import { createReadSkillTool, type ReadSkillDeps } from "../builtin/readSkill.js";
import { createListSkillsTool } from "../builtin/listSkills.js";
import { createRuleCheckTool, type RuleCheckDeps } from "../builtin/ruleCheck.js";
import { createPatentEvalTool } from "../builtin/patentEval.js";
import { createDraftClaimsTool } from "../builtin/draftClaims.js";
import { createClaimChartTool } from "../builtin/claimChart.js";
import { createDraftSpecificationTool } from "../builtin/draftSpecification.js";
import { createValidateSpecificationTool } from "../builtin/validateSpecification.js";
import { createPatentWorkflowTool } from "../builtin/patentWorkflowTool.js";
import { createPatentWorkflowRunTool } from "../builtin/patentWorkflowRunTool.js";
import { createExportHtmlTool } from "../builtin/exportHtml.js";
import { createRenderPatentDocumentTool } from "../builtin/renderPatentDocument.js";
import { createDocumentStylePresetTool } from "../builtin/documentStylePreset.js";
import { createDocumentStylePanelTool } from "../builtin/documentStylePanel.js";
import { createPatentFigureAnnotateTool } from "../builtin/patentFigureAnnotate.js";
import { createPatentFigureCheckTool } from "../builtin/patentFigureCheck.js";
import { createPatentFigureCompareTool } from "../builtin/patentFigureCompare.js";
import { createPatentFigureGenerateTool } from "../builtin/patentFigureGenerate.js";
import { createPatentFigureManifestTool } from "../builtin/patentFigureManifest.js";
import { createPatentFigureProjectTool } from "../builtin/patentFigureProject.js";
import { createFlexiblePlanTool } from "../builtin/patentFlexiblePlanTool.js";
import { createPatentDocketTool } from "../builtin/patentDocketTool.js";
import { createQueryWritingPatternsTool } from "../builtin/queryWritingPatterns.js";
import { createPatentCandidateRerankTool } from "../builtin/patentCandidateRerank.js";
import { createPatentMetadataTool } from "../builtin/patentMetadata.js";
import { createPatentLegalStatusTool } from "../builtin/patentLegalStatus.js";
import { createPatentSearchTool } from "../builtin/patentSearch.js";
import { registerBuiltinAtoms, type StageProvider } from "../../patent/atoms/index.js";
import {
  createMultiSourceSearchProvider,
  createNuoSearchProvider,
  createPaperSearchSource,
} from "../../patent/data/nuo/searchProvider.js";
import { createPatentWorkerValidateTool } from "../builtin/patentWorkerValidateTool.js";
import { createPatentWikiSearchTool } from "../builtin/patentWikiSearch.js";
import { createPatentKgQueryTool } from "../builtin/patentKgQuery.js";
import { createPatentCaseSearchTool } from "../builtin/patentCaseSearch.js";
import { createPatentDeadlinesTool } from "../builtin/patentDeadlines.js";
import { createPatentFeesTool } from "../builtin/patentFees.js";
import { createKnowledgeNoteSaveTool } from "../builtin/knowledgeNoteSave.js";
import { createAnalyzePatentFigureTool } from "../builtin/analyzePatentFigure.js";
import { createSearchPatentFigureTool } from "../builtin/searchPatentFigure.js";
import { createRecognizeChemicalStructureTool } from "../builtin/recognizeChemicalStructure.js";
import { createEvaluateEvidenceTool } from "../builtin/evaluateEvidence.js";
import { createWriteFileTool } from "../builtin/writeFile.js";
import { createLawSearchTool } from "../../knowledge/legal/law-search-tool.js";
import { createLawVerifyTool } from "../../knowledge/legal/law-verify-tool.js";
import { createEvaluateLegalEvidenceTool } from "../../knowledge/legal/legal-evidence/index.js";
import type { EmbeddingClient } from "../../model/embedding/index.js";
import {
  createLiteratureRegistry,
  createPaperListSourcesTool,
  createPaperSearchTool,
  type CreateLiteratureRegistryOptions,
} from "../../literature/index.js";
import {
  createTeamCreateTool,
  createTeamAddMemberTool,
  createTeamRemoveMemberTool,
  createTeamCreateTaskTool,
  createTeamUpdateTaskTool,
  createTeamReassignTaskTool,
  createTeamSendMessageTool,
  createTeamStatusTool,
  createTeamArchiveTool,
  createTeamShareWriteTool,
  createTeamShareReadTool,
  type TeamToolsOptions,
} from "../builtin/team/index.js";
import {
  createKanbanAddCardTool,
  createKanbanAddColumnTool,
  createKanbanBulkDeleteCardsTool,
  createKanbanBulkMoveCardsTool,
  createKanbanDeleteCardTool,
  createKanbanDeleteColumnTool,
  createKanbanDuplicateCardTool,
  createKanbanGetTool,
  createKanbanMoveCardToWorkspaceTool,
  createKanbanMoveCardTool,
  createKanbanPurgeCardTool,
  createKanbanRenameColumnTool,
  createKanbanRestoreCardTool,
  createKanbanUndoTool,
  createKanbanUpdateCardTool,
} from "../builtin/kanban.js";
import type { SatiToolDefinition, ToolDomain } from "../protocol/types.js";
import { ToolRegistry } from "./ToolRegistry.js";

/** 标注工具业务域（工具定义处未标注时使用注册表集中标注）。 */
function annotate(tool: SatiToolDefinition, domain: ToolDomain): SatiToolDefinition {
  return tool.domain === undefined ? { ...tool, domain } : tool;
}

export type CreateBuiltinRegistryOptions = {
  /**
   * Register the J-Space workspace tools (`workspace_note` / `workspace_ship`).
   * Off by default so the default tool set (and recorded replay fixtures'
   * toolSchemaDigest) is unchanged; the gateway enables it alongside the
   * workspace ledger.
   */
  workspaceLedgerTools?: boolean;
  bash?: CreateBashToolOptions;
  /**
   * `web_search` defaults to the GLM/Z.AI provider. Pass `false` to skip
   * registering web_search; pass an options object to select GLM or Tavily
   * and customize apiKey / endpoint.
   */
  webSearch?: CreateWebSearchToolOptions | false;
  /**
   * `knowledge_note_save` 写入模式（WS2 草稿闸门）：`draft`（默认）经草稿确认
   * 后入库；`direct` 直写逃生口。只影响运行时行为——工具的 name/inputSchema/
   * description 保持不变，llm-replay fixture 的 toolSchemaDigest 不受影响。
   */
  knowledgeNoteSaveMode?: "direct" | "draft";
  /**
   * `agent` subagent tool. **Opt-in** because it requires a model client at
   * execution time — the AgentLoop forwards the loop's model client through
   * `SatiToolRuntimeContext.model`, but stand-alone tool runtimes (e.g.
   * tests) may not have one. Pass `true` (default) to register; pass `false`
   * to skip; pass an options object to customize the subagent presets or
   * lock the provider/model.
   */
  agent?: CreateAgentToolOptions | boolean;
  /**
   * `web_fetch` builtin tool. **Opt-in** (default: registered) because it
   * issues HTTP requests and a secondary model call. Pass `false` to skip.
   * Pass an options object to override the provider / model id used for the
   * secondary model call. Without a model client the tool returns the raw
   * markdown without summarization.
   */
  webFetch?: CreateWebFetchToolOptions | false;
  /**
   * `ego_browser` builtin tool (drives the ego-browser CLI / ego lite real
   * Chromium). Registered by default on macOS; the tool's `checkAvailability`
   * filters it out when the ego-browser CLI is not installed. Pass `false` to
   * skip registration entirely.
   */
  egoBrowser?: CreateEgoBrowserToolOptions | false;
  /**
   * `patent_pdf_download` builtin tool — 基于 ego-browser 下载拦截批量下载
   * Google Patents PDF（写文件，权限 ask）。Registered by default；依赖
   * ego-browser 可用（tool 内自检）。注意：注册在 `patent` 域块内，传
   * `patent: false` 会连带关闭本工具。Pass `false` to skip registration.
   */
  patentPdfDownload?: CreatePatentPdfDownloadToolOptions | false;
  /**
   * Background task tools (`task_create` / `task_list` / `task_output` /
   * `task_wait` / `task_stop`). **Opt-in** — pass `{ runtime }` to register; absent or
   * `false` keeps them out of the registry. Stand-alone runtimes that do
   * not provide a `BackgroundTaskRuntime` would otherwise see every call
   * fail with `unsupported_tool`.
   */
  backgroundTasks?: { runtime: BackgroundTaskRuntime } | false;
  /**
   * `memory_*` agent memory tools（memory_overview / memory_list /
   * memory_search / memory_get / memory_flush / memory_dream — EdgeClaw
   * 记忆内核）。**Opt-in** — pass `{ service }` to register; absent or
   * `false` keeps them out of the registry (memory 未配置时不注册，对应
   * system prompt 也不会出现 ClawXMemory 段落)。
   */
  memory?: { service: EdgeClawMemoryService } | false;
  /**
   * `structured_output` builtin (A3). Registered by default — the tool is
   * inert without a model client requesting it via `tool_choice`, but the
   * registry must contain it so non-interactive hosts can opt in. Pass
   * `false` to skip.
   */
  structuredOutput?: false;
  /**
   * `ask_user_question` builtin (B1). Registered by default; an absent
   * `SatiElicitationChannel` at execution time causes the tool to
   * return a runtime error rather than crash the loop. Pass `false` to
   * skip registration in headless contexts.
   */
  askUserQuestion?: false;
  /**
   * `read_skill` builtin. **Opt-in** — pass `{ loader, lister }` to
   * register; absent or `false` keeps it out of the registry. The loader
   * fetches skill content by name; the lister enumerates available skill
   * names for the "not found" diagnostic message.
   */
  readSkill?: ReadSkillDeps | false;
  /**
   * `document_style_panel` / `document_style_preset`（文书排版调参面板）工具。
   * **Opt-in**：无参 `createBuiltinRegistry()` 不注册——保持与 llm-replay fixture
   * 录制时的工具集一致（请求键 toolSchemaDigest 含工具列表，新增工具即破坏既有
   * fixture，须重录或条件注册；team_* 工具同先例）。createLocalGateway 传 `{}` 注册。
   */
  documentStyle?: Record<string, never>;
  /**
   * `patent_docket` 是否暴露 P0-2/P0-3 扩展 schema（kind/disposition/blocking/summary）。
   * **Opt-in**：默认 false，保持无参注册的工具 schema 与 llm-replay fixture 逐字节一致
   *（请求键含 inputSchema）。网关（projectRuntimeTools）传 true 启用。
   */
  patentDocketTaxonomy?: boolean;
  /**
   * `query_writing_patterns`（P1-1 写作范式检索）。**Opt-in**：默认不注册，避免改变
   * 默认工具集破坏 llm-replay fixture；网关传 true 启用。
   */
  writingPatterns?: boolean;
  /**
   * patent_figure_generate / patent_figure_check / patent_figure_project（附图生成、
   * 细则 21 条双向标记核验、STEP 无头投影）。Registered by default（patent_figure_generate
   * 已入 patent_workflow_run 的 figure_generate 阶段指引，默认可用）。Pass `false` to skip
   * ——会改变 patent 会话工具集摘要，需重录 deepseek-v4-flash-basic fixture
   * （scripts/record-real-fixture.ts）。
   */
  patentFigure?: false;
  /**
   * `enter_plan_mode` / `exit_plan_mode` builtins. Registered by default —
   * these lightweight skeleton tools let the model request a permission-mode
   * switch to plan (read-only) and back. Pass `false` to skip.
   */
  planMode?: false;
  /**
   * `rule_check` builtin (constitutional rule engine). Registered by default —
   * read-only deterministic check over the bundled rule assets. Pass `false`
   * to skip, or pass `{ loader }` to supply a custom scope→RuleSet loader.
   */
  ruleCheck?: RuleCheckDeps | false;
  /**
   * Patent-domain tools (`patent_eval` / `draft_claims` / `draft_specification` /
   * `validate_specification` / `patent_wiki_search` / `analyze_patent_figure` /
   * `search_patent_figure`). Registered by default — pure read-only
   * deterministic tools. Pass `false` to keep them out of the registry.
   */
  patent?: false;
  /**
   * `search_patent_figure` builtin（附图检索）。Registered by default — pure
   * read-only retrieval over the figure analysis index
   * (`.sati/figures-index.json`). Pass `{ embeddingClient }` to enable
   * hybrid keyword + vector retrieval; absent → keyword-only.
   */
  searchPatentFigure?: { embeddingClient?: EmbeddingClient };
  /**
   * `patent_workflow_run` / `patent_workflow` 的 per-node 模型覆盖（modelHint 名 →
   * provider/model，来自 pilot config `patents.modelHints`）。未传时 modelHint
   * 忽略、全部节点走会话模型（多 judge 共识退化为同模型采样）。
   */
  patentModelHints?: Record<string, { provider?: string; model: string }>;
  /**
   * Legal-domain tools (`law_search` — 中国法律法规全文检索，宝宸知识库）。
   * Registered by default. 数据库缺失时工具返回 setup_required 状态。
   * Pass `false` to keep them out of the registry.
   */
  legal?: false;
  /**
   * Literature-domain tools (`paper_search` / `paper_list_sources` — 学术论文
   * 检索，免费无 key）。Registered by default：arXiv / OpenAlex / Semantic
   * Scholar / Crossref 全部零配置可用。Pass `false` 关闭；传配置对象可
   * 按源开关 / 设置 OpenAlex polite pool 邮箱 / Semantic Scholar 提额 key。
   */
  paperSearch?: CreateLiteratureRegistryOptions | false;
  /**
   * `export_html` builtin（HTML 交付物导出）。Registered by default.
   * Pass `false` to keep it out of the registry.
   */
  exportHtml?: false;
  /**
   * team_* 工具（M3）：团队编排工具面——9 工具（建队/招募/退休/任务/消息/状态/归档）。
   * 注入 createLocalGateway 的 teamDb + teamScheduler + 广播闭包；未传则不注册。
   * 管理面 6 工具 domain "team:manage"（仅 captain），作业面 3 工具 domain "team"（成员可见）。
   */
  team?: TeamToolsOptions;
  /**
   * `kanban_*` 项目看板工具（Phase 4）。注入 createLocalGateway 的 KanbanBoardManager；
   * 未传则不注册，保持默认工具集不变（避免破坏 llm-replay fixture 的 toolSchemaDigest）。
   */
  kanban?: KanbanBoardManager;
};

export function createBuiltinRegistry(options?: CreateBuiltinRegistryOptions): ToolRegistry {
  // 阶段四 T9 收尾：全部内置工具已声明 outputSchema，注册表开启强制（新工具未声明即 fail-loud）。
  const registry = new ToolRegistry({ requireOutputSchema: true });
  // 学术文献连接器注册表（阶段 1b）：paper 工具与专利多源检索共享同一实例；
  // paperSearch=false 时为 undefined（专利多源检索回退 nuo 单源）。
  const literatureRegistry =
    options?.paperSearch !== false ? createLiteratureRegistry(options?.paperSearch) : undefined;
  registry.register(annotate(createGetCurrentTimeTool(), "session"));
  if (options?.workspaceLedgerTools === true) {
    registry.register(annotate(createWorkspaceShipTool(), "session"));
    registry.register(annotate(createWorkspaceNoteTool(), "session"));
  }
  registry.register(annotate(createReadFileTool(), "filesystem"));
  registry.register(annotate(createSendAttachmentTool(), "session"));
  registry.register(annotate(createGlobTool(), "filesystem"));
  registry.register(annotate(createGrepTool(), "filesystem"));
  registry.register(annotate(createEditFileTool(), "filesystem"));
  registry.register(annotate(createEditNotebookTool(), "filesystem"));
  registry.register(annotate(createWriteFileTool(), "filesystem"));
  registry.register(annotate(createBashTool(options?.bash), "shell"));
  registry.register(
    annotate(
      createExecuteCodeTool({
        webSearch: options?.webSearch !== false,
      }),
      "shell",
    ),
  );
  if (options?.webSearch !== false) {
    registry.register(annotate(createWebSearchTool(options?.webSearch), "search"));
  }
  if (options?.webFetch !== false) {
    registry.register(annotate(createWebFetchTool(options?.webFetch), "network"));
  }
  if (options?.egoBrowser !== false) {
    registry.register(annotate(createEgoBrowserTool(options?.egoBrowser), "network"));
  }
  if (options?.agent !== false) {
    const agentOpts = options?.agent === true || options?.agent === undefined ? undefined : options.agent;
    registry.register(annotate(createAgentTool(agentOpts), "agent"));
  }
  if (options?.backgroundTasks) {
    const runtime = options.backgroundTasks.runtime;
    registry.register(annotate(createTaskCreateTool(runtime), "session"));
    registry.register(annotate(createTaskListTool(runtime), "session"));
    registry.register(annotate(createTaskOutputTool(runtime), "session"));
    registry.register(annotate(createTaskWaitTool(runtime), "session"));
    registry.register(annotate(createTaskStopTool(runtime), "session"));
  }
  if (options?.memory) {
    const service = options.memory.service;
    registry.register(annotate(createMemoryOverviewTool(service), "session"));
    registry.register(annotate(createMemoryListTool(service), "session"));
    registry.register(annotate(createMemorySearchTool(service), "session"));
    registry.register(annotate(createMemoryGetTool(service), "session"));
    registry.register(annotate(createMemoryFlushTool(service), "session"));
    registry.register(annotate(createMemoryDreamTool(service), "session"));
  }
  if (options?.structuredOutput !== false) {
    registry.register(annotate(createStructuredOutputTool(), "custom"));
  }
  if (options?.askUserQuestion !== false) {
    registry.register(annotate(createAskUserQuestionTool(), "session"));
  }
  if (options?.planMode !== false) {
    registry.register(annotate(createEnterPlanModeTool(), "session"));
    registry.register(annotate(createExitPlanModeTool(), "session"));
  }
  registry.register(annotate(createTodoWriteTool(), "session"));
  if (options?.exportHtml !== false) {
    registry.register(annotate(createExportHtmlTool(), "html"));
  }
  if (options?.patent !== false) {
    // 内置 Pipeline 原子（Atom 契约 + StageHandler）装配：幂等，同名覆盖。
    registerBuiltinAtoms();
    registry.register(annotate(createPatentEvalTool(), "patent"));
    registry.register(annotate(createDraftClaimsTool(), "patent"));
    registry.register(annotate(createClaimChartTool(), "patent"));
    registry.register(annotate(createRenderPatentDocumentTool(), "patent"));
    if (options?.documentStyle !== undefined) {
      // 文书排版调参面板工具（opt-in：无参注册会破坏 llm-replay fixture 工具集匹配）
      registry.register(annotate(createDocumentStylePresetTool(), "patent"));
      registry.register(annotate(createDocumentStylePanelTool(), "patent"));
    }
    if (options?.patentFigure !== false) {
      registry.register(annotate(createPatentFigureGenerateTool(), "patent"));
      registry.register(annotate(createPatentFigureCheckTool(), "patent"));
      registry.register(annotate(createPatentFigureProjectTool(), "patent"));
      // 批次 B-1：三个纯能力模块的工具化暴露（补标号 / 生成↔识图比对 / 交付物清单）。
      // 与上面三个制图工具同组——`patentFigure: false` 一并排除（工具集摘要会变 ⇒ 须重录）。
      registry.register(annotate(createPatentFigureAnnotateTool(), "patent"));
      registry.register(annotate(createPatentFigureCompareTool(), "patent"));
      registry.register(annotate(createPatentFigureManifestTool(), "patent"));
    }
    registry.register(annotate(createDraftSpecificationTool(), "patent"));
    registry.register(annotate(createValidateSpecificationTool(), "patent"));
    registry.register(annotate(createPatentWorkflowTool(), "patent"));
    const patentModelHints = options?.patentModelHints;
    registry.register(
      annotate(
        createFlexiblePlanTool(patentModelHints !== undefined ? { modelHints: patentModelHints } : {}),
        "patent",
      ),
    );
    // 案卷轮次状态机（P0-1）：纯文件读写无模型依赖，随 patent 域默认注册。
    // 扩展 schema（P0-2/P0-3）走 opt-in，默认保持 replay fixture 的 toolSchemaDigest 不变。
    registry.register(
      annotate(createPatentDocketTool({ exposeTaxonomy: options?.patentDocketTaxonomy === true }), "patent"),
    );
    // 写作范式检索（P1-1）：只读确定性语料，与 slop 门禁互补；opt-in 以保 fixture。
    if (options?.writingPatterns === true) {
      registry.register(annotate(createQueryWritingPatternsTool(), "patent"));
    }
    // 检索候选 LLM 摘要精排（P0-3）：只读、会话模型不可用时自行降级，随 patent 域默认注册。
    registry.register(annotate(createPatentCandidateRerankTool(), "patent"));
    // 多源检索（阶段 1b）：nuo 专利 + paper 论文并行；paper 禁用时仅 nuo 单源。
    const searchSources: Array<NonNullable<StageProvider["search"]>> = [];
    const nuoSearch = createNuoSearchProvider().search;
    if (nuoSearch !== undefined) searchSources.push(nuoSearch);
    if (literatureRegistry !== undefined) {
      searchSources.push(createPaperSearchSource(literatureRegistry));
    }
    const search = createMultiSourceSearchProvider(searchSources).search;
    registry.register(
      annotate(
        createPatentWorkflowRunTool({
          search,
          // 装配时启用的检索源数（nuo + 可选 paper）；paperSearch=false 时只有 nuo=1，
          // quality-gate 据此放宽单源门槛。运行期源失败不回改此值（保守）。
          sourceCount: searchSources.length,
          ...(options?.patentModelHints !== undefined ? { modelHints: options.patentModelHints } : {}),
        }),
        "patent",
      ),
    );
    registry.register(annotate(createPatentWorkerValidateTool(), "patent"));
    registry.register(annotate(createEvaluateEvidenceTool(), "patent"));
    registry.register(annotate(createPatentMetadataTool(), "patent"));
    registry.register(annotate(createPatentLegalStatusTool(), "patent"));
    registry.register(annotate(createPatentSearchTool(), "patent"));
    if (options?.patentPdfDownload !== false) {
      registry.register(annotate(createPatentPdfDownloadTool(options?.patentPdfDownload), "patent"));
    }
    registry.register(annotate(createPatentWikiSearchTool(), "patent"));
    registry.register(annotate(createPatentKgQueryTool(), "patent"));
    registry.register(annotate(createPatentCaseSearchTool(), "patent"));
    // 法定期限计算（A3）：纯计算 + 随包节假日资产，随 patent 域默认注册。
    registry.register(annotate(createPatentDeadlinesTool(), "patent"));
    registry.register(annotate(createPatentFeesTool(), "patent"));
    registry.register(annotate(createKnowledgeNoteSaveTool({ saveMode: options?.knowledgeNoteSaveMode }), "patent"));
    registry.register(annotate(createAnalyzePatentFigureTool(), "patent"));
    registry.register(
      annotate(
        createSearchPatentFigureTool({ embeddingClient: options?.searchPatentFigure?.embeddingClient }),
        "patent",
      ),
    );
    registry.register(annotate(createRecognizeChemicalStructureTool(), "patent"));
  }
  if (options?.legal !== false) {
    registry.register(annotate(createLawSearchTool(), "legal"));
    // 法条引用核验：同一个 knowledge.db，但判的是「引用是否成立」而非「哪条文怎么说」。
    registry.register(annotate(createLawVerifyTool(), "legal"));
    // 八类法定证据三性判定：与专利域 evaluate_evidence 分列（证据类型体系不同）。
    registry.register(annotate(createEvaluateLegalEvidenceTool(), "legal"));
  }
  if (literatureRegistry !== undefined) {
    registry.register(annotate(createPaperListSourcesTool({ registry: literatureRegistry }), "literature"));
    registry.register(annotate(createPaperSearchTool({ registry: literatureRegistry }), "literature"));
  }
  if (options?.ruleCheck !== false) {
    registry.register(
      annotate(createRuleCheckTool(options?.ruleCheck === undefined ? undefined : options.ruleCheck), "quality"),
    );
  }
  if (options?.readSkill) {
    registry.register(annotate(createReadSkillTool(options.readSkill), "session"));
    // 清单分组后的按需展开：组 → 名字 + 描述；与 prompt 渲染共用同一套归组规则。
    registry.register(annotate(createListSkillsTool({ lister: options.readSkill.lister }), "session"));
  }
  if (options?.team) {
    const { db, scheduler, emit, workerGate } = options.team;
    // 契约：9 个 creator 内部不标注 domain（domain 由注册表集中打标）。
    // annotate 只补不覆盖——若未来 creator 自标 domain，注册后 domain 来源
    // 会不一致（自标优先），改动 creator 时需同步本块约定。
    // 管理面（team:manage，仅 captain）
    registry.register(annotate(createTeamCreateTool({ db, scheduler, emit }), "team:manage"));
    registry.register(annotate(createTeamAddMemberTool({ db, scheduler, emit }), "team:manage"));
    registry.register(annotate(createTeamRemoveMemberTool({ db, scheduler, emit }), "team:manage"));
    registry.register(annotate(createTeamCreateTaskTool({ db, scheduler, emit, workerGate }), "team:manage"));
    registry.register(annotate(createTeamReassignTaskTool({ db, scheduler, emit }), "team:manage"));
    registry.register(annotate(createTeamArchiveTool({ db, scheduler, emit }), "team:manage"));
    // 作业面（team，成员角色可见）
    registry.register(annotate(createTeamUpdateTaskTool({ db, scheduler, emit }), "team"));
    registry.register(annotate(createTeamSendMessageTool({ db, scheduler, emit }), "team"));
    registry.register(annotate(createTeamStatusTool({ db, scheduler, emit }), "team"));
    // P1-4：团队共享黑板写/读（作业面，成员可见；黑板不驱动调度，只供成员主动读写）
    registry.register(annotate(createTeamShareWriteTool({ db, emit }), "team"));
    registry.register(annotate(createTeamShareReadTool({ db, emit }), "team"));
  }
  if (options?.kanban) {
    const kanban = options.kanban;
    // 看板工具不标注 domain（通用工作区能力，所有角色默认可见）。
    registry.register(createKanbanGetTool(kanban));
    registry.register(createKanbanAddCardTool(kanban));
    registry.register(createKanbanUpdateCardTool(kanban));
    registry.register(createKanbanDeleteCardTool(kanban));
    registry.register(createKanbanRestoreCardTool(kanban));
    registry.register(createKanbanPurgeCardTool(kanban));
    registry.register(createKanbanBulkDeleteCardsTool(kanban));
    registry.register(createKanbanBulkMoveCardsTool(kanban));
    registry.register(createKanbanMoveCardTool(kanban));
    registry.register(createKanbanDuplicateCardTool(kanban));
    registry.register(createKanbanMoveCardToWorkspaceTool(kanban));
    registry.register(createKanbanAddColumnTool(kanban));
    registry.register(createKanbanRenameColumnTool(kanban));
    registry.register(createKanbanDeleteColumnTool(kanban));
    registry.register(createKanbanUndoTool(kanban));
  }
  return registry;
}

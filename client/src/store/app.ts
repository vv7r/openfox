import { create } from 'zustand'
import type {
  ChatAskUserPayload,
  ChatLLMRetryFailedPayload,
  ChatLLMRetryPayload,
  ChatPathConfirmationPayload,
  ChatPrefillPayload,
  ChatPrefillProgressPayload,
  ChatStatsPayload,
  ChatVisionFallbackPayload,
  ChatDeltaPayload,
  ContextStatePayload,
  CriteriaUpdatedPayload,
  GitStatusPayload,
  PendingPathConfirmationPayload,
  PendingQuestionPayload,
  ProjectListPayload,
  QueueStatePayload,
  ServerMessage,
  SessionCreatedPayload,
  SessionPausePayload,
  SessionRunningPayload,
  SessionStatePayload,
} from '@shared/protocol.js'
import type {
  ContextState,
  MetadataEntry,
  Project,
  Session,
  SessionStatsSummary,
  SessionSummary,
  UserStepChoice,
  WorkflowExecution,
  WorkflowExecutionStatus,
  WorkflowParameter,
  WorkflowScope,
  MessageStats,
} from '@shared/types.js'
import type { Locale } from '@shared/i18n/index.js'
import type { DevServerState } from '@shared/dev-server.js'

export type AppDialog =
  | 'update'
  | 'changelog'
  | { kind: 'project-settings'; projectId: string }
  | { kind: 'delete-project'; projectId: string; name: string; workdir: string }
  | { kind: 'permissions'; path: string; retry: () => void }
  | {
      kind: 'effort-gate'
      from?: string | undefined
      to: string
      label?: string | undefined
      resolve: (keep: boolean) => void
    }

export type LayoutMode = 'editor-first' | 'agent-first'
export type MobilePane = 'project' | 'agent' | 'workspace'
export type QueuedMessage = NonNullable<QueueStatePayload['messages']>[number]
export type LiveTurnStats = ChatStatsPayload['stats']

export interface AppState {
  auth: 'checking' | 'required' | 'rejected' | 'ready'
  connected: boolean
  locale: Locale
  layout: LayoutMode
  leftCollapsed: boolean
  rightCollapsed: boolean
  mobilePane: MobilePane
  projects: Project[]
  sessions: SessionSummary[]
  session: Session | null
  git: GitStatusPayload | null
  version: string | null
  model: string | null
  context: ContextState | null
  stats: SessionStatsSummary | null
  liveStats: LiveTurnStats | null
  confirmations: PendingPathConfirmationPayload[]
  questions: PendingQuestionPayload[]
  queue: QueuedMessage[]
  chatError: string | null
  /** A launch the composer has to run, since it owns the draft and the parameter dialog. */
  llmRetry: LlmRetry | null
  prefill: Prefill | null
  /** Keyed `${messageId}-${attachmentId}`. */
  visionFallbacks: Record<string, ChatVisionFallbackPayload>
  /** Background sessions with activity the user has not seen. */
  unreadSessions: string[]
  /** Call ids waiting for an answer in sessions other than the open one. */
  confirmationsElsewhere: Record<string, string[]>
  agents: AgentInfo[]
  providers: ProviderInfo[]
  commands: NamedItem[]
  workflows: NamedItem[]
  skills: NamedItem[]
  autoLaunched: TaskAutoLaunch | null
  runningTasks: number
  update: UpdateInfo
  appDialog: AppDialog | null
  /** Folder new projects are created in. */
  projectsRoot: string | null
  /** The left panel is asking for the name of a new project. */
  creatingProject: boolean
  agentDialog: AgentDialog | null
  sessionsHasMore: boolean
  execution: WorkflowExecution | null
  panel: PanelId | null
  display: Record<string, string>
  unreadNotifications: number
  requiresAuth: boolean
  settingsTab: string | null
  /** At least one connected MCP server is on for the open session. */
  mcpActive: boolean
  /** Names of the MCP servers, whose tools reach the agent prefixed with them. */
  mcpServers: string[]
  devServerState: DevServerState
  /** The item a settings tab should open straight into. */
  settingsEdit: { id: string; scope?: WorkflowScope } | null
}

export type PanelId = 'tasks' | 'git' | 'processes' | 'mcp' | 'permissions' | 'notifications' | 'settings'

export interface UpdateInfo {
  status: 'idle' | 'checking' | 'upToDate' | 'available' | 'error'
  current: string | null
  latest: string | null
}

export type LlmRetry =
  { status: 'retrying'; attempt: number; retryInMs: number; error: string } | { status: 'failed'; error: string }

/** The LLM call still processing its prompt: engine-measured fields arrive with chat.prefill_progress. */
export type Prefill = { messageId: string; contextTokens: number; startedAt: number } & Partial<
  Omit<ChatPrefillProgressPayload, 'messageId'>
>

export type AgentDialog = { kind: 'search' } | { kind: 'turn-stats'; stats: MessageStats }

export interface TaskAutoLaunch {
  taskId: string
  taskTitle: string
  sessionId: string
  projectId: string
}

export interface NamedItem {
  id: string
  name: string
  description?: string
  color?: string
  /** Workflows declare their parameters, commands only name them. */
  parameters?: WorkflowParameter[]
  paramNames?: string[]
  /** Workflows only: the same id can exist in several scopes. */
  scope?: WorkflowScope
  subGroups?: string[]
  startCondition?: { type: string }
}

export interface AgentInfo {
  id: string
  name: string
  color?: string
  subagent?: boolean
}

export interface ProviderInfo {
  id: string
  name: string
  models: Array<{
    id: string
    reasoningEfforts?: string[]
    supportsVision?: boolean
    contextWindow?: number
    reasoningEffortOverride?: string
    thinkingEnabled?: boolean
    thinkingLevel?: string
  }>
  isActive?: boolean
  url?: string
  status?: string
  backend?: string
  isLocal?: boolean
}

export const SESSION_DEFAULTS = {
  session: null,
  git: null,
  context: null,
  stats: null,
  liveStats: null,
  confirmations: [],
  questions: [],
  queue: [],
  chatError: null,
  llmRetry: null,
  prefill: null,
  visionFallbacks: {},
  execution: null,
  agentDialog: null,
  mcpActive: false,
  mcpServers: [],
  devServerState: 'off',
} satisfies Partial<AppState>

export const useApp = create<AppState>(() => ({
  auth: 'checking',
  connected: false,
  locale: 'en',
  layout: 'editor-first',
  leftCollapsed: false,
  rightCollapsed: false,
  mobilePane: 'agent',
  projects: [],
  sessions: [],
  unreadSessions: [],
  confirmationsElsewhere: {},
  version: null,
  model: null,
  agents: [],
  providers: [],
  commands: [],
  workflows: [],
  skills: [],
  autoLaunched: null,
  runningTasks: 0,
  update: { status: 'idle', current: null, latest: null },
  appDialog: null,
  projectsRoot: null,
  creatingProject: false,
  sessionsHasMore: false,
  panel: null,
  display: {},
  unreadNotifications: 0,
  requiresAuth: false,
  settingsTab: null,
  settingsEdit: null,
  ...SESSION_DEFAULTS,
}))

export function parseLayout(value: string | undefined): LayoutMode {
  return value === 'agent-first' ? 'agent-first' : 'editor-first'
}

function updateSession(state: AppState, sessionId: string | undefined, patch: Partial<Session>): void {
  if (state.session && state.session.id === sessionId) useApp.setState({ session: { ...state.session, ...patch } })
}

function upsertByCallId<T extends { callId: string }>(list: T[], item: T): T[] {
  return [...list.filter((entry) => entry.callId !== item.callId), item]
}

const BACKGROUND_ACTIVITY = new Set<string>([
  'chat.message',
  'chat.done',
  'chat.error',
  'chat.progress',
  'chat.format_retry',
  'chat.llm_retry',
  'chat.llm_retry_failed',
  'chat.vision_fallback',
  'criteria.updated',
])

function withoutConfirmations(all: Record<string, string[]>, sessionIds: string[]): Record<string, string[]> {
  return Object.fromEntries(Object.entries(all).filter(([id]) => !sessionIds.includes(id)))
}

/** The server's view of what waits in the project's other sessions. */
export function confirmationsFromServer(
  pending: Record<string, Array<{ callId: string }>> | undefined,
  openSessionId: string | null,
): Record<string, string[]> {
  return Object.fromEntries(
    Object.entries(pending ?? {})
      .filter(([id, calls]) => id !== openSessionId && calls.length > 0)
      .map(([id, calls]) => [id, calls.map((call) => call.callId)]),
  )
}

function trackElsewhere(state: AppState, message: ServerMessage): void {
  if (!message.sessionId || state.session?.id === message.sessionId) return
  const { callId } = message.payload as { callId: string }
  const current = state.confirmationsElsewhere[message.sessionId] ?? []
  if (message.type !== 'session.confirmation_resolved') {
    if (current.includes(callId)) return
    useApp.setState({
      confirmationsElsewhere: { ...state.confirmationsElsewhere, [message.sessionId]: [...current, callId] },
    })
    return
  }
  const { [message.sessionId]: _resolved, ...others } = state.confirmationsElsewhere
  const remaining = current.filter((id) => id !== callId)
  useApp.setState({
    confirmationsElsewhere: remaining.length > 0 ? { ...others, [message.sessionId]: remaining } : others,
  })
}

/** Opening a session reads it and answers its confirmations in place. */
export function markSessionSeen(sessionId: string): void {
  const state = useApp.getState()
  const { [sessionId]: _seen, ...others } = state.confirmationsElsewhere
  useApp.setState({
    unreadSessions: state.unreadSessions.filter((id) => id !== sessionId),
    confirmationsElsewhere: others,
  })
}

/** The app-level effects of a server event; the feed has its own reducer. */
export function applyAppMessage(message: ServerMessage): void {
  const state = useApp.getState()
  const isOpen = state.session?.id === message.sessionId
  if (
    !isOpen &&
    message.sessionId &&
    BACKGROUND_ACTIVITY.has(message.type) &&
    !state.unreadSessions.includes(message.sessionId)
  ) {
    useApp.setState({ unreadSessions: [...state.unreadSessions, message.sessionId] })
  }
  switch (message.type) {
    case 'session.running': {
      const { isRunning } = message.payload as SessionRunningPayload
      const { session } = state
      useApp.setState({
        sessions: state.sessions.map((s) => (s.id === message.sessionId ? { ...s, isRunning } : s)),
        session: session && session.id === message.sessionId ? { ...session, isRunning } : session,
        ...(isOpen && !isRunning ? { prefill: null } : {}),
      })
      return
    }
    case 'session.state': {
      const payload = message.payload as SessionStatePayload
      if (state.session?.id !== payload.session.id) return
      useApp.setState({
        session: payload.session,
        confirmations: payload.pendingConfirmations ?? [],
        questions: payload.pendingQuestions ?? [],
        ...(payload.sessionStats ? { stats: payload.sessionStats } : {}),
        liveStats: null,
        // Keeps the live progress of the call it already shows; without one, no call is prefilling
        prefill: payload.prefill
          ? state.prefill?.messageId === payload.prefill.messageId
            ? state.prefill
            : { ...payload.prefill }
          : null,
      })
      return
    }
    case 'project.list': {
      const { projects } = message.payload as ProjectListPayload
      useApp.setState({ projects })
      return
    }
    case 'session.created': {
      const { session } = message.payload as SessionCreatedPayload
      if (session.projectId !== state.session?.projectId && session.projectId !== state.sessions[0]?.projectId) return
      if (state.sessions.some((s) => s.id === session.id)) return
      useApp.setState({ sessions: [session as unknown as SessionSummary, ...state.sessions] })
      return
    }
    case 'session.deleted': {
      const { sessionId } = message.payload as { sessionId: string }
      useApp.setState({
        sessions: state.sessions.filter((s) => s.id !== sessionId),
        unreadSessions: state.unreadSessions.filter((id) => id !== sessionId),
        confirmationsElsewhere: withoutConfirmations(state.confirmationsElsewhere, [sessionId]),
      })
      return
    }
    case 'session.deletedAll': {
      // The server sends the project id in the sessionId field for this event
      const deleted = state.sessions.filter((s) => s.projectId === message.sessionId).map((s) => s.id)
      useApp.setState({
        sessions: state.sessions.filter((s) => s.projectId !== message.sessionId),
        confirmationsElsewhere: withoutConfirmations(state.confirmationsElsewhere, deleted),
      })
      return
    }
    case 'session.pause': {
      const { pauseState } = message.payload as SessionPausePayload
      updateSession(state, message.sessionId, { pauseState })
      return
    }
    case 'criteria.updated': {
      const { criteria } = message.payload as CriteriaUpdatedPayload
      updateSession(state, message.sessionId, { criteria })
      return
    }
    case 'chat.llm_retry': {
      if (!isOpen) return
      const { attempt, retryInMs, error } = message.payload as ChatLLMRetryPayload
      useApp.setState({ chatError: null, llmRetry: { status: 'retrying', attempt, retryInMs, error } })
      return
    }
    case 'chat.llm_retry_failed': {
      if (!isOpen) return
      const { error } = message.payload as ChatLLMRetryFailedPayload
      useApp.setState({ chatError: null, llmRetry: { status: 'failed', error } })
      return
    }
    case 'chat.prefill': {
      const payload = message.payload as ChatPrefillPayload
      // Sub-agents run inside a tool call of the top-level turn, which shows its own progress
      if (!isOpen || payload.subAgentId) return
      useApp.setState({
        prefill: { messageId: payload.messageId, contextTokens: payload.contextTokens, startedAt: Date.now() },
      })
      return
    }
    case 'chat.prefill_progress': {
      if (!isOpen) return
      const payload = message.payload as ChatPrefillProgressPayload
      const current =
        state.prefill?.messageId === payload.messageId
          ? state.prefill
          : { messageId: payload.messageId, contextTokens: payload.promptTokens, startedAt: Date.now() }
      useApp.setState({ prefill: { ...current, ...payload } })
      return
    }
    case 'chat.delta':
    case 'chat.thinking': {
      if (!isOpen) return
      // The first token of the call ends its prefill
      const ended = state.prefill?.messageId === (message.payload as ChatDeltaPayload).messageId
      if (ended || state.llmRetry?.status === 'retrying')
        useApp.setState({
          ...(ended ? { prefill: null } : {}),
          ...(state.llmRetry?.status === 'retrying' ? { llmRetry: null } : {}),
        })
      return
    }
    case 'chat.vision_fallback': {
      if (!isOpen) return
      const payload = message.payload as ChatVisionFallbackPayload
      useApp.setState({
        visionFallbacks: { ...state.visionFallbacks, [`${payload.messageId}-${payload.attachmentId}`]: payload },
      })
      return
    }
    case 'session.name_generated': {
      const { name } = message.payload as { name: string }
      useApp.setState({ sessions: state.sessions.map((s) => (s.id === message.sessionId ? { ...s, title: name } : s)) })
      if (isOpen && state.session)
        updateSession(state, message.sessionId, { metadata: { ...state.session.metadata, title: name } })
      return
    }
    case 'git.status':
      if (!message.sessionId || isOpen) useApp.setState({ git: message.payload as GitStatusPayload })
      return
    case 'context.state': {
      const payload = message.payload as ContextStatePayload
      if (isOpen && !payload.subAgentId) useApp.setState({ context: payload.context })
      return
    }
    case 'chat.stats':
      if (isOpen) useApp.setState({ liveStats: (message.payload as ChatStatsPayload).stats })
      return
    case 'chat.done': {
      const payload = message.payload as { agentType?: string; reason: string }
      if (isOpen && payload.reason !== 'error' && state.llmRetry) useApp.setState({ llmRetry: null })
      if (isOpen && !payload.agentType && payload.reason !== 'waiting_for_user') useApp.setState({ liveStats: null })
      if (isOpen && !payload.agentType && state.prefill) useApp.setState({ prefill: null })
      return
    }
    case 'chat.error':
      if (isOpen) useApp.setState({ chatError: (message.payload as { error: string }).error, prefill: null })
      return
    case 'chat.message':
      if (isOpen && state.chatError) useApp.setState({ chatError: null })
      return
    case 'mode.changed': {
      const { mode } = message.payload as { mode: Session['mode'] }
      updateSession(state, message.sessionId, { mode })
      return
    }
    case 'metadata.updated': {
      const { key, entries } = message.payload as { key: string; entries: MetadataEntry[] }
      if (isOpen && state.session) {
        updateSession(state, message.sessionId, {
          metadataEntries: { ...state.session.metadataEntries, [key]: entries },
        })
      }
      return
    }
    case 'chat.path_confirmation':
    case 'session.confirmation_pending': {
      const payload = message.payload as ChatPathConfirmationPayload
      trackElsewhere(state, message)
      if (isOpen)
        useApp.setState({
          confirmations: upsertByCallId(state.confirmations, payload as PendingPathConfirmationPayload),
        })
      return
    }
    case 'session.confirmation_resolved': {
      const { callId } = message.payload as { callId: string }
      trackElsewhere(state, message)
      if (isOpen) useApp.setState({ confirmations: state.confirmations.filter((c) => c.callId !== callId) })
      return
    }
    case 'chat.ask_user': {
      const payload = message.payload as ChatAskUserPayload
      if (isOpen) useApp.setState({ questions: upsertByCallId(state.questions, payload as PendingQuestionPayload) })
      return
    }
    case 'workflow.execution_changed': {
      if (!isOpen) return
      const payload = message.payload as {
        executionId: string
        workflowId: string
        workflowName: string
        workflowColor?: string
        status: WorkflowExecutionStatus
        currentStepId?: string
        currentStepName?: string
        pendingChoices?: UserStepChoice[]
      }
      const base: WorkflowExecution = state.execution ?? {
        id: payload.executionId,
        sessionId: message.sessionId ?? '',
        workflowId: payload.workflowId,
        workflowName: payload.workflowName,
        status: payload.status,
        stepOutput: {},
        params: {},
        createdAt: Date.now(),
        updatedAt: Date.now(),
      }
      useApp.setState({
        execution: {
          ...base,
          status: payload.status,
          ...(payload.currentStepId ? { currentStepId: payload.currentStepId } : {}),
          ...(payload.currentStepName ? { currentStepName: payload.currentStepName } : {}),
          ...(payload.pendingChoices ? { pendingChoices: payload.pendingChoices } : {}),
        },
      })
      return
    }
    case 'queue.state':
      if (isOpen) useApp.setState({ queue: (message.payload as QueueStatePayload).messages ?? [] })
      return
    default:
  }
}

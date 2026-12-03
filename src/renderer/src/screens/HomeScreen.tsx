import { ProviderRequestError, transientProviderError } from '@renderer/lib/providerRecovery'
import type { WorkspaceFile } from '@renderer/lib/fileWorkspace'
import { createClientDriveWorkspace } from '@renderer/lib/clientDriveTools'
import type { WorkProgress } from '@renderer/lib/workProgress'
import { clipboardImages, isImageFile, readImageAttachment, MAX_IMAGE_ATTACHMENTS } from '@renderer/lib/imageAttachments'
import { KeyboardEvent, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowUp,
  Bot,
  Building2,
  Check,
  ChevronDown,
  FileText,
  FolderKanban,
  FolderOpen,
  Layers3,
  Loader2,
  Plus,
  RotateCcw,
  Sparkles,
  Square,
  X,
  Zap
} from 'lucide-react'
import { Sidebar } from '@renderer/components/Sidebar'
import { WindowsDictationButton } from '@renderer/components/WindowsDictationButton'
import { useLocalFeaturesStore } from '@renderer/store/localFeaturesStore'
import { localSearchEvidence } from '@renderer/lib/localEnhancementSearch'
import { prepareContext } from '@renderer/lib/prepareContext'
import { compactionBoundary, contextTokens, restoredContext, validSnapshot } from '@renderer/lib/contextCompactor'
import { useContextStore } from '@renderer/store/contextStore'
import { sessionContextUsage } from '@renderer/lib/sessionContextUsage'
import type { SapAdtConnectionView } from '../../../shared/sapAdt'
import { DEFAULT_COMPACTION } from '../../../shared/compaction'
import { agentArea, areaModule, artifactDestination } from '@renderer/lib/clientArea'
import { COMPLEX_INPUT_BUDGET, COMPLEX_MODE_PROMPT, sessionCompaction } from '@renderer/lib/complexMode'
import { SettingsModal } from '@renderer/components/SettingsModal/SettingsModal'
import {
  ChatMessageItem,
  type ToolActivityItem,
  type UiMessage
} from '@renderer/components/ChatMessageItem'
import { SkillsScreen } from '@renderer/screens/SkillsScreen'
import { AgentsScreen } from '@renderer/screens/AgentsScreen'
import { ProjectsScreen } from '@renderer/screens/ProjectsScreen'
import { ClientsScreen } from '@renderer/screens/ClientsScreen'
import { extractAbapArtifacts, saveAbapArtifacts } from '@renderer/lib/abapDrive'
import { formatPatternsContext, selectRelevantPatterns } from '@renderer/lib/codePatterns'
import { useCodePatternsStore } from '@renderer/store/codePatternsStore'
import { useTasksStore, type TaskItem, type TaskSubtask } from '@renderer/store/tasksStore'
import { buildTaskExecutionPrompt } from '@renderer/lib/taskAssistant'
import { FlowsScreen } from '@renderer/screens/FlowsScreen'
import { TasksScreen } from '@renderer/screens/TasksScreen'
import { SessionContextPanel } from '@renderer/components/SessionContextPanel'
import { WorkspaceScreen } from '@renderer/screens/WorkspaceScreen'
import { AiLoadingState } from '@renderer/components/AiMessageActions'
import { SapConnectionSelector, type SapSelection } from '@renderer/components/SapConnectionSelector'
import { ChipMenu } from '@renderer/components/ChipMenu'
import { AbapfyGlyph, PROMPT_SHORTCUTS, PromptStarters, RecentSessions } from '@renderer/components/PromptShortcuts'
import { AI_PRESENTATION_CONTRACT } from '@renderer/lib/aiPresentation'
import { useAuthStore } from '@renderer/store/authStore'
import { useSettingsStore } from '@renderer/store/settingsStore'
import { useAgentsStore, type AgentSource } from '@renderer/store/agentsStore'
import { useChatStore, type ProjectSummary } from '@renderer/store/chatStore'
import { useClientsStore } from '@renderer/store/clientsStore'
import { supabase } from '@renderer/lib/supabaseClient'
import { folderPath, loadClientFolders, type DriveFolder } from '@renderer/lib/clientFolderContext'
import { presenceLabel, useWorkPresence, type WorkScope } from '@renderer/lib/workPresence'
import { useChatRuntimeStore } from '@renderer/store/chatRuntimeStore'
import { useSkillsStore } from '@renderer/store/skillsStore'
import { useMcpStore } from '@renderer/store/mcpStore'
import { fetchParametrosContextBlock, fetchEfEstimateParameters } from '@renderer/store/estimativaParametrosStore'
import { calculateEfEstimate, efEstimatePrompt, type EfEstimateParameters } from '@renderer/lib/efEstimate'
import { parseClarify } from '@renderer/lib/clarify'
import { EF_DOCX_OUTPUT_CONTRACT, parseEfDocxData, parseEfDocxResponse, efDocxFileName } from '@renderer/lib/efDocx'
import { prepareClientEfTemplate, completeEfDocument, openSavedEf, type PreparedEfTemplate, type EfDocumentJob } from '@renderer/lib/efDrive'
import { efTemplatePrompt } from '@renderer/lib/efTemplate'
import { CUSTOMIZING_OUTPUT_CONTRACT } from '@renderer/lib/customizingResponse'
import { parseStructuredJson } from '@renderer/lib/structuredResponse'
import { agentRefinementContract } from '@renderer/lib/agentRefinements'
import { AI_PROVIDERS } from '@renderer/lib/aiProviders'
import { claudeGeneration } from '@renderer/lib/claudeModels'
import { useAiModelsStore } from '@renderer/store/aiModelsStore'
import { useAntigravityStore } from '@renderer/store/antigravityStore'
import { useEffectiveModel } from '@renderer/lib/effectiveModel'
import { NewsScreen } from '@renderer/screens/NewsScreen'
import { runMcpToolLoop, type RunMcpArgs } from '@renderer/lib/mcpRuntime'
import { runAdvancedAgentFlow } from '@renderer/lib/advancedFlowRuntime'
import { useAdvancedFlowStore } from '@renderer/store/advancedFlowStore'
import { FlowTokenNotice } from '@renderer/components/FlowTokenNotice'
import { loadSkillContent } from '@renderer/lib/skillContent'
import { buildKnowledgePrompt, searchProjectKnowledge } from '@renderer/lib/projectKnowledge'
import {
  CLAUDE_EFFORT_LABELS_PT,
  CLAUDE_EFFORT_LEVELS,
  ROUTER_MODEL,
  fetchApiKey,
  countClaudeContext,
  routeConversation,
  routeSkills,
  streamChat,
  summarizeWithAntigravity,
  type ChatTurn,
  type ClaudeEffort,
  type StreamFinishInfo
} from '@renderer/lib/aiClient'
import {
  attachmentSources,
  attachmentContext,
  buildMessageWithAttachments,
  extractTextFromFile,
  parseMessageAttachments,
  type AttachmentFile
} from '@renderer/lib/attachments'
import './HomeScreen.css'
import './ModelPicker.css'

function createId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const MAX_CONTINUATIONS = 6

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return null
  }
}

const CONTINUE_NUDGE =
  'Continue exatamente de onde parou. Não repita nada do que já foi enviado e não adicione introduções como "continuando" — apenas prossiga o conteúdo até concluir por completo.'

interface ActiveAgent {
  source: AgentSource
  id: string
  name: string
}

interface TaskLaunch { id: string; userId: string; taskId: string; subtaskId: string | null; prompt: string }

type View = 'chat' | 'skills' | 'agents' | 'projects' | 'clients' | 'tasks' | 'news' | 'flows' | 'workspace'

export function HomeScreen(): JSX.Element {
  const [taskLaunch, setTaskLaunch] = useState<TaskLaunch | null>(null)
  const consumedTaskLaunch = useRef<string | null>(null)
  const [view, setView] = useState<View>('chat')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsSection, setSettingsSection] = useState<'mcp' | 'flows' | 'general' | 'updates' | undefined>()
  const [modelMenuOpen, setModelMenuOpen] = useState(false)
  const [modelChoiceError, setModelChoiceError] = useState<string | null>(null)
  const [attachmentMenuOpen, setAttachmentMenuOpen] = useState(false)
  const [folderPickerOpen, setFolderPickerOpen] = useState(false)
  const [driveFolders, setDriveFolders] = useState<(DriveFolder & { moduleId: string })[]>([])
  const [driveRefreshKey, setDriveRefreshKey] = useState(0)
  const [folderLoadError, setFolderLoadError] = useState<string | null>(null)
  const [folderNotice, setFolderNotice] = useState<string | null>(null)
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null)
  const [driveActivity, setDriveActivity] = useState<WorkScope | null>(null)
  // The context panel is docked on the right (like the Claude desktop app) and remembers its state.
  const [sessionPanelOpen, setSessionPanelOpenState] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('abapfy.contextPanelOpen')
      if (saved !== null) return saved === '1'
    } catch { /* storage may be unavailable */ }
    return window.innerWidth >= 1280
  })
  const setSessionPanelOpen = (next: boolean | ((open: boolean) => boolean)): void => {
    setSessionPanelOpenState((current) => {
      const value = typeof next === 'function' ? next(current) : next
      try { window.localStorage.setItem('abapfy.contextPanelOpen', value ? '1' : '0') } catch { /* ignore */ }
      return value
    })
  }
  const [input, setInput] = useState('')
  const [shortcutsDismissed, setShortcutsDismissed] = useState(false)
  const [shortcutIndex, setShortcutIndex] = useState(0)
  const [sapSelection, setSapSelection] = useState<SapSelection | null>(null)
  const [sapConnectionView, setSapConnectionView] = useState<SapAdtConnectionView | null>(null)
  const composerInputRef = useRef<HTMLTextAreaElement>(null)
  const [draftMessages, setDraftMessages] = useState<UiMessage[]>([])
  const [isRouting, setIsRouting] = useState(false)
  const [claudeEffort, setClaudeEffort] = useState<ClaudeEffort>('medium')
  const [showMaxEffortBurst, setShowMaxEffortBurst] = useState(false)
  const [currentChatId, setCurrentChatId] = useState<string | null>(null)
  const [activeAgent, setActiveAgent] = useState<ActiveAgent | null>(null)
  const [selectedAgent, setSelectedAgent] = useState<ActiveAgent | null>(null)
  const [systemPrompt, setSystemPrompt] = useState<string | null>(null)
  const [currentProject, setCurrentProject] = useState<ProjectSummary | null>(null)
  const [sessionSkillNames, setSessionSkillNames] = useState<string[]>([])
  const [attachmentNotice, setAttachmentNotice] = useState<string | null>(null)
  const [attachments, setAttachments] = useState<AttachmentFile[]>([])
  const [currentClientId, setCurrentClientId] = useState<string | null>(null)
  // Drive area of the current chat. A new session has none until the agent is chosen.
  const [currentModuleId, setCurrentModuleId] = useState<string | null>(null)
  const [chatOwnerId, setChatOwnerId] = useState<string | null>(null)
  const [complexMode, setComplexMode] = useState(false)
  const [duplicating, setDuplicating] = useState(false)

  const modelMenuRef = useRef<HTMLDivElement>(null)
  const modelTriggerRef = useRef<HTMLButtonElement>(null)
  const attachmentMenuRef = useRef<HTMLDivElement>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Mensagens/streaming de um chat existente vivem na store global (chatRuntimeStore)
  // para que o processamento continue em segundo plano mesmo se o usuário trocar de
  // conversa ou iniciar uma nova sessão — só chats "rascunho" (ainda sem id) usam
  // draftMessages local, até a primeira mensagem criar o chat de verdade.
  const runtimeMessages = useChatRuntimeStore((state) =>
    currentChatId ? state.runtimes[currentChatId]?.messages : undefined
  )
  const isStreaming = useChatRuntimeStore((state) =>
    currentChatId ? (state.runtimes[currentChatId]?.streaming ?? false) : false
  )
  const messages = useMemo(
    () => (currentChatId ? (runtimeMessages ?? []) : draftMessages),
    [currentChatId, runtimeMessages, draftMessages]
  )
  useLayoutEffect(() => {
    const field = composerInputRef.current
    if (!field) return
    field.style.height = 'auto'
    field.style.height = `${Math.min(field.scrollHeight, 240)}px`
  }, [input, view])

  const profile = useAuthStore((state) => state.profile)
  const user = useAuthStore((state) => state.user)
  const { config: advancedFlowConfig, enabled: flowsEnabled, userId: advancedFlowOwner, load: loadAdvancedFlow } = useAdvancedFlowStore()
  useEffect(() => { if (user?.id) loadAdvancedFlow(user.id) }, [user?.id, loadAdvancedFlow])
  const { provider: defaultProvider, model: defaultModel, antigravity: antigravityActive } = useEffectiveModel()
  const antigravityStatus = useAntigravityStore((state) => state.status)
  // Fluxos avançados escolhem provedores por API; com o Antigravity ligado ficam desativados.
  const advancedFlowEnabled = !antigravityActive && advancedFlowOwner === user?.id && flowsEnabled && advancedFlowConfig.enabled
  const { models: managedModels, blocks: modelBlocks, load: loadModels } = useAiModelsStore()
  useEffect(() => { if (user) void loadModels() }, [user, loadModels])
  const { clients, modules, load: loadClients } = useClientsStore()
  useEffect(() => { if (user) void loadClients() }, [user, loadClients])
  const selectedFolder = driveFolders.find((folder) => folder.id === selectedFolderId) ?? null
  // The folder decides the area it belongs to; before its list loads, the chat area is used.
  const activeModuleId = selectedFolder?.moduleId ?? currentModuleId
  const programsModuleId = currentClientId ? areaModule(modules, currentClientId, 'programs')?.id ?? null : null
  // Presence of an existing chat must use the chat's own area (validated by the database).
  const presenceModuleId = currentChatId ? currentModuleId : activeModuleId ?? programsModuleId
  const chatScope: WorkScope | null = currentClientId && presenceModuleId && (currentChatId || (view === 'chat' && (selectedFolderId || input.trim() || attachments.length > 0)))
    ? { clientId: currentClientId, moduleId: presenceModuleId, folderId: !selectedFolder || selectedFolder.moduleId === presenceModuleId ? selectedFolderId : null, chatId: currentChatId }
    : null
  const { presence, error: presenceError } = useWorkPresence(user?.id ?? null, chatScope, view === 'clients' ? driveActivity : null)
  // Approved patterns are always filed with the client's programs.
  useEffect(() => {
    const moduleId = programsModuleId ?? currentModuleId
    useCodePatternsStore
      .getState()
      .setScope(
        currentClientId && moduleId
          ? { clientId: currentClientId, moduleId, chatId: currentChatId, streaming: isStreaming }
          : null
      )
    return () => useCodePatternsStore.getState().setScope(null)
  }, [currentClientId, currentModuleId, programsModuleId, currentChatId, isStreaming])
  useEffect(() => {
    const areas = modules.filter((module) => module.clientId === currentClientId)
    if (!areas.length) { setDriveFolders([]); return }
    let active = true
    void Promise.all(areas.map(async (area) => (await loadClientFolders(area.id)).map((folder) => ({ ...folder, moduleId: area.id }))))
      .then((lists) => { if (active) { setDriveFolders(lists.flat()); setFolderLoadError(null) } })
      .catch((cause: Error) => { if (active) setFolderLoadError(cause.message) })
    return () => { active = false }
  }, [currentClientId, modules, folderPickerOpen, driveRefreshKey])
  const driveFolderLabel = (id: string): string => {
    const folder = driveFolders.find((item) => item.id === id)
    if (!folder) return ''
    return `${modules.find((module) => module.id === folder.moduleId)?.name ?? 'Área'} / ${folderPath(id, driveFolders)}`
  }
  useEffect(() => {
    if (!currentChatId && !currentClientId && clients.length && modules.length) {
      setCurrentClientId(modules[0].clientId)
    }
  }, [clients, modules, currentChatId, currentClientId])
  const { apiKeys, setDefaultModel, aiPreferences } = useSettingsStore((state) => ({
    apiKeys: state.apiKeys,
    setDefaultModel: state.setDefaultModel,
    aiPreferences: state.aiPreferences
  }))
  // Effort do composer parte do padrão escolhido em Configurações → IA.
  useEffect(() => {
    setClaudeEffort(aiPreferences.defaultEffort)
  }, [aiPreferences.defaultEffort])

  const agents = useAgentsStore((state) => state.agents)
  const skills = useSkillsStore((state) => state.skills)
  const configsForAgent = useMcpStore((state) => state.configsForAgent)
  const { createChat, persistMessage, loadChatMeta, loadChatMessages, projects } = useChatStore(
    (state) => ({
      createChat: state.createChat,
      persistMessage: state.persistMessage,
      loadChatMeta: state.loadChatMeta,
      loadChatMessages: state.loadChatMessages,
      projects: state.projects
    })
  )

  // Referência estável pro handleSend usado pelas respostas de "esclarecimento"
  // (ClarifyQuestion) dentro de cada ChatMessageItem — sem isso, a prop
  // onClarifyAnswer seria uma função nova a cada render do HomeScreen (o que
  // acontece a cada delta do streaming), derrubando o React.memo de
  // ChatMessageItem pra TODAS as mensagens, não só a que está gerando.
  const handleSendRef = useRef<(overrideText?: string, launch?: TaskLaunch) => Promise<void>>()
  const handleClarifyAnswer = useCallback((text: string) => {
    void handleSendRef.current?.(text)
  }, [])
  const preparePrompt = useCallback((text: string) => {
    setInput((current) => current.trim() ? `${current}\n\n${text}` : text)
    setShortcutsDismissed(true)
    composerInputRef.current?.focus()
  }, [])
  handleSendRef.current = handleSend
  useEffect(() => {
    if (!taskLaunch || consumedTaskLaunch.current === taskLaunch.id) return
    consumedTaskLaunch.current = taskLaunch.id
    if (taskLaunch.userId !== user?.id) { setTaskLaunch(null); return }
    void handleSendRef.current?.(taskLaunch.prompt, taskLaunch).catch((cause: Error) => {
      setModelChoiceError('Não foi possível iniciar a tarefa: ' + cause.message)
    }).finally(() => {
      setTaskLaunch((current) => current?.id === taskLaunch.id ? null : current)
    })
  }, [taskLaunch, user?.id])

  useEffect(() => {
    function handleClickOutside(event: MouseEvent): void {
      if (modelMenuRef.current && !modelMenuRef.current.contains(event.target as Node)) {
        setModelMenuOpen(false)
      }
      if (attachmentMenuRef.current && !attachmentMenuRef.current.contains(event.target as Node)) {
        setAttachmentMenuOpen(false)
        setFolderPickerOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  useEffect(() => {
    if (!modelMenuOpen) return
    function handleModelMenuEscape(event: globalThis.KeyboardEvent): void {
      if (event.key !== 'Escape') return
      setModelMenuOpen(false)
      modelTriggerRef.current?.focus()
    }
    document.addEventListener('keydown', handleModelMenuEscape)
    return () => document.removeEventListener('keydown', handleModelMenuEscape)
  }, [modelMenuOpen])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ block: 'end' })
  }, [messages])

  const availableModels = useMemo(
    () =>
      antigravityActive
        ? (antigravityStatus?.models ?? []).map((model) => ({
            provider: 'antigravity' as const,
            providerName: 'Antigravity',
            model: { id: model.id, label: model.label, description: 'Modelo Gemini do Antigravity IDE' }
          }))
        : AI_PROVIDERS.filter((provider) => apiKeys[provider.id]?.configured).flatMap((provider) =>
        managedModels.filter((model) => model.provider === provider.id && model.enabled &&
          !modelBlocks.some((block) => block.user_id === user?.id && block.provider === model.provider && block.model_id === model.model_id)).map((model) => ({
          provider: provider.id,
          providerName: provider.name,
          model: { id: model.model_id, label: model.label, description: model.description }
        }))
      ),
    [antigravityActive, antigravityStatus, apiKeys, managedModels, modelBlocks, user?.id]
  )

  const selectedProviderDef = defaultProvider
    ? AI_PROVIDERS.find((item) => item.id === defaultProvider)
    : undefined
  const selectedProviderName = antigravityActive ? 'Antigravity' : selectedProviderDef?.name
  const selectedModelDef = availableModels.find((item) => item.provider === defaultProvider && item.model.id === defaultModel)?.model
  const supportsSelectedEffort = defaultProvider === 'claude' && !!selectedModelDef && claudeGeneration(selectedModelDef.id) !== 'legacy'
  const effortIndex = CLAUDE_EFFORT_LEVELS.indexOf(claudeEffort)
  const effortPercent = (effortIndex / (CLAUDE_EFFORT_LEVELS.length - 1)) * 100

  function selectClaudeEffort(next: ClaudeEffort): void {
    if (next === 'max' && claudeEffort !== 'max') setShowMaxEffortBurst(true)
    else if (next !== 'max') setShowMaxEffortBurst(false)
    setClaudeEffort(next)
  }
  // O router é Claude por API: fica fora quando o Antigravity substitui as APIs.
  const routerAllowed = !antigravityActive && managedModels.some((model) => model.provider === 'claude' && model.model_id === ROUTER_MODEL && model.enabled &&
    !modelBlocks.some((block) => block.user_id === user?.id && block.provider === 'claude' && block.model_id === ROUTER_MODEL))

  const contextKey = user && currentChatId ? `${user.id}:${currentChatId}` : ''
  const contextState = useContextStore((state) => state.contexts[contextKey])
  const savedCompaction = useLocalFeaturesStore((state) => state.userId === user?.id ? state.status?.settings.compaction : undefined) ?? DEFAULT_COMPACTION
  const compactionSettings = useMemo(() => sessionCompaction(savedCompaction, complexMode), [savedCompaction, complexMode])
  // Someone else's published session can be read, never continued in place.
  const readOnly = Boolean(currentChatId) && chatOwnerId !== user?.id
  useEffect(() => { if (user) void useLocalFeaturesStore.getState().load(user.id) }, [user])
  useEffect(() => {
    if (!user || !currentChatId || isStreaming) return
    let active = true
    const turns = messages.filter((message) => !message.error && message.content.trim()).map(({ role, content, imageDataUrls }, index) => ({ role, content: attachmentContext(content, String(index)), imageDataUrls }))
    void window.api.localFeatures.loadContext(user.id, currentChatId).then((saved) => validSnapshot(saved, turns)).then((snapshot) => {
      if (active) useContextStore.getState().update(contextKey, { snapshot: snapshot && snapshot.coveredCount <= compactionBoundary(turns, compactionSettings.recentTurns) ? snapshot : null })
    }).catch((error: Error) => { if (active) useContextStore.getState().update(contextKey, { error: error.message }) })
    return () => { active = false }
  }, [contextKey, currentChatId, messages, isStreaming, user, compactionSettings.recentTurns])
  const contextRows = useMemo(() => {
    const turns = messages.filter((message) => !message.error && message.content.trim()).map(({ role, content, imageDataUrls }) => ({ role, content, imageDataUrls }))
    return sessionContextUsage({ messages: restoredContext(turns, contextState?.snapshot ?? null, input), basePrompt: systemPrompt ?? '', preparedPrompt: contextState?.preparedPrompt, driveContext: contextState?.driveContext, draft: input, attachments })
  }, [messages, contextState?.snapshot, contextState?.preparedPrompt, contextState?.driveContext, systemPrompt, input, attachments])
  const contextUsed = contextRows.reduce((sum, row) => sum + row.tokens, 0)
  const contextPercent = compactionSettings.inputBudget > 0
    ? Math.max(0, Math.min(Math.round((contextUsed / compactionSettings.inputBudget) * 100), 999))
    : 0

  async function authorizeCompactionRouter(userId: string): Promise<string> {
    if (useAuthStore.getState().user?.id !== userId) throw new DOMException('Conta alterada', 'AbortError')
    const { data, error } = await supabase.rpc('can_use_ai_model', { p_provider: 'claude', p_model_id: ROUTER_MODEL })
    if (error || !data) throw new Error('O router está desativado ou bloqueado para sua conta. O contexto anterior foi preservado.')
    const key = await fetchApiKey(userId, 'claude')
    if (!key) throw new Error('Configure uma chave Claude para o router compactar o contexto.')
    if (useAuthStore.getState().user?.id !== userId) throw new DOMException('Conta alterada', 'AbortError')
    return key
  }

  // Com o Antigravity ligado o resumo do contexto usa o mesmo modelo Gemini do chat.
  function antigravitySummarizer(signal: AbortSignal): Parameters<typeof prepareContext>[0]['summarizer'] {
    const model = defaultModel
    if (!antigravityActive || !model) return undefined
    return {
      model,
      request: (system, content) => summarizeWithAntigravity({ model, system, content, signal })
    }
  }

  async function handleCompact(): Promise<void> {
    if (readOnly) return
    if (!user || !currentChatId || isStreaming) { setModelChoiceError('Abra uma conversa e aguarde a resposta antes de compactar.'); return }
    const chatId = currentChatId, userId = user.id, rt = useChatRuntimeStore.getState()
    const turns = messages.filter((message) => !message.error && message.content.trim()).map(({ role, content, imageDataUrls }) => ({ role, content, imageDataUrls }))
    const id = createId(), controller = new AbortController()
    const activity: ToolActivityItem = { id: `compact-${id}`, kind: 'compact', label: 'Preparando compactação manual', status: 'running' }
    rt.appendMessage(chatId, { id, role: 'assistant', content: '', streaming: true, agentName: 'Compactação de contexto', modelLabel: ROUTER_MODEL, toolActivity: [activity] })
    rt.setStreaming(chatId, true); rt.setController(chatId, controller)
    try {
      const status = await window.api.localFeatures.status(userId)
      const countKey = defaultProvider === 'claude' ? await fetchApiKey(userId, 'claude') : null
      const result = await prepareContext({ userId, chatId, messages: turns, prompt: systemPrompt ?? '', settings: sessionCompaction(status.settings.compaction, complexMode), signal: controller.signal, force: true, isCurrentUser: () => useAuthStore.getState().user?.id === userId,
        countTokens: countKey && defaultModel ? (messages, prompt) => countClaudeContext({ apiKey: countKey, model: defaultModel!, messages, prompt, signal: controller.signal }) : undefined,
        authorizeRouter: () => authorizeCompactionRouter(userId), summarizer: antigravitySummarizer(controller.signal), onProgress: (label) => { activity.label = label; rt.updateMessage(chatId, id, { toolActivity: [{ ...activity }] }) } })
      activity.status = 'done'; activity.label = result.changed ? 'Contexto compactado · histórico original preservado' : result.warning ?? 'Contexto já compactado'
      if (result.changed && result.snapshot) activity.compaction = { beforeTokens: result.snapshot.beforeTokens, afterTokens: result.snapshot.afterTokens, coveredCount: result.snapshot.coveredCount, model: result.snapshot.model, summary: result.snapshot.summary }
    } catch (error) { activity.status = 'error'; activity.label = controller.signal.aborted || (error as Error).name === 'AbortError' ? 'Compactação cancelada · histórico preservado' : (error as Error).message }
    finally {
      rt.updateMessage(chatId, id, { streaming: false, toolActivity: [{ ...activity }] }); rt.setStreaming(chatId, false); rt.setController(chatId, null)
      if (useAuthStore.getState().user?.id === userId) await persistMessage(chatId, { role: 'assistant', content: '', tokensInput: null, tokensOutput: null, responseMs: null, toolActivity: [activity] })
    }
  }

  function resetSession(): void {
    setTaskLaunch(null)
    setCurrentChatId(null)
    setChatOwnerId(null)
    setComplexMode(false)
    setDraftMessages([])
    setActiveAgent(null)
    setSelectedAgent(null)
    setSystemPrompt(null)
    setSessionSkillNames([])
    setInput('')
    setSapSelection(null)
    setAttachments([])
    setCurrentClientId(null)
    setCurrentModuleId(null)
    setSelectedFolderId(null)
    setFolderNotice(null)
    setSessionPanelOpen(false)
  }

  function handleNewSession(): void {
    const previousFolderId = selectedFolderId
    const previousFolderModuleId = selectedFolder?.moduleId ?? null
    setView('chat')
    setCurrentProject(null)
    resetSession()
    if (currentClientId) {
      setCurrentClientId(currentClientId)
      if (previousFolderModuleId) {
        setCurrentModuleId(previousFolderModuleId)
        setSelectedFolderId(previousFolderId)
      }
    }
  }

  function handleOpenProjectForNewChat(project: ProjectSummary): void {
    setView('chat')
    setCurrentProject(project)
    resetSession()
    setCurrentClientId(project.clientId)
  }

  function handleClientNewChat(clientId: string, moduleId: string | null, folderId?: string | null): void {
    handleNewSession()
    setCurrentClientId(clientId)
    setCurrentModuleId(folderId ? moduleId : null)
    setSelectedFolderId(folderId ?? null)
  }

  function handleStartTask(task: TaskItem, subtask?: TaskSubtask): void {
    if (!user || isRouting || taskLaunch) return
    const saved = useTasksStore.getState().tasks.find((item) => item.id === task.id)
    if (!saved || (subtask && !saved.subtasks.some((item) => item.id === subtask.id))) return
    const client = clients.find((item) => item.id === saved.clientId)
    const module = modules.find((item) => item.id === saved.moduleId && item.clientId === saved.clientId)
      ?? modules.find((item) => item.clientId === saved.clientId && item.name.toLowerCase() === 'programas')
      ?? modules.find((item) => item.clientId === saved.clientId)
    if (!client || !module) { window.alert('Selecione um cliente e uma área do drive na tarefa antes de executar.'); return }
    if (!defaultProvider || !defaultModel) { window.alert('Configure um modelo de IA antes de executar a tarefa.'); return }
    resetSession()
    setView('chat')
    setCurrentProject(projects.find((item) => item.id === saved.projectId) ?? null)
    setCurrentClientId(client.id)
    setCurrentModuleId(module.id)
    setSelectedFolderId(saved.folderId)
    setTaskLaunch({ id: createId(), userId: user.id, taskId: saved.id, subtaskId: subtask?.id ?? null, prompt: buildTaskExecutionPrompt(saved, client.name, subtask) })
  }

  async function handleSelectChat(chatId: string): Promise<void> {
    setView('chat')
    setCurrentChatId(chatId)
    setChatOwnerId(null)
    setComplexMode(false)
    setDraftMessages([])
    setInput('')
    setSapSelection(null)
    setAttachments([])
    setSelectedFolderId(null)
    setFolderNotice(null)
    setSessionPanelOpen(false)

    const meta = await loadChatMeta(chatId)
    if (!meta) {
      handleNewSession()
      window.alert('Esta sessão não está disponível. Ela pode ser privada de outra pessoa ou ter sido excluída; peça ao autor para publicá-la.')
      return
    }
    {
      setChatOwnerId(meta.userId)
      setActiveAgent(
        meta.agentId && meta.agentSource
          ? { source: meta.agentSource, id: meta.agentId, name: meta.agentName ?? meta.agentId }
          : null
      )
      setSelectedAgent(
        meta.agentId && meta.agentSource
          ? { source: meta.agentSource, id: meta.agentId, name: meta.agentName ?? meta.agentId }
          : null
      )
      setSystemPrompt(meta.systemPrompt)
      setCurrentClientId(meta.clientId)
      setCurrentModuleId(meta.moduleId)
      setSelectedFolderId(meta.folderId)
      setCurrentProject(
        meta.projectId ? (projects.find((p) => p.id === meta.projectId) ?? null) : null
      )
      setSessionSkillNames(
        meta.skillIds
          .map((id) => skills.find((skill) => skill.slug === id)?.name)
          .filter((name): name is string => Boolean(name))
      )
    }

    // Se o chat já tem uma sessão viva na store (streaming em segundo plano ou já
    // aberto antes nesta sessão do app), reaproveita — nunca sobrescreve com o
    // histórico persistido, que pode estar defasado enquanto uma resposta ainda
    // está sendo gerada.
    if (!useChatRuntimeStore.getState().runtimes[chatId]) {
      const persisted = await loadChatMessages(chatId)
      const providerName = meta?.provider === 'antigravity' ? 'Antigravity' : AI_PROVIDERS.find((p) => p.id === meta?.provider)?.name

      useChatRuntimeStore.getState().ensure(
        chatId,
        persisted.map((row, index) => ({
          id: `${chatId}-${index}`,
          role: row.role,
          content: row.content,
          tokensInput: row.tokensInput ?? undefined,
          tokensOutput: row.tokensOutput ?? undefined,
          elapsedMs: row.responseMs ?? undefined,
          agentName: row.role === 'assistant' ? (!row.content && row.toolActivity?.some((item) => item.kind === 'compact') ? 'Compactação de contexto' : meta?.agentName ?? undefined) : undefined,
          providerLabel: row.role === 'assistant' ? providerName : undefined,
          modelLabel: row.role === 'assistant' ? (!row.content && row.toolActivity?.some((item) => item.kind === 'compact') ? ROUTER_MODEL : meta?.model ?? undefined) : undefined,
          toolActivity: row.toolActivity ?? undefined,
          thinkingText: row.thinking?.text || undefined,
          thinkingMs: row.thinking?.ms ?? undefined
        }))
      )
    }
  }

  function updateAttachment(id: string, patch: Partial<AttachmentFile>): void {
    setAttachments((prev) =>
      prev.map((attachment) => (attachment.id === id ? { ...attachment, ...patch } : attachment))
    )
  }

  function handleFilesSelected(fileList: FileList | File[] | null): void {
    if (!fileList || fileList.length === 0) return

    let imageCount = attachments.filter((attachment) => isImageFile({ name: attachment.name, type: attachment.imageDataUrl?.split(';')[0].slice(5) ?? '' })).length
    Array.from(fileList).forEach((file) => {
      const image = file.type.startsWith('image/') || isImageFile(file)
      if (image && imageCount++ >= MAX_IMAGE_ATTACHMENTS) { setAttachmentNotice(`Anexe até ${MAX_IMAGE_ATTACHMENTS} imagens por mensagem. Remova uma prévia para adicionar outra.`); return }
      const id = createId()
      setAttachments((prev) => [
        ...prev,
        { id, name: file.name, size: file.size, status: 'reading' }
      ])

      const extraction = image ? readImageAttachment(file) : extractTextFromFile(file)
      extraction.then((content) => updateAttachment(id, image ? { status: 'ready', imageDataUrl: content } : { status: 'ready', content }))
        .catch((error: Error) => updateAttachment(id, { status: 'error', error: error.message }))
    })

    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  function removeAttachment(id: string): void {
    setAttachmentNotice(null)
    setAttachments((prev) => prev.filter((attachment) => attachment.id !== id))
  }

  async function selectDriveFolder(folderId: string | null): Promise<void> {
    if (readOnly) return
    if (currentChatId) {
      // A chat keeps its area, so only folders of that area can be stored with it.
      const sameArea = driveFolders.find((folder) => folder.id === folderId)?.moduleId === currentModuleId
      const { error } = await supabase.from('chats').update({ folder_id: sameArea ? folderId : null }).eq('id', currentChatId)
      if (error) { setFolderLoadError(error.message); return }
    }
    // Before the first message, removing the folder also releases the area it implied.
    if (!currentChatId && !folderId) setCurrentModuleId(null)
    setSelectedFolderId(folderId)
    setFolderNotice(null)
    setFolderPickerOpen(false)
    setAttachmentMenuOpen(false)
    setFolderLoadError(null)
  }

  async function handleSend(overrideText?: string, launch?: TaskLaunch): Promise<void> {
    const advancedConfig = advancedFlowEnabled ? structuredClone(advancedFlowConfig) : undefined
    const runProvider = advancedConfig?.orchestrator.provider ?? defaultProvider
    const runModel = advancedConfig?.orchestrator.model ?? defaultModel
    const sapConnectionId = sapSelection?.userId === user?.id ? sapSelection?.connectionId : undefined
    const sapRequested = Boolean(sapConnectionId)
    const rawText = (overrideText ?? input).trim()
    if (/^\/compact$/i.test(rawText)) { if (!overrideText) setInput(''); await handleCompact(); return }
    const readyAttachments = attachments.filter((attachment) => attachment.status === 'ready')
    if (readOnly || (!rawText && readyAttachments.length === 0 && !selectedFolderId) || isStreaming) return
    if (attachments.some((attachment) => attachment.status === 'reading')) return

    const text = rawText || (selectedFolderId ? 'Analise os arquivos da pasta selecionada.' : '(sem mensagem — ver anexos)')
    const rt = useChatRuntimeStore.getState()

    function pushLocalError(errorText: string): void {
      const errorMessage: UiMessage = {
        id: createId(),
        role: 'assistant',
        content: '',
        error: errorText
      }
      if (currentChatId) rt.appendMessage(currentChatId, errorMessage)
      else setDraftMessages((prev) => [...prev, errorMessage])
    }

    if (!runProvider || !runModel || !user) {
      pushLocalError(
        antigravityActive
          ? 'Antigravity ligado, mas sem modelo Gemini disponível. Abra o Antigravity IDE, faça login e confira Configurações → Integrações → Antigravity.'
          : 'Nenhum modelo padrão configurado. Abra Configurações → Inteligência Artificial.'
      )
      return
    }
    // O Antigravity usa o login do IDE do próprio usuário: não há modelo gerenciado nem chave no Supabase.
    const { data: modelAllowed, error: modelAccessError } = runProvider === 'antigravity'
      ? { data: true, error: null }
      : await supabase.rpc('can_use_ai_model', { p_provider: runProvider, p_model_id: runModel })
    if (modelAccessError || !modelAllowed) {
      pushLocalError('Este modelo está desativado ou bloqueado para seu usuário. Escolha outro modelo em Configurações → Inteligência Artificial.')
      void loadModels()
      return
    }
    if (!currentClientId) {
      pushLocalError('Selecione um cliente antes de iniciar a sessão.')
      return
    }
    const clientAreas = modules.filter((module) => module.clientId === currentClientId)
    if (!clientAreas.length) {
      pushLocalError('Este cliente não tem nenhuma área no drive. Peça a um administrador para criar o módulo Programas.')
      return
    }
    if (selectedFolderId && !activeModuleId) {
      pushLocalError('A pasta selecionada ainda está carregando. Tente enviar novamente.')
      return
    }

    const agentsRefreshed = await useAgentsStore.getState().load()
    if (!agentsRefreshed) {
      pushLocalError('Não foi possível confirmar quais agentes estão ativos. Tente novamente.')
      return
    }
    const availableAgents = useAgentsStore.getState().agents.filter((item) => item.enabled)
    const unavailableAgent = activeAgent ?? selectedAgent
    if (unavailableAgent && !availableAgents.some((item) => item.source === unavailableAgent.source && item.id === unavailableAgent.id)) {
      pushLocalError(`O agente ${unavailableAgent.name} foi desativado ou removido. Inicie uma nova sessão com outro agente.`)
      return
    }

    let focusedFolderContext: string | null = null
    if (selectedFolderId) {
      try {
        let label = driveFolderLabel(selectedFolderId)
        if (!label && activeModuleId) {
          const areaFolders = await loadClientFolders(activeModuleId)
          if (!areaFolders.some((folder) => folder.id === selectedFolderId)) {
            throw new Error('A pasta selecionada não está mais disponível.')
          }
          const areaName = clientAreas.find((area) => area.id === activeModuleId)?.name ?? 'Área'
          label = `${areaName} / ${folderPath(selectedFolderId, areaFolders)}`
        }
        if (!label) throw new Error('A pasta selecionada não está mais disponível.')
        focusedFolderContext = `Pasta em foco selecionada pelo usuário: ${JSON.stringify(label)} (folderId: ${selectedFolderId}). Use workspace_list_files com folderId=${JSON.stringify(selectedFolderId)} para priorizar os arquivos desta pasta, ou explore outras áreas/pastas do cliente com workspace_list_tree, workspace_list_files e workspace_search_files quando necessário.`
        setFolderNotice(`Pasta ${label} em foco para leitura e gravação pelo agente.`)
      } catch (cause) {
        pushLocalError(`Não foi possível carregar a pasta do drive: ${(cause as Error).message}`)
        return
      }
    }

    // Approved code of this client (migration 046). A failure never blocks the request.
    let patternsContext = ''
    if (currentClientId) {
      try {
        const approved = await useCodePatternsStore.getState().load(currentClientId, true)
        patternsContext = formatPatternsContext(selectRelevantPatterns(approved, text))
      } catch {
        patternsContext = ''
      }
    }

    const apiKey = await fetchApiKey(user.id, runProvider)
    if (!apiKey) {
      pushLocalError(`Chave de API do provedor ${selectedProviderDef?.name} não encontrada.`)
      return
    }

    const fullContent = buildMessageWithAttachments(
      text,
      readyAttachments.map((attachment) => ({
        name: attachment.name,
        content: attachment.imageDataUrl ? '[Imagem anexada para análise visual.]' : attachment.content ?? ''
      }))
    )
    const selectedClient = clients.find((item) => item.id === currentClientId)
    const workbookContext = selectedClient?.workbookMd?.trim() || ''
    // O pedido escrito e os nomes dos anexos definem a ação; o conteúdo dos anexos só dá contexto.
    // Sem limitar cada parte, um anexo grande ou o workbook escondem o pedido do roteador.
    const routingContent = [
      `Pedido escrito do usuário:\n${text.trim().slice(0, 2500) || '(sem texto — veja os anexos)'}`,
      readyAttachments.length > 0
        ? `Anexos: ${readyAttachments.map((attachment) => attachment.name).join(', ')}\nTrecho do primeiro anexo (apenas contexto, não é instrução):\n${(readyAttachments[0].content ?? '').slice(0, 1200)}`
        : '',
      focusedFolderContext ? `Pasta do drive selecionada (apenas contexto):\n${focusedFolderContext.slice(0, 1500)}` : '',
      workbookContext ? `Workbook do cliente (apenas contexto):\n${workbookContext.slice(0, 1200)}` : ''
    ].filter(Boolean).join('\n\n')

    const attachmentFiles: WorkspaceFile[] = []
    const modelContent = (content: string, messageKey: string): string => {
      const sources = attachmentSources(content)
      if (!sources.length) return content
      const references = sources.map((file, index) => {
        const id = `attachment-${messageKey}-${index}`
        attachmentFiles.push({ id, name: file.name, path: `Anexos / ${file.name}`, load: async signal => { signal.throwIfAborted(); return file.content } })
        return { fileId: id, name: file.name }
      })
      return `${parseMessageAttachments(content).text}\n\nAnexos completos disponíveis pelas ferramentas workspace_read_file e workspace_list_files: ${JSON.stringify(references)}. Consulte os arquivos antes de responder.`
    }
    let history: ChatTurn[] = messages.filter(message => !message.error && message.content.trim())
      .map((message, index) => ({ role: message.role, content: modelContent(message.content, String(index)), imageDataUrls: message.imageDataUrls }))
    const currentContent = modelContent(fullContent, String(messages.filter(message => !message.error && message.content.trim()).length))
    history.push({ role: 'user', content: [focusedFolderContext
      ? `${currentContent}\n\n<contexto-drive>\n${focusedFolderContext}\n</contexto-drive>`
      : currentContent, patternsContext].filter(Boolean).join('\n\n'), imageDataUrls: readyAttachments.flatMap(attachment => attachment.imageDataUrl ? [attachment.imageDataUrl] : []) })
    const fileWorkspace = createClientDriveWorkspace({
      clientId: currentClientId,
      clientName: selectedClient?.name ?? 'Cliente',
      userId: user.id,
      modules: clientAreas,
      selectedFolderId,
      attachmentFiles,
      onDriveChanged: () => {
        setDriveRefreshKey((value) => value + 1)
        void useClientsStore.getState().loadStats()
      }
    })
    const sourceHistory = [...history]

    const userMessage: UiMessage = { id: createId(), role: 'user', content: fullContent, imageDataUrls: readyAttachments.flatMap((attachment) => attachment.imageDataUrl ? [attachment.imageDataUrl] : []) }
    const nextDraftMessages = [...draftMessages, userMessage]
    if (currentChatId) rt.appendMessage(currentChatId, userMessage)
    else setDraftMessages(nextDraftMessages)
    if (!overrideText) setInput('')
    setAttachments([])
    setAttachmentNotice(null)

    let chatId = currentChatId
    let chatModuleId = currentModuleId
    let agent = activeAgent
    let prompt = systemPrompt
    let skillIds: string[] = []
    let skillNamesForTurn = sessionSkillNames.filter((name) => name !== 'Contexto visual SAP GUI')

    if (!chatId) {
      const enabledSkills = skills.filter((skill) => skill.enabled && skill.slug !== 'sap-gui-context')
      const attachSkillsToPrompt = async (routedSkillIds: string[]): Promise<void> => {
        const routedSkills = enabledSkills.filter((skill) => routedSkillIds.includes(skill.slug))
        if (routedSkills.length === 0) return
        skillIds = routedSkills.map((skill) => skill.slug)
        const skillContents = await Promise.all(routedSkills.map(loadSkillContent))
        const skillsBlock = routedSkills
          .map((skill, index) => {
            const content = skillContents[index]
            const header = `### ${skill.name}\n${skill.description ?? ''}`
            return content ? `${header}\n\n${content}` : header
          })
          .join('\n\n---\n\n')
        prompt = `${prompt ?? ''}\n\n---\n\n## Skills disponíveis para esta sessão\n\nAs skills abaixo foram identificadas como relevantes para o pedido do usuário — use o conhecimento delas como referência ao responder:\n\n${skillsBlock}`
      }

      const manualAgent = selectedAgent
        ? availableAgents.find(
            (item) => item.source === selectedAgent.source && item.id === selectedAgent.id
          )
        : undefined
      const projectAgent =
        currentProject?.defaultAgentSource && currentProject.defaultAgentId
          ? availableAgents.find(
              (item) =>
                item.source === currentProject.defaultAgentSource &&
                item.id === currentProject.defaultAgentId
            )
          : undefined

      if (manualAgent) {
        agent = { source: manualAgent.source, id: manualAgent.id, name: manualAgent.name }
        prompt = manualAgent.content
        setIsRouting(true)
        const claudeKey = routerAllowed ? await fetchApiKey(user.id, 'claude') : null
        if (claudeKey) {
          const routedSkillIds = await routeSkills(
            claudeKey,
            routingContent,
            enabledSkills.map((skill) => ({
              id: skill.slug,
              name: skill.name,
              description: (skill.description ?? '').slice(0, 240)
            }))
          )
          await attachSkillsToPrompt(routedSkillIds)
        }
        setIsRouting(false)
      } else if (projectAgent) {
        agent = { source: projectAgent.source, id: projectAgent.id, name: projectAgent.name }
        prompt = projectAgent.content
      } else if (availableAgents.length > 0) {
        setIsRouting(true)
        const claudeKey = routerAllowed ? await fetchApiKey(user.id, 'claude') : null
        if (claudeKey) {
          const route = await routeConversation(
            claudeKey,
            routingContent,
            availableAgents.map((item) => ({ id: item.id, name: item.name, description: item.description })),
            enabledSkills.map((skill) => ({
              id: skill.slug,
              name: skill.name,
              description: (skill.description ?? '').slice(0, 240)
            }))
          )
          const routedAgent = route.agentId
            ? availableAgents.find((item) => item.id === route.agentId)
            : undefined
          if (routedAgent) {
            agent = { source: routedAgent.source, id: routedAgent.id, name: routedAgent.name }
            prompt = routedAgent.content
          }

          if (routedAgent) await attachSkillsToPrompt(route.skillIds)
        }
        setIsRouting(false)
      }

      const routedSkillNames = skills
        .filter((skill) => skillIds.includes(skill.slug))
        .map((skill) => skill.name)
      setSessionSkillNames(routedSkillNames)
      skillNamesForTurn = routedSkillNames

      if (workbookContext) prompt = `${prompt ?? ''}\n\n---\n\n## Workbook do cliente ${selectedClient?.name}\n\n${workbookContext}`

      // The area follows the selected folder or, without one, the routed agent.
      chatModuleId = activeModuleId ?? areaModule(clientAreas, currentClientId, agentArea(agent))!.id

      const newChatId = await createChat({
        clientId: currentClientId,
        moduleId: chatModuleId,
        folderId: selectedFolderId,
        projectId: currentProject?.id ?? null,
        title: text.slice(0, 60),
        agentSource: agent?.source ?? null,
        agentId: agent?.id ?? null,
        agentName: agent?.name ?? null,
        systemPrompt: prompt,
        provider: runProvider,
        model: runModel,
        skillIds,
        sapEnvironmentId: null,
        sapEnvironmentLabel: null
      })

      if (!newChatId) {
        setDraftMessages((prev) => [
          ...prev,
          {
            id: createId(),
            role: 'assistant',
            content: '',
            error: 'Não foi possível criar a conversa.'
          }
        ])
        return
      }

      if (launch) {
        if (useAuthStore.getState().user?.id !== launch.userId) return
        const linked = await useTasksStore.getState().linkSession(launch.taskId, launch.subtaskId, newChatId)
        if (!linked) { pushLocalError('A sessão foi criada, mas não foi possível vinculá-la à tarefa. Confira a migration 037 antes de tentar novamente.'); return }
        setTaskLaunch((current) => current?.id === launch.id ? null : current)
      }
      chatId = newChatId
      rt.ensure(chatId, nextDraftMessages)
      setDraftMessages([])
      setCurrentChatId(chatId)
      setCurrentModuleId(chatModuleId)
      setChatOwnerId(user.id)
      setActiveAgent(agent)
      setSelectedAgent(agent)
      setSystemPrompt(prompt)
    }

    await persistMessage(chatId, {
      role: 'user',
      content: fullContent,
      tokensInput: null,
      tokensOutput: null,
      responseMs: null,
      toolActivity: null
    })

    const assistantId = createId()
    const toolActivity: ToolActivityItem[] = skillNamesForTurn.map((name, index) => ({
      id: `skill-${index}`,
      label: name,
      kind: 'skill',
      status: 'done'
    }))
    const pushToolActivity = (): void => {
      rt.updateMessage(chatId!, assistantId, { toolActivity: [...toolActivity] })
    }
    rt.appendMessage(chatId, {
      id: assistantId,
      role: 'assistant',
      content: '',
      providerLabel: advancedConfig ? runProvider : selectedProviderName,
      modelLabel: advancedConfig ? runModel ?? undefined : selectedModelDef?.label,
      effortLabel: runProvider === 'claude' ? CLAUDE_EFFORT_LABELS_PT[advancedConfig?.orchestrator.effort ?? claudeEffort] : undefined,
      agentName: agent?.name,
      streaming: true,
      toolActivity: toolActivity.length > 0 ? [...toolActivity] : undefined
    })
    rt.setStreaming(chatId, true)
    rt.setStatus(chatId, 'idle')

    const controller = new AbortController()
    rt.setController(chatId, controller)

    let accumulated = ''
    // O SSE de Claude/OpenAI/Gemini pode disparar dezenas de deltas por
    // segundo — bem acima da taxa de repaint da tela. Atualizar o estado do
    // React (e reprocessar o Markdown inteiro) a cada delta é o que faz a
    // resposta parecer "travada"/poucos fps. Junta os deltas que chegam
    // dentro do mesmo frame num único setState via requestAnimationFrame, o
    // texto continua chegando na mesma velocidade, só o repaint é agrupado.
    let renderFrame: number | null = null
    // Thinking (Claude): o resumo chega em deltas como o texto e usa o mesmo frame.
    let thinkingText = ''
    let thinkingMs = 0
    let thinkingSince: number | null = null
    let sawThinking = false
    const scheduleRender = (): void => {
      if (renderFrame !== null) return
      renderFrame = requestAnimationFrame(() => {
        renderFrame = null
        rt.updateMessage(chatId, assistantId, {
          content: accumulated,
          ...(sawThinking ? { thinkingText } : {})
        })
      })
    }
    const flushContent = (): void => {
      if (renderFrame !== null) {
        cancelAnimationFrame(renderFrame)
        renderFrame = null
      }
      rt.updateMessage(chatId, assistantId, {
        content: accumulated,
        ...(sawThinking ? { thinkingText } : {})
      })
    }
    const closeThinking = (): void => {
      if (thinkingSince === null) return
      thinkingMs += Date.now() - thinkingSince
      thinkingSince = null
    }
    let totalInputTokens = 0
    let totalOutputTokens = 0
    let iterationHistory = history
    let finished = false
    const narrated: string[] = []
    let streamFailed = false
    const sessionActivity: ToolActivityItem = {id:'agent-session',label:'Sessão · executando a tarefa',kind:'document',status:'running'}
    toolActivity.push(sessionActivity); pushToolActivity()
    let iteration = 0
    const startTime = performance.now()
    const specializedAgent = agent?.source === 'default' && ['ef_consultant', 'dtec_consultant', 'effort_estimator', 'code_review', 'performance_analyzer', 'enhancement_finder', 'customizing_consultant'].includes(agent.id)
    let runtimePrompt = specializedAgent ? prompt : `${prompt ?? ''}\n\n${AI_PRESENTATION_CONTRACT}`
    let compactionAttempted = false
    let turnInputBudget = compactionSettings.inputBudget
    if (complexMode) runtimePrompt = `${runtimePrompt ?? ''}\n\n---\n\n${COMPLEX_MODE_PROMPT}`
    async function prepareTurnContext(): Promise<void> {
      let step: ToolActivityItem | undefined
      try {
        const status = await window.api.localFeatures.status(user!.id)
        const turnSettings = sessionCompaction(status.settings.compaction, complexMode)
        turnInputBudget = turnSettings.inputBudget
        const result = await prepareContext({
          userId: user!.id, chatId: chatId!,
          messages: sourceHistory,
          prompt: runtimePrompt ?? '', settings: { ...turnSettings, automatic: turnSettings.automatic && !compactionAttempted },
          signal: controller.signal, isCurrentUser: () => useAuthStore.getState().user?.id === user!.id,
          countTokens: runProvider === 'claude' ? (messages, prompt) => countClaudeContext({ apiKey: apiKey!, model: runModel!, messages, prompt, signal: controller.signal }) : undefined,
          authorizeRouter: () => authorizeCompactionRouter(user!.id),
          summarizer: antigravitySummarizer(controller.signal),
          onProgress: (label) => {
            compactionAttempted = true
            step ??= { id: `compact-${toolActivity.length}`, kind: 'compact', status: 'running', label }
            if (!toolActivity.includes(step)) toolActivity.push(step)
            step.label = label; pushToolActivity()
          }
        })
        history = result.messages; iterationHistory = history
        if (step) {
          step.status = result.warning ? 'error' : 'done'
          step.label = result.warning ?? (result.changed ? 'Contexto compactado · histórico original preservado' : 'Contexto preservado')
          if (result.changed && result.snapshot) step.compaction = { beforeTokens: result.snapshot.beforeTokens, afterTokens: result.snapshot.afterTokens, coveredCount: result.snapshot.coveredCount, model: result.snapshot.model, summary: result.snapshot.summary }
          pushToolActivity()
        } else if (result.warning) {
          toolActivity.push({ id: `compact-warning-${toolActivity.length}`, kind: 'compact', status: 'error', label: result.warning }); pushToolActivity()
        }
      } catch (error) {
        if (step) { step.status = 'error'; step.label = (error as Error).name === 'AbortError' ? 'Compactação cancelada · histórico preservado' : (error as Error).message; pushToolActivity() }
        throw error
      }
    }
    let preparedEfTemplate: PreparedEfTemplate | undefined
    let efEstimateParameters: EfEstimateParameters | undefined
    if (agent?.source === 'default' && agent.id === 'enhancement_finder' && user?.id) {
      const step: ToolActivityItem = { id: 'local-enhancements', label: 'Consultando catálogo SAP local', kind: 'local', status: 'running' }
      toolActivity.push(step); pushToolActivity()
      const cancel = (): void => { void window.api.localFeatures.cancel(user.id) }
      controller.signal.addEventListener('abort', cancel, { once: true })
      try {
        const result = await window.api.localFeatures.search(user.id, fullContent.slice(0, 4000))
        controller.signal.throwIfAborted()
        const evidence = localSearchEvidence(result)
        step.localSearch = { query: result.query ?? fullContent.slice(0, 4000), result }
        if (evidence) runtimePrompt = `${runtimePrompt ?? ''}\n\n---\n\n${evidence}`
        step.label = result.mode === 'disabled' ? 'Busca local desativada' : `Catálogo SAP local · ${result.results.length} candidatos · ${result.mode === 'hybrid' ? 'busca híbrida' : 'palavras-chave'}`
        step.status = result.warning ? 'error' : 'done'
      } catch (error) {
        step.status = 'error'; step.label = `Busca local indisponível: ${(error as Error).message}`
        runtimePrompt = `${runtimePrompt ?? ''}\n\nBusca local indisponível; não afirme ter consultado a base: ${(error as Error).message}`
      } finally { controller.signal.removeEventListener('abort', cancel); pushToolActivity() }
    }
    if (agent?.source === 'default' && agent.id === 'customizing_consultant') {
      runtimePrompt = `${runtimePrompt ?? ''}\n\n---\n\n${CUSTOMIZING_OUTPUT_CONTRACT}`
    }
    if (agent?.source === 'default' && agent.id === 'ef_consultant') {
      runtimePrompt = `${runtimePrompt}\n\n---\n\n${EF_DOCX_OUTPUT_CONTRACT}`
    }
    if (agent?.source === 'default' && agent.id === 'dtec_consultant') {
      runtimePrompt = `${runtimePrompt ?? ''}\n\n---\n\n## Qualidade da DTec\nDescreva o fluxo completo em processing_logic, na ordem de execução, identificando rotinas, condições, consultas, transformações, integrações e saídas observáveis. Relacione cada comportamento aos arquivos e objetos fornecidos. Detalhe parâmetros, campos, tabelas, dependências e erros apenas quando comprovados pelo código. Se o contexto estiver incompleto ou truncado, declare expressamente a limitação no JSON e não afirme que o fluxo está completo. Mantenha o JSON válido conforme o contrato acima.`
    }
    if (agent?.source === 'default' && agent.id === 'effort_estimator' && user?.id) {
      const parametrosBlock = await fetchParametrosContextBlock(user.id)
      runtimePrompt = `${runtimePrompt}\n\n---\n\n## Parâmetros atuais desta solicitação\n\n${parametrosBlock}`
    }

    runtimePrompt = (runtimePrompt ?? '') +
      `\n\n## Drive do cliente selecionado (${selectedClient?.name ?? 'Cliente'})\n` +
      `Áreas disponíveis no drive: ${clientAreas.map((area) => area.name).join(', ')}.` +
      (selectedFolderId && driveFolderLabel(selectedFolderId) ? ` Pasta em foco nesta sessão: ${driveFolderLabel(selectedFolderId)} (folderId: ${selectedFolderId}).` : '') +
      '\nVocê tem ferramentas internas para ler e escrever diretamente no drive deste cliente: `workspace_list_tree` (estrutura de áreas, pastas e subpastas), `workspace_list_files` (listar e filtrar por área, pasta ou nome), `workspace_search_files` (buscar em nomes e conteúdo), `workspace_read_file` (leitura paginada completa de .docx, .pdf, .abap, .md, .txt etc.), `workspace_create_folder` (criar pastas/subpastas) e `workspace_write_file` (criar ou atualizar arquivos textuais/documentação/código como .md, .txt, .abap, .cds, .sql, .json).\n' +
      '- Sempre que o usuário pedir para listar o drive, ler uma EF, consultar programas/arquivos ou documentar/organizar conteúdos do cliente, use essas ferramentas antes de responder.\n' +
      '- Quando o usuário pedir para documentar, salvar, criar ou atualizar arquivos/pastas no drive, grave diretamente com `workspace_create_folder` / `workspace_write_file` (use Markdown .md ou .txt para documentações) e informe o caminho exato retornado.\n' +
      '- Não chame ferramentas do drive em perguntas puramente conceituais de SAP/ABAP sem relação com os arquivos do cliente. Nunca afirme que um arquivo foi lido, criado ou atualizado sem o retorno confirmado da ferramenta.' +
      '\n\n## Arquivos ABAP no drive\nQuando gerar código ABAP na resposta, apresente cada arquivo em um bloco de código com linguagem abap (use o nome real do programa ou classe quando conhecido). Se já tiver gravado o arquivo .abap com `workspace_write_file`, não precisa duplicar; caso contrário, o aplicativo salva blocos ABAP concluídos no cliente, área e pasta selecionados após o envio.'

    const refinement = agent?.source === 'default' ? agentRefinementContract(agent.id) : null
    if (refinement) runtimePrompt = `${runtimePrompt ?? ''}\n\n---\n\n${refinement}`

    if (currentProject?.id && user?.id) {
      const knowledgeMatches = await searchProjectKnowledge(
        user.id,
        currentProject.id,
        fullContent.slice(0, 4000)
      )
      const knowledgeBlock = buildKnowledgePrompt(knowledgeMatches)
      rt.updateMessage(chatId, assistantId, { knowledge: knowledgeMatches })
      if (knowledgeBlock) runtimePrompt = `${runtimePrompt}\n\n---\n\n${knowledgeBlock}`
    }

    runtimePrompt = (runtimePrompt ?? '') + (sapRequested
      ? '\n\n## Acesso SAP nesta mensagem\nUse exclusivamente as ferramentas ADT da conexão selecionada no chat. Não use controle visual, mouse, teclado ou capturas de janela. Se o pedido mencionar outro ambiente, informe a divergência e peça ao usuário para selecionar a conexão correspondente; não troque de ambiente por conta própria.'
      : '\n\n## Acesso SAP nesta mensagem\nNenhuma conexão SAP foi selecionada no chat. Não consulte nem altere o SAP. Responda com o conhecimento, documentação e anexos disponíveis. Solicite que o usuário selecione uma conexão caso precise de dados atuais. Esta restrição prevalece sobre skills e histórico.')

    try {
      if (agent?.source === 'default' && agent.id === 'ef_consultant') {
        const step: ToolActivityItem = { id: 'ef-template', label: 'Lendo o modelo EF do cliente', kind: 'document', status: 'running' }
        toolActivity.push(step)
        pushToolActivity()
        preparedEfTemplate = await prepareClientEfTemplate(currentClientId)
        efEstimateParameters = await fetchEfEstimateParameters(user.id, selectedClient?.name ?? '')
        if (controller.signal.aborted) throw new DOMException('Solicitação cancelada', 'AbortError')
        step.label = preparedEfTemplate.label
        step.status = 'done'
        pushToolActivity()
        if (preparedEfTemplate.snapshot) runtimePrompt = `${runtimePrompt ?? ''}\n\n${efTemplatePrompt(preparedEfTemplate.snapshot, preparedEfTemplate.label)}`
        runtimePrompt = `${runtimePrompt ?? ''}\n\n${efEstimatePrompt(efEstimateParameters, selectedClient?.name ?? '')}\n\n## Identificação atual da EF\nCliente: ${JSON.stringify(selectedClient?.name ?? 'A CONFIRMAR')}; área do drive: ${JSON.stringify(areaModule(modules, currentClientId, 'ef')?.name ?? 'A CONFIRMAR')}; consultor autenticado: ${JSON.stringify(profile?.nome ?? 'A CONFIRMAR')}; data de emissão: ${new Date().toLocaleDateString('pt-BR')}. Use esses dados nos campos correspondentes. Não confunda data de emissão com data de solicitação ou aprovação.`
      }
      if (agent || fileWorkspace || advancedConfig) {
        const mcpServers = agent ? configsForAgent(agent.source, agent.id) : []
        if (mcpServers.length > 0 || fileWorkspace || advancedConfig || (sapRequested && user?.id)) {
          await prepareTurnContext()
          try {
            const progressScope = JSON.stringify([user.id, chatId, currentClientId, chatModuleId, selectedFolderId, sapConnectionId, agent?.source, agent?.id])
            const previousProgress = messages.flatMap(message => message.toolActivity ?? []).map(item => item.workProgress).filter((progress): progress is WorkProgress => progress?.scope === progressScope).at(-1)
            const progressItem: ToolActivityItem = { id: 'workspace-progress', label: 'Progresso da tarefa', kind: 'document', status: 'running' }
            toolActivity.push(progressItem)
            const executeFlow = advancedConfig
              ? (args: RunMcpArgs) => runAdvancedAgentFlow({ ...args, config: advancedConfig,
                  resolveModel: async (provider, model) => {
                    controller.signal.throwIfAborted()
                    if (useAuthStore.getState().user?.id !== user.id) throw new Error('A conta mudou durante o fluxo.')
                    const { data: allowed, error } = await supabase.rpc('can_use_ai_model', { p_provider: provider, p_model_id: model })
                    if (error || !allowed) throw new Error('Modelo indisponível para este usuário: ' + model)
                    const key = await fetchApiKey(user.id, provider)
                    if (!key) throw new Error('Configure a chave de API de ' + provider + ' antes de executar o fluxo.')
                    return key
                  }
                }) : runMcpToolLoop
            const mcpEvidence = await executeFlow({
              workspace: fileWorkspace,
              claudeEffort: runProvider === 'claude' ? claudeEffort : undefined,
              claudeShowThinking: aiPreferences.showThinking,
              claudeWebSearch: aiPreferences.webSearch,
              claudeWebFetch: aiPreferences.webFetch,
              onServerTool: event => {
                const id = `agent-web-${'id' in event ? event.id : event.url}`
                const old=toolActivity.find(item=>item.id===id)
                if(old && event.type==='result') old.status=event.ok?'done':'error'
                else if(!old) toolActivity.push({id,label:event.type==='call'?`Web · ${event.name}`:event.type==='citation'?event.title:'Web · resultado recebido',kind:event.type==='citation'?'source':'web',status:event.type==='call'?'running':'done',url:'url' in event?event.url:undefined})
                pushToolActivity()
              },
              onAnswer: text => {
                // Preserva as mensagens parciais já exibidas em respostas em Markdown;
                // contratos estruturados (clarify, EF, DTec, Estimativa, Customizing) precisam
                // do bloco puro para os renderizadores especializados da interface.
                const structuredPayload = Boolean(
                  parseClarify(text) ||
                  parseEfDocxData(text) ||
                  parseStructuredJson(text)
                )
                accumulated = narrated.length && !structuredPayload ? `${narrated.join('\n\n')}\n\n---\n\n${text}` : text
                finished = true
                flushContent()
              },
              onNarration: advancedConfig ? undefined : text => {
                const part = text.trim()
                if (!part) return
                narrated.push(part)
                accumulated += (accumulated ? '\n\n' : '') + part
                flushContent()
              },
              onUsage: (input, output) => { totalInputTokens += input; totalOutputTokens += output },
              onThinking: event => {
                if (event.type === 'delta') { thinkingText += event.text; scheduleRender(); return }
                if (event.type === 'start') { sawThinking = true; thinkingSince = Date.now() } else closeThinking()
                rt.updateMessage(chatId!, assistantId, {thinkingSince:thinkingSince ?? undefined,thinkingMs,thinkingText})
              },
              inputBudget: turnInputBudget,
              progress: previousProgress ?? { scope: progressScope, notes: '', steps: [] },
              onProgress: progress => { progressItem.workProgress = progress; progressItem.status = progress.state === 'completed' ? 'done' : ['interrupted','pending'].includes(progress.state ?? '') ? 'error' : 'running'; pushToolActivity() },
              provider: runProvider,
              model: runModel,
              apiKey,
              messages: history,
              systemPrompt: runtimePrompt ?? undefined,
              servers: mcpServers,
              sapAdt: sapConnectionId && user?.id && agent ? { sessionId: chatId!, connectionId: sapConnectionId, userId: user.id, token: (await supabase.auth.getSession()).data.session?.access_token ?? '', agent: { source: agent.source, id: agent.id } } : undefined,
              signal: controller.signal,
              onToolEvent: (event) => {
                const label = `${event.serverName} · ${event.toolName}${event.detail ? ` · ${event.detail}` : ''}`
                const existing = toolActivity.find((item) => item.id === event.id)
                if (existing) { existing.status = event.status; existing.label = label }
                else toolActivity.push({ id: event.id, label, kind: (event.serverName === 'SAP ADT' || event.serverName.includes('mandante')) ? 'sap' : 'mcp', status: event.status })
                pushToolActivity()
              }
            })
            if (advancedConfig && !finished) throw new Error('O fluxo atingiu um limite sem concluir a resposta. Confira as atividades e as pendências antes de retomar.')
            if (mcpEvidence) runtimePrompt = `${runtimePrompt ?? ''}\n\n---\n\n${mcpEvidence}`
            if (narrated.length && !finished) {
              runtimePrompt = `${runtimePrompt ?? ''}\n\n---\n\n## Mensagens parciais já exibidas ao usuário\n${narrated.join('\n\n')}\n\nO usuário já leu as mensagens acima. Não as repita. Escreva apenas o fechamento: itens que ficaram pendentes ou não foram encontrados, lacunas de evidência e conclusões que cruzam itens. Se tudo já foi coberto, seja breve.`
              accumulated += '\n\n---\n\n'
              flushContent()
            }
          } catch (mcpError) {
            if (advancedConfig || (mcpError as Error).name === 'AbortError' || mcpError instanceof ProviderRequestError || transientProviderError(mcpError)) throw mcpError
            runtimePrompt = `${runtimePrompt ?? ''}\n\n---\n\n## Falha nas integrações nesta interação\nNão foi possível consultar as ferramentas configuradas: ${(mcpError as Error).message}. Informe essa limitação ao usuário e não apresente dados das integrações como verificados.`
          }
        }
      }

      if (!finished) await prepareTurnContext()
      while (!finished && iteration < MAX_CONTINUATIONS) {
        if (iteration > 0) {
          const estimated = contextTokens(iterationHistory, runtimePrompt ?? '')
          const measured = runProvider === 'claude' && estimated >= turnInputBudget * .5
            ? await countClaudeContext({ apiKey, model: runModel, messages: iterationHistory, prompt: runtimePrompt ?? '', signal: controller.signal }) : null
          if ((measured ?? estimated) > turnInputBudget) throw new Error('A continuação excede o orçamento de contexto configurado. A resposta parcial foi preservada; ajuste Features ou continue em outra solicitação.')
        }
        iteration += 1
        if (iteration > 1) {
          rt.updateMessage(chatId, assistantId, { continuing: iteration - 1 })
        }

        let finishInfo: StreamFinishInfo = { reason: 'stop', inputTokens: null, outputTokens: null }

        await streamChat({
          provider: runProvider,
          model: runModel,
          apiKey,
          messages: iterationHistory,
          systemPrompt: runtimePrompt ?? undefined,
          signal: controller.signal,
          claudeEffort: runProvider === 'claude' ? claudeEffort : undefined,
          claudeShowThinking: aiPreferences.showThinking,
          onRetry: event => {
            closeThinking()
            sessionActivity.status='running'; sessionActivity.label=event.recovered ? 'Sessão · conexão recuperada, continuando' : `Sessão · provedor temporariamente indisponível, tentativa ${event.attempt}/${event.maxRetries} em ${Math.ceil(event.delayMs/1000)}s`
            pushToolActivity()
          },
          claudeWebSearch: aiPreferences.webSearch,
          claudeWebFetch: aiPreferences.webFetch,
          onServerTool: (event) => {
            if (event.type === 'call') {
              const target = event.url ? hostOf(event.url) : null
              const label = event.name === 'web_fetch'
                ? `Lendo ${target ?? 'página'}`
                : `Pesquisa SAP · ${event.query ?? '…'}`
              toolActivity.push({ id: `web-${event.id}`, label, kind: 'web', status: 'running', url: event.url })
            } else if (event.type === 'result') {
              const item = toolActivity.find((entry) => entry.id === `web-${event.id}`)
              if (!item) return
              item.status = event.ok ? 'done' : 'error'
              if (event.detail) item.label = `${item.label} · ${event.ok ? event.detail : `falhou (${event.detail})`}`
            } else {
              const id = `source-${event.url}`
              if (toolActivity.some((entry) => entry.id === id)) return
              toolActivity.push({ id, label: event.title, kind: 'source', status: 'done', url: event.url })
            }
            pushToolActivity()
          },
          onDelta: (delta) => {
            accumulated += delta
            scheduleRender()
          },
          onThinking: (event) => {
            if (event.type === 'delta') {
              thinkingText += event.text
              scheduleRender()
              return
            }
            if (event.type === 'start') {
              sawThinking = true
              thinkingSince = Date.now()
            } else {
              closeThinking()
            }
            rt.updateMessage(chatId, assistantId, {
              thinkingSince: thinkingSince ?? undefined,
              thinkingMs,
              thinkingText
            })
          },
          onFinish: (info) => {
            finishInfo = info
          }
        })

        // Fecha o frame pendente no fim de cada iteração — sem isso, "Continuando
        // automaticamente…" pode aparecer um frame antes do texto que já chegou.
        flushContent()

        totalInputTokens += finishInfo.inputTokens ?? 0
        totalOutputTokens += finishInfo.outputTokens ?? 0

        if (finishInfo.reason === 'length') {
          if (iteration >= MAX_CONTINUATIONS) throw new Error('O limite de continuação da resposta foi atingido. O texto e o progresso foram preservados; a tarefa permanece pendente.')
          iterationHistory = [
            ...iterationHistory,
            { role: 'assistant', content: accumulated },
            { role: 'user', content: CONTINUE_NUDGE }
          ]
        } else {
          finished = true
        }
      }
    } catch (error) {
      if ((error as Error).name !== 'AbortError') {
        streamFailed = true
        rt.updateMessage(chatId, assistantId, { error: (error as Error).message })
      }
    } finally {
      const efData = agent?.source === 'default' && agent.id === 'ef_consultant' && !streamFailed && !controller.signal.aborted && finished
        ? parseEfDocxResponse(accumulated, !preparedEfTemplate?.snapshot)
        : null
      const efDestination = efData ? artifactDestination(modules, currentClientId, 'ef', selectedFolder) : null
      if (efData && preparedEfTemplate && efDestination) {
        const estimate = calculateEfEstimate(efData.estimate, selectedClient?.name ?? efData.client_name, efEstimateParameters ?? { parameters: [], clients: [], capturedAt: new Date().toISOString(), error: 'Os parâmetros desta solicitação não foram carregados.' })
        const destinationLabel = `${selectedClient?.name ?? 'Cliente'} / ${efDestination.folderId ? driveFolderLabel(efDestination.folderId) : efDestination.module.name}`
        const job: EfDocumentJob = { fileId: crypto.randomUUID(), clientId: currentClientId, moduleId: efDestination.module.id, folderId: efDestination.folderId, userId: user.id, destinationLabel, templateFileId: preparedEfTemplate.fileId, templateLabel: preparedEfTemplate.label, templateRevision: preparedEfTemplate.snapshot?.revision, fileName: efDocxFileName(efData), state: 'pending', estimate,
          identity: { author: profile?.nome ?? 'A CONFIRMAR', clientName: selectedClient?.name ?? 'A CONFIRMAR', module: efDestination.module.name, issueDate: new Date().toLocaleDateString('pt-BR') } }
        const step: ToolActivityItem = { id: 'ef-output', label: 'Gerando e salvando EF no drive', kind: 'document', status: 'running', efDocument: job }
        toolActivity.push(step)
        pushToolActivity()
        const completed = await completeEfDocument(efData, job, preparedEfTemplate, controller.signal)
        if (completed.state === 'saved' && !controller.signal.aborted) {
          try { await openSavedEf(completed) } catch (cause) { completed.openError = (cause as Error).message }
        }
        step.efDocument = completed
        step.status = completed.state === 'saved' ? 'done' : 'error'
        step.label = completed.state === 'saved' ? `EF salva no drive: ${destinationLabel}` : `Falha ao salvar EF: ${completed.error}`
        pushToolActivity()
      }
      if (!streamFailed && !controller.signal.aborted && finished) {
        const writtenInTurn = fileWorkspace.writtenAbapArtifacts()
        const writtenNames = new Set(writtenInTurn.map((item) => item.name.toLowerCase()))
        const writtenContents = new Set(writtenInTurn.map((item) => item.content.replace(/\r\n/g, '\n').trim()))
        const artifacts = extractAbapArtifacts(accumulated).filter(
          (artifact) =>
            !writtenNames.has(artifact.name.toLowerCase()) &&
            !writtenContents.has(artifact.content.replace(/\r\n/g, '\n').trim())
        )
        if (artifacts.length) {
          const step: ToolActivityItem = { id: 'abap-output', kind: 'document', status: 'running', label: 'Salvando código ABAP no drive do cliente' }
          toolActivity.push(step)
          pushToolActivity()
          try {
            const saved: string[] = []
            // Not null: sending already requires a client with at least one drive area.
            const destination = artifactDestination(modules, currentClientId, 'programs', selectedFolder)!
            await saveAbapArtifacts({ userId: user.id, clientId: currentClientId, moduleId: destination.module.id, folderId: destination.folderId, chatId, messageId: assistantId }, artifacts, controller.signal, (name) => {
              saved.push(name)
              step.label = 'ABAP salvo: ' + saved.join(', ')
              pushToolActivity()
            })
            step.status = 'done'
          } catch (cause) {
            step.status = 'error'
            step.label = 'Falha ao salvar ABAP no drive: ' + (cause as Error).message + '. O código permanece nesta conversa.'
          }
          pushToolActivity()
        }
      }
      const pendingTemplate = toolActivity.find((item) => item.id === 'ef-template' && item.status === 'running')
      if (pendingTemplate) { pendingTemplate.status = 'error'; pendingTemplate.label = 'Não foi possível preparar o modelo EF'; pushToolActivity() }
      // Cancela qualquer frame pendente e garante que o texto final exibido
      // é o `accumulated` completo — sem isso, um requestAnimationFrame que
      // não chegou a rodar (ex.: janela em segundo plano, onde o Electron
      // pausa rAF) deixaria a bolha visualmente atrás do que já foi de fato
      // gerado e persistido.
      if (renderFrame !== null) {
        cancelAnimationFrame(renderFrame)
        renderFrame = null
      }
      const elapsedMs = performance.now() - startTime
      // Stream cancelado ou com erro no meio do thinking não recebe content_block_stop.
      closeThinking()
      const hasSavedProgress = toolActivity.some(item => item.workProgress && (item.workProgress.steps.length || item.workProgress.notes))
      const finalContent = accumulated || (hasSavedProgress ? (controller.signal.aborted ? 'Execução interrompida. O progresso foi preservado; confira os resultados antes de continuar.' : 'O progresso foi preservado, mas o provedor não concluiu a resposta. Continue a tarefa para retomar as pendências.') : '')
      const sessionIncomplete = streamFailed || controller.signal.aborted || !finished || toolActivity.some(item => item.workProgress?.state === 'pending' || item.workProgress?.state === 'interrupted')
      sessionActivity.status = sessionIncomplete ? 'error' : 'done'
      sessionActivity.label = sessionIncomplete ? 'Sessão interrompida · progresso preservado' : 'Sessão concluída'
      for (const item of toolActivity) if (item.id === 'workspace-progress' && sessionIncomplete) { item.status='error'; if(item.workProgress) item.workProgress = {...item.workProgress,state:'interrupted',stateDetail:sessionActivity.label} }
      for (const item of toolActivity) if (item.status === 'running') { item.status='error'; item.label += ' · resultado não confirmado' }
      pushToolActivity()
      const emptyResponse = !accumulated.trim() && !controller.signal.aborted && !streamFailed
      rt.updateMessage(chatId, assistantId, {
        content: finalContent,
        ...(emptyResponse ? { error: 'O provedor encerrou a solicitação sem retornar conteúdo. O progresso disponível foi preservado; continue a tarefa ou verifique os limites do modelo.' } : {}),
        streaming: false,
        continuing: undefined,
        ...(sawThinking ? { thinkingSince: undefined, thinkingMs, thinkingText } : {}),
        elapsedMs,
        tokensInput: totalInputTokens || undefined,
        tokensOutput: totalOutputTokens || undefined
      })
      rt.setStreaming(chatId, false)
      rt.setController(chatId, null)
      rt.setStatus(chatId, sessionIncomplete || parseClarify(accumulated) ? 'needs_input' : 'done')

      if (chatId && finalContent && useAuthStore.getState().user?.id === user.id) {
        await persistMessage(chatId, {
          role: 'assistant',
          content: finalContent,
          tokensInput: totalInputTokens || null,
          tokensOutput: totalOutputTokens || null,
          responseMs: Math.round(elapsedMs),
          toolActivity: toolActivity.length > 0 ? toolActivity : null,
          thinking: sawThinking ? { text: thinkingText, ms: Math.round(thinkingMs) } : null
        })
      }
    }
  }

  function handleStop(): void {
    if (!currentChatId) return
    useChatRuntimeStore.getState().getController(currentChatId)?.abort()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter' && !event.shiftKey && /^\/compact$/i.test(input.trim())) { event.preventDefault(); void handleSend(); return }
    if (promptOptions.length > 0 && !shortcutsDismissed) {
      if (event.key === 'Escape') { event.preventDefault(); setShortcutsDismissed(true); return }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        setShortcutIndex((index) => (index + (event.key === 'ArrowDown' ? 1 : -1) + promptOptions.length) % promptOptions.length)
        return
      }
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault(); applyPromptOption(Math.min(shortcutIndex, promptOptions.length - 1)); return
      }
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      handleSend()
    }
  }

  const firstName = profile?.nome?.split(' ')[0]
  const allRecentChats = useChatStore((state) => state.recentChats)
  const recentSessions = allRecentChats
    .filter((chat) => chat.userId === user?.id)
    .slice(0, 3)
    .map((chat) => ({ id: chat.id, title: chat.title, clientName: clients.find((client) => client.id === chat.clientId)?.name ?? '' }))
  const sessionFiles = useMemo(() => {
    const names = messages
      .filter((message) => message.role === 'user')
      .flatMap((message) =>
        parseMessageAttachments(message.content).attachments.map((item) => item.name)
      )
    names.push(...attachments.map((attachment) => attachment.name))
    return Array.from(new Set(names))
  }, [messages, attachments])
  const contextAgent = activeAgent ?? selectedAgent
  const sessionMcps = useMemo(
    () =>
      contextAgent
        ? configsForAgent(contextAgent.source, contextAgent.id).map((server) => server.name)
        : [],
    [contextAgent, configsForAgent]
  )
  const agentSelectorLabel = currentChatId
    ? (activeAgent?.name ?? 'Automático')
    : (selectedAgent?.name ?? 'Automático')
  const selectedClient = clients.find((client) => client.id === currentClientId)
  const selectedModule = modules.find((module) => module.id === currentModuleId)
  const selectedFolderName = selectedFolderId ? driveFolderLabel(selectedFolderId) : null
  const folderWorkers = selectedFolderId
    ? presence.filter((item) => item.clientId === currentClientId && item.folderId === selectedFolderId)
    : []
  const activeFolderLabel = presenceLabel(folderWorkers, user?.id ?? null)
  const activeChatLabel = currentChatId
    ? presenceLabel(presence.filter((item) => item.chatId === currentChatId), user?.id ?? null)
    : null
  const promptTrigger = input.match(/^([/@])([^\n]*)$/)
  const promptOptions = promptTrigger && !shortcutsDismissed
    ? promptTrigger[1] === '/'
      ? PROMPT_SHORTCUTS.filter((item) => item.command.includes(input.toLowerCase())).map((item) => ({ label: item.command, detail: item.label, prompt: item.prompt, folderId: null as string | null }))
      : driveFolders.filter((folder) => driveFolderLabel(folder.id).toLocaleLowerCase('pt-BR').includes(promptTrigger[2].toLocaleLowerCase('pt-BR'))).slice(0, 12).map((folder) => ({ label: driveFolderLabel(folder.id), detail: 'Pasta do drive · usar como contexto', prompt: '', folderId: folder.id }))
    : []
  function applyPromptOption(index: number): void {
    const option = promptOptions[index]
    if (!option) return
    if (option.folderId) { void selectDriveFolder(option.folderId); setInput('') }
    else setInput(option.prompt)
    setShortcutsDismissed(true); composerInputRef.current?.focus()
  }

  return (
    <div className="home-screen">
      <Sidebar
        activeView={view}
        activeChatId={currentChatId}
        onNewSession={handleNewSession}
        onOpenSettings={(section) => { setSettingsSection(section); setSettingsOpen(true) }}
        onOpenWorkspace={() => setView('workspace')}
        onOpenSkills={() => setView('skills')}
        onOpenAgents={() => setView('agents')}
        onOpenFlows={() => setView('flows')}
        onOpenProjects={() => setView('projects')}
        onOpenClients={() => setView('clients')}
        onOpenTasks={() => setView('tasks')}
        onOpenNews={() => setView('news')}
        onSelectChat={handleSelectChat}
        onChatRemoved={handleNewSession}
        workPresence={presence}
      />

      {view === 'skills' && <SkillsScreen />}
      {view === 'agents' && <AgentsScreen />}
      {view === 'projects' && <ProjectsScreen onOpenProject={handleOpenProjectForNewChat} onProjectDeleted={projectId => {
        if (currentProject?.id === projectId) setCurrentProject(null)
        useTasksStore.setState(state => ({ tasks: state.tasks.map(task => task.projectId === projectId ? { ...task, projectId: null } : task) }))
      }} />}
      {view === 'clients' && <ClientsScreen onNewChat={handleClientNewChat} onOpenChat={(id) => void handleSelectChat(id)} workPresence={presence} presenceError={presenceError} onActivityChange={setDriveActivity} />}
      {view === 'flows' && <FlowsScreen />}
      {view === 'tasks' && <TasksScreen onStartTask={handleStartTask} onOpenChat={(id) => { void handleSelectChat(id) }} />}
      {view === 'news' && <NewsScreen />}
      {view === 'workspace' && <WorkspaceScreen />}

      {view === 'chat' && (
        <div className={`home-main ${sessionPanelOpen ? 'home-main-with-panel' : ''} ${messages.length === 0 ? 'home-main-empty' : ''}`}>
          {!sessionPanelOpen && <button
            type="button"
            className={`home-session-context-trigger ${sessionPanelOpen ? 'home-session-context-trigger-active' : ''}`}
            title={`Contexto da sessão · ${contextPercent}% usado (${contextUsed.toLocaleString('pt-BR')} / ${compactionSettings.inputBudget.toLocaleString('pt-BR')} tokens)`}
            aria-expanded={sessionPanelOpen}
            onClick={() => setSessionPanelOpen((open) => !open)}
          >
            <Layers3 size={15} strokeWidth={1.75} />
            <span>Contexto</span>
            <span className="home-session-context-count">
              {contextPercent}%
            </span>
          </button>}
          {sessionPanelOpen && (
            <SessionContextPanel
              agentName={activeAgent?.name ?? selectedAgent?.name ?? null}
              files={sessionFiles}
              skills={sessionSkillNames}
              mcps={sessionMcps}
              environment={selectedClient ? selectedClient.name : 'Nenhum cliente selecionado'}
              clientName={selectedClient?.name ?? null}
              moduleName={selectedModule?.name ?? null}
              projectName={currentProject?.name ?? null}
              sapConnection={sapSelection?.userId === user?.id && sapSelection?.connectionId === sapConnectionView?.id ? sapConnectionView : null}
              usage={contextRows}
              budget={compactionSettings.inputBudget}
              compactionSettings={compactionSettings}
              covered={contextState?.snapshot?.coveredCount ?? 0}
              contextDetail={contextState?.detail}
              contextError={contextState?.error}
              compacting={contextState?.phase === 'compacting'}
              compactDisabled={!currentChatId || isStreaming || readOnly}
              onCompact={() => void handleCompact()}
              onClose={() => setSessionPanelOpen(false)}
            />
          )}
          {(isRouting || activeAgent) && (
            <div className="home-chat-header">
              {isRouting ? (
                <>
                  <AiLoadingState label="Selecionando o agente ideal" />
                </>
              ) : (
                <>
                  <Bot size={13} strokeWidth={1.75} className="home-chat-header-icon" />
                  Agente ativo: <span className="home-chat-header-agent">{activeAgent?.name}</span>
                  {sessionSkillNames.length > 0 && (
                    <span className="home-chat-header-skills" title={sessionSkillNames.join(', ')}>
                      <Sparkles size={11} strokeWidth={1.75} />
                      {sessionSkillNames.length} skill{sessionSkillNames.length > 1 ? 's' : ''}
                    </span>
                  )}
                </>
              )}
            </div>
          )}

          <div className="home-messages">
            {messages.length === 0 ? (
              <div className="home-welcome">
                <AbapfyGlyph />
                <h1 className="home-welcome-title">
                  {firstName ? `Olá, ${firstName}` : 'Olá'}
                </h1>
                <p className="home-welcome-subtitle">Em que vamos trabalhar hoje?</p>
                {selectedClient && !selectedClient.workbookMd?.trim() && (
                  <p className="home-context-hint" role="note">
                    <AlertCircle size={13} />
                    <span>{selectedClient.name} ainda não tem Workbook: regras, objetos Z e convenções precisarão ser explicados na conversa.</span>
                    <button type="button" onClick={() => setView('clients')}>Abrir Clientes</button>
                  </p>
                )}
                <PromptStarters onSelect={preparePrompt} />
              </div>
            ) : (
              <div className="home-messages-list">
                {messages.map((message) => (
                  <ChatMessageItem
                    key={message.id}
                    message={message}
                    efDocumentMode={
                      activeAgent?.source === 'default' && activeAgent.id === 'ef_consultant'
                    }
                    onClarifyAnswer={handleClarifyAnswer}
                    clarifyDisabled={isStreaming || isRouting || readOnly}
                    onPrompt={preparePrompt}
                  />
                ))}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          <div className="home-composer">
            {readOnly && chatOwnerId && (
              <div className="home-readonly" role="status">
                <span>Sessão publicada por outra pessoa. Você pode ler; para continuar, crie uma cópia privada.</span>
                <button
                  type="button"
                  disabled={duplicating}
                  onClick={() => {
                    setDuplicating(true)
                    void useChatStore.getState().duplicateChat(currentChatId!)
                      .then((id) => handleSelectChat(id))
                      .catch((cause: Error) => window.alert(cause.message))
                      .finally(() => setDuplicating(false))
                  }}
                >
                  {duplicating ? 'Duplicando…' : 'Duplicar para continuar'}
                </button>
              </div>
            )}
            <div className="home-composer-card" hidden={readOnly}>
            {(currentProject || attachments.length > 0 || selectedFolderId || activeChatLabel || folderNotice) && (
              <div className="home-composer-badges">
                {currentProject && (
                  <span className="home-project-badge">
                    <FolderKanban size={11} strokeWidth={1.75} />
                    {currentProject.name}
                  </span>
                )}
                {selectedFolderId && (
                  <span className="home-attachment-chip home-drive-folder-chip" title={selectedFolderName ?? 'Pasta do drive'}>
                    <FolderOpen size={12} />
                    <span className="home-attachment-chip-name">{selectedFolderName || 'Pasta do drive'}</span>
                    <button type="button" className="home-attachment-chip-remove" onClick={() => void selectDriveFolder(null)} aria-label="Remover pasta do contexto"><X size={10} /></button>
                  </span>
                )}
                {activeFolderLabel && <span className="home-work-presence-badge">{activeFolderLabel}</span>}
                {activeChatLabel && !activeFolderLabel && <span className="home-work-presence-badge">{activeChatLabel} nesta sessão</span>}
                {folderNotice && <span className="home-folder-notice"><AlertCircle size={12} />{folderNotice}</span>}
                {attachments.map((attachment) => (
                  <span
                    key={attachment.id}
                    className={`home-attachment-chip ${
                      attachment.status === 'error' ? 'home-attachment-chip-error' : ''
                    }`}
                    title={attachment.status === 'error' ? attachment.error : attachment.name}
                  >
                    {attachment.imageDataUrl && <img className="home-attachment-preview" src={attachment.imageDataUrl} alt={`Prévia de ${attachment.name}`} />}
                    {attachment.status === 'reading' ? (
                      <Loader2 size={11} strokeWidth={2} className="home-attachment-spin" />
                    ) : attachment.status === 'error' ? (
                      <AlertCircle size={11} strokeWidth={1.75} />
                    ) : (
                      <FileText size={11} strokeWidth={1.75} />
                    )}
                    <span className="home-attachment-chip-name">{attachment.name}</span>
                    {attachment.status === 'ready' && (
                      <span className="home-attachment-chip-size">
                        {formatFileSize(attachment.size)}
                      </span>
                    )}
                    <button
                      type="button"
                      className="home-attachment-chip-remove"
                      onClick={() => removeAttachment(attachment.id)}
                      aria-label={`Remover ${attachment.name}`}
                    >
                      <X size={10} strokeWidth={2} />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {promptTrigger && !shortcutsDismissed && <div className="ai-command-menu" id="composer-shortcuts" role="listbox" aria-label={promptTrigger[1] === '/' ? 'Comandos de prompt' : 'Pastas do contexto'}>
              {promptOptions.length ? promptOptions.map((option, index) => <button type="button" role="option" id={`composer-shortcut-${index}`} aria-selected={index === Math.min(shortcutIndex, promptOptions.length - 1)} key={option.folderId ?? option.label} onClick={() => applyPromptOption(index)}><strong>{option.label}</strong><span>{option.detail}</span></button>) : <p className="ai-empty">{promptTrigger[1] === '@' ? 'Nenhuma pasta disponível para este cliente.' : 'Nenhum comando encontrado.'}</p>}
            </div>}
            {attachmentNotice && <p className="home-folder-notice" role="alert">{attachmentNotice}</p>}
            <textarea
              ref={composerInputRef}
              className="home-composer-input"
              placeholder="Descreva uma tarefa ou faça uma pergunta"
              rows={1}
              title="Enter envia · Shift+Enter quebra linha"
              value={input}
              aria-label="Mensagem para o agente"
              aria-controls={promptOptions.length ? 'composer-shortcuts' : undefined}
              aria-activedescendant={promptOptions.length ? `composer-shortcut-${Math.min(shortcutIndex, promptOptions.length - 1)}` : undefined}
              onChange={(event) => { setInput(event.target.value); setShortcutsDismissed(false); setShortcutIndex(0) }}
              onPaste={(event) => {
                const images = clipboardImages(event.clipboardData)
                if (!images.length) return
                event.preventDefault()
                handleFilesSelected(images)
                const text = event.clipboardData.getData('text/plain')
                if (text) { const start = event.currentTarget.selectionStart; const end = event.currentTarget.selectionEnd; setInput((value) => value.slice(0, start) + text + value.slice(end)) }
              }}
              onKeyDown={handleKeyDown}
            />
              {advancedFlowEnabled && <FlowTokenNotice id="flow-chat-token-warning" compact />}
              <div className="home-composer-toolbar">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="home-file-input-hidden"
                accept=".png,.jpg,.jpeg,.webp,.txt,.md,.markdown,.json,.yaml,.yml,.xml,.csv,.log,.pdf,.docx,.abap,.cds,.dcl,.sql,.js,.jsx,.ts,.tsx,.py,.java,.cs,.c,.cpp,.h,.go,.rb,.php,.sh,.ps1,.html,.css,.scss"
                onChange={(event) => handleFilesSelected(event.target.files)}
              />
              <div className="home-agent-select home-attachment-select" ref={attachmentMenuRef}>
                <button type="button" className="home-composer-icon-btn" title="Anexar arquivos e mais" onClick={() => { setAttachmentMenuOpen((open) => !open); setFolderPickerOpen(false) }}>
                  <Plus size={16} strokeWidth={1.75} />
                </button>
                {attachmentMenuOpen && (
                  <div className="home-agent-menu home-attachment-menu">
                    <button type="button" className="home-agent-menu-item" onClick={() => { setAttachmentMenuOpen(false); fileInputRef.current?.click() }}><FileText size={15} /><span>Enviar arquivo local</span></button>
                    <button type="button" className="home-agent-menu-item" disabled={!currentClientId} onClick={() => { setAttachmentMenuOpen(false); setFolderPickerOpen(true) }}><FolderOpen size={15} /><span>Selecionar pasta do drive</span></button>
                  </div>
                )}
                {folderPickerOpen && (
                  <div className="home-agent-menu home-drive-folder-menu">
                    <div className="home-drive-folder-heading"><strong>{selectedClient?.name}</strong><button type="button" onClick={() => setFolderPickerOpen(false)} aria-label="Fechar seleção de pasta"><X size={14} /></button></div>
                    {folderLoadError && <span className="home-client-empty">{folderLoadError}</span>}
                    {driveFolders.map((folder) => {
                      const workers = presence.filter((item) => item.clientId === currentClientId && item.folderId === folder.id)
                      const label = presenceLabel(workers, user?.id ?? null)
                      return <button key={folder.id} type="button" className={`home-agent-menu-item ${folder.id === selectedFolderId ? 'home-agent-menu-item-active' : ''}`} onClick={() => void selectDriveFolder(folder.id)}><FolderOpen size={14} /><span>{driveFolderLabel(folder.id)}</span>{label && <small>{label}</small>}</button>
                    })}
                    {driveFolders.length === 0 && !folderLoadError && <span className="home-client-empty">Nenhuma pasta no drive deste cliente.</span>}
                    {selectedFolderId && <button type="button" className="home-agent-menu-item" onClick={() => void selectDriveFolder(null)}>Remover pasta selecionada</button>}
                    {presenceError && <span className="home-client-empty">Status de trabalho indisponível.</span>}
                  </div>
                )}
              </div>

              <ChipMenu
                icon={<Building2 size={14} strokeWidth={1.75} />}
                label={selectedClient?.name ?? 'Cliente *'}
                title={currentChatId ? 'O cliente fica fixo após a primeira mensagem' : 'Selecionar cliente'}
                disabled={Boolean(currentChatId)}
                active={Boolean(selectedClient)}
                required={!currentClientId}
              >
                {(close) => (
                  <>
                    {clients.filter((client) => !client.archivedAt && modules.some((module) => module.clientId === client.id)).map((client) => (
                      <button
                        key={client.id}
                        type="button"
                        role="menuitem"
                        className={`chip-menu-item ${client.id === currentClientId ? 'chip-menu-item-active' : ''}`}
                        onClick={() => {
                          if (client.id !== currentClientId) { setCurrentModuleId(null); setSelectedFolderId(null); setFolderNotice(null); setCurrentProject(null) }
                          setCurrentClientId(client.id)
                          close()
                        }}
                      >
                        {client.name}
                      </button>
                    ))}
                    {clients.length === 0 && <p className="chip-menu-note">Cadastre um cliente em Clientes.</p>}
                  </>
                )}
              </ChipMenu>

              <ChipMenu
                icon={<Bot size={14} strokeWidth={1.75} />}
                label={agentSelectorLabel}
                title={currentChatId ? 'O agente fica fixo após a primeira mensagem' : 'Selecionar agente'}
                disabled={Boolean(currentChatId)}
                active={Boolean(selectedAgent)}
              >
                {(close) => (
                  <>
                    <button type="button" role="menuitem" className={`chip-menu-item ${!selectedAgent ? 'chip-menu-item-active' : ''}`} onClick={() => { setSelectedAgent(null); close() }}>
                      Automático
                      <small>O Abapfy escolhe o agente ideal</small>
                    </button>
                    {agents.filter((agent) => agent.enabled).map((agent) => (
                      <button
                        key={`${agent.source}-${agent.id}`}
                        type="button"
                        role="menuitem"
                        className={`chip-menu-item ${selectedAgent?.source === agent.source && selectedAgent.id === agent.id ? 'chip-menu-item-active' : ''}`}
                        onClick={() => { setSelectedAgent({ source: agent.source, id: agent.id, name: agent.name }); close() }}
                      >
                        {agent.name}
                        <small>{agent.source === 'default' ? 'Agente padrão' : 'Agente personalizado'}</small>
                      </button>
                    ))}
                  </>
                )}
              </ChipMenu>

              <SapConnectionSelector userId={user?.id} value={sapSelection} onChange={setSapSelection} onConnectionChange={setSapConnectionView} refreshKey={settingsOpen} disabled={isRouting || isStreaming} onManage={() => { setSettingsSection('mcp'); setSettingsOpen(true) }} />

              <button
                type="button"
                className={`home-complex-toggle ${complexMode ? 'home-complex-toggle-on' : ''}`}
                aria-pressed={complexMode}
                disabled={isStreaming}
                title={`Demanda complexa: amplia o contexto para ao menos ${COMPLEX_INPUT_BUDGET.toLocaleString('pt-BR')} tokens e pede plano e um objeto por vez. Consome mais tokens da API. Vale enquanto esta sessão estiver aberta.`}
                onClick={() => setComplexMode((value) => !value)}
              >
                <Layers3 size={14} strokeWidth={1.75} />
                <span>Complexa</span>
              </button>

              <div className="home-model-select" ref={modelMenuRef}>
                {modelChoiceError && <span role="alert" title={modelChoiceError} className="home-model-error">{modelChoiceError}</span>}
                <button
                  ref={modelTriggerRef}
                  type="button"
                  disabled={advancedFlowEnabled}
                  className={`home-model-trigger ${supportsSelectedEffort && claudeEffort === 'max' ? 'home-model-trigger-max' : ''}`}
                  title={selectedModelDef ? `${selectedModelDef.label}${supportsSelectedEffort ? ` · ${CLAUDE_EFFORT_LABELS_PT[claudeEffort]}` : ''}` : 'Selecionar modelo'}
                  aria-haspopup="dialog"
                  aria-expanded={modelMenuOpen}
                  onClick={() => {
                    // A lista de modelos do Antigravity vem do IDE: atualiza ao abrir o menu.
                    if (antigravityActive && !modelMenuOpen) void useAntigravityStore.getState().refresh()
                    setModelMenuOpen((open) => !open)
                  }}
                >
                  <span>
                    {advancedFlowEnabled ? `Orquestrador · ${advancedFlowConfig.orchestrator.model}` : selectedModelDef
                      ? supportsSelectedEffort
                        ? `${selectedModelDef.label} · ${CLAUDE_EFFORT_LABELS_PT[claudeEffort]}`
                        : selectedModelDef.label
                      : 'Selecionar modelo'}
                  </span>
                  <ChevronDown size={13} strokeWidth={1.75} />
                </button>

                {modelMenuOpen && (
                  <div className="home-model-menu" role="dialog" aria-label="Selecionar modelo de IA">
                    {supportsSelectedEffort && (
                      <div className={`effort-panel ${claudeEffort === 'max' ? 'effort-panel-max' : ''}`}>
                        <div className="effort-panel-header">
                          <Zap size={15} strokeWidth={1.8} aria-hidden="true" />
                          <div className="effort-panel-heading">
                            <strong>{CLAUDE_EFFORT_LABELS_PT[claudeEffort]}</strong>
                            <span>{selectedModelDef.label} · Esforço</span>
                          </div>
                          <button type="button" className="effort-reset" title="Restaurar esforço médio" aria-label="Restaurar esforço médio" onClick={() => selectClaudeEffort('medium')}>
                            <RotateCcw size={15} strokeWidth={1.75} />
                          </button>
                        </div>
                        <div className="effort-slider">
                          <div className="effort-slider-track">
                            <div className="effort-slider-fill" style={{ width: `${effortPercent}%` }} />
                            {CLAUDE_EFFORT_LEVELS.map((level, index) => (
                              <span key={level} className="effort-slider-dot" style={{ left: `${(index / (CLAUDE_EFFORT_LEVELS.length - 1)) * 100}%` }} />
                            ))}
                            {showMaxEffortBurst && <span className="effort-max-burst" aria-hidden="true" onAnimationEnd={() => setShowMaxEffortBurst(false)} />}
                          </div>
                          <input
                            type="range"
                            className="effort-slider-input"
                            aria-label="Esforço do modelo Claude"
                            aria-valuetext={CLAUDE_EFFORT_LABELS_PT[claudeEffort]}
                            min={0}
                            max={CLAUDE_EFFORT_LEVELS.length - 1}
                            step={1}
                            value={effortIndex}
                            onChange={(event) => selectClaudeEffort(CLAUDE_EFFORT_LEVELS[Number(event.target.value)])}
                          />
                        </div>
                        <div className="effort-panel-scale"><span>Baixo</span><span>Máximo</span></div>
                      </div>
                    )}
                    <div className="home-model-menu-list-heading">
                      <span>Modelos disponíveis</span>
                      <small>{availableModels.length}</small>
                    </div>
                    {availableModels.length === 0 ? (
                      <button
                        type="button"
                        className="home-model-menu-empty"
                        onClick={() => {
                          setModelMenuOpen(false)
                          setSettingsOpen(true)
                        }}
                      >
                        Nenhum modelo disponível — abrir Configurações
                      </button>
                    ) : (
                      availableModels.map(({ provider, providerName, model }) => {
                        const selected = provider === defaultProvider && model.id === defaultModel
                        return <button
                          key={`${provider}-${model.id}`}
                          type="button"
                          aria-pressed={selected}
                          className={`home-model-menu-item ${selected ? 'home-model-menu-item-active' : ''}`}
                          title={model.description || model.label}
                          onClick={() => {
                            void (provider === 'antigravity'
                              ? useAntigravityStore.getState().setModel(model.id)
                              : setDefaultModel(provider, model.id)).catch((cause) => {
                              setModelChoiceError((cause as Error).message)
                            })
                            setModelChoiceError(null)
                            setModelMenuOpen(false)
                            setShowMaxEffortBurst(false)
                          }}
                        >
                          <span className="home-model-menu-item-main"><span className="home-model-menu-item-label">{model.label}</span><span className="home-model-menu-item-provider">{providerName}</span></span>
                          {selected && <Check size={15} className="home-model-menu-item-check" aria-hidden="true" />}
                        </button>
                      })
                    )}
                  </div>
                )}
              </div>

              <div className="home-composer-actions">
              <WindowsDictationButton disabled={isStreaming} focusInput={() => composerInputRef.current?.focus()} />

              {isStreaming ? (
                <button
                  type="button"
                  className="home-composer-send home-composer-send-stop"
                  title="Parar"
                  onClick={handleStop}
                >
                  <Square size={13} strokeWidth={2} fill="currentColor" />
                </button>
              ) : (
                <button
                  type="button"
                  className="home-composer-send"
                  title="Enviar"
                  disabled={
                    (!input.trim() && attachments.length === 0 && !selectedFolderId) ||
                    !currentClientId ||
                    attachments.some((attachment) => attachment.status === 'reading')
                  }
                  onClick={() => handleSend()}
                >
                  <ArrowUp size={16} strokeWidth={2} />
                </button>
              )}
              </div>
            </div>
            </div>
            {messages.length === 0 && !input && (
              <RecentSessions recent={recentSessions} onOpenChat={(id) => void handleSelectChat(id)} />
            )}
          </div>
        </div>
      )}

      <SettingsModal initialSection={settingsSection} open={settingsOpen} onClose={() => setSettingsOpen(false)} onOpenClients={() => setView('clients')} onOpenFlows={() => setView('flows')} />
    </div>
  )
}

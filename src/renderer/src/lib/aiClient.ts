import {
  recoverProvider,
  providerHttpError,
  ProviderRequestError,
  type RecoveryEvent
} from './providerRecovery'
import { claudeTurn, openAiTurn, geminiTurn } from './imagePayload'
import { supabase } from '@renderer/lib/supabaseClient'
import type { ChatProviderId } from '@renderer/lib/aiProviders'
import { askAntigravity } from './antigravityClient'
import { ANTIGRAVITY_LOCAL_KEY } from '../../../shared/antigravity'
import { buildAntigravityPrompt } from '../../../shared/antigravityProtocol'
import { contextSummarySchema, type ContextSummary } from '../../../shared/compaction'
import {
  ANTHROPIC_API_URL,
  claudeHeaders,
  claudeModelParams,
  claudeRefusalMessage,
  claudeWebTools
} from '@renderer/lib/claudeModels'

export interface ChatTurn {
  role: 'user' | 'assistant'
  content: string
  /** Captura visual efêmera da janela SAP, somente no turno atual. */
  imageDataUrl?: string
  /** Imagens anexadas ao chat, mantidas em memória na sessão. */
  imageDataUrls?: string[]
}

export const CLAUDE_EFFORT_LEVELS = ['low', 'medium', 'high', 'xhigh', 'max'] as const
export type ClaudeEffort = (typeof CLAUDE_EFFORT_LEVELS)[number]

export const CLAUDE_EFFORT_LABELS_PT: Record<ClaudeEffort, string> = {
  low: 'Baixo',
  medium: 'Médio',
  high: 'Alto',
  xhigh: 'Muito alto',
  max: 'Máximo'
}

export const ROUTER_MODEL = 'claude-haiku-5-5'

// Classificação curta: esforço baixo reduz latência; o orçamento inclui thinking.
const ROUTER_MAX_TOKENS = 2048

export async function countClaudeContext(args: {
  apiKey: string
  model: string
  messages: ChatTurn[]
  prompt: string
  signal: AbortSignal
}): Promise<number | null> {
  try {
    const response = await fetch(`${ANTHROPIC_API_URL}/count_tokens`, {
      method: 'POST',
      signal: AbortSignal.any([args.signal, AbortSignal.timeout(10000)]),
      headers: claudeHeaders(args.apiKey, args.model),
      body: JSON.stringify({
        model: args.model,
        ...(args.prompt ? { system: args.prompt } : {}),
        messages: args.messages.map(claudeTurn)
      })
    })
    if (!response.ok) return null
    const data = await response.json()
    return Number.isSafeInteger(data.input_tokens) && data.input_tokens > 0
      ? data.input_tokens
      : null
  } catch {
    args.signal.throwIfAborted()
    return null
  }
}

export async function summarizeWithRouter(args: {
  apiKey: string
  system: string
  content: string
  maxTokens: number
  signal: AbortSignal
}): Promise<{ summary: ContextSummary; inputTokens: number; outputTokens: number }> {
  const response = await fetch(ANTHROPIC_API_URL, {
    method: 'POST',
    signal: AbortSignal.any([args.signal, AbortSignal.timeout(90000)]),
    headers: claudeHeaders(args.apiKey, ROUTER_MODEL),
    body: JSON.stringify({
      ...claudeModelParams(ROUTER_MODEL, {
        effort: 'low',
        maxTokens: args.maxTokens,
        thinkingMaxTokens: args.maxTokens * 2
      }),
      system: args.system,
      messages: [{ role: 'user', content: args.content }]
    })
  })
  if (!response.ok)
    throw new Error(`Router indisponível para compactação (HTTP ${response.status}).`)
  const data = await response.json()
  if (data.stop_reason !== 'end_turn' || !Array.isArray(data.content))
    throw new Error('O router não concluiu o resumo. O contexto original foi preservado.')
  const raw = data.content
    .filter(
      (block: { type: string; text?: string }) =>
        block.type === 'text' && typeof block.text === 'string'
    )
    .map((block: { text: string }) => block.text)
    .join('')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
  const summary = contextSummarySchema.parse(JSON.parse(raw))
  return {
    summary,
    inputTokens:
      (data.usage?.input_tokens ?? 0) +
      (data.usage?.cache_read_input_tokens ?? 0) +
      (data.usage?.cache_creation_input_tokens ?? 0),
    outputTokens: data.usage?.output_tokens ?? 0
  }
}

/** Mesmo resumo estruturado do router, mas gerado por um modelo Gemini do Antigravity. */
export async function summarizeWithAntigravity(args: {
  model: string
  system: string
  content: string
  signal: AbortSignal
}): Promise<{ summary: ContextSummary; inputTokens: number; outputTokens: number }> {
  const result = await askAntigravity(
    args.model,
    `${args.system}\n\nResponda somente com o JSON pedido, sem texto fora dele.\n\n${args.content}`,
    args.signal
  )
  const raw = result.content
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
  const summary = contextSummarySchema.parse(JSON.parse(raw))
  return {
    summary,
    inputTokens: result.inputTokens ?? 0,
    outputTokens: result.outputTokens ?? 0
  }
}

async function requestRouter(
  claudeApiKey: string,
  system: string,
  content: string
): Promise<Record<string, unknown> | null> {
  try {
    const response = await fetch(ANTHROPIC_API_URL, {
      method: 'POST',
      headers: claudeHeaders(claudeApiKey, ROUTER_MODEL),
      body: JSON.stringify({
        ...claudeModelParams(ROUTER_MODEL, {
          effort: 'low',
          maxTokens: ROUTER_MAX_TOKENS,
          thinkingMaxTokens: ROUTER_MAX_TOKENS
        }),
        system,
        messages: [{ role: 'user', content }]
      })
    })
    if (!response.ok) {
      console.warn('[router] HTTP', response.status, (await response.text().catch(() => '')).slice(0, 300))
      return null
    }

    const data = await response.json()
    // Recusas e respostas truncadas não podem ativar agentes ou skills.
    if (data.stop_reason !== 'end_turn' || !Array.isArray(data.content)) {
      console.warn('[router] resposta descartada, stop_reason =', data.stop_reason)
      return null
    }
    const raw = data.content
      .filter(
        (block: { type?: string; text?: unknown } | null) =>
          block?.type === 'text' && typeof block.text === 'string'
      )
      .map((block: { text: string }) => block.text)
      .join('')
      .trim()
    if (!raw) return null
    const jsonMatch = raw.match(/\{[\s\S]*\}/)
    const parsed: unknown = JSON.parse(jsonMatch ? jsonMatch[0] : raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null
  } catch (error) {
    console.warn('[router] falha ao rotear', error)
    return null
  }
}

function routedSkillIds(value: unknown, skills: SkillCatalogEntry[]): string[] {
  if (!Array.isArray(value)) return []
  return [
    ...new Set(
      value.filter(
        (id): id is string => typeof id === 'string' && skills.some((skill) => skill.id === id)
      )
    )
  ].slice(0, 5)
}

export type FinishReason = 'stop' | 'length' | 'other'

export interface StreamFinishInfo {
  reason: FinishReason
  inputTokens: number | null
  outputTokens: number | null
}

interface StreamChatArgs {
  provider: ChatProviderId
  model: string
  apiKey: string
  messages: ChatTurn[]
  systemPrompt?: string
  onDelta: (text: string) => void
  onFinish?: (info: StreamFinishInfo) => void
  onRetry?: (event: RecoveryEvent) => void
  signal: AbortSignal
  /** Só se aplica ao provedor Claude — controla o output_config.effort (adaptive thinking). */
  claudeEffort?: ClaudeEffort
  /**
   * Só Claude: ciclo de vida dos blocos de thinking. `start`/`stop` delimitam cada
   * bloco (é o que dirige a animação "Pensando…"); `delta` traz o resumo legível.
   */
  onThinking?: (event: ThinkingEvent) => void
  /** Só Claude: pede o resumo do raciocínio (display "summarized") para o onThinking. */
  claudeShowThinking?: boolean
  /** Só Claude: server tools cobradas à parte — pesquisa web (domínios SAP) e leitura de links. */
  claudeWebSearch?: boolean
  claudeWebFetch?: boolean
  /** Só Claude: chamadas/resultados das server tools e citações das fontes. */
  onServerTool?: (event: ServerToolEvent) => void
}

export type ThinkingEvent = { type: 'start' } | { type: 'delta'; text: string } | { type: 'stop' }

export type ServerToolEvent =
  | {
      type: 'call'
      id: string
      name: 'web_search' | 'web_fetch' | string
      query?: string
      url?: string
    }
  | { type: 'result'; id: string; ok: boolean; detail?: string }
  | { type: 'citation'; url: string; title: string }

interface ClaudeStreamEventJson {
  index: number
  content_block?: {
    type?: string
    id?: string
    name?: string
    tool_use_id?: string
    content?: unknown
  }
  delta?: { type?: string; partial_json?: string; citation?: { url?: unknown; title?: string } }
}

function handleClaudeServerToolEvent(
  event: string | undefined,
  json: ClaudeStreamEventJson,
  calls: Map<number, { id: string; name: string; json: string }>,
  emit: (event: ServerToolEvent) => void
): void {
  const block = json.content_block
  if (event === 'content_block_start' && block?.type === 'server_tool_use') {
    calls.set(json.index, { id: block.id ?? '', name: block.name ?? '', json: '' })
    return
  }
  if (event === 'content_block_delta' && json.delta?.type === 'input_json_delta') {
    const call = calls.get(json.index)
    if (call) call.json += json.delta.partial_json ?? ''
    return
  }
  if (event === 'content_block_delta' && json.delta?.type === 'citations_delta') {
    const citation = json.delta.citation
    if (typeof citation?.url === 'string')
      emit({ type: 'citation', url: citation.url, title: citation.title || citation.url })
    return
  }
  if (event === 'content_block_stop' && calls.has(json.index)) {
    const call = calls.get(json.index)!
    calls.delete(json.index)
    let input: { query?: string; url?: string } = {}
    try {
      input = JSON.parse(call.json || '{}')
    } catch {
      // input parcial — o evento sai sem query/url
    }
    emit({ type: 'call', id: call.id, name: call.name, query: input.query, url: input.url })
    return
  }
  if (
    event === 'content_block_start' &&
    (block?.type === 'web_search_tool_result' || block?.type === 'web_fetch_tool_result')
  ) {
    // Sucesso da busca: content é lista; erro (qualquer tool): objeto com error_code.
    const content = block.content
    const errorCode =
      content &&
      !Array.isArray(content) &&
      typeof (content as { error_code?: unknown }).error_code === 'string'
        ? (content as { error_code: string }).error_code
        : null
    const detail = errorCode
      ? errorCode
      : Array.isArray(content)
        ? `${content.length} resultado${content.length === 1 ? '' : 's'}`
        : undefined
    emit({ type: 'result', id: block.tool_use_id ?? '', ok: !errorCode, detail })
  }
}

export async function fetchApiKey(userId: string, provider: ChatProviderId): Promise<string | null> {
  // O Antigravity usa o login do IDE: não há chave de API para buscar.
  if (provider === 'antigravity') return ANTIGRAVITY_LOCAL_KEY
  const { data, error } = await supabase
    .from('ai_api_keys')
    .select('api_key')
    .eq('user_id', userId)
    .eq('provider', provider)
    .single()

  if (error || !data) return null
  return data.api_key as string
}

interface SseEvent {
  event?: string
  data: string
}

async function readSse(
  response: Response,
  onEvent: (event: SseEvent) => void,
  signal: AbortSignal
): Promise<void> {
  if (!response.body)
    throw new ProviderRequestError(
      'O provedor não retornou um fluxo de resposta.',
      502,
      'stream_interrupted'
    )
  const reader = response.body.getReader(),
    decoder = new TextDecoder()
  let buffer = ''
  const abort = () => {
    void reader.cancel().catch(() => undefined)
  }
  const receive = (raw: string) => {
    let event: string | undefined
    const data: string[] = []
    for (const line of raw.split('\n')) {
      if (line.startsWith('event:')) event = line.slice(6).trim()
      else if (line.startsWith('data:')) data.push(line.slice(5).trim())
    }
    if (data.length) onEvent({ event, data: data.join('\n') })
  }
  signal.addEventListener('abort', abort, { once: true })
  try {
    for (;;) {
      signal.throwIfAborted()
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      buffer = buffer.replace(/\r\n/g, '\n')
      let at: number
      while ((at = buffer.indexOf('\n\n')) >= 0) {
        const raw = buffer.slice(0, at)
        buffer = buffer.slice(at + 2)
        receive(raw)
      }
    }
    buffer += decoder.decode()
    if (buffer.trim()) receive(buffer)
    signal.throwIfAborted()
  } finally {
    signal.removeEventListener('abort', abort)
    await reader.cancel?.().catch(() => undefined)
    reader.releaseLock?.()
  }
}

async function streamOpenAi(args: StreamChatArgs): Promise<void> {
  const messages = args.systemPrompt
    ? [{ role: 'system', content: args.systemPrompt }, ...args.messages]
    : args.messages

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    signal: args.signal,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${args.apiKey}`
    },
    body: JSON.stringify({
      model: args.model,
      stream: true,
      stream_options: { include_usage: true },
      messages: messages.map(openAiTurn)
    })
  })

  if (!response.ok) {
    throw await providerHttpError(response, 'OpenAI')
  }

  let received = false,
    completed = false
  let reason: FinishReason = 'stop'
  let inputTokens: number | null = null
  let outputTokens: number | null = null

  await readSse(
    response,
    ({ data }) => {
      if (data === '[DONE]') {
        completed = true
        return
      }
      try {
        const json = JSON.parse(data)
        received = true
        const delta = json.choices?.[0]?.delta?.content
        if (typeof delta === 'string') args.onDelta(delta)

        const finishReason = json.choices?.[0]?.finish_reason
        if (finishReason) completed = true
        if (finishReason === 'length') reason = 'length'
        else if (finishReason && finishReason !== 'stop') reason = 'other'

        if (json.usage) {
          inputTokens = json.usage.prompt_tokens ?? inputTokens
          outputTokens = json.usage.completion_tokens ?? outputTokens
        }
      } catch {
        // linha não-JSON — ignora, resposta continua no próximo chunk
      }
    },
    args.signal
  )

  if (received && !completed)
    throw new ProviderRequestError(
      'OpenAI: conexão encerrada antes da conclusão.',
      502,
      'stream_interrupted'
    )
  args.onFinish?.({ reason, inputTokens, outputTokens })
}

async function streamGemini(args: StreamChatArgs): Promise<void> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${args.model}:streamGenerateContent?alt=sse&key=${args.apiKey}`

  const body: Record<string, unknown> = {
    contents: args.messages.map(geminiTurn)
  }
  if (args.systemPrompt) {
    body.systemInstruction = { parts: [{ text: args.systemPrompt }] }
  }

  const response = await fetch(url, {
    method: 'POST',
    signal: args.signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  })

  if (!response.ok) {
    throw await providerHttpError(response, 'Gemini')
  }

  let received = false,
    completed = false
  let reason: FinishReason = 'stop'
  let inputTokens: number | null = null
  let outputTokens: number | null = null

  await readSse(
    response,
    ({ data }) => {
      try {
        const json = JSON.parse(data)
        received = true
        // Modelos com raciocínio (Gemini 3.x/4) podem devolver várias partes por chunk;
        // partes de pensamento ficam fora da resposta.
        const parts: Array<{ text?: string; thought?: boolean }> =
          json.candidates?.[0]?.content?.parts ?? []
        for (const part of parts) {
          if (!part.thought && typeof part.text === 'string') args.onDelta(part.text)
        }

        const finishReason = json.candidates?.[0]?.finishReason
        if (finishReason) completed = true
        if (finishReason === 'MAX_TOKENS') reason = 'length'
        else if (finishReason && finishReason !== 'STOP') reason = 'other'

        if (json.usageMetadata) {
          inputTokens = json.usageMetadata.promptTokenCount ?? inputTokens
          outputTokens = json.usageMetadata.candidatesTokenCount ?? outputTokens
        }
      } catch {
        // linha não-JSON — ignora
      }
    },
    args.signal
  )

  if (received && !completed)
    throw new ProviderRequestError(
      'Gemini: conexão encerrada antes da conclusão.',
      502,
      'stream_interrupted'
    )
  args.onFinish?.({ reason, inputTokens, outputTokens })
}

async function streamClaude(args: StreamChatArgs): Promise<void> {
  const webTools = claudeWebTools(args.model, {
    search: Boolean(args.claudeWebSearch),
    fetch: Boolean(args.claudeWebFetch)
  })
  const request = (tools: Record<string, unknown>[] | null): Promise<Response> =>
    fetch(ANTHROPIC_API_URL, {
      method: 'POST',
      signal: args.signal,
      headers: claudeHeaders(args.apiKey, args.model),
      body: JSON.stringify({
        ...claudeModelParams(args.model, {
          effort: args.claudeEffort ?? 'medium',
          showThinking: Boolean(args.claudeShowThinking),
          maxTokens: 16000,
          thinkingMaxTokens: 32000
        }),
        stream: true,
        ...(tools ? { tools } : {}),
        ...(args.systemPrompt ? { system: args.systemPrompt } : {}),
        messages: args.messages.map(claudeTurn)
      })
    })

  let response = await request(webTools)
  if (!response.ok && webTools && response.status === 400) {
    // Organização sem pesquisa web habilitada no Console (ou tool indisponível):
    // a resposta não pode falhar por isso — refaz sem as server tools.
    const detail = await response.text()
    if (!/web_(search|fetch)/i.test(detail)) throw new Error(`Claude ${response.status}: ${detail}`)
    response = await request(null)
  }

  if (!response.ok) {
    throw await providerHttpError(response, 'Claude')
  }

  let received = false,
    completed = false
  let reason: FinishReason = 'stop'
  let inputTokens: number | null = null
  let outputTokens: number | null = null
  const openThinkingBlocks = new Set<number>()
  // server_tool_use: o input chega em pedaços (input_json_delta) até o content_block_stop.
  const serverToolCalls = new Map<number, { id: string; name: string; json: string }>()

  await readSse(
    response,
    ({ event, data }) => {
      if (event === 'error') {
        const detail = JSON.parse(data)
        throw new ProviderRequestError(
          `Claude: ${detail.error?.message ?? 'erro durante a geração da resposta'}`,
          0,
          detail.error?.type ?? 'api_error'
        )
      }
      try {
        const json = JSON.parse(data)
        received = true
        if (event === 'message_stop' || json.type === 'message_stop') completed = true

        // text_delta é a resposta; thinking_delta é o resumo do raciocínio, entregue à
        // parte. Blocos "fallback" do roteamento server-side e signature_delta são ignorados.
        if (event === 'content_block_start' && json.content_block?.type === 'thinking') {
          openThinkingBlocks.add(json.index)
          args.onThinking?.({ type: 'start' })
        }

        if (event === 'content_block_delta') {
          if (json.delta?.type === 'text_delta' && typeof json.delta.text === 'string') {
            args.onDelta(json.delta.text)
          } else if (
            json.delta?.type === 'thinking_delta' &&
            typeof json.delta.thinking === 'string'
          ) {
            args.onThinking?.({ type: 'delta', text: json.delta.thinking })
          }
        }

        if (event === 'content_block_stop' && openThinkingBlocks.delete(json.index)) {
          args.onThinking?.({ type: 'stop' })
        }

        if (args.onServerTool)
          handleClaudeServerToolEvent(event, json, serverToolCalls, args.onServerTool)

        if (event === 'message_start') {
          // Com prompt caching, input_tokens conta só a parte fora do cache; somamos
          // leitura e escrita de cache para as estatísticas refletirem o contexto enviado.
          const usage = json.message?.usage
          if (usage) {
            inputTokens =
              (usage.input_tokens ?? 0) +
              (usage.cache_read_input_tokens ?? 0) +
              (usage.cache_creation_input_tokens ?? 0)
          }
          outputTokens = usage?.output_tokens ?? outputTokens
        }

        if (event === 'message_delta') {
          outputTokens = json.usage?.output_tokens ?? outputTokens
          const stopReason = json.delta?.stop_reason
          // pause_turn: o loop server-side (pesquisa web) atingiu o limite de iterações.
          // Tratado como continuação — o chamador reenvia o texto parcial e pede para seguir.
          if (stopReason === 'max_tokens' || stopReason === 'pause_turn') reason = 'length'
          else if (stopReason === 'refusal') {
            reason = 'other'
            args.onDelta(`

> ${claudeRefusalMessage(json.delta?.stop_details?.category)}`)
          } else if (stopReason && stopReason !== 'end_turn' && stopReason !== 'stop_sequence') {
            reason = 'other'
          }
        }
      } catch {
        // linha não-JSON — ignora
      }
    },
    args.signal
  )

  if (received && !completed)
    throw new ProviderRequestError(
      'Claude: conexão encerrada antes da conclusão.',
      502,
      'stream_interrupted'
    )
  args.onFinish?.({ reason, inputTokens, outputTokens })
}

async function streamAntigravity(args: StreamChatArgs): Promise<void> {
  // O IDE devolve a resposta inteira de uma vez (não há fluxo parcial).
  const result = await askAntigravity(
    args.model,
    buildAntigravityPrompt({ systemPrompt: args.systemPrompt, turns: args.messages }),
    args.signal
  )
  if (!result.content.trim())
    throw new Error('Antigravity: o modelo devolveu uma resposta vazia. Tente novamente.')
  args.onDelta(result.content)
  args.onFinish?.({
    reason: 'stop',
    inputTokens: result.inputTokens,
    outputTokens: result.outputTokens
  })
}

export async function streamChat(args: StreamChatArgs): Promise<void> {
  let visible = ''
  await recoverProvider(
    async (attempt) => {
      const messages: ChatTurn[] =
        attempt > 0 && visible
          ? [
              ...args.messages,
              { role: 'assistant', content: visible },
              {
                role: 'user',
                content:
                  'A conexão foi interrompida. Continue exatamente de onde a resposta parou, sem repetir o texto anterior.'
              }
            ]
          : args.messages
      const request = {
        ...args,
        messages,
        onDelta: (text: string) => {
          visible += text
          args.onDelta(text)
        }
      }
      switch (args.provider) {
        case 'openai':
          return streamOpenAi(request)
        case 'gemini':
          return streamGemini(request)
        case 'claude':
          return streamClaude(request)
        case 'antigravity':
          return streamAntigravity(request)
        default:
          throw new Error(`Provedor desconhecido: ${args.provider}`)
      }
    },
    {
      signal: args.signal,
      onRetry: (event) => {
        args.onThinking?.({ type: 'stop' })
        args.onRetry?.(event)
      }
    }
  )
}

export interface AgentCatalogEntry {
  id: string
  name: string
  description: string
}

export interface SkillCatalogEntry {
  id: string
  name: string
  description: string
}

export interface RouteResult {
  agentId: string | null
  skillIds: string[]
}

/**
 * Regras de desambiguação do roteador. O erro mais comum é escolher o agente
 * pelo SUBSTANTIVO citado (EF, SAP) em vez da AÇÃO pedida (ler, entender,
 * programar, explicar). Por isso o modelo deve primeiro descrever a intenção
 * e só então escolher o agente.
 */
const AGENT_ROUTER_SYSTEM = `Você é o roteador de um harness de agentes SAP/ABAP. Escolha o agente pela AÇÃO que o usuário quer ver executada (verbo + entregável final), nunca pelas palavras-chave citadas.

Regras de desambiguação, em ordem de prioridade:
1. Citar "EF", "especificação funcional" ou um anexo de EF NÃO significa pedir uma EF. Agentes de EF/especificação só servem quando o entregável é ESCREVER, GERAR, REVISAR ou COMPLEMENTAR um documento de EF. Se o usuário pede para ler, entender, analisar ou resumir uma EF JÁ EXISTENTE, listar/explorar/organizar/documentar em Markdown ou texto arquivos e pastas do Drive do cliente, ou desenvolver/programar/implementar a partir dela, o entregável é código, análise ou documentação de drive: escolha o agente de desenvolvimento ABAP (programador/"abaper"), nunca o de criação de EF.
2. Código ABAP colado ou anexado e pedido para explicar, entender, depurar, otimizar, revisar ou corrigir (ex.: "por que linhas são deletadas dessa tabela", "o que esse método faz") é trabalho de desenvolvedor/analista de código ABAP. Agentes de consultoria funcional ou de processo ("Consultor SAP") NÃO devem receber pedidos centrados em código.
3. O consultor SAP universal serve para dúvidas gerais de transações, tabelas, processo, módulos, erros e negócio, sem código como foco. O agente de customizing só quando o usuário quer o roteiro de COMO configurar algo (caminho SPRO/IMG, passos, transporte). Pedir o roteiro completo de configuração não é pedir uma EF.
4. Agentes especialistas de nicho (enhancements, BAdI, user exit, Fiori, CDS, etc.) só quando o pedido é exatamente aquele nicho.
5. Se dois agentes servirem, escolha o que entrega o resultado final pedido (ex.: programa pronto > documento). Use null só se realmente nenhum agente servir.

Responda APENAS com um JSON válido, sem texto fora dele, neste formato exato e nesta ordem de campos: {"intent": "uma frase: ação pedida + entregável final", "agent_id": "id exato do agente do catálogo, ou null", "skill_ids": ["ids do catálogo de skills diretamente relevantes ao pedido, no máximo 5, pode ser array vazio"]}. Nunca invente ids fora dos catálogos fornecidos.`

/**
 * Roteador do harness: usa sempre Claude Haiku (não-streaming) para, numa
 * única chamada, (1) classificar a mensagem inicial do usuário e ativar o
 * agente mais adequado do catálogo e (2) apontar quais skills habilitadas
 * são relevantes para o pedido — ambas ficam disponíveis para o agente
 * naquela sessão (ver montagem do system prompt em HomeScreen). Requer uma
 * chave Claude configurada — sem ela, o roteamento é pulado (fallback no
 * chamador).
 */
export async function routeConversation(
  claudeApiKey: string,
  userMessage: string,
  agents: AgentCatalogEntry[],
  skills: SkillCatalogEntry[]
): Promise<RouteResult> {
  if (agents.length === 0) return { agentId: null, skillIds: [] }

  const agentCatalog = agents
    .map((agent) => `- ${agent.id}: ${agent.name} — ${agent.description}`)
    .join('\n')
  const skillCatalog = skills
    .map((skill) => `- ${skill.id}: ${skill.name} — ${skill.description}`)
    .join('\n')

  const parsed = await requestRouter(
    claudeApiKey,
    AGENT_ROUTER_SYSTEM,
    `Catálogo de agentes:\n${agentCatalog}\n\nCatálogo de skills habilitadas:\n${skillCatalog || '(nenhuma)'}\n\nMensagem do usuário:\n${userMessage}`
  )
  if (!parsed) return { agentId: null, skillIds: [] }
  const agentId =
    typeof parsed.agent_id === 'string' && agents.some((agent) => agent.id === parsed.agent_id)
      ? parsed.agent_id
      : null
  return { agentId, skillIds: routedSkillIds(parsed.skill_ids, skills) }
}

/** Classifica somente skills quando o usuário já fixou o agente no composer. */
export async function routeSkills(
  claudeApiKey: string,
  userMessage: string,
  skills: SkillCatalogEntry[]
): Promise<string[]> {
  if (skills.length === 0) return []

  const skillCatalog = skills
    .map((skill) => `- ${skill.id}: ${skill.name} — ${skill.description}`)
    .join('\n')
  const parsed = await requestRouter(
    claudeApiKey,
    'Você classifica skills para uma sessão cujo agente já foi escolhido pelo usuário. Responda APENAS com JSON válido no formato exato: {"skill_ids":["ids diretamente relevantes, no máximo 5"]}. Nunca escolha, sugira ou altere o agente. Nunca invente ids.',
    `Catálogo de skills habilitadas:\n${skillCatalog}\n\nMensagem do usuário:\n${userMessage}`
  )
  return routedSkillIds(parsed?.skill_ids, skills)
}

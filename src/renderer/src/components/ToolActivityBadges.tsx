import { AlertCircle, Bot, CheckCircle2, FileText, Loader2, Monitor, XCircle } from 'lucide-react'
import { AiPresentation } from './AiPresentation'
import type { ToolActivityItem } from './ChatMessageItem'
import './AiInterface.css'
import './ToolActivityBadges.css'
import { RichText } from './RichText'
import { useState } from 'react'
function ActivityEvent({ item }: { item: ToolActivityItem }): JSX.Element {
  const [expanded, setExpanded] = useState(false)
  return (
    <details className="activity-event" onToggle={(e) => setExpanded(e.currentTarget.open)}>
      <summary>
        {item.label.split('\n')[0].slice(0, 180)}
        {item.label.length > 180 ? '…' : ''}
        {item.status === 'confirm' ? ' · aguardando autorização' : ''}
      </summary>
      {expanded && item.label.length > 180 && (
        <div>
          <RichText content={item.label} />
        </div>
      )}
    </details>
  )
}
export function ToolActivityBadges({
  items,
  interrupted = false
}: {
  items: ToolActivityItem[]
  interrupted?: boolean
}): JSX.Element {
  const sapItems = items.filter((item) => item.kind === 'sap')
  const activity = items.filter((item) => item.kind !== 'source')
  const live = activity.filter((item) => item.status === 'running' || item.status === 'confirm')
  const failures = activity.filter((item) => item.status === 'error').length
  const completed = activity.filter((item) => item.status === 'done').length
  const current =
    live.find((item) => item.status === 'confirm') ??
    live.filter((item) => !item.workProgress && !item.id.endsWith('agent-session')).at(-1) ??
    live.at(-1)
  const status = interrupted
    ? 'Interrompida'
    : activity.some((item) => item.status === 'confirm')
      ? 'Aguardando autorização'
      : activity.some((item) => item.status === 'running')
        ? 'Em andamento'
        : activity.some((item) => item.status === 'error')
          ? 'Com interrupções'
          : 'Concluída'
  return (
    <section className={`activity-compact ${live.length ? 'activity-compact-live' : ''}`}>
      <div className="activity-compact-header" role="status">
        {live.length ? (
          <Loader2 size={15} className="chat-tool-badge-spin" />
        ) : failures || interrupted ? (
          <AlertCircle size={15} />
        ) : (
          <CheckCircle2 size={15} />
        )}
        <strong>{status}</strong>
        <span>
          {completed} concluídas{live.length ? ' · ' + live.length + ' em execução' : ''}
          {failures ? ' · ' + failures + ' com falha' : ''}
        </span>
      </div>
      {current && (
        <p
          key={current.id}
          className="activity-compact-current"
          title={current.label.split(' · ').slice(0, 3).join(' · ').slice(0, 180)}
        >
          {current.label.split('\n')[0].slice(0, 150)}
        </p>
      )}
      <details className="ai-tool-details activity-compact-details">
        <summary>
          <Bot size={13} /> Atividade · {activity.length}{' '}
          {activity.length === 1 ? 'etapa' : 'etapas'} · {status}
          {activity.some((item) => item.kind === 'local') && ' · Catálogo SAP local'}
        </summary>
        <div>
          {items
            .filter((item) => item.workProgress)
            .map((item) => (
              <details className="ai-tool-details work-progress-panel" key={item.id + '-progress'}>
                <summary>
                  <FileText size={13} /> Progresso e pendências da tarefa
                </summary>
                <p>As fontes e permissões são conferidas novamente ao continuar.</p>
                {item.workProgress!.notes && <RichText content={item.workProgress!.notes} />}
                <div className="work-progress-table">
                  <table>
                    <thead>
                      <tr>
                        <th>Arquivo / objeto</th>
                        <th>Operação</th>
                        <th>Resultado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {item.workProgress!.steps.slice(-25).map((step, index) => (
                        <tr key={index}>
                          <td>
                            {step.label ?? step.target}
                            {step.sourcePath && <small>{step.sourcePath}</small>}
                          </td>
                          <td>
                            {(
                              {
                                list_tree: 'Estrutura do drive',
                                list_files: 'Listar arquivos',
                                search_files: 'Buscar no drive',
                                read_file: 'Leitura',
                                create_folder: 'Criar pasta',
                                write_file: 'Gravar no drive',
                                read_source: 'Leitura SAP',
                                edit_source: 'Salvar inativo',
                                preview_edits: 'Proposta',
                                activate_object: 'Ativação',
                                syntax_check: 'Sintaxe',
                                pending: 'Continuação'
                              } as Record<string, string>
                            )[step.tool] ?? step.tool}
                          </td>
                          <td>
                            {(
                              {
                                saved_inactive: 'Salvo inativo',
                                proposed: 'Proposto',
                                activated: 'Ativado',
                                uncertain: 'Conferir no SAP',
                                activation_not_verified: 'Ativação não confirmada',
                                read_complete: 'Leitura completa',
                                read_partial: 'Leitura parcial',
                                file_created: 'Arquivo criado',
                                file_updated: 'Arquivo atualizado',
                                folder_created: 'Pasta criada',
                                folder_ready: 'Pasta pronta',
                                pending: 'Pendente',
                                done: 'Concluído',
                                error: 'Erro',
                                syntax_valid: 'Sintaxe válida',
                                syntax_errors: 'Erros de sintaxe'
                              } as Record<string, string>
                            )[step.status] ?? step.status}
                            {step.nextOffset != null && (
                              <small>Continuar em {step.nextOffset}</small>
                            )}
                            {step.validation && (
                              <small>
                                {(
                                  {
                                    syntax_valid: 'Sintaxe válida',
                                    syntax_errors: 'Corrigir erros de sintaxe',
                                    check_failed: 'Validação indisponível',
                                    not_authorized: 'Validação sem permissão'
                                  } as Record<string, string>
                                )[step.validation] ?? step.validation}
                              </small>
                            )}
                            {step.error && <small>{step.error}</small>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            ))}

          {items
            .filter((item) => item.compaction)
            .map((item) => (
              <details className="ai-tool-details" key={`${item.id}-summary`}>
                <summary>
                  <FileText size={13} /> Resumo de contexto · {item.compaction!.coveredCount}{' '}
                  mensagens
                </summary>
                <div>
                  <p>
                    Router: {item.compaction!.model} ·{' '}
                    {item.compaction!.beforeTokens.toLocaleString('pt-BR')} →{' '}
                    {item.compaction!.afterTokens.toLocaleString('pt-BR')} tokens estimados.
                  </p>
                  <RichText
                    content={Object.entries(item.compaction!.summary)
                      .map(
                        ([key, value]) =>
                          `**${({ objective: 'Objetivo', facts: 'Fatos e fontes', decisions: 'Decisões', constraints: 'Restrições', corrections: 'Correções', identifiers: 'Identificadores', pending: 'Pendências', uncertainties: 'A confirmar' } as Record<string, string>)[key] ?? key}**\n\n${Array.isArray(value) ? value.map((entry) => `- ${entry}`).join('\n') || 'Nenhum item.' : value}`
                      )
                      .join('\n\n')}
                  />
                </div>
              </details>
            ))}
          {sapItems.length > 0 && (
            <div
              className={`chat-sap-activity ${sapItems.some((item) => item.status === 'running') ? 'chat-sap-activity-live' : ''}`}
            >
              <div className="chat-sap-activity-heading">
                <Monitor size={14} /> Contexto SAP{' '}
                <span>
                  {sapItems.some((item) => item.status === 'confirm')
                    ? 'aguardando autorização'
                    : sapItems.some((item) => item.status === 'running')
                      ? 'interagindo com SAP'
                      : sapItems.some((item) => item.status === 'error')
                        ? 'ação interrompida'
                        : 'pronto'}
                </span>
              </div>
              <div className="chat-sap-activity-steps">
                {sapItems.map((item) => (
                  <div
                    key={item.id}
                    className={`chat-sap-activity-step chat-sap-activity-step-${item.status}`}
                  >
                    {item.status === 'running' ? (
                      <Loader2 size={12} className="chat-tool-badge-spin" />
                    ) : item.status === 'confirm' ? (
                      <AlertCircle size={12} className="chat-tool-badge-pulse" />
                    ) : item.status === 'error' ? (
                      <XCircle size={12} />
                    ) : (
                      <CheckCircle2 size={12} />
                    )}
                    <span>
                      {item.label.split('\n')[0].slice(0, 180)}
                      {item.label.length > 180 ? '…' : ''}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="chat-tool-activity">
            {items
              .filter((item) => item.kind !== 'sap' && item.kind !== 'source')
              .map((item) => (
                <div key={item.id} className={`chat-tool-badge chat-tool-badge-${item.status}`}>
                  {item.status === 'running' ? (
                    <Loader2 size={11} strokeWidth={2} className="chat-tool-badge-spin" />
                  ) : item.status === 'confirm' ? (
                    <AlertCircle size={11} strokeWidth={2} className="chat-tool-badge-pulse" />
                  ) : item.status === 'error' ? (
                    <XCircle size={11} strokeWidth={2} />
                  ) : (
                    <CheckCircle2 size={11} strokeWidth={2} />
                  )}
                  <ActivityEvent item={item} />
                </div>
              ))}
          </div>
          {items
            .filter((item) => item.localSearch)
            .map((item) => (
              <details className="ai-tool-details" key={`${item.id}-results`}>
                <summary>
                  <FileText size={13} /> Consulta local · {item.localSearch!.result.results.length}{' '}
                  {item.localSearch!.result.results.length === 1
                    ? 'candidato enviado'
                    : 'candidatos enviados'}{' '}
                  ao agente
                </summary>
                <div>
                  <p>
                    <strong>Consulta:</strong> {item.localSearch!.query}
                  </p>
                  <p>
                    <strong>Modo:</strong>{' '}
                    {item.localSearch!.result.mode === 'hybrid'
                      ? 'Híbrido · embeddings + palavras-chave'
                      : item.localSearch!.result.mode === 'lexical'
                        ? 'Palavras-chave'
                        : 'Desativado'}
                  </p>
                  {item.localSearch!.result.warning && (
                    <p role="status">{item.localSearch!.result.warning}</p>
                  )}
                  <AiPresentation
                    data={{
                      version: 1,
                      blocks: [
                        {
                          type: 'records',
                          title: 'Dados da busca local',
                          columns: [
                            'Objeto',
                            'Tipo',
                            'Descrição',
                            'Interface / programa',
                            'Pacote',
                            'Origem'
                          ],
                          rows: item.localSearch!.result.results.map((r) => [
                            r.name,
                            r.type.toUpperCase(),
                            r.description,
                            r.interface || r.program || null,
                            r.package || null,
                            r.source
                          ])
                        }
                      ]
                    }}
                  />
                </div>
              </details>
            ))}
        </div>
      </details>
    </section>
  )
}

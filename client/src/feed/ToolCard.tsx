import { memo, useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { normalizeAskOptions } from '@shared/ask-options.js'
import type { PreparingToolCall, ToolCall } from '@shared/types.js'
import { answerQuestion, confirmPath } from '../actions'
import { t } from '../i18n'
import { formatToolArgsWithMetadata, splitToolName } from '../lib/formatToolArgs'
import { deriveToolCallStatus, type ToolStatus } from '../lib/toolStatus'
import { useApp } from '../store/app'
import { CopyButton } from './BlockMeta'
import { useToolViews } from './tools/loader'
import styles from './Feed.module.css'

const COLLAPSE_ABOVE_CHARS = 600

const STATUS_ICON: Record<ToolStatus, string> = { pending: '●', success: '✓', error: '✗', interrupted: '✗' }

/** The tool's own name, with the MCP server that provides it as a tag. */
function ToolName({ name }: { name: string }) {
  const servers = useApp((state) => state.mcpServers)
  const split = splitToolName(name, servers)
  return (
    <>
      <span className={styles.toolName} title={name}>
        {split.name}
      </span>
      {split.server && <span className={styles.toolServer}>{split.server}</span>}
    </>
  )
}

/** The folder holding `path`: the starting point offered for an always-rule. */
export const parentFolder = (path: string): string => path.replace(/[\\/][^\\/]*$/, '') || path.slice(0, 1)

function PathConfirmation({ callId }: { callId: string }) {
  const confirmation = useApp((state) =>
    state.confirmations.find((c) => c.callId === callId || c.callId.startsWith(`${callId}-`)),
  )
  const [folder, setFolder] = useState<string | null>(null)
  if (!confirmation) return null
  // Commands (dangerous, --no-verify) have no folder to remember
  const isPath = confirmation.reason !== 'dangerous_command' && confirmation.reason !== 'git_no_verify'
  const rulePath = (folder ?? parentFolder(confirmation.paths[0] ?? '')).trim()
  return (
    <div className={styles.confirmation}>
      <strong>{t({ en: 'Permission required', fr: 'Autorisation requise' })}</strong>
      {confirmation.paths.map((path) => (
        <code key={path}>{path}</code>
      ))}
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.primaryAction}
          onClick={() => void confirmPath(confirmation.callId, true)}
        >
          {t({ en: 'Allow', fr: 'Autoriser' })}
        </button>
        <button type="button" onClick={() => void confirmPath(confirmation.callId, false)}>
          {t({ en: 'Deny', fr: 'Refuser' })}
        </button>
      </div>
      {isPath && (
        <div className={styles.actions}>
          <input
            className={styles.answerInput}
            aria-label={t({ en: 'Folder for the rule', fr: 'Dossier de la règle' })}
            title={t({
              en: 'For this session, the rule covers this folder and all its subfolders',
              fr: 'Pour cette session, la règle couvre ce dossier et tous ses sous-dossiers',
            })}
            value={rulePath}
            onChange={(event) => setFolder(event.target.value)}
          />
          <button
            type="button"
            disabled={!rulePath}
            onClick={() => void confirmPath(confirmation.callId, true, false, rulePath)}
          >
            {t({ en: 'Always allow', fr: 'Toujours autoriser' })}
          </button>
          <button
            type="button"
            disabled={!rulePath}
            onClick={() => void confirmPath(confirmation.callId, false, false, rulePath)}
          >
            {t({ en: 'Always deny', fr: 'Toujours refuser' })}
          </button>
        </div>
      )}
    </div>
  )
}

function AskUser({ call }: { call: ToolCall }) {
  const question = useApp((state) => state.questions.find((q) => q.callId === call.id))
  const [answer, setAnswer] = useState('')
  const prompt = String(call.arguments['question'] ?? question?.question ?? '')
  const options = normalizeAskOptions(question?.options)

  if (!question) {
    return (
      <div className={styles.confirmation}>
        <strong>{prompt}</strong>
        {call.result?.output && <span>{call.result.output}</span>}
      </div>
    )
  }

  return (
    <div className={styles.confirmation} data-testid="ask-user">
      <strong>{prompt}</strong>
      {options?.length ? (
        <div className={styles.actions}>
          {options.map((option) => (
            <button key={option.value} type="button" onClick={() => void answerQuestion(question.callId, option.value)}>
              {option.label}
            </button>
          ))}
        </div>
      ) : question.type === 'confirm' ? (
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.primaryAction}
            onClick={() => void answerQuestion(question.callId, 'yes')}
          >
            {t({ en: 'Yes', fr: 'Oui' })}
          </button>
          <button type="button" onClick={() => void answerQuestion(question.callId, 'no')}>
            {t({ en: 'No', fr: 'Non' })}
          </button>
        </div>
      ) : (
        <form
          className={styles.actions}
          onSubmit={(event) => {
            event.preventDefault()
            if (answer.trim()) void answerQuestion(question.callId, answer.trim())
          }}
        >
          <input className={styles.answerInput} value={answer} onChange={(event) => setAnswer(event.target.value)} />
          <button type="submit" className={styles.primaryAction}>
            {t({ en: 'Answer', fr: 'Répondre' })}
          </button>
          <button type="button" onClick={() => void answerQuestion(question.callId, '', true)}>
            {t({ en: 'Skip', fr: 'Passer' })}
          </button>
        </form>
      )}
    </div>
  )
}

function Todos({ call }: { call: ToolCall }) {
  const todos = Array.isArray(call.arguments['todos'])
    ? (call.arguments['todos'] as Array<{ content?: string; status?: string }>)
    : []
  return (
    <ul className={styles.todos}>
      {todos.map((todo, index) => (
        <li key={index} data-status={todo.status}>
          {todo.content}
        </li>
      ))}
    </ul>
  )
}

const toolCallText = (call: ToolCall): string =>
  [`${call.name} ${JSON.stringify(call.arguments, null, 2)}`, call.result?.output ?? call.result?.error ?? '']
    .filter(Boolean)
    .join('\n\n')

export const ToolCard = memo(function ToolCard({ call }: { call: ToolCall }) {
  const status = deriveToolCallStatus(call.result)
  const hasConfirmation = useApp((state) =>
    state.confirmations.some((c) => c.callId === call.id || c.callId.startsWith(`${call.id}-`)),
  )
  const size =
    (call.result?.output?.length ?? 0) +
    (typeof call.arguments['content'] === 'string' ? call.arguments['content'].length : 0)
  const [toggled, setToggled] = useState<boolean | null>(null)
  const verbose = useApp((state) => state.display['display.showVerboseToolOutput'] !== 'false')
  const collapseLarge = useApp((state) => state.display['display.collapseLargeToolCalls'] !== 'false')
  const views = useToolViews()

  if (call.name === 'ask_user') return <AskUser call={call} />
  if (call.name === 'todo_write') return <Todos call={call} />

  const expanded =
    toggled ?? (hasConfirmation || (verbose && (!collapseLarge || status === 'pending' || size < COLLAPSE_ABOVE_CHARS)))
  const remote = views?.detectRemoteExecution(call.name, call.arguments) ?? null
  const label = formatToolArgsWithMetadata(call.name, call.arguments, call.result?.metadata)
  const Chevron = expanded ? ChevronDown : ChevronRight

  if (call.name === 'step_done') {
    return (
      <div className={styles.toolHeader} data-status={status}>
        <span className={styles.toolStatus}>{STATUS_ICON[status]}</span>
        <span className={styles.toolName}>{call.name}</span>
      </div>
    )
  }

  return (
    <div className={styles.tool} data-testid="tool-card" data-remote={remote ? true : undefined}>
      <button
        type="button"
        className={styles.toolHeader}
        data-status={status}
        aria-expanded={expanded}
        onClick={() => setToggled(!expanded)}
      >
        <Chevron size={13} className={styles.toolChevron} />
        <span className={styles.toolStatus}>{STATUS_ICON[status]}</span>
        <ToolName name={call.name} />
        <span className={styles.toolArgs}>{label}</span>
        {call.result && <span className={styles.toolDuration}>{`${(call.result.durationMs / 1000).toFixed(1)}s`}</span>}
      </button>
      <CopyButton className={styles.blockCopy} text={toolCallText(call)} />
      {expanded && (
        <>
          {views && <views.ToolDetails call={call} status={status} remote={remote} />}
          <PathConfirmation callId={call.id} />
        </>
      )}
    </div>
  )
})

export function CriteriaCard({ calls, preparing }: { calls: ToolCall[]; preparing: PreparingToolCall[] }) {
  const views = useToolViews()
  return views && <views.CriteriaGroup calls={calls} preparing={preparing} />
}

export function PreparingCard({ preparing }: { preparing: PreparingToolCall }) {
  const views = useToolViews()
  const showPreview = useApp(
    (state) =>
      state.display['display.showToolCallStreaming'] === 'true' &&
      state.display['display.showVerboseToolOutput'] !== 'false',
  )
  const command =
    preparing.name === 'run_command' && preparing.arguments ? views?.extractCommand(preparing.arguments) : null
  const remote = command ? views?.detectRemoteCommand(command) : null
  return (
    <div className={styles.tool} data-remote={remote ? true : undefined}>
      <div className={styles.toolHeader} data-status="pending">
        <span className={styles.toolStatus}>{STATUS_ICON.pending}</span>
        <ToolName name={preparing.name} />
        <span className={styles.toolArgs}>{command ?? preparing.arguments?.slice(-160)}</span>
      </div>
      {showPreview && views && <views.PreparingPreview preparing={preparing} />}
    </div>
  )
}

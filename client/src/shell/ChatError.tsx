import { useEffect, useState } from 'react'
import { continueGeneration, retryAfterFailure, retryLlmNow } from '../actions'
import { t } from '../i18n'
import { navigate } from '../router'
import { formatTime } from '../lib/format-stats'
import { useApp, type LlmRetry, type Prefill } from '../store/app'
import { compactTokens } from './statsView'
import styles from './Session.module.css'
import shellStyles from './Shell.module.css'

function RetryCountdown({ retry }: { retry: Extract<LlmRetry, { status: 'retrying' }> }) {
  const [start] = useState(() => Date.now())
  const [now, setNow] = useState(start)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [])
  const count = Math.max(0, Math.ceil((retry.retryInMs - (now - start)) / 1000))
  return (
    <span title={retry.error}>
      {t(
        {
          en: 'LLM call failed, retrying (attempt {{attempt}})',
          fr: 'Appel LLM échoué, nouvelle tentative (essai {{attempt}})',
        },
        { attempt: retry.attempt },
      )}
      {count > 0 && t({ en: ', next try in {{count}}s', fr: ', prochain essai dans {{count}} s' }, { count })}
    </span>
  )
}

/** The prompt is still being processed: engine-measured progress when the engine reports it, elapsed time otherwise. */
function PrefillBar({ prefill }: { prefill: Prefill }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [])
  const total = prefill.promptTokens ?? prefill.contextTokens
  const measured = prefill.percent !== undefined
  const details = [
    prefill.speedTps !== undefined &&
      t({ en: '{{speed}} tok/s', fr: '{{speed}} tok/s' }, { speed: Math.round(prefill.speedTps) }),
    prefill.cachedTokens !== undefined &&
      prefill.cachedTokens > 0 &&
      t(
        { en: '{{tokens}} from cache', fr: '{{tokens}} depuis le cache' },
        { tokens: compactTokens(prefill.cachedTokens) },
      ),
    prefill.slotId !== undefined && t({ en: 'slot {{slot}}', fr: 'slot {{slot}}' }, { slot: prefill.slotId }),
  ].filter(Boolean)
  return (
    <div className={styles.chatRetry} role="status" data-testid="prefill-indicator" title={details.join(' · ')}>
      <span>
        {measured
          ? t(
              {
                en: 'Reading the prompt: {{done}} / {{total}} tokens',
                fr: 'Lecture du prompt : {{done}} / {{total}} tokens',
              },
              { done: compactTokens(prefill.processedTokens ?? 0), total: compactTokens(total) },
            )
          : t(
              { en: 'Reading the prompt: {{total}} tokens', fr: 'Lecture du prompt : {{total}} tokens' },
              { total: compactTokens(total) },
            )}
        {prefill.etaSeconds !== undefined &&
          t({ en: ' · {{time}} left', fr: ' · reste {{time}}' }, { time: formatTime(prefill.etaSeconds, false) })}
        {details.length > 0 && ` · ${details.join(' · ')}`}
      </span>
      {measured && (
        <span className={styles.prefillTrack} aria-hidden="true">
          <span className={styles.prefillFill} style={{ width: `${Math.min(100, prefill.percent ?? 0)}%` }} />
        </span>
      )}
      {measured && <span className={styles.prefillPercent}>{`${Math.round(prefill.percent ?? 0)} %`}</span>}
      <span className={styles.prefillElapsed}>{formatTime((now - prefill.startedAt) / 1000, false)}</span>
    </div>
  )
}

function PrefillIndicator() {
  const prefill = useApp((state) => state.prefill)
  const running = useApp((state) => state.session?.isRunning === true)
  if (!prefill || !running) return null
  return <PrefillBar prefill={prefill} />
}

function LlmRetryBanner() {
  const retry = useApp((state) => state.llmRetry)
  const running = useApp((state) => state.session?.isRunning === true)
  const execution = useApp((state) => state.execution)
  const blocked = execution?.status === 'blocked' && Boolean(execution.currentStepId) && !running
  const failed = retry?.status === 'failed' && !running

  if (retry?.status === 'retrying' && running) {
    return (
      <div className={styles.chatRetry} role="status" data-testid="llm-retry-indicator">
        <RetryCountdown key={retry.attempt} retry={retry} />
        <button type="button" onClick={retryLlmNow}>
          {t({ en: 'Retry now', fr: 'Réessayer maintenant' })}
        </button>
      </div>
    )
  }
  if (!failed && !blocked) return null
  const step = execution?.currentStepName
  return (
    <div className={styles.chatError} role="alert" data-testid="llm-retry-failed">
      <span>
        {failed
          ? t({ en: 'The LLM call failed: {{error}}', fr: 'L’appel LLM a échoué : {{error}}' }, { error: retry.error })
          : step
            ? t(
                {
                  en: 'The "{{step}}" step stopped before finishing, retry to continue.',
                  fr: 'L’étape « {{step}} » s’est arrêtée avant la fin, réessayez pour continuer.',
                },
                { step },
              )
            : t({
                en: 'This workflow step stopped before finishing, retry to continue.',
                fr: 'Cette étape du workflow s’est arrêtée avant la fin, réessayez pour continuer.',
              })}
      </span>
      <button type="button" onClick={retryAfterFailure}>
        {failed ? t({ en: 'Retry', fr: 'Réessayer' }) : t({ en: 'Retry step', fr: 'Réessayer l’étape' })}
      </button>
    </div>
  )
}

/** A session in the background is blocked on the user: one click takes them there. */
export function ConfirmationsElsewhere({ projectId }: { projectId: string }) {
  const sessionId = useApp((state) => Object.keys(state.confirmationsElsewhere)[0])
  const count = useApp((state) => (sessionId ? (state.confirmationsElsewhere[sessionId]?.length ?? 0) : 0))
  const title = useApp((state) => state.sessions.find((s) => s.id === sessionId)?.title)
  if (!sessionId) return null
  return (
    <button
      type="button"
      className={shellStyles.elsewhereBanner}
      data-testid="confirmations-elsewhere"
      onClick={() => navigate(`/p/${projectId}/s/${sessionId}`)}
    >
      <span>
        {t(
          {
            en: '{{count}} confirmation(s) pending in session "{{title}}"',
            fr: '{{count}} confirmation(s) en attente dans la session « {{title}} »',
          },
          { count, title: title ?? sessionId.slice(0, 6) },
        )}
      </span>
      <span>{t({ en: 'View session', fr: 'Voir la session' })}</span>
    </button>
  )
}

export function ChatError() {
  const error = useApp((state) => state.chatError)
  return (
    <>
      <PrefillIndicator />
      <LlmRetryBanner />
      {error && (
        <div className={styles.chatError} role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => void continueGeneration()}>
            {t({ en: 'Continue', fr: 'Continuer' })}
          </button>
          <button type="button" onClick={() => useApp.setState({ chatError: null })}>
            {t({ en: 'Dismiss', fr: 'Fermer' })}
          </button>
        </div>
      )}
    </>
  )
}

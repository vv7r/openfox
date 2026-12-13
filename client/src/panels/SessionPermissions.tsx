import { useState } from 'react'
import { getJson } from '../api'
import { saveSetting } from '../controller'
import { useLoad } from '../hooks'
import { t } from '../i18n'
import styles from './Panels.module.css'

type Action = 'allow' | 'deny'
interface Rule {
  path: string
  action: Action
}

const isAbsolute = (path: string) => /^([a-zA-Z]:)?[\\/]/.test(path)

function parseRules(raw: string | undefined): Rule[] {
  try {
    const parsed: unknown = JSON.parse(raw || '[]')
    return Array.isArray(parsed) ? (parsed as Rule[]) : []
  } catch {
    return []
  }
}

function ActionSelect({ value, onChange }: { value: Action; onChange: (action: Action) => void }) {
  return (
    <select className={styles.input} value={value} onChange={(event) => onChange(event.target.value as Action)}>
      <option value="allow">{t({ en: 'Allow', fr: 'Autoriser' })}</option>
      <option value="deny">{t({ en: 'Deny', fr: 'Refuser' })}</option>
    </select>
  )
}

/** Folders the agent of one session may (or may never) reach outside the project. */
export function SessionPermissions({ sessionId }: { sessionId: string }) {
  const KEY = `security.pathRules.${sessionId}`
  const { data } = useLoad(() => getJson<Record<string, string>>(`/api/settings?keys=${KEY}`), KEY)
  const [local, setLocal] = useState<Rule[] | null>(null)
  const [draft, setDraft] = useState<Rule>({ path: '', action: 'allow' })
  if (!data) return null
  const rules = local ?? parseRules(data[KEY])

  const save = (next: Rule[]) => {
    setLocal(next)
    void saveSetting(KEY, JSON.stringify(next))
  }
  const update = (index: number, change: Partial<Rule>) =>
    save(rules.map((rule, at) => (at === index ? { ...rule, ...change } : rule)))
  const add = () => {
    const path = draft.path.trim()
    save([...rules.filter((rule) => rule.path !== path), { path, action: draft.action }])
    setDraft({ path: '', action: draft.action })
  }

  return (
    <div className={styles.stack} data-testid="session-permissions">
      <p className={styles.muted}>
        {t({
          en: 'Rules of this session only. A rule covers its folder and every subfolder; the most specific rule wins. Allowed folders are reached without asking, denied ones are refused without asking. Sensitive files (.env, keys…) are still asked about.',
          fr: 'Règles de cette session uniquement. Une règle couvre son dossier et tous ses sous-dossiers ; la règle la plus précise l’emporte. Les dossiers autorisés sont accessibles sans demande, les dossiers refusés sont bloqués sans demande. Les fichiers sensibles (.env, clés…) restent soumis à confirmation.',
        })}
      </p>
      {rules.length === 0 && (
        <p className={styles.muted}>{t({ en: 'No rule yet.', fr: 'Aucune règle pour le moment.' })}</p>
      )}
      <ul className={styles.list}>
        {rules.map((rule, index) => (
          <li key={`${rule.path}-${index}`}>
            <input
              className={`${styles.input} ${styles.grow}`}
              defaultValue={rule.path}
              aria-label={t({ en: 'Folder', fr: 'Dossier' })}
              onBlur={(event) => {
                const path = event.target.value.trim()
                if (path !== rule.path && isAbsolute(path)) update(index, { path })
                else event.target.value = rule.path
              }}
            />
            <ActionSelect value={rule.action} onChange={(action) => update(index, { action })} />
            <button type="button" onClick={() => save(rules.filter((_, at) => at !== index))}>
              {t({ en: 'Delete', fr: 'Supprimer' })}
            </button>
          </li>
        ))}
      </ul>
      <div className={styles.row}>
        <input
          className={`${styles.input} ${styles.grow}`}
          placeholder={t({ en: '/home/me', fr: '/home/moi' })}
          aria-label={t({ en: 'New folder', fr: 'Nouveau dossier' })}
          value={draft.path}
          onChange={(event) => setDraft({ ...draft, path: event.target.value })}
        />
        <ActionSelect value={draft.action} onChange={(action) => setDraft({ ...draft, action })} />
        <button type="button" disabled={!isAbsolute(draft.path.trim())} onClick={add}>
          {t({ en: 'Add', fr: 'Ajouter' })}
        </button>
      </div>
    </div>
  )
}

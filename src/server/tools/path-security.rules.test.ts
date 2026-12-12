import { describe, it, expect, beforeEach, vi } from 'vitest'
import { tmpdir } from 'node:os'

const store = new Map<string, string>()
vi.mock('../db/settings.js', () => ({
  SETTINGS_KEYS: { PATH_RULES: 'security.pathRules' },
  getSetting: (key: string) => store.get(key) ?? null,
  setSetting: (key: string, value: string) => void store.set(key, value),
}))

import {
  addPathRule,
  getPathRules,
  matchPathRule,
  PathAccessDeniedError,
  providePathConfirmation,
  registerPathConfirmation,
  requestPathAccess,
} from './path-security.js'

// Outside /tmp, which is always allowed; the paths need not exist
const OUTSIDE = '/opt/openfox-rules-test'
const WORKDIR = tmpdir()

describe('persistent path rules', () => {
  beforeEach(() => store.clear())

  it('a rule covers its folder and subfolders, not a sibling sharing the prefix', () => {
    const rules = [{ path: '/home/dev', action: 'allow' as const }]
    expect(matchPathRule('/home/dev', rules)).toBe('allow')
    expect(matchPathRule('/home/dev/nota-docs/x.py', rules)).toBe('allow')
    expect(matchPathRule('/home/dev2/x.py', rules)).toBeNull()
    expect(matchPathRule('/etc/passwd', [{ path: '/', action: 'deny' }])).toBe('deny')
  })

  it('the most specific rule wins', () => {
    const rules = [
      { path: '/home/dev/secret', action: 'deny' as const },
      { path: '/home/dev/', action: 'allow' as const },
    ]
    expect(matchPathRule('/home/dev/secret/a', rules)).toBe('deny')
    expect(matchPathRule('/home/dev/other/a', rules)).toBe('allow')
  })

  it('ignores malformed and relative rules', () => {
    store.set('security.pathRules', JSON.stringify([{ path: 'relative', action: 'allow' }, { path: '/x' }, 'junk']))
    expect(getPathRules()).toEqual([])
    store.set('security.pathRules', 'not json')
    expect(getPathRules()).toEqual([])
  })

  it('an allow rule grants access without asking', async () => {
    addPathRule(OUTSIDE, 'allow')
    const onEvent = vi.fn()
    await requestPathAccess([`${OUTSIDE}/a/b.py`], WORKDIR, 's1', 'c1', 'write_file', onEvent)
    expect(onEvent).not.toHaveBeenCalled()
  })

  it('a deny rule refuses without asking, even in dangerous mode', async () => {
    addPathRule(OUTSIDE, 'deny')
    const onEvent = vi.fn()
    await expect(
      requestPathAccess([`${OUTSIDE}/a.py`], WORKDIR, 's1', 'c2', 'write_file', onEvent, 'dangerous'),
    ).rejects.toBeInstanceOf(PathAccessDeniedError)
    expect(onEvent).not.toHaveBeenCalled()
  })

  it('answering with a folder saves the rule, replacing the previous one on that folder', async () => {
    const first = registerPathConfirmation('c3', [`${OUTSIDE}/a.py`], 's1', 'write_file', WORKDIR, 'outside_workdir')
    providePathConfirmation('c3', false, false, `${OUTSIDE}/`)
    await expect(first).resolves.toBe(false)
    expect(getPathRules()).toEqual([{ path: OUTSIDE, action: 'deny' }])

    const second = registerPathConfirmation('c4', [`${OUTSIDE}/a.py`], 's1', 'write_file', WORKDIR, 'outside_workdir')
    providePathConfirmation('c4', true, false, OUTSIDE)
    await expect(second).resolves.toBe(true)
    expect(getPathRules()).toEqual([{ path: OUTSIDE, action: 'allow' }])
  })

  it('never saves a rule for a command confirmation', async () => {
    const pending = registerPathConfirmation('c5', [WORKDIR], 's1', 'run_command', WORKDIR, 'dangerous_command')
    providePathConfirmation('c5', true, false, OUTSIDE)
    await pending
    expect(getPathRules()).toEqual([])
  })
})

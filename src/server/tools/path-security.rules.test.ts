import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { tmpdir } from 'node:os'

const store = new Map<string, string>()
vi.mock('../db/settings.js', () => ({
  getSetting: (key: string) => store.get(key) ?? null,
  setSetting: (key: string, value: string) => void store.set(key, value),
  deleteSetting: (key: string) => void store.delete(key),
}))

import {
  addPathRule,
  clearPathRules,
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

describe('persistent path rules, per session', () => {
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

  describe('on Windows', () => {
    const platform = process.platform
    beforeEach(() => Object.defineProperty(process, 'platform', { value: 'win32' }))
    afterEach(() => Object.defineProperty(process, 'platform', { value: platform }))

    it('ignores case and uses backslashes', () => {
      const rules = [{ path: 'C:\\Users\\Dev\\', action: 'allow' as const }]
      expect(matchPathRule('c:\\users\\dev\\nota\\x.py', rules)).toBe('allow')
      expect(matchPathRule('C:\\Users\\Dev2\\x.py', rules)).toBeNull()
    })

    it('keeps a drive root whole', () => {
      addPathRule('s1', 'C:\\', 'deny')
      expect(getPathRules('s1')).toEqual([{ path: 'C:\\', action: 'deny' }])
      expect(matchPathRule('C:\\Windows\\x.dll', getPathRules('s1'))).toBe('deny')
      expect(matchPathRule('D:\\x', getPathRules('s1'))).toBeNull()
    })

    it('replaces a rule on the same folder whatever its case', () => {
      addPathRule('s1', 'C:\\Users\\Dev', 'deny')
      addPathRule('s1', 'c:\\users\\dev\\', 'allow')
      expect(getPathRules('s1')).toEqual([{ path: 'c:\\users\\dev', action: 'allow' }])
    })
  })

  it('ignores malformed and relative rules', () => {
    store.set('security.pathRules.s1', JSON.stringify([{ path: 'relative', action: 'allow' }, { path: '/x' }, 'junk']))
    expect(getPathRules('s1')).toEqual([])
    store.set('security.pathRules.s1', 'not json')
    expect(getPathRules('s1')).toEqual([])
  })

  it('an allow rule grants access without asking', async () => {
    addPathRule('s1', OUTSIDE, 'allow')
    const onEvent = vi.fn()
    await requestPathAccess([`${OUTSIDE}/a/b.py`], WORKDIR, 's1', 'c1', 'write_file', onEvent)
    expect(onEvent).not.toHaveBeenCalled()
  })

  it('a deny rule refuses without asking, even in dangerous mode', async () => {
    addPathRule('s1', OUTSIDE, 'deny')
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
    expect(getPathRules('s1')).toEqual([{ path: OUTSIDE, action: 'deny' }])

    const second = registerPathConfirmation('c4', [`${OUTSIDE}/a.py`], 's1', 'write_file', WORKDIR, 'outside_workdir')
    providePathConfirmation('c4', true, false, OUTSIDE)
    await expect(second).resolves.toBe(true)
    expect(getPathRules('s1')).toEqual([{ path: OUTSIDE, action: 'allow' }])
  })

  it('a rule belongs to its session only, and goes with it', async () => {
    addPathRule('s1', OUTSIDE, 'deny')
    const onEvent = vi.fn()
    // s2 has no rule: it gets asked, so the call waits for an answer
    const asked = requestPathAccess([`${OUTSIDE}/a.py`], WORKDIR, 's2', 'c6', 'write_file', onEvent)
    await vi.waitFor(() => expect(onEvent).toHaveBeenCalled())
    providePathConfirmation('c6', true)
    await expect(asked).resolves.toBeUndefined()
    expect(getPathRules('s2')).toEqual([])

    clearPathRules('s1')
    expect(getPathRules('s1')).toEqual([])
  })

  it('never saves a rule for a command confirmation', async () => {
    const pending = registerPathConfirmation('c5', [WORKDIR], 's1', 'run_command', WORKDIR, 'dangerous_command')
    providePathConfirmation('c5', true, false, OUTSIDE)
    await pending
    expect(getPathRules('s1')).toEqual([])
  })
})

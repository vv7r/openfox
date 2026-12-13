import { describe, expect, it } from 'vitest'
import { parentFolder } from './parentFolder'

describe('parentFolder', () => {
  it('offers the folder holding the file, keeping a root whole', () => {
    expect(parentFolder('/home/dev/nota-docs/normalize_fr2.py')).toBe('/home/dev/nota-docs')
    expect(parentFolder('/etc')).toBe('/')
    expect(parentFolder('C:\\Users\\dev\\a.txt')).toBe('C:\\Users\\dev')
    expect(parentFolder('C:\\a.txt')).toBe('C:\\')
  })
})

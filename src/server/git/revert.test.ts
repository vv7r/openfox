import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile, mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { insideWorkdir, revertAll, revertFile } from './revert.js'
import { getGitDiffFiles, getGitUpstream } from './diff.js'

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { cwd, stdio: 'pipe' }).toString()

describe('git revert', () => {
  let repo: string
  beforeEach(async () => {
    repo = await mkdtemp(join(tmpdir(), 'openfox-revert-'))
    git(repo, 'init', '-q', '-b', 'main')
    await writeFile(join(repo, 'a.txt'), 'one\n')
    git(repo, 'add', '.')
    git(repo, 'commit', '-q', '-m', 'init')
  })
  afterEach(async () => {
    await rm(repo, { recursive: true, force: true })
  })

  it('restores a modified file and deletes a new one, staged or not', async () => {
    await writeFile(join(repo, 'a.txt'), 'changed\n')
    await writeFile(join(repo, 'new.txt'), 'x')
    await writeFile(join(repo, 'staged.txt'), 'y')
    git(repo, 'add', 'staged.txt')

    await revertFile(repo, 'a.txt')
    await revertFile(repo, 'new.txt')
    await revertFile(repo, 'staged.txt')

    expect(await readFile(join(repo, 'a.txt'), 'utf-8')).toBe('one\n')
    expect(existsSync(join(repo, 'new.txt'))).toBe(false)
    expect(existsSync(join(repo, 'staged.txt'))).toBe(false)
    expect(git(repo, 'status', '--porcelain')).toBe('')
  })

  it('refuses a path outside the working directory or inside .git', async () => {
    await expect(revertFile(repo, '../x')).rejects.toThrow(/outside/)
    expect(insideWorkdir(repo, '/etc/passwd')).toBeNull()
    expect(insideWorkdir(repo, '.git/config')).toBeNull()
    expect(insideWorkdir(repo, 'src/a.ts')).toBe(join('src', 'a.ts'))
  })

  it('reverts everything, untracked files included', async () => {
    await writeFile(join(repo, 'a.txt'), 'changed\n')
    await mkdir(join(repo, 'dir'))
    await writeFile(join(repo, 'dir', 'b.txt'), 'b')
    await revertAll(repo)
    expect(git(repo, 'status', '--porcelain')).toBe('')
  })

  it('lists the files of an untracked folder one by one', async () => {
    await mkdir(join(repo, 'dir'))
    await writeFile(join(repo, 'dir', 'b.txt'), 'b')
    await writeFile(join(repo, 'dir', 'c.txt'), 'c')
    const paths = (await getGitDiffFiles(repo)).map((file) => file.path).sort()
    expect(paths).toEqual(['dir/b.txt', 'dir/c.txt'])
  })

  it('counts commits ahead of and behind the upstream', async () => {
    expect(await getGitUpstream(repo)).toBeNull()
    const remote = await mkdtemp(join(tmpdir(), 'openfox-remote-'))
    try {
      git(remote, 'init', '-q', '--bare')
      git(repo, 'remote', 'add', 'origin', remote)
      git(repo, 'push', '-q', '-u', 'origin', 'main')
      await writeFile(join(repo, 'a.txt'), 'two\n')
      git(repo, 'commit', '-q', '-am', 'local')
      expect(await getGitUpstream(repo)).toEqual({ ahead: 1, behind: 0 })
    } finally {
      await rm(remote, { recursive: true, force: true })
    }
  })
})

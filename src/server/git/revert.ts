import { spawn } from 'node:child_process'
import { rm } from 'node:fs/promises'
import { isAbsolute, relative, resolve } from 'node:path'
import { gitSpawnEnv } from './env.js'

/** Runs git and resolves with its exit code; stderr is returned for error messages. */
function runGit(cwd: string, args: string[]): Promise<{ code: number; stderr: string }> {
  return new Promise((done) => {
    const proc = spawn('git', args, { cwd, env: gitSpawnEnv(), stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true })
    let stderr = ''
    proc.stderr.on('data', (data: Buffer) => {
      stderr += data.toString()
    })
    proc.on('close', (code) => done({ code: code ?? 1, stderr: stderr.trim() }))
    proc.on('error', (error) => done({ code: 1, stderr: error.message }))
  })
}

async function git(cwd: string, args: string[]): Promise<void> {
  const { code, stderr } = await runGit(cwd, args)
  if (code !== 0) throw new Error(stderr || `git ${args[0]} failed`)
}

/** The repository-relative path, or null when it leaves the working directory. */
export function insideWorkdir(workdir: string, path: string): string | null {
  const target = resolve(workdir, path)
  const rel = relative(resolve(workdir), target)
  if (!rel || rel.startsWith('..') || isAbsolute(rel) || rel.split(/[\\/]/).includes('.git')) return null
  return rel
}

/**
 * Throws away the changes of one file: a file HEAD knows is restored (index and
 * working tree), a new one (untracked or only staged) is unstaged and deleted.
 */
export async function revertFile(workdir: string, path: string): Promise<void> {
  const rel = insideWorkdir(workdir, path)
  if (!rel) throw new Error('Path is outside the working directory')
  const inHead = (await runGit(workdir, ['cat-file', '-e', `HEAD:${rel.split('\\').join('/')}`])).code === 0
  if (inHead) {
    await git(workdir, ['checkout', 'HEAD', '--', rel])
    return
  }
  await git(workdir, ['rm', '--cached', '--ignore-unmatch', '-q', '--', rel])
  await rm(resolve(workdir, rel), { force: true, recursive: true })
}

/** Throws away every change: tracked files back to HEAD, untracked (not ignored) files deleted. */
export async function revertAll(workdir: string): Promise<void> {
  await git(workdir, ['reset', '--hard', '-q', 'HEAD'])
  await git(workdir, ['clean', '-fdq'])
}

/** The folder holding `path`: the starting point offered for an always-rule. */
export function parentFolder(path: string): string {
  const parent = path.replace(/[\\/][^\\/]*$/, '')
  // A root stays whole: `/` on Unix, `C:\` on Windows
  return /^[a-zA-Z]:$/.test(parent) ? `${parent}\\` : parent || path.slice(0, 1)
}

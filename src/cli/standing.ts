import { existsSync } from "node:fs"
import { dirname, join, resolve } from "node:path"

const holdsGit = (folder: string): boolean => existsSync(join(folder, ".git"))

export const worktreeAbove = (from: string): string | undefined => {
  const folder = resolve(from)
  if (holdsGit(folder)) return folder
  const parent = dirname(folder)
  return parent === folder ? undefined : worktreeAbove(parent)
}

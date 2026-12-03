import type { Group } from "./model.ts"

export type GroupedFiles = {
  readonly title: string
  readonly note?: string
  readonly files: ReadonlyArray<string>
}

const matcherOf = (group: Group): RegExp => new RegExp(group.match)

export const isPattern = (match: string): boolean => {
  try {
    return new RegExp(match) instanceof RegExp
  } catch {
    return false
  }
}

const firstMatching = (matchers: ReadonlyArray<RegExp>, path: string): number => {
  const at = matchers.findIndex((matcher) => matcher.test(path))
  return at === -1 ? matchers.length : at
}

const named = (group: Group, files: ReadonlyArray<string>): GroupedFiles => ({
  title: group.title,
  ...(group.note === undefined ? {} : { note: group.note }),
  files,
})

export const grouped = (
  paths: ReadonlyArray<string>,
  groups: ReadonlyArray<Group>,
): { readonly files: ReadonlyArray<string>; readonly groups: ReadonlyArray<GroupedFiles> } => {
  const matchers = groups.map(matcherOf)
  const placed = paths.map((path) => ({ path, at: firstMatching(matchers, path) }))
  const filesOf = (at: number) => placed.filter((one) => one.at === at).map((one) => one.path)
  const held = groups.map((group, at) => named(group, filesOf(at))).filter((one) => one.files.length > 0)
  return { files: [...held.flatMap((one) => one.files), ...filesOf(groups.length)], groups: held }
}

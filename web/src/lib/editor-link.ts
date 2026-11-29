import { getReviewPrefs } from './review-prefs-store.ts'
import type { Editor } from './review-prefs-store.ts'
import type { RenderedReviewFile, RenderedRow } from './view-types.ts'

const EDITOR_NAMES: Record<Editor, string> = {
  vscode: 'VS Code',
  cursor: 'Cursor',
  windsurf: 'Windsurf',
  zed: 'Zed',
  idea: 'JetBrains',
}

const encodePath = (file: string) =>
  file
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/')

const LINKS: Record<Editor, (file: string, line: number) => string> = {
  vscode: (file, line) => `vscode://file${encodePath(file)}:${String(line)}:1`,
  cursor: (file, line) => `cursor://file${encodePath(file)}:${String(line)}:1`,
  windsurf: (file, line) => `windsurf://file${encodePath(file)}:${String(line)}:1`,
  zed: (file, line) => `zed://file${encodePath(file)}:${String(line)}`,
  idea: (file, line) => `idea://open?file=${encodeURIComponent(file)}&line=${String(line)}`,
}

const FOLDER_LINKS: Partial<Record<Editor, (folder: string) => string>> = {
  vscode: (folder) => `vscode://file${encodePath(folder)}`,
  cursor: (folder) => `cursor://file${encodePath(folder)}`,
  windsurf: (folder) => `windsurf://file${encodePath(folder)}`,
}

/** Long enough for the editor to have the folder's window up before the file asks for one. */
const FOLDER_FIRST_MS = 400

const getNearestNewLine = (rows: readonly RenderedRow[], index: number) => {
  const here = rows[index]

  if (here === undefined || here.op === 'gap') {
    return null
  }

  if (here.new !== null) {
    return here.new
  }

  const ahead = rows.slice(index + 1).find((row) => row.new !== null)

  return ahead?.new ?? rows.slice(0, index).findLast((row) => row.new !== null)?.new ?? null
}

const getNearestNewLines = (rows: readonly RenderedRow[]) => {
  const ahead: (number | null)[] = Array.from({ length: rows.length }, () => null)
  let next: number | null = null

  for (let at = rows.length - 1; at >= 0; at -= 1) {
    next = rows[at]?.new ?? next
    ahead[at] = next
  }

  let previous: number | null = null

  return rows.map((row, at) => {
    previous = row.new ?? previous

    return row.op === 'gap' ? null : (ahead[at] ?? previous)
  })
}

interface EditorTarget {
  worktree: string | null
  path: string
  isDeleted: boolean
  editor: Editor
}

const getEditorLink = (target: EditorTarget, line: number | null) =>
  target.worktree === null || target.isDeleted || line === null
    ? null
    : LINKS[target.editor](`${target.worktree}/${target.path}`, line)

const getFolderLink = (worktree: string | null, editor: Editor) =>
  worktree === null ? null : (FOLDER_LINKS[editor]?.(worktree) ?? null)

const openLink = (href: string) => {
  const anchor = document.createElement('a')

  anchor.href = href
  anchor.rel = 'noopener'
  anchor.dataset['editorLink'] = ''
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
}

/**
 * Opens the worktree as the editor's project, then the line in it. A file link alone lands in
 * whichever window was last used, with no project around it to resolve its imports and types.
 */
const openInEditor = (href: string, folder: string | null) => {
  if (folder === null) {
    openLink(href)

    return
  }

  openLink(folder)

  globalThis.setTimeout(() => {
    openLink(href)
  }, FOLDER_FIRST_MS)
}

/** The folder link set on the diff that holds the element, if any. */
const getFolderNear = (element: Element) =>
  element.closest<HTMLElement>('[data-editor-folder]')?.dataset['editorFolder'] ?? null

const getEditorLinks = ({
  worktree,
  file,
  editor,
}: {
  worktree: string | null
  file: Pick<RenderedReviewFile, 'path' | 'status' | 'rows'> | undefined
  editor: Editor
}) => {
  if (file === undefined) {
    return []
  }

  const target = { worktree, path: file.path, isDeleted: file.status === 'deleted', editor }

  return getNearestNewLines(file.rows).map((line) => getEditorLink(target, line))
}

const openEditorAt = ({
  worktree,
  file,
  row,
}: {
  worktree: string | null
  file: Pick<RenderedReviewFile, 'path' | 'status' | 'rows'> | undefined
  row: number
}) => {
  const { editor } = getReviewPrefs()
  const href = getEditorLinks({ worktree, file, editor })[row] ?? null

  if (href !== null) {
    openInEditor(href, getFolderLink(worktree, editor))
  }
}

export {
  EDITOR_NAMES,
  getEditorLink,
  getEditorLinks,
  getFolderLink,
  getFolderNear,
  getNearestNewLine,
  openEditorAt,
  openInEditor,
}

export type { EditorTarget }

import { readFile } from "node:fs/promises"
import {
  memorySkillFiles,
  SkillsExtension,
  type SkillFileEntry,
  type SkillFiles,
} from "@modelcontextprotocol/server/ext/skills"
import { nodeSkillFiles } from "@modelcontextprotocol/server/ext/skills/node"

const PACKAGE = "adiff"

const MAIN = "review"

const SKILL_FILE = "SKILL.md"

const NAME_LINE = /^name:.*$/m

export const servedAs = (folder: string): string => {
  if (folder === PACKAGE) return MAIN
  return folder.startsWith(`${PACKAGE}-`) ? folder.slice(PACKAGE.length + 1) : folder
}

const renamed = (bytes: Uint8Array, name: string): Uint8Array =>
  new TextEncoder().encode(new TextDecoder().decode(bytes).replace(NAME_LINE, `name: ${name}`))

const underServedNames = (packaged: SkillFiles): SkillFiles => {
  const folders = new Map<string, string>()
  const onDisk = (path: string): string => {
    const [first = "", ...rest] = path.split("/")
    return [folders.get(first) ?? first, ...rest].join("/")
  }
  const listRoot = async (): Promise<Array<SkillFileEntry>> => {
    const found = await packaged.list("")
    folders.clear()
    for (const entry of found) folders.set(servedAs(entry.name), entry.name)
    return found.map((entry) => ({ kind: entry.kind, name: servedAs(entry.name) }))
  }
  return {
    list: (dir) => (dir === "" ? listRoot() : packaged.list(onDisk(dir))),
    read: async (path) => {
      const bytes = await packaged.read(onDisk(path))
      const [name = "", file] = path.split("/")
      return file === SKILL_FILE && path.split("/").length === 2 ? renamed(bytes, name) : bytes
    },
  }
}

const said = (warning: { readonly path: string; readonly message: string }): void => {
  process.stderr.write(`adiff mcp: skill ${warning.path}: ${warning.message}\n`)
}

const compiled = (): boolean => process.versions["bun"] !== undefined

const embedded = async (): Promise<SkillFiles> => {
  const main = await import("../../skills/adiff/SKILL.md", { with: { type: "file" } })
  return memorySkillFiles({ [`${PACKAGE}/${SKILL_FILE}`]: await readFile(main.default, "utf8") })
}

const packagedAt = async (root: string): Promise<SkillFiles> =>
  compiled() ? embedded() : nodeSkillFiles(root)

export const skillsUnder = async (root: string): Promise<SkillsExtension | undefined> => {
  try {
    return await SkillsExtension.load(underServedNames(await packagedAt(root)), { onWarning: said })
  } catch (cause) {
    said({ path: root, message: String(cause) })
    return undefined
  }
}

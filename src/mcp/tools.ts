import { catalog, repeats, type CommandSpec, type OptionSpec } from "../cli/index.ts"

type Shape = {
  readonly type: string
  readonly description: string
  readonly items?: { readonly type: string }
}

export type Tool = {
  readonly name: string
  readonly description: string
  readonly inputSchema: {
    readonly type: "object"
    readonly properties: Record<string, Shape>
    readonly required: Array<string>
  }
  readonly annotations: { readonly title: string; readonly readOnlyHint: boolean }
}

export type Call = {
  readonly args: ReadonlyArray<string>
  readonly piped: string
  readonly strange: string | undefined
  readonly known: ReadonlyArray<string>
}

const HOLDS_THE_TURN: ReadonlySet<string> = new Set(["wait"])

const WHOLE_NUMBERS: ReadonlySet<string> = new Set(["line", "number"])

const DOCUMENT = "path|-"

const READ_FROM_PIPE = "-"

const ADDRESS = "worktree"

const offered = (command: CommandSpec): ReadonlyArray<OptionSpec> =>
  command.options.filter((option) => option.name !== "reviewer" && !HOLDS_THE_TURN.has(option.name))

const shapeOf = (option: OptionSpec): Shape => {
  if (option.value === "flag") return { type: "boolean", description: option.about }
  if (repeats(option.name)) return { type: "array", items: { type: "string" }, description: option.about }
  if (option.value === DOCUMENT) {
    return { type: "object", description: `The document itself, as an object. ${option.about}` }
  }
  return { type: WHOLE_NUMBERS.has(option.value) ? "integer" : "string", description: option.about }
}

export const toolName = (command: CommandSpec): string => command.name.replaceAll(" ", "_")

const toolOf = (command: CommandSpec): Tool => ({
  name: toolName(command),
  description: command.about,
  inputSchema: {
    type: "object",
    properties: Object.fromEntries(offered(command).map((option) => [option.name, shapeOf(option)])),
    required: offered(command)
      .filter((option) => option.required)
      .map((option) => option.name),
  },
  annotations: { title: command.name, readOnlyHint: command.safety === "read" },
})

const agents = (): ReadonlyArray<CommandSpec> => catalog.filter((command) => command.agent)

export const tools = (): ReadonlyArray<Tool> => agents().map(toolOf)

export const commandFor = (tool: string): CommandSpec | undefined =>
  agents().find((command) => toolName(command) === tool)

const given = (value: unknown): boolean => value !== undefined && value !== null && value !== false

const flagsOf = (option: OptionSpec, value: unknown): ReadonlyArray<string> => {
  if (option.value === "flag") return [`--${option.name}`]
  if (option.value === DOCUMENT) return [`--${option.name}=${READ_FROM_PIPE}`]
  const values: ReadonlyArray<unknown> = Array.isArray(value) ? value : [value]
  return values.map((one) => `--${option.name}=${String(one)}`)
}

const documentIn = (command: CommandSpec, input: Readonly<Record<string, unknown>>): string => {
  const named = offered(command).find((option) => option.value === DOCUMENT)
  const document = named === undefined ? undefined : input[named.name]
  if (document === undefined) return ""
  return typeof document === "string" ? document : JSON.stringify(document)
}

const addressed = (input: Readonly<Record<string, unknown>>): boolean =>
  given(input[ADDRESS]) || (given(input["repo"]) && given(input["branch"]))

export const callOf = (
  command: CommandSpec,
  input: Readonly<Record<string, unknown>>,
  home: string,
): Call => {
  const options = offered(command)
  const known = options.map((option) => option.name)
  const flags = options.flatMap((option) =>
    given(input[option.name]) ? flagsOf(option, input[option.name]) : [],
  )
  const address = command.addresses !== "review" || addressed(input) ? [] : [`--${ADDRESS}=${home}`]
  return {
    args: [...command.name.split(" "), ...address, ...flags],
    piped: documentIn(command, input),
    strange: Object.keys(input).find((name) => !known.includes(name)),
    known,
  }
}

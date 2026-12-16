import manifest from "../../package.json" with { type: "json" }
import {
  addressing,
  catalog,
  findCommand,
  groups,
  verbsUnder,
  type CommandSpec,
  type OptionSpec,
} from "./catalog.ts"

const NAME_ROOM = 18
const OPTION_ROOM = 24

export const version = (): string => manifest.version

const opening = (about: string): string => about.split(". ")[0] ?? about

const REVIEWERS = "[reviewer]"

const line = (command: CommandSpec): string =>
  `  ${command.name.padEnd(NAME_ROOM)}${opening(command.about)}${command.audience === "reviewer" ? ` ${REVIEWERS}` : ""}`

export const banner = (): string =>
  [
    `adiff ${version()}`,
    "",
    "Review the work an agent did in a git worktree, and hand your comments back.",
    "",
    "A reviewer opens the terminal:",
    "",
    "  adiff review open --repo .        read the diff, select lines, write comments",
    "",
    "An agent working in that worktree answers them:",
    "",
    "  adiff comment take                          collect every comment owed an answer",
    "  adiff comment take --wait 6900              block until a new comment arrives",
    "  adiff comment answer <id> --body '…'",
    "  adiff layers set --file -                   publish a reading order, when asked",
    "",
    "Every comment carries an id, and an answer goes back to the reviewer under it.",
    "Run inside the worktree, a command acts on that worktree's review.",
    "",
    "adiff --help lists every command. adiff describe answers the same as JSON,",
    "and describe --command 'comment take' answers for one.",
  ].join("\n")

const under = (group: string): ReadonlyArray<string> => [
  group,
  ...catalog.filter((command) => command.group === group).map(line),
  "",
]

export const help = (): string =>
  [
    `adiff ${version()}, for reviewing an agent's work in a worktree`,
    "",
    "Usage",
    "  adiff <command> [options]",
    "",
    ...groups.flatMap(under),
    `${REVIEWERS} marks a command that speaks for the person reviewing. An agent leaves those to them.`,
    "",
    "Run `adiff <command> --help` for what it needs, or `adiff describe` for the same as JSON.",
  ].join("\n")

const placeholder = (spec: OptionSpec): string =>
  spec.value === "flag" ? `--${spec.name}` : `--${spec.name} <${spec.value}>`

const wanted = (spec: OptionSpec): string =>
  spec.required ? placeholder(spec) : `[${placeholder(spec)}]`

const REVIEW = "[--worktree <path> | --repo <path> --branch <name>]"

const addressed = (name: string): boolean =>
  addressing.some((spec) => spec.name === name)

export const usageOf = (command: CommandSpec): string => {
  const own = command.options.filter((spec) => !addressed(spec.name)).map(wanted)
  const parts = command.addresses === "review" ? [REVIEW, ...own] : own
  return [`adiff ${command.name}`, ...parts].join(" ")
}

const option = (spec: OptionSpec): string =>
  `  ${placeholder(spec).padEnd(OPTION_ROOM)}${spec.about}${spec.required ? " (required)" : ""}`

const FOR: Readonly<Record<CommandSpec["audience"], string>> = {
  reviewer: "For the reviewer. It speaks for the person reviewing, so an agent leaves it to them.",
  agent: "For the agent working in the worktree under review.",
  anyone: "For the reviewer and the agent alike.",
}

const answers = (command: CommandSpec): ReadonlyArray<string> => {
  if (command.name === "t3 review") return ["Prints the review link in plain text."]
  return command.dataKey === ""
    ? ["Answers by handing the terminal to the reviewer, not in JSON."]
    : [`Answers {"ok":true,"${command.dataKey}":…}`]
}

export const helpFor = (name: string): string | undefined => {
  const command = findCommand(name)
  if (command === undefined) return undefined
  return [
    `adiff ${command.name}`,
    "",
    command.about,
    "",
    FOR[command.audience],
    "",
    "Usage",
    `  ${usageOf(command)}`,
    ...(command.addresses === "review"
      ? [
          "",
          "Name the review with --worktree, or with --repo and --branch. With neither, the review is the worktree this command is run in.",
        ]
      : []),
    "",
    "Options",
    ...command.options.map(option),
    "",
    "Example",
    `  ${command.example}`,
    "",
    ...answers(command),
  ].join("\n")
}

const verb = (name: string): string => {
  const command = findCommand(name)
  const short = name.split(" ").slice(1).join(" ")
  return `  ${short.padEnd(NAME_ROOM)}${opening(command?.about ?? "")}`
}

export const helpUnder = (noun: string): string | undefined => {
  const verbs = verbsUnder(noun)
  if (verbs.length === 0) return undefined
  return [
    `adiff ${noun}`,
    "",
    "Usage",
    `  adiff ${noun} <verb> [options]`,
    "",
    "Verbs",
    ...verbs.map(verb),
    "",
    `Run \`adiff ${noun} <verb> --help\` for what it needs.`,
  ].join("\n")
}

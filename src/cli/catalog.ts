export type OptionSpec = {
  readonly name: string
  readonly required: boolean
  readonly value: string
  readonly about: string
}

export type Addresses = "review" | "repo" | "none"

export const WAIT_MOST = 86_400

export type CommandSpec = {
  readonly name: string
  readonly about: string
  readonly group: string
  readonly addresses: Addresses
  readonly safety: "read" | "write"
  readonly options: ReadonlyArray<OptionSpec>
  readonly dataKey: string
  readonly example: string
}

const worktreeOf: OptionSpec = {
  name: "worktree",
  required: false,
  value: "path",
  about: "The worktree under review. Give this, or --repo with --branch",
}

const repoOf: OptionSpec = {
  name: "repo",
  required: false,
  value: "path",
  about: "Repository the worktree belongs to. Give this with --branch, or give --worktree",
}

const branchOf: OptionSpec = {
  name: "branch",
  required: false,
  value: "name",
  about: "Branch to act on, as `branch list` reports it. Give this with --repo, or give --worktree",
}

export const fieldsOption: OptionSpec = {
  name: "fields",
  required: false,
  value: "names",
  about: "Keep only these fields of the answer, comma separated. An unknown name is refused",
}

export const addressing: ReadonlyArray<OptionSpec> = [worktreeOf, repoOf, branchOf]

const baseOf: OptionSpec = {
  name: "base",
  required: false,
  value: "ref",
  about:
    "Ref to diff against, instead of the one this branch is stacked on. `auto` asks for the stacked parent explicitly",
}

export const based: ReadonlyArray<OptionSpec> = [...addressing, baseOf]

const repo: OptionSpec = {
  name: "repo",
  required: true,
  value: "path",
  about: "Repository whose worktrees are reviewed",
}

const opening: OptionSpec = {
  name: "branch",
  required: false,
  value: "name",
  about: "Branch to open on, as `branch list` reports it. Without it the review opens on the list",
}

const file: OptionSpec = {
  name: "file",
  required: true,
  value: "path",
  about: "File path as it appears in the diff",
}

const picking: ReadonlyArray<OptionSpec> = [
  file,
  { name: "start", required: false, value: "line", about: "First line of the range, with --end" },
  { name: "end", required: false, value: "line", about: "Last line of the range, with --start" },
  {
    name: "from",
    required: false,
    value: "new|old:line",
    about:
      "The first row picked in the diff, as `new:12` or `old:40`. adiff chooses the side the terminal would: the new one when any picked row has a new line",
  },
  { name: "to", required: false, value: "new|old:line", about: "The last row picked, in the form of --from" },
  { name: "body", required: true, value: "text", about: "What to tell the agent, or - to read it from stdin" },
  {
    name: "side",
    required: false,
    value: "new|old",
    about: "Which version --start and --end count on. Defaults to new",
  },
]

const READ_A_BRANCH = "Read a branch"
const WRITE_COMMENTS = "Write comments"
const ANSWER_COMMENTS = "Answer comments, in the worktree"
const FOLLOW_UP = "Follow up"
const DRAFTS = "Draft a review of somebody else's pull request"
const SET_UP = "Set up"

const withFields = (command: CommandSpec): CommandSpec =>
  command.dataKey.length === 0
    ? command
    : { ...command, options: [...command.options, fieldsOption] }

const commands: ReadonlyArray<CommandSpec> = [
  {
    name: "branch list",
    about: "Branches with changes against their merge base, and how large each is",
    group: READ_A_BRANCH,
    addresses: "repo",
    safety: "read",
    options: [repo, baseOf],
    dataKey: "branches",
    example: "adiff branch list --repo . --fields branch,files",
  },
  {
    name: "review open",
    about:
      "Open the review terminal. With --branch it opens on that branch rather than the worktree list. The only command that does not answer in JSON",
    group: READ_A_BRANCH,
    addresses: "repo",
    safety: "read",
    options: [repo, opening, baseOf],
    dataKey: "",
    example: "adiff review open --repo . --branch add-invitations",
  },
  {
    name: "review pane",
    about:
      "Open the review beside the conversation, in whichever multiplexer is running. With --branch it opens on that branch. Answers with the command when none is",
    group: READ_A_BRANCH,
    addresses: "repo",
    safety: "read",
    options: [repo, opening, baseOf],
    dataKey: "pane",
    example: "adiff review pane --repo .",
  },
  {
    name: "pull show",
    about:
      "The pull request opened from a branch: its address, its state, and whether somebody else opened it",
    group: READ_A_BRANCH,
    addresses: "review",
    safety: "read",
    options: [...addressing],
    dataKey: "pull",
    example: "adiff pull show --repo . --branch add-invitations --fields url,theirs",
  },
  {
    name: "base list",
    about: "The refs worth comparing a branch against: its last few commits, then every other ref",
    group: READ_A_BRANCH,
    addresses: "review",
    safety: "read",
    options: [...addressing],
    dataKey: "bases",
    example: "adiff base list --repo . --branch add-invitations",
  },
  {
    name: "branch search",
    about: "Search a branch's files, changed files first and declarations before uses",
    group: READ_A_BRANCH,
    addresses: "review",
    safety: "read",
    options: [...based, { name: "term", required: true, value: "text", about: "What to look for" }],
    dataKey: "matches",
    example: "adiff branch search --repo . --branch add-invitations --term sendInvite",
  },
  {
    name: "patch show",
    about:
      "A branch's diff as rows with line numbers on both sides, read from the same parse the terminal draws, with the scope each line of a file sits in. Binary and generated files are listed and flagged",
    group: READ_A_BRANCH,
    addresses: "review",
    safety: "read",
    options: [
      ...based,
      { name: "file", required: false, value: "path", about: "Answer for this one file only" },
      {
        name: "context",
        required: false,
        value: "lines|all",
        about: "Unchanged lines around each change. Defaults to 3; `all` answers whole files",
      },
    ],
    dataKey: "patch",
    example: "adiff patch show --repo . --branch add-invitations --file src/api.ts --context all",
  },
  {
    name: "patch since",
    about:
      "One file's diff from the version the reviewer marked reviewed to the file now, in the shape of one file of `patch show`. The old side counts the marked version's lines",
    group: READ_A_BRANCH,
    addresses: "review",
    safety: "read",
    options: [
      ...based,
      file,
      {
        name: "context",
        required: false,
        value: "lines|all",
        about: "Unchanged lines around each change. Defaults to 3; `all` answers the whole file",
      },
    ],
    dataKey: "file",
    example: "adiff patch since --worktree . --file src/api.ts",
  },
  {
    name: "file review",
    about: "Toggle a file as reviewed. Lapses on its own when the file changes",
    group: READ_A_BRANCH,
    addresses: "review",
    safety: "write",
    options: [
      ...based,
      file,
      {
        name: "layer",
        required: false,
        value: "number",
        about:
          "Mark the file read in this layer only, counting from 1, when more than one layer claims it",
      },
      {
        name: "blob",
        required: false,
        value: "sha",
        about:
          "Mark this version of the file: the `blob` patch show printed for it",
      },
    ],
    dataKey: "reviewed",
    example: "adiff file review --worktree . --file src/api.ts",
  },
  {
    name: "base set",
    about: "Remember the ref this branch is diffed against, so it is not retyped on every command",
    group: READ_A_BRANCH,
    addresses: "review",
    safety: "write",
    options: [
      ...addressing,
      {
        name: "base",
        required: true,
        value: "ref",
        about: "Ref to diff this branch against",
      },
    ],
    dataKey: "base",
    example: "adiff base set --repo . --branch add-invite-emails --base add-invitations",
  },
  {
    name: "base clear",
    about: "Forget a remembered base, so the branch goes back to using the one it is stacked on",
    group: READ_A_BRANCH,
    addresses: "review",
    safety: "write",
    options: [...addressing],
    dataKey: "base",
    example: "adiff base clear --repo . --branch add-invite-emails",
  },
  {
    name: "review progress",
    about:
      "Which files of a review are marked reviewed, which changed since they were marked and by how much, and how many files there are",
    group: READ_A_BRANCH,
    addresses: "review",
    safety: "read",
    options: [...based],
    dataKey: "reviewed",
    example: "adiff review progress --repo . --branch add-invitations",
  },
  {
    name: "comment send",
    about:
      "Send one comment against a line range, straight to the agent. Name the range with --start and --end, or with the rows a reader picked, --from and --to",
    group: WRITE_COMMENTS,
    addresses: "review",
    safety: "write",
    options: [...addressing, ...picking],
    dataKey: "batch",
    example:
      'adiff comment send --repo . --branch add-invitations --file src/api.ts --start 4 --end 5 --body "why"',
  },
  {
    name: "comment reply",
    about: "Write back to a comment already sent, continuing its thread",
    group: WRITE_COMMENTS,
    addresses: "review",
    safety: "write",
    options: [
      ...addressing,
      {
        name: "to",
        required: true,
        value: "id",
        about: "The comment being continued, as `comment list` reports it",
      },
      { name: "body", required: true, value: "text", about: "What to tell the agent, or - to read it from stdin" },
    ],
    dataKey: "batch",
    example: 'adiff comment reply --repo . --branch add-invitations --to c1 --body "the other one"',
  },
  {
    name: "comment take",
    about: "Collect the comments this review is still owed an answer on. Repeats until answered",
    group: ANSWER_COMMENTS,
    addresses: "review",
    safety: "read",
    options: [
      ...addressing,
      {
        name: "wait",
        required: false,
        value: "seconds",
        about: `Block until a comment this review has not handed over before arrives, or the timeout elapses. One wait listens per worktree: a newer wait ends this one, which then answers with replaced. A whole number of seconds from 1 to ${WAIT_MOST}; anything else is refused`,
      },
    ],
    dataKey: "comments",
    example: "adiff comment take --worktree . --wait 6900",
  },
  {
    name: "comment answer",
    about: "Say what was done about a comment, or ask the reviewer something back",
    group: ANSWER_COMMENTS,
    addresses: "review",
    safety: "write",
    options: [
      ...addressing,
      {
        name: "id",
        required: true,
        value: "id",
        about: "The comment being answered, as `comment take` reported it",
      },
      { name: "body", required: true, value: "text", about: "What was done, or what is being asked, or - to read it from stdin" },
      {
        name: "question",
        required: false,
        value: "flag",
        about: "The answer is a question, and the work waits for a reply",
      },
      {
        name: "choice",
        required: false,
        value: "text",
        about:
          "One answer the reviewer can pick. Give it 2 to 4 times, in order; it makes the answer a question",
      },
    ],
    dataKey: "answered",
    example: 'adiff comment answer --worktree . --id c1 --body "dropped it, and the import with it"',
  },
  {
    name: "comment doing",
    about:
      "Say in one line what you are doing on a comment you took. Replaces the last line; an answer clears it",
    group: ANSWER_COMMENTS,
    addresses: "review",
    safety: "write",
    options: [
      ...addressing,
      {
        name: "id",
        required: true,
        value: "id",
        about: "The comment being worked on, as `comment take` reported it",
      },
      { name: "body", required: true, value: "text", about: "One short line, such as Editing driver.ts" },
    ],
    dataKey: "doing",
    example: 'adiff comment doing --worktree . --id c1 --body "Editing driver.ts"',
  },
  {
    name: "layers set",
    about: "Write the reading order for this review's diff: ordered layers over spans of files",
    group: ANSWER_COMMENTS,
    addresses: "review",
    safety: "write",
    options: [
      ...based,
      {
        name: "json",
        required: true,
        value: "file|-",
        about:
          "The document, as a file path or - to read stdin: {\"summary\":\"…\",\"layers\":[{\"title\":\"…\",\"note\":\"…\",\"spans\":[{\"path\":\"…\",\"start\":1,\"end\":9}]}]}. A layer may carry blocks instead of spans, interleaving {\"kind\":\"prose\",\"markdown\":\"…\"} with {\"kind\":\"code\",\"path\":\"…\",\"start\":1,\"end\":9}",
      },
    ],
    dataKey: "layers",
    example: "adiff layers set --worktree . --json -",
  },
  {
    name: "layers show",
    about: "The layers of a review, with the hunks no layer claims",
    group: ANSWER_COMMENTS,
    addresses: "review",
    safety: "read",
    options: [...based],
    dataKey: "layers",
    example: "adiff layers show --worktree . --fields layers,uncovered",
  },
  {
    name: "layers ask",
    about: "Ask the agent for a reading order, or a new one, as `L` does in the terminal",
    group: WRITE_COMMENTS,
    addresses: "review",
    safety: "write",
    options: [...based],
    dataKey: "asked",
    example: "adiff layers ask --repo . --branch add-invitations",
  },
  {
    name: "draft list",
    about: "The comments held for this pull request, in the order they were written",
    group: DRAFTS,
    addresses: "review",
    safety: "read",
    options: [...addressing],
    dataKey: "drafts",
    example: "adiff draft list --repo . --branch their-change",
  },
  {
    name: "draft add",
    about:
      "Hold one comment against a line range, to be sent with the rest. Name the range with --start and --end, or with the rows a reader picked, --from and --to",
    group: DRAFTS,
    addresses: "review",
    safety: "write",
    options: [...addressing, ...picking],
    dataKey: "draft",
    example:
      'adiff draft add --repo . --branch their-change --file src/api.ts --start 4 --end 5 --body "why"',
  },
  {
    name: "draft edit",
    about: "Rewrite a held comment before it is sent",
    group: DRAFTS,
    addresses: "review",
    safety: "write",
    options: [
      ...addressing,
      { name: "id", required: true, value: "id", about: "The draft, as `draft list` reports it" },
      { name: "body", required: true, value: "text", about: "What it should say instead, or - to read it from stdin" },
    ],
    dataKey: "draft",
    example: 'adiff draft edit --repo . --branch their-change --id d1 --body "softer"',
  },
  {
    name: "draft drop",
    about: "Throw away a held comment rather than sending it",
    group: DRAFTS,
    addresses: "review",
    safety: "write",
    options: [
      ...addressing,
      { name: "id", required: true, value: "id", about: "The draft, as `draft list` reports it" },
    ],
    dataKey: "dropped",
    example: "adiff draft drop --repo . --branch their-change --id d1",
  },
  {
    name: "draft send",
    about: "Send every held comment to the pull request, as one review",
    group: DRAFTS,
    addresses: "review",
    safety: "write",
    options: [...addressing],
    dataKey: "dispatched",
    example: "adiff draft send --repo . --branch their-change",
  },
  {
    name: "comment list",
    about: "Every comment on a review, with its answers and whether it is settled",
    group: FOLLOW_UP,
    addresses: "review",
    safety: "read",
    options: [...based],
    dataKey: "comments",
    example: "adiff comment list --worktree . --fields id,body,settled",
  },
  {
    name: "remark list",
    about: "Every remark on the branch's pull request, with who left it and whether it is triaged",
    group: FOLLOW_UP,
    addresses: "review",
    safety: "read",
    options: [...addressing],
    dataKey: "remarks",
    example: "adiff remark list --repo . --branch add-invitations",
  },
  {
    name: "remark accept",
    about: "Take a remark on as your own comment, so the agent picks it up",
    group: FOLLOW_UP,
    addresses: "review",
    safety: "write",
    options: [
      ...addressing,
      { name: "id", required: true, value: "id", about: "The remark to accept" },
      {
        name: "body",
        required: false,
        value: "text",
        about: "What to tell the agent, instead of the remark's own words, or - to read it from stdin",
      },
    ],
    dataKey: "accepted",
    example: "adiff remark accept --repo . --branch add-invitations --id PRRT_kw",
  },
  {
    name: "remark reply",
    about: "Answer a remark in its thread on the pull request",
    group: FOLLOW_UP,
    addresses: "review",
    safety: "write",
    options: [
      ...addressing,
      { name: "id", required: true, value: "id", about: "The remark to answer" },
      { name: "body", required: true, value: "text", about: "What to say in the thread, or - to read it from stdin" },
    ],
    dataKey: "answered",
    example: 'adiff remark reply --repo . --branch add-invitations --id PRRT_kw --body "fair, done"',
  },
  {
    name: "remark dismiss",
    about: "Take a remark out of this review. It stays on the pull request",
    group: FOLLOW_UP,
    addresses: "review",
    safety: "write",
    options: [
      ...addressing,
      { name: "id", required: true, value: "id", about: "The remark to dismiss" },
    ],
    dataKey: "dismissed",
    example: "adiff remark dismiss --repo . --branch add-invitations --id PRRT_kw",
  },
  {
    name: "remark restore",
    about: "Put a dismissed remark back into this review",
    group: FOLLOW_UP,
    addresses: "review",
    safety: "write",
    options: [
      ...addressing,
      { name: "id", required: true, value: "id", about: "The remark to restore" },
    ],
    dataKey: "restored",
    example: "adiff remark restore --repo . --branch add-invitations --id PRRT_kw",
  },
  {
    name: "comment resolve",
    about: "Mark a comment settled. Only the reviewer who raised it can",
    group: FOLLOW_UP,
    addresses: "review",
    safety: "write",
    options: [
      ...addressing,
      { name: "id", required: false, value: "id", about: "The comment to settle. Pass this or --read" },
      {
        name: "read",
        required: false,
        value: "flag",
        about: "Settle every comment whose answers have all been read, as `D` does in the terminal",
      },
    ],
    dataKey: "settled",
    example: "adiff comment resolve --repo . --branch add-invitations --id c1",
  },
  {
    name: "comment read",
    about: "Mark the answers on a comment read, as reading them in the terminal does",
    group: FOLLOW_UP,
    addresses: "review",
    safety: "write",
    options: [
      ...addressing,
      { name: "id", required: true, value: "id", about: "The comment whose answers were read" },
    ],
    dataKey: "read",
    example: "adiff comment read --repo . --branch add-invitations --id c1",
  },
  {
    name: "comment remove",
    about: "Take a comment out of the review, leaving what was already delivered on the record",
    group: FOLLOW_UP,
    addresses: "review",
    safety: "write",
    options: [
      ...addressing,
      { name: "id", required: true, value: "id", about: "The comment to withdraw" },
    ],
    dataKey: "removed",
    example: "adiff comment remove --repo . --branch add-invitations --id c1",
  },
  {
    name: "comment restore",
    about: "Put a removed comment back into the review",
    group: FOLLOW_UP,
    addresses: "review",
    safety: "write",
    options: [
      ...addressing,
      { name: "id", required: true, value: "id", about: "The comment to restore" },
    ],
    dataKey: "restored",
    example: "adiff comment restore --repo . --branch add-invitations --id c1",
  },
  {
    name: "comment reopen",
    about: "Take a settled comment back into the review, so the agent is owed an answer again",
    group: FOLLOW_UP,
    addresses: "review",
    safety: "write",
    options: [
      ...addressing,
      { name: "id", required: true, value: "id", about: "The comment to reopen" },
    ],
    dataKey: "reopened",
    example: "adiff comment reopen --repo . --branch add-invitations --id c1",
  },
  {
    name: "config list",
    about: "Every preference adiff keeps, with its value and what it does",
    group: SET_UP,
    addresses: "none",
    safety: "read",
    options: [],
    dataKey: "preferences",
    example: "adiff config list",
  },
  {
    name: "config get",
    about: "What one preference is set to",
    group: SET_UP,
    addresses: "none",
    safety: "read",
    options: [
      { name: "name", required: true, value: "name", about: "The preference, as `config list` names it" },
    ],
    dataKey: "preference",
    example: "adiff config get --name sticky",
  },
  {
    name: "config set",
    about: "Turn one preference on or off, for every repository on this machine",
    group: SET_UP,
    addresses: "none",
    safety: "write",
    options: [
      { name: "name", required: true, value: "name", about: "The preference, as `config list` names it" },
      { name: "value", required: true, value: "on|off", about: "What to set it to" },
    ],
    dataKey: "preference",
    example: "adiff config set --name hold --value on",
  },
  {
    name: "upgrade",
    about:
      "Upgrade this install to the newest build, using whatever installed it. Answers a person in plain text, and a caller in JSON with --json",
    group: SET_UP,
    addresses: "none",
    safety: "write",
    options: [
      {
        name: "check",
        required: false,
        value: "flag",
        about:
          "Report what would happen and name the command, without running anything. Always exits 0",
      },
      {
        name: "json",
        required: false,
        value: "flag",
        about:
          "Answer with the usual envelope instead of plain text. This is the only command that needs it",
      },
    ],
    dataKey: "upgrade",
    example: "adiff upgrade --check --json --fields route,latest,current",
  },
  {
    name: "serve",
    about:
      "Answer commands one JSON line at a time on stdin and stdout, and report changes to the reviews a client watches. For a program that asks adiff often, such as a review page",
    group: SET_UP,
    addresses: "repo",
    safety: "read",
    options: [],
    dataKey: "",
    example: 'echo \'{"id":1,"args":["comment","list","--worktree","."]}\' | adiff serve',
  },
  {
    name: "resume",
    about:
      "Open the review you left last in this repository. Opens the terminal, like `review open`, on the branch it was opened on most recently",
    group: SET_UP,
    addresses: "none",
    safety: "read",
    options: [
      { name: "repo", required: false, value: "path", about: "The repository, defaulting to where you are" },
      {
        name: "check",
        required: false,
        value: "flag",
        about: "Name the branch that would open, without opening anything. Always exits 0",
      },
    ],
    dataKey: "resume",
    example: "adiff resume",
  },
  {
    name: "describe",
    about: "This catalog, as JSON",
    group: SET_UP,
    addresses: "none",
    safety: "read",
    options: [
      { name: "command", required: false, value: "name", about: "Describe one command only" },
    ],
    dataKey: "commands",
    example: "adiff describe --command 'comment send'",
  },
]

export const catalog: ReadonlyArray<CommandSpec> = commands.map(withFields)

export const commandNames: ReadonlyArray<string> = catalog.map((command) => command.name)

export const findCommand = (name: string): CommandSpec | undefined =>
  catalog.find((command) => command.name === name)

const VALUED_ANYWHERE: ReadonlyArray<string> = ["fields", "id", "at"]

const KNOWN_ANYWHERE: ReadonlyArray<string> = [...VALUED_ANYWHERE, "help", "json", "run", "quiet"]

export const valuedIn = (name: string): ReadonlySet<string> =>
  new Set([
    ...VALUED_ANYWHERE,
    ...(findCommand(name)?.options ?? [])
      .filter((option) => option.value !== "flag")
      .map((option) => option.name),
  ])

type Retired = { readonly reason: string; readonly meantWith: string }

const RETIRED: Readonly<Record<string, Readonly<Record<string, Retired>>>> = {
  "comment take": {
    new: {
      reason:
        "A take with no --wait hands over every comment still owed an answer. To hand over only new comments, give --wait: every wait does that now.",
      meantWith: "wait",
    },
  },
}

const retiredOf = (name: string): Readonly<Record<string, Retired>> => RETIRED[name] ?? {}

export const removedIn = (
  name: string,
  given: ReadonlyArray<string>,
): { readonly option: string; readonly reason: string } | undefined => {
  const retired = retiredOf(name)
  const option = given.find(
    (one) => Object.hasOwn(retired, one) && !given.includes(retired[one]?.meantWith ?? ""),
  )
  return option === undefined ? undefined : { option, reason: retired[option]?.reason ?? "" }
}

export const retiredIn = (name: string, given: ReadonlyArray<string>): ReadonlyArray<string> =>
  given.filter((one) => Object.hasOwn(retiredOf(name), one))

export const knownIn = (name: string): ReadonlySet<string> =>
  new Set([...KNOWN_ANYWHERE, ...(findCommand(name)?.options ?? []).map((option) => option.name)])

export const verbsUnder = (noun: string): ReadonlyArray<string> =>
  commandNames.filter((name) => name.startsWith(`${noun} `))

export const groups: ReadonlyArray<string> = [...new Set(catalog.map((command) => command.group))]

const MIN_EDITS = 3

const distance = (left: string, right: string): number => {
  const previous = Array.from({ length: right.length + 1 }, (_, at) => at)
  for (let row = 1; row <= left.length; row += 1) {
    let corner = previous[0] ?? 0
    previous[0] = row
    for (let column = 1; column <= right.length; column += 1) {
      const kept = previous[column] ?? 0
      const cost = left[row - 1] === right[column - 1] ? 0 : 1
      previous[column] = Math.min(kept + 1, (previous[column - 1] ?? 0) + 1, corner + cost)
      corner = kept
    }
  }
  return previous[right.length] ?? 0
}

const CHARS_PER_EDIT = 3

export const nearestCommand = (name: string): string | undefined => {
  const noun = name.split(" ")[0] ?? ""
  const under = verbsUnder(noun)
  const candidates = under.length === 0 ? commandNames : under
  const room = Math.max(MIN_EDITS, Math.floor(name.length / CHARS_PER_EDIT))
  const scored = candidates
    .map((known) => ({ known, gap: distance(name, known) }))
    .toSorted((left, right) => left.gap - right.gap)[0]
  return scored !== undefined && scored.gap <= room ? scored.known : undefined
}

# PRD-015 — adiff as an MCP server

> `adiff mcp` gives an agent the agent's side of a review as MCP tools, hands a new comment to a
> Claude Code session as it arrives, and serves the skills adiff ships.

- **Status:** `accepted`
- **Owner:** TBD
- **Last updated:** 2026-11-29

## Problem Statement

An agent reaches adiff through a shell and a skill file. Three things about that cost it.

Waiting for a comment means a `comment take --wait` running in the background, armed again after
every answer. An agent that forgets hears nothing, and one that arms two is handed the same comment
twice.

Every answer is a line of JSON on stdout, so the agent cuts it with `head` or pipes it into a
script, and the script breaks when the answer's shape is not the one it guessed.

The skill is installed from the repository's main branch and the binary from a release, so the
skill an agent reads can describe a command its adiff does not have yet.

## Solution

`adiff mcp` is an MCP server on stdin and stdout. An agent's client starts it in the worktree, and
it offers three things.

A tool for each command an agent runs in a review. A tool takes the command's options as named
fields and answers with the command's own answer as structured content, so nothing is parsed. The
tools are made from the command catalog when the server starts, so a tool and its command always
take the same options.

A channel event for each comment new to the review. Started with `--push`, the server listens on
its worktree's review the way a [wait](CONTEXT.md#wait) does, and hands each new comment to the
Claude Code session as an event that carries the comment. The server and a wait share one claim on
the worktree, so one of them listens at a time and a comment is handed over by one of them.

The skills in the installed package, through the MCP skills extension. The skill an agent reads is
the one that shipped with the adiff it is talking to.

The command line and the skill file work as before. An agent whose client speaks no MCP uses those.

## User Stories

1. As an `agent`, I want to take, answer and report on comments through tools, so that I read
   fields instead of parsing a line of text.
2. As an `agent` in Claude Code, I want to be told when a comment arrives, so that I keep no wait
   running in the background.
3. As an `agent`, I want a call with nothing waiting to answer at once with an empty list, so that a
   tool never holds my turn.
4. As an `agent`, I want a refused call to carry the refusal the command prints, so that I act on
   its suggestion.
5. As an `agent`, I want the skill that matches the installed adiff, so that it names only commands
   that exist.
6. As an `operator`, I want the reviewer's commands kept out of the tools, so that an agent cannot
   settle or remove a comment by reaching for the nearest tool.
7. As an `agent` whose session restarted, I want to be told about comments that arrived while
   nobody listened, so that a restart loses nothing.

## Implementation Decisions

### Owns

- `adiff mcp`, its `--worktree` and `--push` options, and the MCP server named `adiff`.
- Which commands are tools, and how a command's options become a tool's input.
- The channel event: when it is sent, and what it carries.
- Serving the packaged skills, and the names they are served under.

### Does not own

- What each command does and answers: [PRD 007](007-command-surface.md) and the PRD that owns the
  command.
- Which comments are new, and handing one over once: [PRD 004](004-comment-delivery.md).
- Installing the skill as a file with `npx skills`:
  [PRD 009](009-runtime-and-configuration.md).

### Public contract

- **`adiff mcp` speaks MCP on stdin and stdout and ends when stdin closes.** It writes nothing on
  stdout but protocol messages. The server is named `adiff`.
- **A command is a tool when `describe` marks it `agent: true`.** Those are the commands in the
  group "Answer comments, in the worktree", and `layers show`, `review progress`, `patch show`,
  `patch since`, `comment list` and every `theme` command. The mark is a field of the command catalog, so `describe`, the
  help and the tools read one table. It is separate from `audience`, which says who may run a
  command at all: a tool is a command worth offering an agent, and no command whose audience is
  `reviewer` is a tool. Calling a reviewer's command by name is refused with the protocol's
  invalid-params error.
- **A tool is named for its command, with `_` for the space**: `comment_take`, `layers_set`. Its
  description is the command's.
- **A tool's input is the command's options, under their own names.** A flag is a boolean. An
  option that repeats, such as `choice`, is a list of strings. An option counted in lines is a whole
  number. An option that reads a document from a file or stdin takes the document itself, as an
  object. Every other option is a string. The options the command requires are the ones the tool
  requires.
- **The agent can adjust the page.** `theme_apply` accepts the theme document as its `file` object.
  `theme_list` lists all built-in and Shiki themes for both the interface and syntax.
  `theme_fonts` lists available families and `theme_show` names the choices and limits.
- **No tool waits.** `wait` is not an option of `comment_take`, and a call that passes it is refused
  with `UnknownOption`, as is any other field the tool does not take. `comment_take` is the take
  with no wait: it collects every comment still owed an answer.
- **A call with no address acts on the server's worktree**: the folder `adiff mcp` started in, or
  `--worktree`. A call may still name another with `worktree`, or `repo` and `branch`.
- **A tool answers with the envelope its command prints**, as structured content and again as one
  line of JSON text. A refusal is the envelope the command prints on stderr, with the result marked
  as an error.
- **Without `--push` the server answers on either MCP protocol revision the client opens with**,
  2026-07-28 or the earlier handshake.
- **With `--push` the server declares the `claude/channel` capability and speaks only the earlier
  handshake.** Claude Code registers a channel on that handshake alone, so the server answers the
  newer revision's discovery with method-not-found and the client falls back.
- **With `--push` the server is the worktree's listener, on the claim a wait uses**
  ([PRD 004](004-comment-delivery.md)). Once the session has opened it records itself in
  `wait.json` and hands over what a wait would: a comment never handed over, a reply, or a comment
  reopened or restored. It looks again each time the review's comments or state change.
- **A hand-over is one `notifications/claude/channel` event.** Its `content` is a line saying how
  many comments it carries, then one line of JSON, `{"comments": [...]}`, each comment in the
  shape `comment take` answers. Its `meta` is `{count}`. Comments that arrive together arrive in one
  event. Comments already waiting when the session opens arrive once it has opened.
- **A comment handed over in an event is recorded as taken**, as a wait records it, so no later
  event and no wait hands it over again. `comment_take` and `comment take` still collect it until it
  is answered, which is how a session that never saw the event recovers it.
- **The server never ends a wait that is listening.** While another wait holds the claim and has
  looked for comments in the last three seconds, the server hands nothing over and sends no event.
  It checks again every few seconds, and takes the claim back once that wait has ended.
- **A wait started while the server listens takes the claim, as it would from another wait.** The
  server then hands nothing over until that wait has ended. An agent that runs a wait is therefore
  never raced by the server for the same comment.
- **Nothing tells the server whether the session listens to the channel.** Claude Code drops the
  event silently in a session started without the channel loaded. The comment is then recorded as
  taken and seen by nobody until the next `comment_take`, so `--push` belongs on a server only
  when the session is started with the channel.
- **The server serves each folder under the package's `skills/` as a skill**, through the
  `io.modelcontextprotocol/skills` extension: `skills/list`, `skills/get`, and each file under a
  `skill://` address. `skills/adiff` is served as `review`, and `skills/adiff-<name>` as `<name>`,
  so a client that prefixes the server's name shows `adiff:review`. The served `SKILL.md` is the
  packaged file with its frontmatter `name` set to the served name, which the extension requires
  to match. Nothing else in a skill is changed. A skill folder that is absent is not listed.

### Deferred decisions

| Decision | Trigger |
| --- | --- |
| Push and the newer protocol revision on one connection | Claude Code registering a channel on revision 2026-07-28 |
| Handing over only to a session known to listen | A client that tells the server whether it loaded the channel |
| Push for clients other than Claude Code | A second client with a way to receive server events |

## Testing Decisions

Observed at the command boundary of [PRD 008](008-tests-and-drivers.md), through the `app`
sub-driver, which starts `adiff mcp` and speaks JSON-RPC to it.

- The tools listed are the commands `describe` marks as the agent's, and no reviewer's command.
- `comment_take` lists no `wait`, `comment_answer` requires `id` and `body`.
- `comment_take` answers with the envelope `comment take` prints; with no address it acts on the
  folder the server started in.
- `comment_answer` with choices files a question the reviewer sees on the comment.
- `layers_set` takes the document as an object.
- A refusal is the command's envelope, marked as an error; a `wait` is refused; a reviewer's
  command is not a tool.
- The server answers a client on the newer revision and one on the earlier handshake.
- With `--push`: the channel is declared; the newer revision is turned down; a new comment is one
  event carrying the comment; a waiting take afterwards is not handed it; `comment_take` collects it
  until it is answered; a comment waiting before the session opened arrives; a reply arrives as its
  own event; a second comment arrives without the one being worked on.
- A wait and the server on one worktree: a wait listening first keeps the comment and the server
  sends nothing; a wait started later takes the claim and the comment; the server hands comments
  over again once that wait has ended.
- Without `--push`: no channel, no event.
- Skills: the extension is declared; `review` is listed with a matching name and address; the
  served file is the packaged one under its served name; a client on the earlier handshake is
  served the same skills.

## Out of Scope

- The reviewer's commands as tools. A second client that draws a review uses `adiff serve`:
  [PRD 014](014-a-second-client.md).
- Relaying Claude Code's permission prompts through the channel.
- An HTTP transport.

## Further Notes

[ADR-008](../adr/ADR-008-adiff-speaks-mcp.md) records why the server is built on the MCP SDK, and
what the channel and the skills extension are bets on.

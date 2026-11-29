# ADR-008 - adiff speaks MCP, on the official SDK

- **Status:** `accepted`
- **Date:** 2026-11-29
- **PRDs:** [PRD 015](../prd/015-an-mcp-server.md), [PRD 007](../prd/007-command-surface.md)

## Context

Agents use adiff through its command line and a skill file. The command line is reliable. A month
of use showed the cost elsewhere: nearly every `comment take` ran as a background wait that the
agent armed again after each answer, most answers were cut or piped into a script before the agent
read them, and the installed skill fell behind the installed binary because the two are installed
from different places.

MCP answers all three. Tools return structured results. Claude Code channels let a server push an
event into a running session. The MCP skills extension (SEP-2640) lets a server hand out its own
skills.

Three things had to be decided: what to build the server on, how much to stake on channels and on
the skills extension, and what happens to the command line.

## Decision

`adiff mcp` is a stdio MCP server built on `@modelcontextprotocol/server`, the official TypeScript
SDK, bundled into `dist/main.js` like every other dependency. It is a thin layer over the command
handling `adiff serve` uses: a tool call becomes a command's arguments and the answer is that
command's envelope. The tools are generated from the command catalog at start, from the commands
marked `agent`.

Channels and the skills extension are both used, and neither is required. The tools work with
neither. The command line and `npx skills` stay as they are, and they are the supported path for
Codex, Cursor, OpenCode, Gemini and any client that does not speak MCP.

Push is asked for with `adiff mcp --push`. A server started that way is the worktree's listener: it
holds the claim a `comment take --wait` holds, and hands each new comment over in a channel event.
It speaks only the earlier MCP handshake.

SDK imports stay inside `src/mcp`.

## Rationale

**The SDK, not Effect's `McpServer`.** ADR-002 prefers Effect, and `effect/unstable/ai` ships an
MCP server. At 4.0.0-rc.110 it can declare extensions and serve resources, but it cannot declare an
`experimental` capability, cannot send a notification outside the protocol's fixed set, cannot set
the server's `instructions`, and has no handler for a method it does not know. A channel needs the
first three, and the skills extension needs the fourth. The SDK does all four, speaks both protocol
revisions, and ships the skills extension with its digests and limits.

**One listener, whichever surface.** A wait records itself as the worktree's listener and hands
over under the state's lock, so two waits never hand over one comment. The server takes the same
record and the same lock. It leaves a wait that is still polling alone, and a wait started later
replaces it, so an agent that keeps a wait running loses nothing to the server.

**The event carries the comment.** A take with no wait collects everything owed, so only a
listener can hand over what is new. An event that only announced would leave the agent to sort new
comments from the ones it already holds.

**Push is opt-in because an event can be lost.** Claude Code drops a channel event silently when
the session was not started with the channel loaded, and tells the server nothing either way. A
comment pushed into such a session is recorded as taken and read by nobody until the next plain
take. The operator who adds `--push` is saying the session is started with the channel.

**`--push` pins the earlier handshake.** Claude Code does not register a channel on a connection
that negotiated revision 2026-07-28, and it asks a stdio server for that revision first. A server
that answers the discovery gets no channel. The documented way round is an environment variable
that holds every server of the session on the earlier handshake. A flag on this one server is
narrower: it answers the discovery with method-not-found, and the client falls back.

**One table.** The catalog already drives the help, `describe` and the option parser. A tool list
kept beside it would drift the first time an option was renamed.

## Alternatives Considered

- **Effect's `McpServer`.** Rejected for the four gaps above. Reaching round them means writing the
  protocol by hand inside a library that owns the connection.
- **A hand-written JSON-RPC server.** A few hundred lines for one revision. Rejected because two
  revisions with different openings are in use at once, and the skills extension has rules about
  digests, sizes and paths that the SDK already keeps.
- **An event that announces, and a tool that hands over.** Safe to lose. Rejected because a take
  with no wait hands over everything owed, so the tool could not hand over only what is new, and a
  second way to claim new comments would sit beside the wait's.
- **Push on by default.** No flag to forget. Rejected because the server cannot know whether the
  session listens, and a lost event hides a comment until the next plain take.
- **Always declare the channel, and let the user set `MCP_PROTOCOL_NEGOTIATION=legacy`.** No flag.
  Rejected because that variable changes the handshake of every MCP server in the session.
- **Every command as a tool.** Nothing to decide. Rejected because settling, removing and sending
  to a pull request are the reviewer's, and a tool list is the first place an agent looks.
- **Serve `skills/adiff` under its own name.** No rewrite of the frontmatter. Rejected because the
  skill would read `adiff:adiff`. The extension requires the served name, the address and the
  frontmatter to agree, so the server sets the one `name` line as it serves the file.

## Consequences

- adiff carries a second bundled dependency with its own release rhythm. `src/mcp` is the only
  module that imports it.
- A new command is a tool the moment it is marked `agent`, and a renamed option is renamed in the
  tool with no edit.
- Push needs three things from the operator: `--push` on the server, Claude Code started with
  `--dangerously-load-development-channels server:adiff` while channels are a research preview,
  and an account that allows channels. Missing any of them, the tools still work and no event
  arrives.
- A server started with `--push` is opened on the earlier handshake. Claude Code documents skills
  over MCP against revision 2026-07-28, so a session with push may show no `adiff:review`. The
  skill file from `npx skills` covers that session.
- A server with `--push` in a session started without the channel takes comments nobody reads. A
  plain take still collects them, and a wait takes the listening back from the server.
- The server decides a wait is alive from the time that wait last looked, three seconds at most.
  A wait that stalls longer than that is replaced by the server.

## Revisit When

- Claude Code registers a channel on revision 2026-07-28. Drop the pinned handshake, and decide
  whether `--push` is still worth a flag.
- A client reports whether it listens to a channel. Push can then be on by default.
- Channels leave research preview, or are withdrawn.
- Effect's `McpServer` gains experimental capabilities, custom notifications and custom methods.
- A second client can receive server events. Push is then not Claude Code's alone.

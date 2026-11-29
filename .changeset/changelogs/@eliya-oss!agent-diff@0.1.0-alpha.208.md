## 0.1.0-alpha.208

### Patch Changes

- feat(CLI): `adiff mcp` serves the agent's side of a review to an MCP client, with a tool for each command an agent runs and its answer as structured content.

  <details><summary>How to connect it</summary>

  `claude mcp add adiff -- adiff mcp`. The tools are the commands `describe` marks `agent`, such as
  `comment_take`, `comment_answer` and `layers_set`. No tool waits.

  </details>

  feat(comment delivery): `adiff mcp --push` hands each new comment to a Claude Code session as a channel event, so the agent keeps no wait in the background.

  <details><summary>What it needs</summary>

  Start Claude Code with `--dangerously-load-development-channels server:adiff`. The server listens in
  place of a `comment take --wait`: a wait that is running keeps listening, and a wait started later
  takes over from the server.

  </details>

  feat(CLI): `adiff mcp` serves the skill that shipped with the installed adiff, which Claude Code lists as `/adiff:review`.

  feat(CLI): `describe` marks each command an agent runs with `agent`.

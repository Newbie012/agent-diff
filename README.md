<div align="center">

# adiff

An agent finishes a piece of work and leaves you a diff. adiff puts the conversation on the code:
you comment on the lines in a terminal, the agent that wrote them answers under your words, and a
point stays open until you settle it.

<pre align="center">brew install Newbie012/tap/adiff</pre>
<pre align="center">npx skills add Newbie012/agent-diff --skill adiff --skill adiff-web -g</pre>

<p align="center"><a href="docs/install.md">Other ways to install</a></p>

<img src="assets/terminal.webp" alt="The adiff worktree list, showing seven branches with their sizes, layers and review state" width="820">

</div>

### Features

- ⚡ **Live review** - A comment reaches the agent at once, and it starts work.
- 💬 **Answers in place** - The agent replies under your comment, or asks you to decide.
- 🌿 **Review in parallel** - Keep several agents going from one list of branches.
- 🔗 **Pull request remarks** - Turn them on, then accept or dismiss each one without leaving the terminal.
- 🗺️ **Read in layers** - Follow the agent's own order, or read the diff by file.

### Usage

1. Install adiff and its skill with the two commands above.
2. In your agent, run `/adiff layer this work and hand it over for review`.
3. Comment on the lines. The agent answers under your words, and `?` lists every key.

### Connect it to Claude Code

adiff is also an MCP server. Claude Code then calls adiff's commands as tools and reads their
answers as fields, and gets the adiff skill that matches the installed version as `/adiff:review`.

```bash
claude mcp add adiff -- adiff mcp
```

To have new comments reach the session as they are written, with no wait in the background, add
`--push` and start Claude Code with the channel loaded:

```bash
claude mcp add adiff -- adiff mcp --push
claude --dangerously-load-development-channels server:adiff
```

Channels are a Claude Code research preview, and adiff's is not on its approved list, which is why
the long flag is needed. With `--push` the server may not show `/adiff:review`, so keep the skill
installed with `npx skills` as well. Codex, Cursor, OpenCode and Gemini use the command line and
that skill, as before.

### Review in T3 Code

Run `adiff install t3` in the project root. In the thread that made the change, choose
**adiff** and open the printed link in T3 Code's browser. The page shows **An agent is
listening** when the thread is connected.

Run the action once per thread. On macOS, hide the terminal with **⌘J** and toggle the
browser with **⌘⇧J**. Leave the action running. For parallel reviews, open each worktree
in its own thread. If two threads listen on the same branch, the newest listener takes over.

Comment on a line and the same thread wakes up to answer. Replies reach the agent too.
You decide when to settle each point. If T3 Code is waiting for you to answer a question,
the action waits until you do. Stop the action to disconnect. **Retry adiff**
lets you retry a handoff manually.

The installer adds the actions to `t3.json`. They use `t3 thread show` and `t3 thread send`.
No MCP setup is required.

## In the browser

`adiff web` starts the same review as a page, on `http://localhost:4317` or the port `PORT` names.
Open `/review?worktree=<path>` there, or let your agent hand you the link: the `adiff-web` skill
teaches it to. The page ships with the Homebrew install, and with the npm one.

`adiff upgrade` restarts running pages for the same installation and store after a successful
install. Refresh the browser at the same address to load the new page. `adiff upgrade --check`
leaves the server running as it was.

Press `,` and choose **Appearance** to change fonts, sizes, line height, spacing, corners and
colours. Search Warm, Black, Light and the full set of [Shiki themes](https://shiki.style/themes).
Hover or use the arrow keys to preview a theme. Enter saves it and Esc cancels. Syntax follows
the interface until you choose a separate theme. Expand **Syntax** to adjust colours and italics
for functions, types, comments and other tokens. Each theme remembers your changes.

You and your agent share one appearance across reviews in the same adiff store. An open review
updates as either of you makes changes.

```sh
adiff theme list
adiff theme fonts
adiff theme show > theme.json
adiff theme set --name preset --value catppuccin-mocha
adiff theme set --name code-weight --value 700
adiff theme set --name code-leading --value 1.75
adiff theme set --name syntax --value night-owl
adiff theme set --name night-owl-tk-function-italic --value off
adiff theme set --name code-font --value Menlo
adiff theme set --name warm-line-add --value '#19633955'
adiff theme reset --name code-font
adiff theme apply --file theme.json
```

`theme show` lists the current palettes’ defaults and numeric ranges. Reset `syntax` to match
the interface again. Edit `theme.values` in the saved file
to change several settings at once. The same commands are available over MCP as `theme_list`, `theme_fonts`,
`theme_show`, `theme_set`, `theme_reset` and `theme_apply`. Pass the JSON object as `file` to
`theme_apply`.

## Requirements

The Homebrew formula installs one compiled binary for Apple silicon, which draws the terminal itself
and needs no Node at all. On an Intel Mac, install with npm. A global npm install runs on Node 22 or newer, and the terminal there needs Node 26: adiff
finds one among your fnm, nvm, asdf, volta and Homebrew installs and runs the terminal on that, and
says so when there is none, while every other command runs where you are.

## Notes

adiff is alpha, and one person's tool. Every release goes out under the `alpha` tag.

The [wiki](https://github.com/Newbie012/agent-diff/wiki) is the documentation: installing adiff, a
walkthrough of one review, every key, the commands an agent runs, and what to do when something goes
wrong. Its pages are written in `wiki/` in this repository and published from there.

The project docs live in `.agents/`: `AGENTS.md` covers making a change, `ARCHITECTURE.md` how the code
is laid out.

## License

MIT

## Sponsors

<p align="center">
	<a href="https://github.com/sponsors/Newbie012">
		<img src="https://cdn.jsdelivr.net/gh/newbie012/sponsors/sponsors.svg">
	</a>
</p>

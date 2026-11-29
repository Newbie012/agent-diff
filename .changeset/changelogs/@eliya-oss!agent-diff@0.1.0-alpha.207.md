## 0.1.0-alpha.207

### Patch Changes

- feat(CLI): a command run inside a worktree acts on that worktree's review, with no `--worktree` and from any folder inside it.

  feat(CLI): a comment id can be given bare, as in `adiff comment doing c1`, and the first characters of an id name it when no other id starts the same way.

  fix(CLI): `comment doing` with no `--body` puts "Working on it" on the comment.

  <details><summary>What was wrong</summary>

  `comment doing <id>` was refused for want of `--id` and `--body`, and an agent that hid stderr never
  saw the refusal, so the reviewer saw no line at all.

  </details>

  breaking(CLI): `layers set` reads its document from `--file`, and `--json` is refused on every command but `upgrade` and `layers set`.

  <details><summary>What to change</summary>

  Write `adiff layers set --file -` where you wrote `--json -`; the old spelling still works there.
  Every other command answered in JSON with or without `--json`, so drop it there. The refusal names
  the option to use.

  </details>

  feat(CLI): `--fields ok` is accepted, and named alone it narrows the answer to `{"ok":true}`.

  feat(CLI): a refused verb or option names the one that was meant, so `layers get` names `layers show` and `--comment` names `--id`, and the refusal lists the options the command takes.

  feat(CLI): `describe` and help say who each command is for, with `audience` set to `reviewer`, `agent` or `anyone`.

  fix(CLI): a bare word a command has no use for is refused, where adiff used to drop it and carry on.

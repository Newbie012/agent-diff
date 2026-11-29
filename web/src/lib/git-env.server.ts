/**
 * The environment for the git the page runs, and for adiff, which runs git too. Every such call
 * only reads, and `git status` otherwise refreshes the index under index.lock, so an agent that
 * commits in the worktree while the page polls fails with "index.lock exists".
 */
const READ_ONLY_GIT: NodeJS.ProcessEnv = { ...process.env, GIT_OPTIONAL_LOCKS: '0' }

export { READ_ONLY_GIT }

import { chmod, mkdir, realpath, rm, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { series, type DriverState } from "../../state.ts"
import { generateBranchTestModel, type BranchTestModel, type FileTestModel } from "./model.ts"

export type CreateBranchOptions = {
  readonly name?: string
  readonly files?: ReadonlyArray<Partial<FileTestModel>>
}

export type CreatedBranch = BranchTestModel & {
  readonly worktree: string
}

export type StackedFile = {
  readonly path: string
  readonly lines: ReadonlyArray<string>
}

export type StackedCommit = {
  readonly message?: string
  readonly branch?: string
  readonly files: ReadonlyArray<StackedFile>
  readonly removes?: ReadonlyArray<string>
}

export type ForcePush = {
  readonly branch: string
  readonly files: ReadonlyArray<StackedFile>
}

export type CreateStackOptions = {
  readonly name?: string
  readonly files?: ReadonlyArray<Partial<FileTestModel>>
  readonly commits: ReadonlyArray<StackedCommit>
}

export type CommittedChange = {
  readonly file: string
  readonly lines: ReadonlyArray<string>
  readonly message: string
}

export type MergedChange = {
  readonly branch: string
  readonly files: ReadonlyArray<StackedFile>
  readonly message: string
  readonly above: ReadonlyArray<string>
}

export type CreatedStack = CreatedBranch & {
  readonly commits: ReadonlyArray<string>
}

export class BranchTestDriver {
  private readonly state: DriverState

  constructor(state: DriverState) {
    this.state = state
  }

  async create(options: CreateBranchOptions = {}): Promise<CreatedBranch> {
    const model = generateBranchTestModel(options)
    this.state.tracer.sawWorld(model)
    await this.commitBaseline(model)
    const worktree = join(dirname(this.state.repo), model.name)
    await this.state.git(this.state.repo, ["worktree", "add", "-q", "-b", model.name, worktree])
    await Promise.all(model.files.map((file) => this.lay(worktree, file)))
    return { ...model, worktree: await realpath(worktree) }
  }

  async stackOn(parent: CreatedBranch, options: CreateBranchOptions = {}): Promise<CreatedBranch> {
    const model = generateBranchTestModel(options)
    const worktree = join(dirname(this.state.repo), model.name)
    await this.state.git(this.state.repo, [
      "worktree",
      "add",
      "-q",
      "-b",
      model.name,
      worktree,
      parent.name,
    ])
    await series(model.files, (file) => this.lay(worktree, file))
    const stacked = { ...model, worktree: await realpath(worktree) }
    this.state.tracer.cannotReplay("a branch stacked on another")
    await this.commit(stacked, model.name)
    return stacked
  }

  async createStack(options: CreateStackOptions): Promise<CreatedStack> {
    const created = await this.create({ ...(options.name === undefined ? {} : { name: options.name }), files: options.files ?? [] })
    return { ...created, commits: await this.commitStack(created, options.commits) }
  }

  async commitStack(branch: CreatedBranch, pulls: ReadonlyArray<StackedCommit>): Promise<ReadonlyArray<string>> {
    const commits: Array<string> = []
    await series([...pulls.entries()], async ([at, pull]) => {
      await series(pull.files, (file) => this.write(branch.worktree, file.path, file.lines))
      await series(pull.removes ?? [], (path) => rm(join(branch.worktree, path), { force: true }))
      await this.commit(branch, pull.message ?? `pull request ${at + 1}`)
      commits.push(await this.getHead(branch))
      if (pull.branch !== undefined) await this.state.git(branch.worktree, ["branch", pull.branch])
    })
    this.state.tracer.sawStack({ commits: pulls, hashes: commits })
    return commits
  }

  async forcePush(stack: CreatedStack, push: ForcePush): Promise<string> {
    this.state.tracer.cannotReplay("a branch of a stack rewritten after the world was built")
    const aside = join(dirname(this.state.repo), `${push.branch}-rewritten`)
    await this.state.git(stack.worktree, ["worktree", "add", "-q", aside, push.branch])
    await series(push.files, (file) => this.write(aside, file.path, file.lines))
    await this.state.git(aside, ["add", "-A"])
    await this.state.git(aside, ["commit", "-q", "--amend", "--no-edit"])
    const moved = (await this.state.git(aside, ["rev-parse", "HEAD"])).trim()
    await this.state.git(stack.worktree, ["worktree", "remove", "--force", aside])
    return moved
  }

  async rebuildStack(stack: CreatedStack, pulls: ReadonlyArray<StackedCommit>): Promise<CreatedStack> {
    this.state.tracer.cannotReplay("a stack rebuilt after the world was built")
    const bottom = (await this.state.git(stack.worktree, ["rev-parse", `${stack.commits[0] ?? "HEAD"}^`])).trim()
    await this.state.git(stack.worktree, ["reset", "-q", "--hard", bottom])
    const commits: Array<string> = []
    await series([...pulls.entries()], async ([at, pull]) => {
      await series(pull.files, (file) => this.write(stack.worktree, file.path, file.lines))
      await series(pull.removes ?? [], (path) => rm(join(stack.worktree, path), { force: true }))
      await this.commit(stack, `${pull.message ?? `pull request ${at + 1}`}, rebuilt`)
      commits.push(await this.getHead(stack))
      if (pull.branch !== undefined) await this.state.git(stack.worktree, ["branch", "-f", pull.branch])
    })
    return { ...stack, commits }
  }

  async mergeUp(stack: CreatedStack, change: MergedChange): Promise<void> {
    this.state.tracer.cannotReplay("a lower branch of a stack changed and merged up after the world was built")
    await this.onBranch(stack, change.branch, async (root) => {
      await series(change.files, (file) => this.write(root, file.path, file.lines))
      await this.state.git(root, ["add", "-A"])
      await this.state.git(root, ["commit", "-q", "-m", change.message])
    })
    const chain = [change.branch, ...change.above]
    await series([...change.above.entries()], (entry) =>
      this.onBranch(stack, entry[1], (root) =>
        this.state.git(root, ["merge", "-q", "--no-ff", "--no-edit", chain[entry[0]] ?? change.branch]),
      ),
    )
  }

  async deleteBranch(stack: CreatedStack, name: string): Promise<void> {
    this.state.tracer.cannotReplay("a branch of a stack deleted after the world was built")
    await this.state.git(stack.worktree, ["branch", "-q", "-D", name])
  }

  private async onBranch(stack: CreatedStack, branch: string, work: (root: string) => Promise<unknown>): Promise<void> {
    if (branch === stack.name) {
      await work(stack.worktree)
      return
    }
    const aside = join(dirname(this.state.repo), `${branch}-aside`)
    await this.state.git(stack.worktree, ["worktree", "add", "-q", aside, branch])
    await work(aside)
    await this.state.git(stack.worktree, ["worktree", "remove", "--force", aside])
  }

  async switchTo(branch: CreatedBranch, name: string): Promise<void> {
    this.state.tracer.sawChange(`check out ${name} in the directory under review`, { checkout: name })
    await this.state.git(branch.worktree, ["checkout", "-q", "-b", name])
  }

  async getHead(branch: CreatedBranch): Promise<string> {
    const found = await this.state.git(branch.worktree, ["rev-parse", "HEAD"])
    return found.trim()
  }

  async printLongerHashes(branch: CreatedBranch, length: number): Promise<void> {
    this.state.tracer.cannotReplay("a git setting changed after the world was built")
    await this.state.git(branch.worktree, ["config", "core.abbrev", String(length)])
  }

  async commitAll(branch: CreatedBranch, message: string): Promise<void> {
    this.state.tracer.cannotReplay("a commit made after the world was built")
    await this.commit(branch, message)
  }

  async setFile(branch: CreatedBranch, path: string, lines: ReadonlyArray<string>): Promise<void> {
    this.state.tracer.cannotReplay("a file changed after the world was built")
    await this.write(branch.worktree, path, lines)
  }

  async removeFile(branch: CreatedBranch, path: string): Promise<void> {
    this.state.tracer.cannotReplay("a file deleted after the world was built")
    await rm(join(branch.worktree, path), { force: true })
  }

  async setOwnFile(path: string, lines: ReadonlyArray<string>): Promise<void> {
    this.state.tracer.cannotReplay("a file changed after the world was built")
    await this.write(this.state.repo, path, lines)
  }

  async changeAndCommit(
    branch: CreatedBranch,
    path: string,
    lines: ReadonlyArray<string>,
    message: string,
  ): Promise<void> {
    await this.commitChange(branch, { file: path, lines, message }, `commit "${message}"`)
  }

  async commitChange(branch: CreatedBranch, change: CommittedChange, does: string): Promise<void> {
    await this.write(branch.worktree, change.file, change.lines)
    await this.commit(branch, change.message)
    this.state.tracer.sawChange(does, change)
  }

  private async commit(branch: CreatedBranch, message: string): Promise<void> {
    await this.state.git(branch.worktree, ["add", "-A"])
    await this.state.git(branch.worktree, ["commit", "-q", "-m", message])
  }

  ownPath(): Promise<string> {
    return realpath(this.state.repo)
  }

  private async commitBaseline(model: BranchTestModel): Promise<void> {
    await series(model.files, (file) => this.write(this.state.repo, file.path, file.before))
    await this.state.git(this.state.repo, ["add", "-A"])
    await this.state.git(this.state.repo, ["commit", "-q", "--allow-empty", "-m", "baseline"])
  }

  private async lay(root: string, file: FileTestModel): Promise<void> {
    if (file.gone !== true) return this.write(root, file.path, file.after)
    await rm(join(root, file.path), { force: true })
  }

  async setRaw(branch: CreatedBranch, path: string, text: string): Promise<void> {
    const absolute = join(branch.worktree, path)
    await mkdir(dirname(absolute), { recursive: true })
    await writeFile(absolute, text, "utf8")
  }

  async makeExecutable(branch: CreatedBranch, path: string): Promise<void> {
    await chmod(join(branch.worktree, path), 0o755)
  }

  async rename(branch: CreatedBranch, from: string, to: string): Promise<void> {
    await this.state.git(branch.worktree, ["mv", from, to])
  }

  async setBinary(branch: CreatedBranch, path: string, bytes: number): Promise<void> {
    const absolute = join(branch.worktree, path)
    await mkdir(dirname(absolute), { recursive: true })
    const made = Buffer.alloc(bytes)
    for (let at = 0; at < bytes; at += 1) made[at] = (at * 7) % 256
    await writeFile(absolute, made)
  }

  private async write(root: string, path: string, lines: ReadonlyArray<string>): Promise<void> {
    const absolute = join(root, path)
    await mkdir(dirname(absolute), { recursive: true })
    await writeFile(absolute, `${lines.join("\n")}\n`, "utf8")
  }
}

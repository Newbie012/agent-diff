import { createHash, randomUUID } from "node:crypto"
import { Effect, Option } from "effect"
import type { Worktree } from "../service/git/index.ts"
import { Store, type Listening } from "../service/store/index.ts"

const POLL = "500 millis"
const DEFER = "2 seconds"

type Session<E> = {
  readonly id: string
  readonly ready: Effect.Effect<boolean, E>
  readonly send: Effect.Effect<void, E>
}

const claimFor = Effect.fn("Review.Subscription.claimFor")(function* (path: string, session: string) {
  const store = yield* Store
  const previous = Option.getOrUndefined(yield* store.listening(path))
  const notified = previous?.session === session ? previous.notified ?? [] : []
  const claim = { wait: randomUUID(), since: new Date().toISOString(), session, notified }
  yield* store.saveListener(path, claim)
  return claim.wait
})

const current = Effect.fn("Review.Subscription.current")(function* (worktree: Worktree, wait: string) {
  const store = yield* Store
  if ((yield* store.branchAt(worktree.path)) !== worktree.branch) return undefined
  const claim = Option.getOrUndefined(yield* store.listening(worktree.path))
  return claim?.wait === wait ? claim : undefined
})

const changes = Effect.fn("Review.Subscription.changes")(function* (path: string, claim: Listening) {
  const store = yield* Store
  const ids = yield* store.waitingIds(path)
  const notified = new Set(claim.notified)
  const fresh = ids.some((id) => !notified.has(id))
  return { ids, fresh, changed: fresh || ids.length !== notified.size }
})

const deliver = Effect.fn("Review.Subscription.deliver")(function* <E>(
  worktree: Worktree, wait: string, send: Effect.Effect<void, E> | undefined,
) {
  const store = yield* Store
  const claim = yield* current(worktree, wait)
  if (!claim) return
  const { ids, fresh, changed } = yield* changes(worktree.path, claim)
  if (!changed || (fresh && !send)) return
  if (fresh && send) yield* send
  if ((yield* store.branchAt(worktree.path)) === worktree.branch) {
    yield* store.saveListener(worktree.path, { ...claim, notified: ids })
  }
})

const watch = Effect.fn("Review.Subscription.watch")(function* <E>(
  worktree: Worktree, wait: string, session: Session<E>,
) {
  const store = yield* Store
  while (true) {
    const claim = yield* current(worktree, wait)
    if (!claim) break
    yield* store.noteWatching(worktree.path, new Date().toISOString())
    const { fresh, changed } = yield* changes(worktree.path, claim)
    if (fresh && !(yield* session.ready)) {
      yield* Effect.sleep(DEFER)
      continue
    }
    if (changed) {
      const send = fresh ? session.send : undefined
      yield* store.whileHoldingListener(worktree.path, deliver(worktree, wait, send))
    }
    yield* Effect.sleep(POLL)
  }
})

export const subscribe = Effect.fn("Review.Subscription.subscribe")(function* <E>(
  worktree: Worktree, session: Session<E>,
) {
  const store = yield* Store
  yield* session.ready
  const key = createHash("sha256").update(session.id).digest("hex")
  const wait = yield* store.whileHoldingListener(worktree.path, claimFor(worktree.path, key))
  return { watch: watch(worktree, wait, session) }
})

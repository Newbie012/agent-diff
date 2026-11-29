export type ChannelEvent = {
  readonly content: string
  readonly meta: Readonly<Record<string, string>>
}

export type Handed = {
  readonly comments: ReadonlyArray<unknown>
  readonly replaced: boolean
}

export type Pusher = {
  readonly look: () => void
  readonly stop: () => void
}

const LOOK_AGAIN_MS = 3500

const worded = (count: number): string =>
  count === 1 ? "1 new review comment" : `${count} new review comments`

export const eventOf = (comments: ReadonlyArray<unknown>): ChannelEvent => ({
  content: `${worded(comments.length)} on this worktree's diff, handed over to you here. Answer each by its id with the comment_answer tool.\n${JSON.stringify({ comments })}`,
  meta: { count: String(comments.length) },
})

export const pusher = (taking: () => Promise<Handed>, tell: (event: ChannelEvent) => void): Pusher => {
  const held: { last: Promise<void>; timer: NodeJS.Timeout | undefined } = {
    last: Promise.resolve(),
    timer: undefined,
  }
  const taken = async (again: () => void): Promise<void> => {
    clearTimeout(held.timer)
    const handed = await taking()
    if (handed.replaced) held.timer = setTimeout(again, LOOK_AGAIN_MS)
    else if (handed.comments.length > 0) tell(eventOf(handed.comments))
  }
  const look = (): void => {
    held.last = held.last.then(() => taken(look)).catch(() => undefined)
  }
  return { look, stop: () => clearTimeout(held.timer) }
}

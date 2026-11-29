import { useRef } from 'react'

import { ScrollArea } from '@/components/ui/scroll-area'
import { getRevision } from '@/lib/deck-status'
import { postComment } from '@/lib/decks.functions'
import type { LiveState } from '@/lib/live-schema'
import { refreshLive } from '@/lib/live-store'
import type { PointView } from '@/lib/view-types'

import { CommentForm } from './comment-form'
import { Message } from './message'

interface ChatProps {
  deck: string
  view: PointView
  live: LiveState
}

const FADE_SLACK = 1
const PIN_SLACK = 24

const getRemaining = (list: HTMLDivElement) =>
  list.scrollHeight - list.scrollTop - list.clientHeight

const markFades = (list: HTMLDivElement) => {
  list.dataset['fadeTop'] = String(list.scrollTop > 0)
  list.dataset['fadeBottom'] = String(getRemaining(list) > FADE_SLACK)
}

const getMessages = (live: LiveState, point: string) =>
  live.comments
    .filter(
      (comment) =>
        comment.point === point && comment.path === null && typeof comment.media !== 'string',
    )
    .toSorted((left, right) => left.at.localeCompare(right.at))

const Chat = ({ deck, view, live }: ChatProps) => {
  const pinned = useRef(true)
  const revision = getRevision(live, view.id)
  const messages = getMessages(live, view.id)

  const keepPinned = (list: HTMLDivElement | null) => {
    if (list === null) {
      return
    }

    if (pinned.current) {
      list.scrollTop = list.scrollHeight
    }

    markFades(list)
  }

  const pinFromEnd = (end: HTMLDivElement | null) => {
    keepPinned(end?.closest<HTMLDivElement>('[data-slot="scroll-area-viewport"]') ?? null)
  }

  const send = async (body: string) => {
    await postComment({
      data: {
        deck,
        point: view.id,
        revision,
        path: null,
        side: 'new',
        start: null,
        end: null,
        code: '',
        body,
        parent: null,
      },
    })

    pinned.current = true
    await refreshLive(deck)
  }

  return (
    <section aria-label='Conversation' className='flex min-h-0 flex-1 flex-col gap-2.5 pt-2'>
      <div className='min-h-0 flex-1'>
        <ScrollArea
          onScroll={(event) => {
            pinned.current = getRemaining(event.currentTarget) < PIN_SLACK
            markFades(event.currentTarget)
          }}
          variant='fade'
          viewportRef={keepPinned}
        >
          <div className='flex min-h-full flex-col gap-2'>
            <div className='mt-auto' />
            {messages.length === 0 ? (
              <p className='m-0 text-sm text-subtle'>No messages yet.</p>
            ) : null}
            {messages.map((comment, index) => (
              <Message
                comment={comment}
                deck={deck}
                isBubble
                isLatest={index === messages.length - 1}
                key={comment.id}
                live={live}
                revision={revision}
              />
            ))}
            <div key={messages.length} ref={pinFromEnd} />
          </div>
        </ScrollArea>
      </div>
      <CommentForm
        deck={deck}
        onSubmit={send}
        placeholder='Message the agent about this point'
        submitLabel='Send'
      />
    </section>
  )
}

export { Chat }

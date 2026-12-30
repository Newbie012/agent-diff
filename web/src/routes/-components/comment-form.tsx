import { ArrowUp, CornerDownLeft, X } from 'lucide-react'
import { useRef, useState } from 'react'
import type { KeyboardEvent, RefObject } from 'react'

import { IconButton } from '@/components/icon-button'
import { isPhone, useIsPhone } from '@/hooks/use-is-phone'
import { readDraft, writeDraft } from '@/lib/draft-store'
import { SHORTCUTS } from '@/lib/shortcuts'

import { useComposer } from './use-composer'

const READERS = { author: 'Draft for the author', agent: 'Ask the agent' } as const

type Reader = keyof typeof READERS

interface CommentFormProps {
  isTheirs?: boolean
  placeholder: string
  submitLabel: string
  isFocused?: boolean
  /** True once adiff has what was sent; the box keeps its text until then, and when it fails. */
  onSubmit: (body: string, reader?: Reader) => Promise<boolean>
  onCancel?: () => void
  /** Keeps what is typed across redraws (`draft-store`): the diff redraws as an agent works. */
  draftKey?: string
  /** What the box starts with when nothing is kept under `draftKey`: the note being reworded. */
  initialText?: string | undefined
  /** `phone`: the text and a round send button on one row; the card around it closes it. */
  look?: 'card' | 'phone'
}

const MAX_TEXT_HEIGHT = 176

/**
 * Where the browser sizes a box to its text (`field-sizing`), it does so only when the text needs
 * it. Setting the height by hand lays out the whole diff around the box on every key.
 */
const isSizedByBrowser = () => typeof CSS !== 'undefined' && CSS.supports('field-sizing', 'content')

const fitHeight = (node: HTMLTextAreaElement) => {
  if (isSizedByBrowser()) {
    return
  }

  node.style.height = 'auto'
  node.style.height = `${String(Math.min(node.scrollHeight, MAX_TEXT_HEIGHT))}px`
}

const focusAtEnd = (node: HTMLTextAreaElement) => {
  node.focus()
  node.setSelectionRange(node.value.length, node.value.length)
}

const LOOKS = {
  card: {
    form: 'grid cursor-text gap-2 rounded-xl border border-border bg-composer px-3 pt-2.5 pb-2 transition-colors duration-150 ease-out focus-within:border-muted-foreground hover:border-subtle',
    text: 'field-sizing-content max-h-44 min-h-6 resize-none overflow-y-auto bg-transparent text-sm/6 text-foreground outline-none placeholder:text-subtle',
  },
  phone: {
    form: 'flex cursor-text flex-wrap items-end gap-1',
    text: 'field-sizing-content max-h-44 min-h-6 min-w-0 flex-1 resize-none overflow-y-auto bg-transparent pb-2.5 text-base text-foreground outline-none placeholder:text-subtle',
  },
} as const

/** A phone's send button: a round accent circle inside a 44px target. */
const PhoneSend = ({ isDisabled, label }: { isDisabled: boolean; label: string }) => (
  <button
    aria-label={label}
    className='grid size-11 shrink-0 press place-items-center disabled:opacity-40'
    disabled={isDisabled}
    type='submit'
  >
    <span className='grid size-8.5 place-items-center rounded-full bg-accent text-accent-foreground'>
      <ArrowUp aria-hidden className='size-4.5' strokeWidth={2.5} />
    </span>
  </button>
)

const focusedOnce = new WeakSet<HTMLTextAreaElement>()

const attachText =
  (textRef: RefObject<HTMLTextAreaElement | null>, isFocused: boolean) =>
  (node: HTMLTextAreaElement | null) => {
    textRef.current = node

    if (node === null) {
      return
    }

    fitHeight(node)

    // Once per box: a box drawn again (with its draft) takes the focus back, a typed one keeps it.
    if (isFocused && !focusedOnce.has(node)) {
      focusedOnce.add(node)
      focusAtEnd(node)
    }
  }

/** On a phone Return breaks a line and the send button sends, as in Messages; elsewhere Enter sends. */
const isSendKey = (event: KeyboardEvent<HTMLTextAreaElement>) =>
  ((event.ctrlKey || event.metaKey) && event.key === 's') ||
  (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && !isPhone())

const answerKey =
  ({ submit, cancel }: { submit: () => Promise<void>; cancel: (() => void) | undefined }) =>
  (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (isSendKey(event)) {
      event.preventDefault()
      void submit()
    }

    if (event.key === 'Escape') {
      cancel?.()
    }
  }

const useReader = (
  { draftKey, isTheirs = false, submitLabel, onSubmit: handleSubmit }: CommentFormProps,
  textRef: RefObject<HTMLTextAreaElement | null>,
) => {
  const readerKey = `reader:${draftKey ?? ''}`

  const [reader, setReader] = useState<Reader>(() =>
    readDraft(readerKey) === 'agent' ? 'agent' : 'author',
  )

  const send = async (body: string) => {
    const sent = await handleSubmit(body, isTheirs ? reader : undefined)

    if (sent && isTheirs) {
      writeDraft(readerKey, '')
    }

    return sent
  }

  const choose = (option: Reader) => {
    setReader(option)
    writeDraft(readerKey, option)
    textRef.current?.focus()
  }

  return {
    choice: isTheirs ? <ReaderChoice reader={reader} onChoose={choose} /> : null,
    label: isTheirs ? READERS[reader] : submitLabel,
    send,
  }
}

const ReaderChoice = ({
  reader,
  onChoose: handleChoose,
}: {
  reader: Reader
  onChoose: (option: Reader) => void
}) => (
  <fieldset className='flex w-full gap-1 text-xs' aria-label='Who should read this comment?'>
    {(['author', 'agent'] as const).map((option) => (
      <button
        key={option}
        type='button'
        aria-pressed={reader === option}
        className='min-h-11 flex-1 rounded-lg px-2 text-muted-foreground hover:bg-wash aria-pressed:bg-accent aria-pressed:text-accent-foreground sm:min-h-8'
        onClick={() => {
          handleChoose(option)
        }}
      >
        {READERS[option]}
      </button>
    ))}
  </fieldset>
)

const CommentForm = (props: CommentFormProps) => {
  const {
    placeholder,
    isFocused = false,
    onCancel: handleCancel,
    draftKey,
    initialText,
    look = 'card',
  } = props

  const textRef = useRef<HTMLTextAreaElement | null>(null)
  const { choice, label, send } = useReader(props, textRef)

  const { text, setText, canSend, submit, paste } = useComposer(send, {
    draftKey,
    initialText,
  })

  const isPhoneLook = look === 'phone'
  const isOnPhone = useIsPhone()

  const actionsRef = useRef<HTMLDivElement | null>(null)

  return (
    <form
      className={LOOKS[look].form}
      onPointerDown={(event) => {
        const isBox = event.target === event.currentTarget || event.target === actionsRef.current

        if (isBox && textRef.current !== null) {
          event.preventDefault()
          focusAtEnd(textRef.current)
        }
      }}
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      {choice}
      <textarea
        aria-label={placeholder}
        className={LOOKS[look].text}
        enterKeyHint={isOnPhone ? 'enter' : 'send'}
        onChange={(event) => {
          setText(event.target.value)
          fitHeight(event.target)
        }}
        onKeyDown={answerKey({ submit, cancel: handleCancel })}
        onPaste={paste}
        placeholder={placeholder}
        ref={attachText(textRef, isFocused)}
        rows={1}
        value={text}
      />
      {isPhoneLook ? <PhoneSend isDisabled={!canSend} label={label} /> : null}
      <div
        className={isPhoneLook ? 'hidden' : 'flex items-center justify-end gap-2'}
        ref={actionsRef}
      >
        {handleCancel === undefined ? null : (
          <IconButton
            label='Cancel'
            onClick={handleCancel}
            shortcut={SHORTCUTS.close}
            size='icon-tap'
            type='button'
          >
            <X />
          </IconButton>
        )}
        <IconButton
          disabled={!canSend}
          label={label}
          shortcut={SHORTCUTS.send}
          size='icon-tap'
          type='submit'
        >
          <CornerDownLeft />
        </IconButton>
      </div>
    </form>
  )
}

export { CommentForm }

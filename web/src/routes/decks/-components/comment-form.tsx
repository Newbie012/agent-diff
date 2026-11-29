import { ArrowUp, CornerDownLeft, X } from 'lucide-react'
import { useRef } from 'react'
import type { KeyboardEvent, RefObject } from 'react'

import { IconButton } from '@/components/icon-button'
import { SHORTCUTS } from '@/lib/shortcuts'

import { ComposerAttachments } from './composer-attachments'
import { useComposer } from './use-composer'

interface CommentFormProps {
  deck: string
  placeholder: string
  submitLabel: string
  isFocused?: boolean
  onSubmit: (body: string) => Promise<void>
  onCancel?: () => void
  /** Keeps what is typed across redraws (`draft-store`): the diff redraws as an agent works. */
  draftKey?: string
  /** `phone`: the text and a round send button on one row; the card around it closes it. */
  look?: 'card' | 'phone'
}

const MAX_TEXT_HEIGHT = 176

const fitHeight = (node: HTMLTextAreaElement) => {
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
    text: 'max-h-44 min-h-6 resize-none overflow-y-auto bg-transparent text-sm/6 text-foreground outline-none placeholder:text-subtle',
  },
  phone: {
    form: 'flex cursor-text flex-wrap items-end gap-1',
    text: 'max-h-44 min-h-6 min-w-0 flex-1 resize-none overflow-y-auto bg-transparent pb-2.5 text-base text-foreground outline-none placeholder:text-subtle',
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

const isSendKey = (event: KeyboardEvent<HTMLTextAreaElement>) =>
  ((event.ctrlKey || event.metaKey) && event.key === 's') ||
  (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing)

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

const CommentForm = ({
  deck,
  placeholder,
  submitLabel,
  isFocused = false,
  onSubmit: handleSubmit,
  onCancel: handleCancel,
  draftKey,
  look = 'card',
}: CommentFormProps) => {
  const { text, setText, attachments, remove, canSend, submit, paste } = useComposer(
    deck,
    handleSubmit,
    draftKey,
  )

  const isPhone = look === 'phone'

  const textRef = useRef<HTMLTextAreaElement | null>(null)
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
      <ComposerAttachments attachments={attachments} onRemove={remove} />
      <textarea
        aria-label={placeholder}
        className={LOOKS[look].text}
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
      {isPhone ? <PhoneSend isDisabled={!canSend} label={submitLabel} /> : null}
      <div className={isPhone ? 'hidden' : 'flex items-center justify-end gap-2'} ref={actionsRef}>
        {handleCancel === undefined ? null : (
          <IconButton
            label='Cancel'
            onClick={handleCancel}
            shortcut={SHORTCUTS.close}
            size='icon-sm'
            type='button'
          >
            <X />
          </IconButton>
        )}
        <IconButton
          disabled={!canSend}
          label={submitLabel}
          shortcut={SHORTCUTS.send}
          size='icon-sm'
          type='submit'
        >
          <CornerDownLeft />
        </IconButton>
      </div>
    </form>
  )
}

export { CommentForm }

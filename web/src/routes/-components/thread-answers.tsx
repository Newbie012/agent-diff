import { CornerDownLeft } from 'lucide-react'

import { Kbd } from '@/components/ui/kbd'
import { useWindowEvent } from '@/hooks/use-window-event'
import { isOverlayOpen, isTyping } from '@/lib/shortcuts'
import type { PlacedThread } from '@/lib/threads'
import { cn } from '@/lib/utils'

import type { LineThreadProps } from './line-thread'
import { getCardStand } from './thread-head'

const RECOMMENDED = /\s*\(recommended\)\s*$/iu

/** About how many characters fit across one row of answers in a 380px card. */
const ROW_CHARS = 40
/** What each answer's key, padding and hairline take from that row, in characters. */
const ANSWER_CHROME_CHARS = 4
const MAX_ONE_ROW = 4

interface Answer {
  label: string
  isRecommended: boolean
}

/** The answers the agent offered, while its question is the newest word on the thread. */
const getOfferedChoices = ({ root, replies }: PlacedThread) => {
  const newest = replies.at(-1)

  return getCardStand(root, replies) === 'asked' && newest?.author === 'claude'
    ? (newest.choices ?? [])
    : []
}

const readAnswers = (choices: readonly string[]): Answer[] =>
  choices.map((choice) => ({
    label: choice.replace(RECOMMENDED, ''),
    isRecommended: RECOMMENDED.test(choice),
  }))

const isOneRow = (answers: readonly Answer[]) =>
  answers.length <= MAX_ONE_ROW &&
  answers.every(
    (answer) =>
      !answer.isRecommended &&
      answer.label.length <= Math.floor(ROW_CHARS / answers.length) - ANSWER_CHROME_CHARS,
  )

const getKeyedAnswer = (event: KeyboardEvent, answers: readonly Answer[]) => {
  const isFree =
    !event.defaultPrevented &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.altKey &&
    !isTyping(event.target) &&
    !isOverlayOpen() &&
    document.querySelector('[role="dialog"]') === null &&
    (document.activeElement?.closest('[data-owns-keys]') ?? null) !== null

  return isFree && /^[1-9]$/u.test(event.key) ? answers[Number(event.key) - 1] : undefined
}

interface AnswerButtonProps {
  answer: Answer
  index: number
  isLarge: boolean
  isSegment: boolean
  onPick: (label: string) => void
}

const AnswerButton = ({ answer, index, isLarge, isSegment, onPick }: AnswerButtonProps) => (
  <button
    className={cn(
      'group flex min-w-0 items-start gap-2 text-start outline-none hover:bg-secondary/50 focus-visible:bg-secondary/50',
      isLarge ? 'min-h-11 px-3 py-2.5 text-base' : 'px-2 py-1.5 text-sm',
      isSegment
        ? 'flex-1 border-s border-border first:border-s-0'
        : 'border-t border-border first:border-t-0',
    )}
    onClick={() => {
      onPick(answer.label)
    }}
    type='button'
  >
    {isLarge ? null : <Kbd>{index + 1}</Kbd>}
    <span className='grid min-w-0 flex-1'>
      <span className='wrap-anywhere'>{answer.label}</span>
      {answer.isRecommended ? (
        <span className={cn('text-success', isLarge ? 'text-sm' : 'text-xs')}>Recommended</span>
      ) : null}
    </span>
    {isLarge || isSegment ? null : (
      <CornerDownLeft
        aria-hidden
        className='mt-0.75 size-3.5 shrink-0 text-transparent transition-colors duration-150 group-hover:text-muted-foreground group-focus-visible:text-muted-foreground'
      />
    )}
  </button>
)

interface AnswersProps {
  choices: readonly string[]
  isKeyed: boolean
  isLarge: boolean
  onPick: (label: string) => void
}

/** One group of answers: rows that wrap, or one segmented row when every answer is short. */
const Answers = ({ choices, isKeyed, isLarge, onPick }: AnswersProps) => {
  const answers = readAnswers(choices)
  const isSegmented = !isLarge && isOneRow(answers)

  useWindowEvent('keydown', (event) => {
    const answer = isKeyed ? getKeyedAnswer(event, answers) : undefined

    if (answer !== undefined) {
      event.preventDefault()
      onPick(answer.label)
    }
  })

  return (
    <fieldset
      aria-label='Answers'
      className={cn(
        'min-w-0 overflow-hidden border border-border bg-background',
        isLarge ? 'rounded-xl' : 'ms-5.5 rounded-md',
        isSegmented ? 'flex' : 'grid',
      )}
    >
      {answers.map((answer, index) => (
        <AnswerButton
          answer={answer}
          index={index}
          isLarge={isLarge}
          isSegment={isSegmented}
          key={answer.label}
          onPick={onPick}
        />
      ))}
    </fieldset>
  )
}

/**
 * The answers the agent offered with its question. A click sends one as your reply, and on the
 * thread the diff cursor is in, so does its number key.
 */
const OfferedAnswers = ({
  props,
  isLarge = false,
}: {
  props: LineThreadProps
  isLarge?: boolean
}) => {
  const choices = getOfferedChoices(props.thread)

  return choices.length === 0 ? null : (
    <Answers
      choices={choices}
      isKeyed={!isLarge && props.isCurrent === true}
      isLarge={isLarge}
      onPick={(label) => {
        void props.actions.handleReply(props.thread.root, label)
      }}
    />
  )
}

export { getOfferedChoices, OfferedAnswers }

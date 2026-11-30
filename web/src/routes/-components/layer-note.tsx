import { Fragment } from 'react'

import type { LayerIntro } from '@/lib/layer-prose'
import { cn } from '@/lib/utils'

/**
 * Names from code inside prose: `backticks`, camelCase and PascalCase words, `?query=`,
 * `@Decorator`, HTTP verbs, paths and file names. Each is set in mono so the eye can find it.
 */
const CODE_WORD =
  /(?<code>`[^`]+`|\?\w+=|@[A-Z]\w+|\b(?:GET|POST|PUT|PATCH|DELETE)\b|\b[a-z]+[A-Z]\w*|\b[A-Z][a-z\d]+[A-Z]\w*|(?:[\w.:-]*\/)+[\w.:-]+|\b[\w-]+\.(?:ts|tsx|js|json|md|ya?ml)\b)/u

/** Splitting on a captured pattern puts every match at an odd index. */
const EVERY_OTHER = 2

/** A dot or a slash ends each piece, so a line may break after it. */
const AFTER_JOINT = /(?<=[./])/u
const ENDS_IN_JOINT = /[./]$/u
const STARTS_NAME = /^[a-z_$]/iu

/**
 * Text that may break after a dot or a slash that a name goes on after, as in
 * `Queue.canResend` or `src/invites`, before it breaks anywhere else. `next` is the text that
 * follows, in the next run.
 */
const Jointed = ({ text, next }: { text: string; next: string }) =>
  text.split(AFTER_JOINT).map((piece, at, pieces) => (
    <Fragment key={`${String(at)}:${piece}`}>
      {piece}
      {ENDS_IN_JOINT.test(piece) && STARTS_NAME.test(pieces[at + 1] ?? next) ? <wbr /> : null}
    </Fragment>
  ))

/**
 * Prose with its names from code in mono; `isChipped` sets them on a tint, as a note over code.
 * A name, a path or a link too long for its line breaks rather than pushing past its box.
 */
const Words = ({ text, isChipped = false }: { text: string; isChipped?: boolean }) => {
  const runs = text
    .split(CODE_WORD)
    .map((part, at) =>
      at % EVERY_OTHER === 1
        ? { isCode: true, text: part.replaceAll('`', '') }
        : { isCode: false, text: part },
    )

  return (
    <span className='wrap-anywhere'>
      {runs.map((run, at) => {
        const next = runs.slice(at + 1).find((each) => each.text !== '')?.text ?? ''

        return run.isCode ? (
          <code
            className={isChipped ? 'note-code' : 'font-mono text-foreground'}
            key={`${String(at)}:${run.text}`}
          >
            <Jointed next={next} text={run.text} />
          </code>
        ) : (
          <Jointed key={`${String(at)}:${run.text}`} next={next} text={run.text} />
        )
      })}
    </span>
  )
}

/** A file has a note of its own: three lines of text, not a speech bubble, which means comments. */
const NoteGlyph = ({ className }: { className: string }) => (
  <svg
    aria-hidden
    className={className}
    fill='none'
    stroke='currentColor'
    strokeLinecap='round'
    strokeWidth={1.3}
    viewBox='0 0 14 14'
  >
    <path d='M3 4h8M3 7h8M3 10h5' />
  </svg>
)

/**
 * The open layer's lead in the rail: the intro's first sentence only. The rest of the intro opens
 * over the layer's first file, where it is read; a click goes there. A ticket's part sets its lead
 * under the part's title.
 */
const LayerLead = ({
  intro,
  isPart = false,
  isIntroShown,
  onOpenIntro,
}: {
  intro: Pick<LayerIntro, 'lead'> | null
  isPart?: boolean
  isIntroShown: boolean
  onOpenIntro: () => void
}) =>
  intro === null ? null : (
    <button
      className={cn(
        'mt-0.5 mb-1 grid w-full gap-0.5 rounded-md py-1.5 pe-2 text-start text-ui text-muted-foreground hover:bg-row-hover hover:text-foreground max-md:text-sm',
        isPart ? 'ps-10.5' : 'ps-8',
      )}
      onClick={onOpenIntro}
      type='button'
    >
      <span>
        <Words text={intro.lead} />
      </span>
      <span className='text-xs text-subtle'>
        {isIntroShown ? 'Intro is open' : 'Read the intro'}
      </span>
    </button>
  )

export { LayerLead, NoteGlyph, Words }

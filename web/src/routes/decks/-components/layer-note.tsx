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

/** Prose with its names from code in mono; `isChipped` sets them on a tint, as a note over code. */
const Words = ({ text, isChipped = false }: { text: string; isChipped?: boolean }) =>
  text.split(CODE_WORD).map((part, at) =>
    at % EVERY_OTHER === 1 ? (
      <code
        className={isChipped ? 'note-code' : 'font-mono text-foreground'}
        key={`${String(at)}:${part}`}
      >
        {part.replaceAll('`', '')}
      </code>
    ) : (
      part
    ),
  )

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

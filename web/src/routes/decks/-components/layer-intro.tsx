import { useReviewPrefs } from '@/hooks/use-review-prefs'
import { getFileNotes, getIntro, unbold } from '@/lib/layer-prose'
import type { LayerIntro } from '@/lib/layer-prose'
import { setIntroFolded, setReviewPrefs } from '@/lib/review-prefs-store'
import { fileKey, getLayerAt } from '@/lib/review-tree'
import type { LayerProse, RenderedReview, ReviewLayer } from '@/lib/view-types'

import { LayerLead, NoteGlyph, Words } from './layer-note'
import { shortCount } from './line-counts'
import type { ReviewState } from './review-state'

/** An agent may number its titles (`3. Engine shell`); the card says the number already. */
const NUMBERED = /^\d+\.\s*/u

/** A layer's intro is folded per branch and layer, so a new order's layer opens fresh. */
const getIntroKey = (block: RenderedReview, layer: ReviewLayer) => `${block.branch}|${layer.title}`

/** The layer the rail reads in, when it reads by layers and the layer is one the agent wrote. */
const getOpenLayer = (block: RenderedReview, state: ReviewState) => {
  const index = state.isLayered ? getLayerAt(state.cursor) : null
  const layer = index === null ? undefined : block.layers[index]

  return layer === undefined || layer.isRemainder || index === null ? null : { index, layer }
}

/** Where the layer's intro is read: the file adiff places it at, else its first file in the diff. */
const getFirstFile = (block: RenderedReview, layer: ReviewLayer) => {
  const placed = getIntro(layer)?.path

  return block.files.some((file) => file.path === placed)
    ? placed
    : layer.files.find((path) => block.files.some((file) => file.path === path))
}

interface Facts {
  index: number
  count: number
  layers: number
  added: number
  noted: number
}

const getFacts = (block: RenderedReview, layer: ReviewLayer, index: number): Facts => {
  const files = block.files.filter((file) => layer.files.includes(file.path))

  return {
    index,
    count: files.length,
    layers: block.layers.filter((one) => !one.isRemainder).length,
    added: layer.added,
    noted: files.filter((file) => getFileNotes(layer, file.path).length > 0).length,
  }
}

const Points = ({ points }: { points: string[] }) =>
  points.length === 0 ? null : (
    <ul className='m-0 grid list-none gap-1.25 p-0'>
      {points.map((point) => (
        <li
          className='flex gap-2.5 text-sm text-pretty text-muted-foreground max-md:text-base'
          key={point}
        >
          <span aria-hidden className='mt-2.25 size-1 shrink-0 rounded-full bg-subtle' />
          <span>
            <Words isChipped text={point} />
          </span>
        </li>
      ))}
    </ul>
  )

/** The intro beside it: how to read the layer, what it holds, and folding it away. */
const IntroSide = ({
  intro,
  facts,
  onFold,
}: {
  intro: LayerIntro
  facts: Facts
  onFold: () => void
}) => (
  <div className='flex flex-col gap-3.5 border-s border-border ps-5 max-md:border-s-0 max-md:border-t max-md:ps-0 max-md:pt-4'>
    {intro.howTo.length === 0 ? null : (
      <div>
        <p className='m-0 mb-1 text-xs text-subtle'>How to read it</p>
        {intro.howTo.map((line) => (
          <p className='m-0 text-sm text-foreground max-md:text-base' key={line}>
            <Words isChipped text={line} />
          </p>
        ))}
      </div>
    )}
    <p className='m-0 grid gap-0.75 text-xs text-muted-foreground tabular-nums'>
      <span>
        {`${String(facts.count)} files · `}
        <span className='text-sign-add'>{`+${shortCount(facts.added)}`}</span>
      </span>
      <span>{`${String(facts.noted)} of ${String(facts.count)} files have a note`}</span>
    </p>
    <button
      className='inline-flex h-7.5 press items-center self-start rounded-md bg-foreground/9 px-3 text-ui font-medium hover:bg-foreground/14 max-md:h-12 max-md:justify-center max-md:self-stretch max-md:text-base'
      onClick={onFold}
      type='button'
    >
      Got it
    </button>
  </div>
)

/** A layer's intro, over its first file: read once, as the layer starts, then folded to a line. */
const IntroCard = ({
  layer,
  intro,
  facts,
  onFold,
}: {
  layer: ReviewLayer
  intro: LayerIntro
  facts: Facts
  onFold: () => void
}) => (
  <section
    aria-label={`Layer ${String(facts.index + 1)} intro`}
    className='mx-5 mt-4 layer-intro animate-enter rounded-xl border border-border bg-wash px-5 pt-4.5 pb-4 max-md:mx-3 max-md:mt-3 max-md:p-4'
  >
    <div className='grid max-w-155 content-start gap-2'>
      <p className='m-0 text-xs text-subtle tabular-nums'>
        {`Layer ${String(facts.index + 1)} of ${String(facts.layers)}`}
      </p>
      <h2 className='m-0 text-lg font-semibold tracking-tight text-balance'>
        {layer.title.replace(NUMBERED, '')}
      </h2>
      <p className='m-0 mb-0.5 text-base text-foreground max-md:text-base'>
        <Words isChipped text={intro.lead} />
      </p>
      <Points points={intro.points} />
    </div>
    <IntroSide facts={facts} intro={intro} onFold={onFold} />
  </section>
)

/** A folded intro: one line that opens it again. */
const IntroStrip = ({
  layer,
  intro,
  index,
  onOpen,
}: {
  layer: ReviewLayer
  intro: LayerIntro
  index: number
  onOpen: () => void
}) => (
  <div className='px-5 pt-3 max-md:px-3'>
    <button
      className='flex h-9 w-full items-center gap-2.5 rounded-lg border border-border bg-wash px-3 text-start text-ui text-muted-foreground hover:bg-row-hover hover:text-foreground max-md:h-11'
      onClick={onOpen}
      type='button'
    >
      <span className='font-mono text-xs text-subtle'>{String(index + 1)}</span>
      <b className='font-medium whitespace-nowrap text-foreground'>
        {layer.title.replace(NUMBERED, '').split(':')[0]}
      </b>
      <span className='min-w-0 flex-1 truncate'>{intro.lead}</span>
      <span className='text-xs whitespace-nowrap text-subtle'>Show intro</span>
    </button>
  </div>
)

/** Where adiff places a piece: before a line, or after the last line it explains. */
const getPlaceSaid = (piece: LayerProse) =>
  `${piece.after ? 'After' : 'Before'} line ${String(piece.line)}`

/** What the layer's note says in this file, right above its code, each piece at its line. */
const FileNoteBox = ({ notes }: { notes: LayerProse[] }) => (
  <aside
    aria-label='Note on this file'
    className='mx-5 mt-3 grid file-note animate-enter gap-2 rounded-lg bg-foreground/4.5 px-4 pt-3 pb-3.25 max-md:mx-3'
  >
    {notes.map((piece) => (
      <div key={`${String(piece.line)}:${String(piece.after)}:${piece.markdown}`}>
        <p className='m-0 mb-1 flex items-center gap-1.5 font-mono text-2xs text-subtle'>
          <NoteGlyph className='size-3 shrink-0' />
          {getPlaceSaid(piece)}
        </p>
        <p className='m-0 max-w-160 text-sm text-pretty max-md:text-base'>
          <Words isChipped text={unbold(piece.markdown.trim())} />
        </p>
      </div>
    ))}
  </aside>
)

/** The intro over the layer's first file: the card, or the line it folds to. */
const IntroPart = ({
  block,
  layer,
  index,
}: {
  block: RenderedReview
  layer: ReviewLayer
  index: number
}) => {
  const { introsFolded } = useReviewPrefs()
  const intro = getIntro(layer)
  const key = getIntroKey(block, layer)

  if (intro === null) {
    return null
  }

  return introsFolded.includes(key) ? (
    <IntroStrip
      index={index}
      intro={intro}
      layer={layer}
      onOpen={() => {
        setIntroFolded(key, false)
      }}
    />
  ) : (
    <IntroCard
      facts={getFacts(block, layer, index)}
      intro={intro}
      layer={layer}
      onFold={() => {
        setIntroFolded(key, true)
      }}
    />
  )
}

/**
 * The layer's note where it is read: its intro over the layer's first file, and each file's own
 * note over that file's code. The rail keeps only the intro's first sentence.
 */
const LayerNotes = ({
  block,
  state,
  path,
}: {
  block: RenderedReview
  state: ReviewState
  path: string
}) => {
  const { isNoted } = useReviewPrefs()
  const open = getOpenLayer(block, state)
  const notes = open === null ? [] : getFileNotes(open.layer, path)

  return !isNoted || open === null ? null : (
    <>
      {getFirstFile(block, open.layer) === path ? (
        <IntroPart block={block} index={open.index} layer={open.layer} />
      ) : null}
      {notes.length === 0 ? null : <FileNoteBox notes={notes} />}
    </>
  )
}

/** The open layer's lead in the rail; a click opens the whole intro over the layer's first file. */
const RailLead = ({
  block,
  index,
  selected,
  onPickFile,
}: {
  block: RenderedReview
  index: number
  selected: string
  onPickFile: (key: string, path: string) => void
}) => {
  const { isNoted, introsFolded } = useReviewPrefs()
  const layer = block.layers[index]
  const first = layer === undefined ? undefined : getFirstFile(block, layer)

  const isShown =
    layer !== undefined &&
    isNoted &&
    !introsFolded.includes(getIntroKey(block, layer)) &&
    selected === first

  return (
    <LayerLead
      isIntroShown={isShown}
      layer={layer}
      onOpenIntro={() => {
        if (layer !== undefined && first !== undefined) {
          setIntroFolded(getIntroKey(block, layer), false)
          setReviewPrefs({ isNoted: true })
          onPickFile(fileKey(index, first), first)
        }
      }}
    />
  )
}

export { LayerNotes, RailLead }

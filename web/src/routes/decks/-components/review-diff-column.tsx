import type { RenderedReviewFile } from '@/lib/view-types'

import { DiffFile } from './diff-file'
import type { DiffFileProps, FileSelection } from './diff-file'
import { FileSince, LayerNotes, ReviewImage } from './review-diff-notes'
import { TypeHoverCard } from './type-hover-card'
import { useCodeHover } from './use-code-hover'
import { useFolds } from './use-fold-open'
import type { useReviewComments } from './use-review-comments'
import type { ReviewPaneProps, useReviewModel } from './use-review-model'
import { useRowMarks } from './use-row-marks'
import { useScope } from './use-scope'

const ReviewFailure = ({
  failure,
  onDismiss: handleDismiss,
}: {
  failure: string | null
  onDismiss: () => void
}) =>
  failure === null ? null : (
    <p
      className='m-0 flex items-start justify-between gap-3 border-b border-border px-3 py-2 text-sm text-destructive'
      role='alert'
    >
      <span>{failure}</span>
      <button
        className='shrink-0 text-subtle hover:text-foreground'
        onClick={handleDismiss}
        type='button'
      >
        Dismiss
      </button>
    </p>
  )

interface Failing {
  failure: string | null
  handleDismissFailure: () => void
}

/** What did not happen: a comment, a mark or an act adiff turned down. */
const Failures = ({ from }: { from: Failing[] }) =>
  from.map((one, at) =>
    one.failure === null ? null : (
      <ReviewFailure
        failure={one.failure}
        key={`${String(at)}:${one.failure}`}
        onDismiss={one.handleDismissFailure}
      />
    ),
  )

const KIND_SAID: Record<RenderedReviewFile['status'], string> = {
  added: 'New file',
  modified: 'Changed',
  deleted: 'Deleted file',
  renamed: 'Renamed',
  copied: 'Copied',
}

/** A phone's line above the code: how much changed and what kind of change it is. */
const PhoneFileSaid = ({
  file,
  counts,
}: {
  file: RenderedReviewFile
  counts: { added: number; removed: number }
}) => (
  <p className='m-0 flex gap-2 px-4 pt-1 pb-2.5 text-ui text-muted-foreground tabular-nums md:hidden'>
    <span className='font-mono text-sign-add'>{`+${String(counts.added)}`}</span>
    {counts.removed > 0 ? (
      <span className='font-mono text-sign-del'>{`−${String(counts.removed)}`}</span>
    ) : null}
    <span>{KIND_SAID[file.status]}</span>
  </p>
)

/**
 * A file git paired with one the branch removes, same content: nothing to read but where it came
 * from. Git pairs by content, so the other file may be another package's boilerplate.
 */
const MovedUnchanged = ({ file }: { file: RenderedReviewFile }) =>
  (file.status === 'renamed' || file.status === 'copied') &&
  file.added === 0 &&
  file.removed === 0 ? (
    <p className='m-0 px-5 py-4 text-sm text-muted-foreground max-md:px-4'>
      {`${file.status === 'renamed' ? 'Moved' : 'Copied'} from `}
      <code className='font-mono text-foreground'>{file.previousPath}</code>
      {' with no changes: git paired the two files because their content is the same.'}
    </p>
  ) : null

/** What sits between the file's header and its code: the layer's words, and a move with nothing in it. */
const FileLead = ({
  block,
  file,
  state,
}: {
  block: ReviewPaneProps['block']
  file: RenderedReviewFile
  state: ReviewPaneProps['state']
}) => (
  <>
    <LayerNotes block={block} path={file.path} state={state} />
    <MovedUnchanged file={file} />
  </>
)

interface DiffColumnProps {
  headActions: DiffFileProps['headActions']
  props: ReviewPaneProps
  selection: FileSelection | null
  acts: { failure: string | null; handleDismissFailure: () => void }
  file: RenderedReviewFile | undefined
  whole: RenderedReviewFile | undefined
  comments: ReturnType<typeof useReviewComments>
  marks: ReturnType<typeof useReviewModel>['marks']
  jump: { canJump: (path: string) => boolean; handleJump: (path: string, line: number) => void }
}

/** The since bar over the file, told the open layer when the rail reads by layers. */
const ColumnSince = ({
  props,
  file,
  marks,
}: Pick<DiffColumnProps, 'props' | 'marks'> & { file: RenderedReviewFile }) => (
  <FileSince
    cursor={props.state.isLayered ? props.state.cursor : null}
    getSince={marks.getSince}
    path={file.path}
    view={props.sinceView}
  />
)

const ReviewDiffColumn = ({
  props,
  file,
  whole,
  comments,
  marks,
  acts,
  selection,
  jump,
  headActions,
}: DiffColumnProps) => {
  const { block, deck, view, state } = props
  const code = useCodeHover({ deck, point: view.id, branch: block.branch, file })
  const scope = useScope({ props, file, whole })
  const { editorFolder, counts, ...rowMarks } = useRowMarks(props, file)
  const { openFold, toggleRun } = useFolds(props)

  const isShown = file !== undefined && selection !== null && props.isFileLoaded(file.path)

  return (
    <div
      className='min-h-0 min-w-0 review-diff'
      data-editor-folder={editorFolder ?? undefined}
      data-review-diff
      key={state.selected}
      ref={(node) => {
        scope.setContainer(node)

        if (node !== null && isShown) {
          props.onDiffShown(node, file)
        }
      }}
    >
      {isShown ? (
        <>
          <Failures from={[comments, marks, acts]} />
          <ColumnSince file={file} marks={marks} props={props} />
          <PhoneFileSaid counts={counts} file={file} />
          <ReviewImage block={block} deck={deck} file={file} point={view.id} />
          {/* A phone sends a tap as a mouse move first, so a tap on a name shows its type too. */}
          <div onMouseLeave={code.hover.handleLeave} onMouseMove={code.handleMove}>
            <DiffFile
              {...rowMarks}
              headActions={headActions}
              isFramed={false}
              lead={<FileLead block={block} file={file} state={state} />}
              counts={counts}
              onOpenFold={openFold}
              onToggleRun={toggleRun}
              actions={comments.actions}
              deck={deck}
              file={file}
              onCodeScroll={scope.handleCodeScroll}
              rowsRef={scope.setGrid}
              scope={scope.stack}
              live={comments.live}
              revision={comments.revision}
              cursorRow={state.focus === 'diff' ? state.row : null}
              isWrapped={state.isWrapped}
              selection={selection}
            />
          </div>
          <TypeHoverCard
            canJump={jump.canJump}
            isOpen={code.hover.isOpen}
            onClose={code.hover.handleClose}
            onEnter={code.hover.handleEnter}
            onJump={(path, line) => {
              code.hover.handleClose()
              jump.handleJump(path, line)
            }}
            onLeave={code.hover.handleLeave}
            shown={code.hover.shown}
          />
        </>
      ) : (
        <p className='m-0 p-3 text-sm text-subtle'>
          {block.error ?? (file === undefined ? 'No file selected' : `Reading ${file.path}…`)}
        </p>
      )}
    </div>
  )
}

export { ReviewDiffColumn }

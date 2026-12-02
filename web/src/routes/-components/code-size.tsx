import { showCodeSize } from '@/hooks/use-code-size'
import { useReviewPrefs } from '@/hooks/use-review-prefs'
import { CODE_SIZES, setReviewPrefs } from '@/lib/review-prefs-store'

const DIFF = '[data-review-diff]'
const ROW = '[data-review-row]'
const PERCENT = 100

/** The first row of the diff in view, and where it is, so a new size can leave it there. */
const findTopRow = () => {
  const diff = document.querySelector<HTMLElement>(DIFF)

  if (diff === null) {
    return null
  }

  const { top } = diff.getBoundingClientRect()

  const row = [...diff.querySelectorAll<HTMLElement>(ROW)].find(
    (one) => one.getBoundingClientRect().bottom > top,
  )

  return row === undefined ? null : { diff, row, at: row.getBoundingClientRect().top }
}

/** Sets the code's size, keeping the line at the top of the diff where it was. */
const resize = (px: number) => {
  const kept = findTopRow()

  showCodeSize(px)

  if (kept !== null) {
    kept.diff.scrollTop += kept.row.getBoundingClientRect().top - kept.at
  }

  setReviewPrefs({ codeSize: px })
}

/** The slider itself: a range input that sets the code's size, filled up to its value. */
const CodeSizeSlider = ({ id }: { id: string }) => {
  const { codeSize } = useReviewPrefs()

  return (
    <input
      aria-label='Code size'
      aria-valuetext={`${String(codeSize)} pixels`}
      className='code-size-range min-w-0 flex-1'
      id={id}
      max={CODE_SIZES.max}
      min={CODE_SIZES.min}
      ref={(node) => {
        const share = (codeSize - CODE_SIZES.min) / (CODE_SIZES.max - CODE_SIZES.min)

        node?.style.setProperty('--fill', `${String(share * PERCENT)}%`)
      }}
      onChange={(event) => {
        resize(Number(event.currentTarget.value))
      }}
      step={1}
      type='range'
      value={codeSize}
    />
  )
}

/** A slider for the code's size, between a small and a large A, as a reader's text size is set. */
const CodeSizeRow = () => (
  <li>
    <label className='flex min-h-14 items-center gap-3 px-3.5' htmlFor='code-size-sheet'>
      <span className='sr-only'>Code size</span>
      <span aria-hidden className='w-4 text-center text-xs text-muted-foreground'>
        A
      </span>
      <CodeSizeSlider id='code-size-sheet' />
      <span aria-hidden className='w-4 text-center text-lg text-muted-foreground'>
        A
      </span>
    </label>
  </li>
)

export { CodeSizeRow, CodeSizeSlider }

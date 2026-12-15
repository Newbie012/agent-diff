import { setAppearance, useAppearance } from '@/lib/appearance'
import { CODE_SIZES } from '@/lib/review-prefs-store'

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

  setAppearance('code-size', px === CODE_SIZES.start ? undefined : px)

  if (kept !== null) {
    kept.diff.scrollTop += kept.row.getBoundingClientRect().top - kept.at
  }
}

interface SliderProps {
  id?: string
  label: string
  min: number
  max: number
  step: number
  value: number
  unit: string
  onChange: (value: number) => void
}

const SizeSlider = ({ id, label, min, max, step, value, unit, onChange }: SliderProps) => (
  <input
    aria-label={label}
    aria-valuetext={`${String(value)} ${unit}`}
    className='code-size-range min-w-0 flex-1'
    id={id}
    max={max}
    min={min}
    ref={(node) => {
      const share = (value - min) / (max - min)

      node?.style.setProperty('--fill', `${String(share * PERCENT)}%`)
    }}
    onChange={(event) => {
      onChange(event.currentTarget.valueAsNumber)
    }}
    step={step}
    type='range'
    value={value}
  />
)

const CodeSizeSlider = ({ id }: { id: string }) => {
  const codeSize = Number(useAppearance()['code-size'] ?? CODE_SIZES.start)

  return (
    <SizeSlider
      id={id}
      label='Code size'
      min={CODE_SIZES.min}
      max={CODE_SIZES.max}
      step={1}
      value={codeSize}
      unit='pixels'
      onChange={resize}
    />
  )
}

const useCodeSizeSetting = () => {
  const codeSize = Number(useAppearance()['code-size'] ?? CODE_SIZES.start)

  return { codeSize, changed: codeSize !== CODE_SIZES.start }
}

const resetCodeSize = () => {
  resize(CODE_SIZES.start)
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

export { CodeSizeRow, CodeSizeSlider, resetCodeSize, SizeSlider, useCodeSizeSetting }

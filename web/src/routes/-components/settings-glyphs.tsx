import type { ReactNode } from 'react'

const Glyph = ({ children }: { children: ReactNode }) => (
  <svg
    aria-hidden
    className='size-3.75 shrink-0'
    fill='none'
    stroke='currentColor'
    strokeLinecap='round'
    strokeLinejoin='round'
    strokeWidth={1.75}
    viewBox='0 0 24 24'
  >
    {children}
  </svg>
)

/** A diff's mark: an added line over a line kept, for the review's own settings. */
const ReviewGlyph = () => (
  <Glyph>
    <path d='M12 3v10' />
    <path d='M7 8h10' />
    <path d='M6 19h12' />
  </Glyph>
)

/** A circle half filled, light against dark, for the page's look. */
const AppearanceGlyph = () => (
  <Glyph>
    <circle cx='12' cy='12' r='8.5' />
    <path d='M12 3.5a8.5 8.5 0 0 0 0 17Z' fill='currentColor' />
  </Glyph>
)

/** A keyboard, for the list of keys. */
const KeysGlyph = () => (
  <Glyph>
    <rect height='12' rx='2' width='19' x='2.5' y='6' />
    <path d='M6.5 10h.01M10 10h.01M13.5 10h.01M17 10h.01' />
    <path d='M8 14h8' />
  </Glyph>
)

export { AppearanceGlyph, KeysGlyph, ReviewGlyph }

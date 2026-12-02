/** The end of a name that always shows: enough for `alpha.227.md` or `-bar.test.ts`. */
const TAIL = 12

/**
 * A name that cuts in the middle, so the end that tells siblings apart stays. It fills the room
 * its row gives it, in a monospace font, as `name-head` counts the tail in `ch`.
 */
const CutName = ({ name }: { name: string }) =>
  name.length <= TAIL ? (
    <span className='name-fit'>{name}</span>
  ) : (
    <span className='name-fit'>
      <span className='name-head'>{name.slice(0, -TAIL)}</span>
      <span className='shrink-0'>{name.slice(-TAIL)}</span>
    </span>
  )

export { CutName }

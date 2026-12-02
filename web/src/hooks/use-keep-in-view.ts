import { useCallback, useEffect, useRef } from 'react'

/** Rows pinned at the top of the list (`data-pinned`) cover what scrolls under them. */
const getPinnedHeight = (container: HTMLElement, item: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>('[data-pinned]')]
    .filter((pinned) => pinned !== item)
    .reduce((sum, pinned) => sum + pinned.offsetHeight, 0)

/** Where the item and anything that arrives with it start and end, in the list's scroll space. */
const getSpan = (container: HTMLElement, item: HTMLElement) => {
  const origin = container.getBoundingClientRect().top - container.scrollTop
  const box = item.getBoundingClientRect()
  // Something that arrives with the item, such as the next layer's card, comes into view with it.
  const extra = container.querySelector<HTMLElement>('[data-keep-visible]')
  const extraBottom = extra === null ? 0 : extra.getBoundingClientRect().bottom - origin

  return { top: box.top - origin, bottom: Math.max(box.bottom - origin, extraBottom) }
}

/** A phone's floating bar covers the end of a list, which pads its bottom by the bar's height. */
const getBottomPadding = (container: HTMLElement) =>
  Number(getComputedStyle(container).paddingBottom.replace('px', '')) || 0

const scrollNearest = (container: HTMLElement, item: HTMLElement) => {
  const { top, bottom } = getSpan(container, item)
  const covered = getPinnedHeight(container, item)

  if (top - covered < container.scrollTop) {
    container.scrollTop = top - covered

    return
  }

  const shown = container.clientHeight - getBottomPadding(container)

  if (bottom > container.scrollTop + shown) {
    container.scrollTop = bottom - shown
  }
}

/**
 * Keeps the active item in view. A phone lays a hidden list out under another screen, at another
 * size, so `isShown` holds the scroll until the list shows again.
 */
export const useKeepInView = (activeKey: string, isShown = true) => {
  const containerRef = useRef<HTMLElement>(null)
  const items = useRef(new Map<string, HTMLElement>())

  useEffect(() => {
    const container = containerRef.current
    const item = items.current.get(activeKey)

    if (!container || !item || !isShown) {
      return
    }

    scrollNearest(container, item)
  }, [activeKey, isShown])

  const register = useCallback(
    (key: string) => (node: HTMLElement | null) => {
      if (node === null) {
        items.current.delete(key)

        return
      }

      items.current.set(key, node)
    },
    [],
  )

  return { containerRef, register }
}

export { getBottomPadding }

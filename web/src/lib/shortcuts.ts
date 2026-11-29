interface Shortcut {
  key: string
  isMod?: boolean
  keys: string[]
}

const SHORTCUTS = {
  previous: { key: 'ArrowLeft', keys: ['←'] },
  next: { key: 'ArrowRight', keys: ['→'] },
  nextOpen: { key: 'n', keys: ['N'] },
  copyLink: { key: 'l', keys: ['L'] },
  submit: { key: 'Enter', isMod: true, keys: ['⌘', '↵'] },
  send: { key: 'Enter', keys: ['↵'] },
  close: { key: 'Escape', keys: ['Esc'] },
  zoom: { key: 'z', keys: ['Z'] },
  search: { key: '/', keys: ['/'] },
} satisfies Record<string, Shortcut>

const EDITABLE = new Set(['INPUT', 'TEXTAREA', 'SELECT'])

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || EDITABLE.has(target.tagName))

const isOverlayOpen = () =>
  document.querySelector('[data-gallery], [data-review-zoom], [role="menu"]') !== null

const matches = (event: KeyboardEvent, shortcut: Shortcut) =>
  event.key.toLowerCase() === shortcut.key.toLowerCase() &&
  (shortcut.isMod === true) === (event.metaKey || event.ctrlKey) &&
  !event.altKey

export { isOverlayOpen, isTyping, matches, SHORTCUTS }
export type { Shortcut }

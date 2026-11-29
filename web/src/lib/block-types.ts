/** What a slide's media, take and wording blocks carry to the page. */
export interface RenderedMedia {
  kind: 'media'
  title: string | undefined
  shots: {
    label: string
    src: string
    alt: string
    width: number | undefined
    story: string | undefined
  }[]
}

export interface RenderedTake {
  kind: 'take'
  markdown: string
}

export interface WordSegment {
  op: 'same' | 'add' | 'del'
  text: string
}

export interface RenderedWordingRow {
  label: string | undefined
  segments: WordSegment[]
}

export interface RenderedWording {
  kind: 'wording'
  title: string | undefined
  rows: RenderedWordingRow[]
}

import ReactMarkdown, { defaultUrlTransform } from 'react-markdown'
import type { Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'

import { cn } from '@/lib/utils'

import { useOpenGallery } from './gallery'
import { MarkdownCell, MarkdownHeaderCell, MarkdownTable } from './markdown-table'
import { MarkdownLink } from './pull-link'

const SCOPE = '[data-gallery-scope]'

const toDeckSrc = (deck: string, src: string) =>
  src.startsWith('media/') ? `/decks/${deck}/files/${src}` : src

const MarkdownImage: NonNullable<Components['img']> = ({ src, alt }) => {
  const openGallery = useOpenGallery()
  const source = typeof src === 'string' ? src : ''

  return (
    <button
      className='my-1 block cursor-zoom-in rounded-sm hover-outline'
      onClick={(event) => {
        const scope = event.currentTarget.closest(SCOPE) ?? document.body

        const images = [...scope.querySelectorAll('button img')].filter(
          (image) => image instanceof HTMLImageElement,
        )

        const pages = images.map((image) => [{ src: image.src, label: image.alt }])

        openGallery(
          pages,
          Math.max(
            0,
            images.findIndex((image) => image.getAttribute('src') === source),
          ),
        )
      }}
      type='button'
    >
      <img alt={alt ?? 'Pasted screenshot'} className='m-0 max-h-50 rounded-sm' src={source} />
    </button>
  )
}

const COMPONENTS: Components = {
  // oxlint-disable-next-line eslint/id-length -- react-markdown keys each component by its HTML tag
  a: MarkdownLink,
  img: MarkdownImage,
  table: MarkdownTable,
  th: MarkdownHeaderCell,
  td: MarkdownCell,
}

const Markdown = ({
  deck,
  text,
  className,
}: {
  deck: string
  text: string
  className?: string
}) => (
  <div
    className={cn(
      'prose max-w-none prose-code-chips prose-links text-foreground prose-tokens prose-p:my-2 prose-code:before:content-none prose-code:after:content-none prose-pre:contain-inline-size prose-ul:my-2',
      className,
    )}
  >
    <ReactMarkdown
      components={COMPONENTS}
      remarkPlugins={[remarkGfm]}
      urlTransform={(url) => toDeckSrc(deck, defaultUrlTransform(url))}
    >
      {text}
    </ReactMarkdown>
  </div>
)

export { Markdown, toDeckSrc }

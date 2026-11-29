import type { ReactNode } from 'react'

import type { TypeHover } from '@/lib/type-hover'

/** `code`, [text](url) and *emphasis*, the markdown JSDoc writes inline. */
const INLINE =
  /`(?<code>[^`]+)`|\[(?<label>[^\]]+)\]\((?<url>https?:\/\/[^)\s]+)\)|\*(?<em>[^*\s][^*]*)\*/gu

const toPart = (groups: Record<string, string | undefined>, key: number): ReactNode => {
  const { code, label, url, em } = groups

  if (code !== undefined) {
    return (
      <code className='rounded-sm bg-muted px-1 font-mono' key={key}>
        {code}
      </code>
    )
  }

  return url === undefined ? (
    <em key={key}>{em}</em>
  ) : (
    <a
      className='text-claude hover:underline'
      href={url}
      key={key}
      rel='noreferrer'
      target='_blank'
    >
      {label}
    </a>
  )
}

const Inline = ({ text }: { text: string }) => {
  const matches = [...text.matchAll(INLINE)]

  if (matches.length === 0) {
    return text
  }

  return matches.flatMap((match, at) => {
    const before = matches[at - 1]
    const from = before === undefined ? 0 : before.index + before[0].length
    const end = match.index + match[0].length
    const parts: ReactNode[] = [text.slice(from, match.index), toPart(match.groups ?? {}, end)]

    if (at === matches.length - 1) {
      parts.push(text.slice(end))
    }

    return parts
  })
}

/** JSDoc hard-wraps its prose; a blank line ends a paragraph, a single break is only a wrap. */
const toParagraphs = (text: string) =>
  text
    .split(/\n\s*\n/u)
    .map((paragraph) => paragraph.replaceAll(/\s*\n\s*/gu, ' ').trim())
    .filter((paragraph) => paragraph !== '')

const Prose = ({ text }: { text: string }) =>
  toParagraphs(text).map((paragraph) => (
    <p className='m-0' key={paragraph}>
      <Inline text={paragraph} />
    </p>
  ))

/** A `@param` names its parameter first; it reads as code, the rest as prose. */
const TagText = ({ tag }: { tag: TypeHover['tags'][number] }) => {
  if (tag.name === 'example') {
    return (
      <pre className='m-0 font-mono text-xs/5 whitespace-pre-wrap text-foreground'>{tag.text}</pre>
    )
  }

  const [first = '', ...rest] = tag.text.split(/\s+/u)
  const isParam = tag.name === 'param' && first !== ''

  return (
    <span>
      {isParam ? <code className='me-1.5 font-mono text-foreground'>{first}</code> : null}
      <Inline text={(isParam ? rest.join(' ') : tag.text).replaceAll(/\s*\n\s*/gu, ' ')} />
    </span>
  )
}

/** The JSDoc under a hovered name: its prose, then each tag as a labelled row. */
const TypeHoverDocs = ({ hover }: { hover: TypeHover }) => {
  const tags = hover.tags.filter((tag) => tag.text !== '')
  const flags = hover.tags.filter((tag) => tag.text === '')

  if (hover.documentation === '' && hover.tags.length === 0) {
    return null
  }

  return (
    <div className='grid gap-2 border-t border-border px-3 py-2.5 text-xs/5 text-muted-foreground'>
      {hover.documentation === '' ? null : <Prose text={hover.documentation} />}
      {tags.length === 0 ? null : (
        <dl className='m-0 grid tag-rows gap-x-3 gap-y-1'>
          {tags.map((tag, at) => (
            <div className='contents' key={`${tag.name}-${String(at)}`}>
              <dt className='font-mono text-subtle'>{tag.name}</dt>
              <dd className='m-0 min-w-0 wrap-break-word'>
                <TagText tag={tag} />
              </dd>
            </div>
          ))}
        </dl>
      )}
      {flags.length === 0 ? null : (
        <p className='m-0 flex flex-wrap gap-1'>
          {flags.map((tag) => (
            <span
              className='rounded-sm bg-muted px-1.5 font-mono text-2xs text-subtle'
              key={tag.name}
            >
              {tag.name}
            </span>
          ))}
        </p>
      )}
    </div>
  )
}

/**
 * Where a name is defined, short: a file in a package reads as the package and its path inside
 * it, not the package manager's store path.
 */
const SCOPED_PARTS = 2

const shortenDefinition = (path: string) => {
  const at = path.lastIndexOf('node_modules/')

  if (at === -1) {
    return path
  }

  const inside = path.slice(at + 'node_modules/'.length).split('/')
  // A scoped package's name is two parts, `@scope/name`.
  const size = inside[0]?.startsWith('@') === true ? SCOPED_PARTS : 1

  return `${inside.slice(0, size).join('/')} · ${inside.slice(size).join('/')}`
}

export { shortenDefinition, TypeHoverDocs }

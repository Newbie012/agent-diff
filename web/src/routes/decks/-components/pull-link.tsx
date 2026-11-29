import type { Element, ElementContent } from 'hast'
import type { ComponentProps, ReactNode } from 'react'

import { Hint } from '@/components/icon-button'
import { usePullState } from '@/hooks/use-pull-state'
import { getPullKind, getPullLabel, getPullReview, parsePullUrl } from '@/lib/pull-link'
import type { PullKind, PullReview, PullState } from '@/lib/pull-link'

const ICON_PATHS: Record<PullKind, string> = {
  merged:
    'M5.45 5.154A4.25 4.25 0 0 0 9.25 7.5h1.378a2.251 2.251 0 1 1 0 1.5H9.25A5.734 5.734 0 0 1 5 7.123v3.505a2.25 2.25 0 1 1-1.5 0V5.372a2.25 2.25 0 1 1 1.95-.218ZM4.25 13.5a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Zm8.5-4.5a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5ZM5 3.25a.75.75 0 1 0 0 .005V3.25Z',
  open: 'M1.5 3.25a2.25 2.25 0 1 1 3 2.122v5.256a2.251 2.251 0 1 1-1.5 0V5.372A2.25 2.25 0 0 1 1.5 3.25Zm5.677-.177L9.573.677A.25.25 0 0 1 10 .854V2.5h1A2.5 2.5 0 0 1 13.5 5v5.628a2.251 2.251 0 1 1-1.5 0V5a1 1 0 0 0-1-1h-1v1.646a.25.25 0 0 1-.427.177L7.177 3.427a.25.25 0 0 1 0-.354ZM3.75 2.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm0 9.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm8.25.75a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0Z',
  draft:
    'M3.25 1A2.25 2.25 0 0 1 4 5.372v5.256a2.251 2.251 0 1 1-1.5 0V5.372A2.251 2.251 0 0 1 3.25 1Zm9.5 14a2.25 2.25 0 1 1 0-4.5 2.25 2.25 0 0 1 0 4.5ZM2.5 3.25a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0ZM3.25 12a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm9.5 0a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5ZM14 7.5a1.25 1.25 0 1 1-2.5 0 1.25 1.25 0 0 1 2.5 0Zm0-4.25a1.25 1.25 0 1 1-2.5 0 1.25 1.25 0 0 1 2.5 0Z',
  closed:
    'M3.25 1A2.25 2.25 0 0 1 4 5.372v5.256a2.251 2.251 0 1 1-1.5 0V5.372A2.251 2.251 0 0 1 3.25 1Zm9.5 5.5a.75.75 0 0 1 .75.75v3.378a2.251 2.251 0 1 1-1.5 0V7.25a.75.75 0 0 1 .75-.75Zm-2.03-5.273a.75.75 0 0 1 1.06 0l.97.97.97-.97a.748.748 0 0 1 1.265.332.75.75 0 0 1-.205.729l-.97.97.97.97a.751.751 0 0 1-.018 1.042.751.751 0 0 1-1.042.018l-.97-.97-.97.97a.749.749 0 0 1-1.275-.326.749.749 0 0 1 .215-.734l.97-.97-.97-.97a.75.75 0 0 1 0-1.06ZM2.5 3.25a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0ZM3.25 12a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm9.5 0a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Z',
}

const ICON_COLOURS: Record<PullKind, string> = {
  merged: 'text-pr-merged',
  open: 'text-pr-open',
  draft: 'text-pr-draft',
  closed: 'text-pr-closed',
}

const REVIEW_PATHS: Record<PullReview, string> = {
  approved:
    'M13.78 4.22a.75.75 0 0 1 0 1.06l-7.25 7.25a.75.75 0 0 1-1.06 0L2.22 9.28a.751.751 0 0 1 .018-1.042.751.751 0 0 1 1.042-.018L6 10.94l6.72-6.72a.75.75 0 0 1 1.06 0Z',
  changes:
    'M1 1.75C1 .784 1.784 0 2.75 0h7.586c.464 0 .909.184 1.237.513l2.914 2.914c.329.328.513.773.513 1.237v9.586A1.75 1.75 0 0 1 13.25 16H2.75A1.75 1.75 0 0 1 1 14.25Zm1.75-.25a.25.25 0 0 0-.25.25v12.5c0 .138.112.25.25.25h10.5a.25.25 0 0 0 .25-.25V4.664a.25.25 0 0 0-.073-.177l-2.914-2.914a.25.25 0 0 0-.177-.073ZM8 3.25a.75.75 0 0 1 .75.75v1.5h1.5a.75.75 0 0 1 0 1.5h-1.5v1.5a.75.75 0 0 1-1.5 0V7h-1.5a.75.75 0 0 1 0-1.5h1.5V4A.75.75 0 0 1 8 3.25Zm-3 8a.75.75 0 0 1 .75-.75h4.5a.75.75 0 0 1 0 1.5h-4.5a.75.75 0 0 1-.75-.75Z',
}

const REVIEW_COLOURS: Record<PullReview, string> = {
  approved: 'text-pr-open',
  changes: 'text-pr-closed',
}

const ReviewBadge = ({ review }: { review: PullReview | null }) =>
  review === null ? null : (
    <svg
      aria-hidden
      className={`me-1 inline-block size-3.5 fill-current align-text-bottom ${REVIEW_COLOURS[review]}`}
      data-review={review}
      viewBox='0 0 16 16'
    >
      <path d={REVIEW_PATHS[review]} />
    </svg>
  )

type LinkProps = ComponentProps<'a'> & { node?: Element | undefined }

const getText = (node: ElementContent): string => {
  if (node.type === 'text') {
    return node.value
  }

  return node.type === 'element' ? node.children.map((child) => getText(child)).join('') : ''
}

const isOnlyNumber = (text: string, href: string, number: number) =>
  text === href || text.replace(/^#/u, '') === String(number)

const namesNumber = (text: string, number: number) =>
  new RegExp(`(?:^|\\D)${number}(?:\\D|$)`, 'u').test(text)

const PullIcon = ({ kind, label }: { kind: PullKind; label: string }) => (
  <>
    <svg
      aria-hidden
      className={`me-1 inline-block size-4 fill-current align-text-bottom ${ICON_COLOURS[kind]}`}
      viewBox='0 0 16 16'
    >
      <path d={ICON_PATHS[kind]} />
    </svg>
    <span className='sr-only'>{label}: </span>
  </>
)

const PullText = ({
  pull,
  text,
  href,
  children,
}: {
  pull: PullState
  text: string
  href: string
  children: ReactNode
}) => {
  const number = <span className='text-subtle'>#{pull.number}</span>

  if (isOnlyNumber(text, href, pull.number)) {
    return (
      <>
        {pull.title} {number}
      </>
    )
  }

  return namesNumber(text, pull.number) ? (
    children
  ) : (
    <>
      {children} {number}
    </>
  )
}

const PullLink = ({ node, href, children, ...props }: LinkProps & { href: string }) => {
  const entry = usePullState(href)
  const pull = entry?.status === 'done' ? entry.pull : null

  if (pull === null) {
    return (
      <a href={href} {...props}>
        {entry?.status === 'loading' ? (
          <span aria-hidden className='me-1 inline-block size-4 align-text-bottom' />
        ) : null}
        {children}
      </a>
    )
  }

  const label = getPullLabel(pull)

  return (
    <Hint label={label}>
      <a href={href} {...props}>
        <PullIcon kind={getPullKind(pull)} label={label} />
        <ReviewBadge review={getPullReview(pull)} />
        <PullText href={href} pull={pull} text={node === undefined ? '' : getText(node)}>
          {children}
        </PullText>
      </a>
    </Hint>
  )
}

const MarkdownLink = ({ node, href, children, ...props }: LinkProps) =>
  typeof href === 'string' && parsePullUrl(href) !== null ? (
    <PullLink href={href} node={node} {...props}>
      {children}
    </PullLink>
  ) : (
    <a href={href} {...props}>
      {children}
    </a>
  )

export { MarkdownLink }

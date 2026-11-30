import type { RefCallback } from 'react'

import type { ScopeLine } from '@/lib/scope-chain'
import type { RenderedRow } from '@/lib/view-types'

interface ScopeStackProps {
  lines: ScopeLine[]
  htmlOf: (line: number) => string
  opOf: (line: number) => RenderedRow['op']
  oldOf: (line: number) => number | null
  onPick: (line: number) => void
  panRef: RefCallback<HTMLDivElement>
}

const ScopeStack = ({ lines, htmlOf, opOf, oldOf, onPick, panRef }: ScopeStackProps) =>
  lines.length === 0 ? null : (
    <nav
      aria-label='Scope'
      className='scope-stack font-mono code-size'
      data-review-scope
      ref={panRef}
    >
      <div className='flex w-max min-w-full flex-col-reverse'>
        {lines.toReversed().map((scope, at) => (
          <button
            className='scope-line diff-row text-start'
            data-scope-depth={scope.depth}
            data-scope-last={at === 0 ? true : undefined}
            data-scope-line={scope.line}
            data-scope-op={opOf(scope.line)}
            key={scope.line}
            onClick={() => {
              onPick(scope.line)
            }}
            title={`Go to line ${String(scope.line)}`}
            type='button'
          >
            <span className='diff-sticky diff-at-lead' />
            <span className='diff-sticky diff-at-old pe-2 text-end text-subtle tabular-nums'>
              {oldOf(scope.line)}
            </span>
            <span className='diff-sticky diff-at-new pe-2 text-end text-subtle tabular-nums'>
              {scope.line}
            </span>
            <span className='diff-sticky diff-at-sign' />
            <span className='pe-4 whitespace-pre pre-tab'>
              <span dangerouslySetInnerHTML={{ __html: htmlOf(scope.line) }} />
              {scope.isElided ? <span className='text-subtle'> ⋯</span> : null}
            </span>
          </button>
        ))}
      </div>
    </nav>
  )

export { ScopeStack }

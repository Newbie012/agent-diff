import type { Element, ElementContent } from 'hast'
import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Components } from 'react-markdown'

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'

const INDEX_HEADERS = new Set(['', '#', 'no.', 'step'])
const GLOSSARY_HEADERS = 'Term|Means'

const getText = (node: ElementContent): string => {
  if (node.type === 'text') {
    return node.value
  }

  return node.type === 'element' ? node.children.map((child) => getText(child)).join('') : ''
}

const findHeaderCells = (node: Element | undefined) => {
  const head = node?.children.find(
    (child): child is Element => child.type === 'element' && child.tagName === 'thead',
  )

  const row = head?.children.find(
    (child): child is Element => child.type === 'element' && child.tagName === 'tr',
  )

  return (row?.children ?? []).filter(
    (child): child is Element => child.type === 'element' && child.tagName === 'th',
  )
}

const isIndexed = (node: Element | undefined) => {
  const [header] = findHeaderCells(node)

  return header !== undefined && INDEX_HEADERS.has(getText(header).trim().toLowerCase())
}

const isGlossary = (node: Element | undefined) =>
  findHeaderCells(node)
    .map((cell) => getText(cell).trim())
    .join('|') === GLOSSARY_HEADERS

const TableBox = ({ node, children }: { node: Element | undefined; children: ReactNode }) => (
  <div className='w-full markdown-table-scroll overflow-x-auto'>
    <table className='markdown-table' data-index={isIndexed(node)}>
      {children}
    </table>
  </div>
)

const MarkdownTable: NonNullable<Components['table']> = ({ node, children }) => {
  if (!isGlossary(node)) {
    return <TableBox node={node}>{children}</TableBox>
  }

  return (
    <div className='my-2 w-full markdown-table-scroll'>
      <Collapsible>
        <CollapsibleTrigger size='sm'>
          <ChevronRight className='size-3 shrink-0 transition-transform duration-150 ease-out group-data-panel-open/trigger:rotate-90 motion-reduce:transition-none' />
          Terms
        </CollapsibleTrigger>
        <CollapsibleContent>
          <TableBox node={node}>{children}</TableBox>
        </CollapsibleContent>
      </Collapsible>
    </div>
  )
}

const getAlign = (node: Element | undefined) => {
  const align = node?.properties.align

  return typeof align === 'string' ? align : undefined
}

const MarkdownHeaderCell: NonNullable<Components['th']> = ({ node, children }) => (
  <th data-align={getAlign(node)}>{children}</th>
)

const MarkdownCell: NonNullable<Components['td']> = ({ node, children }) => (
  <td data-align={getAlign(node)}>{children}</td>
)

export { MarkdownCell, MarkdownHeaderCell, MarkdownTable }

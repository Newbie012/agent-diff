import { Search } from 'lucide-react'
import { useRef, useState } from 'react'

import { Kbd } from '@/components/ui/kbd'
import { useWindowEvent } from '@/hooks/use-window-event'
import { insertPastedText } from '@/lib/paste-text'
import { matchesQuery } from '@/lib/queue-search'
import { isOverlayOpen, isTyping, matches, SHORTCUTS } from '@/lib/shortcuts'

import type { Row } from './queue-group'

interface QueueSearchProps {
  query: string
  onQuery: (query: string) => void
}

const QueueSearch = ({ query, onQuery: handleQuery }: QueueSearchProps) => {
  const inputRef = useRef<HTMLInputElement | null>(null)

  useWindowEvent('keydown', (event) => {
    const isOwned = document.activeElement?.closest('[data-owns-keys]') !== null

    if (isTyping(event.target) || isOverlayOpen() || isOwned || !matches(event, SHORTCUTS.search)) {
      return
    }

    event.preventDefault()
    inputRef.current?.focus()
  })

  return (
    <label className='flex h-9 cursor-text items-center gap-2 rounded-lg border border-border bg-composer px-2.5 text-sm transition-colors duration-150 ease-out focus-within:border-muted-foreground hover:border-subtle'>
      <Search aria-hidden className='size-3.5 shrink-0 text-subtle' />
      <span className='sr-only'>Search points</span>
      <input
        className='min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-subtle [&::-webkit-search-cancel-button]:hidden'
        onChange={(event) => {
          handleQuery(event.target.value)
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') {
            return
          }

          handleQuery('')
          event.currentTarget.blur()
        }}
        onPaste={insertPastedText}
        placeholder='Search'
        ref={inputRef}
        type='search'
        value={query}
      />
      {query === '' ? <Kbd>{SHORTCUTS.search.keys[0]}</Kbd> : null}
    </label>
  )
}

const useQueueSearch = (rows: Row[]) => {
  const [query, setQuery] = useState('')

  return {
    query,
    setQuery,
    isSearching: query.trim() !== '',
    visible: rows.filter((row) => matchesQuery(row.point, query)),
  }
}

export { QueueSearch, useQueueSearch }

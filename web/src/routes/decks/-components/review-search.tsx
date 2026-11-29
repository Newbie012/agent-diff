import { Search as SearchIcon } from 'lucide-react'
import { useRef, useState } from 'react'

import { DialogBody, DialogFooter } from '@/components/ui/dialog'
import { Kbd } from '@/components/ui/kbd'
import { insertPastedText } from '@/lib/paste-text'
import { searchReview } from '@/lib/review.functions'
import { cn } from '@/lib/utils'

import type { ReviewPaneProps } from './use-review-model'

type Matches = Awaited<ReturnType<typeof searchReview>>

const PICK_ROW =
  'flex w-full min-w-0 items-start gap-2 rounded-md px-2 py-1.5 text-start transition-colors duration-150 ease-out outline-none hover:bg-secondary focus-visible:bg-secondary'

const Quiet = ({ text }: { text: string }) => (
  <p className='m-0 px-4 py-6 text-center text-sm text-subtle'>{text}</p>
)

const getSearchSaid = (term: string, matches: Matches | null) => {
  if (term.trim() === '') {
    return 'Type to search the files this branch changes'
  }

  if (matches === null) {
    return 'Searching…'
  }

  return matches.length === 0 ? 'No matches' : null
}

const useSearch = (props: ReviewPaneProps) => {
  const target = { deck: props.deck, point: props.view.id, branch: props.block.branch }
  const [term, setTerm] = useState('')
  const [matches, setMatches] = useState<Matches | null>([])
  const asked = useRef(0)

  const find = async (wanted: string) => {
    asked.current += 1

    const ask = asked.current

    setTerm(wanted)
    setMatches(wanted.trim() === '' ? [] : null)

    if (wanted.trim() === '') {
      return
    }

    const found = await searchReview({ data: { ...target, term: wanted } })

    if (ask === asked.current) {
      setMatches(found)
    }
  }

  return { term, matches, find }
}

const SearchField = ({
  term,
  onTerm,
  onEnter,
}: {
  term: string
  onTerm: (term: string) => void
  onEnter: () => void
}) => (
  <div className='shrink-0 border-b border-border p-2'>
    <label className='flex h-9 cursor-text items-center gap-2 rounded-lg border border-border bg-composer px-2.5 text-sm transition-colors duration-150 ease-out focus-within:border-muted-foreground hover:border-subtle'>
      <SearchIcon aria-hidden className='size-3.5 shrink-0 text-subtle' />
      <input
        aria-label='Search this branch'
        className='min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-subtle [&::-webkit-search-cancel-button]:hidden'
        onChange={(event) => {
          onTerm(event.target.value)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            onEnter()
          }
        }}
        data-autofocus
        onPaste={insertPastedText}
        placeholder='Search this branch'
        type='search'
        value={term}
      />
    </label>
  </div>
)

const Search = ({ props, onOpen }: { props: ReviewPaneProps; onOpen: (file: string) => void }) => {
  const { term, matches, find } = useSearch(props)
  const said = getSearchSaid(term, matches)

  return (
    <>
      <SearchField
        onEnter={() => {
          const [first] = matches ?? []

          if (first !== undefined) {
            onOpen(first.path)
          }
        }}
        onTerm={(next) => void find(next)}
        term={term}
      />
      <DialogBody>
        {said === null ? null : <Quiet text={said} />}
        <ul className='m-0 grid list-none gap-0.5 p-2'>
          {(matches ?? []).map((match) => (
            <li key={`${match.path}:${String(match.line)}`}>
              <button
                aria-label={`${match.path} line ${String(match.line)}: ${match.text.trim()}`}
                className={PICK_ROW}
                onClick={() => {
                  onOpen(match.path)
                }}
                type='button'
              >
                <span className='grid min-w-0 flex-1 gap-0.5'>
                  <span className='truncate rtl-ellipsis font-mono text-xs/5 text-muted-foreground'>
                    <bdi>{`${match.path}:${String(match.line)}`}</bdi>
                  </span>
                  <span
                    className={cn(
                      'truncate font-mono text-xs/5 whitespace-pre',
                      match.changed ? 'text-foreground' : 'text-subtle',
                    )}
                  >
                    {match.text.trim()}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </DialogBody>
      <DialogFooter>
        <Kbd>↵</Kbd>
        <span>opens the first match</span>
      </DialogFooter>
    </>
  )
}

export { PICK_ROW, Quiet, Search }

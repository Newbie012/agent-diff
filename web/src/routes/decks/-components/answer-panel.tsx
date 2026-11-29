import type { LiveState } from '@/lib/live-schema'
import type { PointView } from '@/lib/view-types'

import { Chat } from './chat'
import { Choices } from './choices'

interface AnswerPanelProps {
  deck: string
  view: PointView
  live: LiveState
  draft: string | null
  shown: string | null
  onDraft: (value: string | null) => void
}

const AnswerPanel = ({ deck, view, live, draft, shown, onDraft }: AnswerPanelProps) => (
  <aside
    className='flex flex-col gap-4 border-t border-border p-4 xl:fixed xl:inset-y-0 xl:inset-e-0 xl:w-85 xl:overflow-hidden xl:border-s xl:border-t-0 xl:bg-background'
    data-gallery-scope
  >
    {view.options.length > 0 ? (
      <Choices deck={deck} draft={draft} live={live} onDraft={onDraft} shown={shown} view={view} />
    ) : null}
    <Chat deck={deck} live={live} view={view} />
  </aside>
)

export { AnswerPanel }

import { isPhone, useIsPhone } from '@/hooks/use-is-phone'
import { getOrderKey } from '@/lib/review-tree'
import type { TreeRow } from '@/lib/review-tree'

import { NoChanges, NoLayers } from './review-layer-notices'
import { ReviewLayers } from './review-layers-view'
import { getPhoneView, showOnPhone } from './review-state'
import type { ReviewState } from './review-state'
import { ReviewTree } from './review-tree-view'
import { useLayersArrive } from './use-layers-arrive'
import type { ReviewPaneProps, useReviewModel } from './use-review-model'

type ReviewModel = ReturnType<typeof useReviewModel>

interface ReviewRailProps {
  block: ReviewPaneProps['block']
  state: ReviewState
  setState: (next: ReviewState) => void
  model: ReviewModel
  acts: {
    askLayers: (layers: ReviewRailProps['block']['layers']) => Promise<void>
    layersAsked: string | null
    failure: string | null
  }
}

const findRow = (rows: TreeRow[], key: string) => rows.find((row) => row.key === key)

const ChangedRail = ({ block, state, setState, model, acts }: ReviewRailProps) => {
  useLayersArrive({
    count: block.layers.length,
    // Asked while the branch had no order: the ask keyed by the empty order.
    isAsked: acts.layersAsked === '',
    state,
    setState,
    layerOf: model.layerOf,
  })

  const isShown = !useIsPhone() || getPhoneView(state) === 'files'

  if (state.isLayered && model.hasLayers) {
    return (
      <ReviewLayers
        block={block}
        done={model.done}
        entries={model.entries}
        files={model.files}
        groups={model.groups}
        isReadIn={model.marks.isReadIn}
        isShown={isShown}
        onAllLayers={() => {
          setState({ ...state, dialog: 'layers' })
        }}
        // Asked until the new order arrives (the order changes) or the ask fails.
        isReorderAsked={acts.failure === null && acts.layersAsked === getOrderKey(block.layers)}
        onReorder={() => {
          void acts.askLayers(block.layers)
        }}
        onPickFile={(key, path) => {
          const picked = { ...state, cursor: key, selected: path }

          setState(isPhone() ? showOnPhone(picked) : picked)
        }}
        onPickLayer={(key) => {
          const row = findRow(model.rows, key)

          if (row !== undefined) {
            model.handlePick(row)
          }
        }}
        state={state}
      />
    )
  }

  const tree = (
    <ReviewTree
      collapsed={state.collapsed}
      cursor={state.cursor}
      files={model.files}
      getSince={model.marks.getSince}
      getThreads={model.getThreads}
      isReviewed={model.marks.isReviewed}
      isShown={isShown}
      onPick={model.handlePick}
      rows={model.rows}
      selected={state.selected}
    />
  )

  return state.wantsLayers && !model.hasLayers ? (
    // The tree keeps its own scroll and row window under the notice; on a phone the box is the rail.
    <div className='flex min-h-0 flex-col' data-review-rail-box>
      <div className='px-2 pt-2'>
        <NoLayers
          files={block.files.length}
          // Asked until an order arrives, as Reorder is.
          isAsked={acts.failure === null && acts.layersAsked === getOrderKey(block.layers)}
          onAsk={() => {
            void acts.askLayers(block.layers)
          }}
        />
      </div>
      {tree}
    </div>
  ) : (
    tree
  )
}

/** The file tree or the layers, or what a branch with no changes against its base has instead. */
const ReviewRail = (props: ReviewRailProps) =>
  props.block.files.length === 0 && props.block.error === null ? (
    <NoChanges
      block={props.block}
      onBase={() => {
        props.setState({ ...props.state, dialog: 'base' })
      }}
    />
  ) : (
    <ChangedRail {...props} />
  )

export { ReviewRail }

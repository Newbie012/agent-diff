import { useToast } from '@/components/ui/toast'
import { useOnShown } from '@/hooks/use-on-shown'
import { fileKey } from '@/lib/review-tree'

import type { ReviewState } from './review-state'

interface LayersArriveInput {
  count: number
  /** Whether the reviewer asked for this order: the ask made while there was none. */
  isAsked: boolean
  state: ReviewState
  setState: (next: ReviewState) => void
  layerOf: (path: string) => number
}

/** Layers arrived while the reviewer waited in the rail: it shows them, on the file being read. */
const showArrivedLayers = (state: ReviewState, layerOf: (path: string) => number): ReviewState =>
  state.wantsLayers
    ? {
        ...state,
        wantsLayers: false,
        isLayered: true,
        collapsed: new Set<string>(),
        layerOpen: {},
        cursor: fileKey(layerOf(state.selected), state.selected),
      }
    : state

const sayCount = (count: number) => `${String(count)} ${count === 1 ? 'layer' : 'layers'}`

/**
 * The first layers a branch gets, written while the reviewer read on. A reviewer waiting in the
 * rail sees them in place, on the file being read, so the diff does not move; one who went back to
 * the file tree is told, and `s` shows them. A branch that has layers when the page opens is
 * neither asked for nor waited on, so nothing happens then.
 */
const useLayersArrive = ({ count, isAsked, state, setState, layerOf }: LayersArriveInput) => {
  const toast = useToast()

  useOnShown(count > 0 ? 'layers' : '', () => {
    if (state.wantsLayers) {
      setState(showArrivedLayers(state, layerOf))

      toast.add({
        title: 'Layers are written',
        description: `${sayCount(count)}, in reading order`,
      })
    } else if (isAsked) {
      toast.add({ title: 'Layers are written', description: `${sayCount(count)} · s shows them` })
    }
  })
}

export { useLayersArrive }

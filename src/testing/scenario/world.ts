import { series } from "../state.ts"
import type { LayersInput } from "../domains/app/index.ts"
import type { World } from "./model.ts"

export type WorldHands = {
  readonly [K in keyof Required<World>]: (value: NonNullable<World[K]>) => Promise<void>
}

const ORDER: { readonly [K in keyof Required<World>]: number } = {
  branch: 0,
  stack: 1,
  remarks: 2,
  author: 3,
  readsRemarks: 4,
  layers: 5,
}

const parts = (): ReadonlyArray<keyof World> =>
  (Object.keys(ORDER) as ReadonlyArray<keyof World>).toSorted((left, right) => ORDER[left] - ORDER[right])

export const worldParts = parts

export const applyWorld = (world: World, hands: WorldHands): Promise<void> =>
  series(parts(), async (part) => {
    const value = world[part]
    if (value === undefined) return
    await (hands[part] as (held: unknown) => Promise<void>)(value)
  })

export const renamedIn = (layers: LayersInput, renamed: ReadonlyMap<string, string>): LayersInput =>
  renamed.size === 0
    ? layers
    : (JSON.parse(
        [...renamed].reduce((text, [was, now]) => text.replaceAll(was, now), JSON.stringify(layers)),
      ) as LayersInput)

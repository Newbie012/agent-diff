import { Effect } from "effect"
import { AmbiguousId } from "./error.ts"

export const startingWith = (
  ids: ReadonlyArray<string>,
  given: string,
): Effect.Effect<string, AmbiguousId> => {
  if (given.length === 0 || ids.includes(given)) return Effect.succeed(given)
  const matches = ids.filter((id) => id.startsWith(given))
  return matches.length > 1
    ? Effect.fail(new AmbiguousId({ id: given, matches }))
    : Effect.succeed(matches[0] ?? given)
}

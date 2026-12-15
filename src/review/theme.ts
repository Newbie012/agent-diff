import { Effect, Option, Schema } from "effect"
import { Store } from "../service/store/index.ts"
import { InvalidTheme } from "./error.ts"
import { catalog, presets } from "../../theme-palettes.ts"

export const list = catalog

type Values = Readonly<Record<string, number | string>>

type Range = { readonly min: number; readonly max: number; readonly step: number }

const ranges: Readonly<Record<string, Range>> = {
  "code-weight": { min: 100, max: 900, step: 100 },
  "code-size": { min: 10, max: 20, step: 1 },
  "ui-scale": { min: 80, max: 125, step: 5 },
  "code-leading": { min: 1.2, max: 2.2, step: 0.025 },
  density: { min: 80, max: 125, step: 5 },
  rounding: { min: 0, max: 200, step: 10 },
}

const defaults: Values = {
  preset: "warm",
  syntax: "auto",
  "interface-font": "Geist",
  "code-font": "Geist Mono",
  "code-size": 14,
  "code-weight": 400,
  "ui-scale": 100,
  "code-leading": 1.625,
  density: 100,
  rounding: 100,
}

const paletteDefaults = (id: string) => Object.fromEntries(
  Object.entries(presets[id] ?? {}).map(([key, color]) => [`${id}-${key}`, color]),
)

const builtins = { ...defaults, ...paletteDefaults("warm"), ...paletteDefaults("black"), ...paletteDefaults("light") }
const known = new Set([...Object.keys(defaults), ...catalog.flatMap(({ id }) => Object.keys(paletteDefaults(id)))])

const defaultsFor = (values: Values) => {
  const preset = String(values["preset"] ?? "warm")
  const syntax = String(values["syntax"] ?? "auto")
  return { ...builtins, ...paletteDefaults(preset), ...paletteDefaults(syntax) }
}

const font = /^[\p{L}\p{M}\p{N} ._&'()+-]{1,100}$/u
const color = /^#[\da-f]{6}(?:[\da-f]{2})?$/i
const tolerance = 1e-8

const invalid = (name: string, reason: string) => new InvalidTheme({ name, reason })

const numberIn = (name: string, value: unknown, range: Range) => {
  const number = typeof value === "string" && value.trim() !== "" ? Number(value) : value
  const reason = `Use ${range.min} to ${range.max} in steps of ${range.step}`
  if (typeof number !== "number" || !Number.isFinite(number)) return Effect.fail(invalid(name, reason))
  const steps = (number - range.min) / range.step
  return number >= range.min && number <= range.max && Math.abs(steps - Math.round(steps)) < tolerance
    ? Effect.succeed(number)
    : Effect.fail(invalid(name, reason))
}

const choice = (name: string, value: string) => {
  if (name === "syntax" && value === "auto") return Effect.succeed(value)
  return Object.hasOwn(presets, value) ? Effect.succeed(value) : Effect.fail(invalid(name, "Choose an ID from adiff theme list"))
}

const italicIn = (name: string, value: string) =>
  value === "on" || value === "off" ? Effect.succeed(value) : Effect.fail(invalid(name, "Use on or off"))

const stringIn = (name: string, value: string) => {
  if (name === "preset" || name === "syntax") return choice(name, value)
  if (name.endsWith("-italic")) return italicIn(name, value)
  if (name.endsWith("-font"))
    return font.test(value.trim()) ? Effect.succeed(value.trim()) : Effect.fail(invalid(name, "Use a font family name"))
  return color.test(value) ? Effect.succeed(value) : Effect.fail(invalid(name, "Use #RRGGBB or #RRGGBBAA"))
}

const checked = (name: string, value: unknown): Effect.Effect<string | number, InvalidTheme> => {
  if (!known.has(name)) return Effect.fail(invalid(name, "Unknown theme setting"))
  const range = ranges[name]
  if (range !== undefined) return numberIn(name, value, range)
  if (typeof value !== "string") return Effect.fail(invalid(name, "Expected a string"))
  return stringIn(name, value)
}

const object = Schema.Record(Schema.String, Schema.Unknown)
const isObject = Schema.is(object)

const checkedEntry = ([key, value]: [string, unknown]) =>
  Effect.map(checked(key, value), (one) => [key, one] as const)

const decode = Effect.fn("Review.Theme.decode")(function* (raw: string) {
  const parsed = yield* Effect.try({
    try: (): unknown => JSON.parse(raw),
    catch: () => invalid("file", "Expected a JSON object"),
  })
  if (!isObject(parsed)) return yield* invalid("file", "Expected a JSON object")
  const values = parsed["ok"] === true && isObject(parsed["theme"]) ? parsed["theme"]["values"] : parsed
  if (!isObject(values)) return yield* invalid("file", "Expected theme.values to be an object")
  const entries = yield* Effect.forEach(Object.entries(values), checkedEntry)
  return Object.fromEntries(entries)
})

const report = (values: Values, configured: boolean) => ({ configured, values, defaults: defaultsFor(values), ranges })

export const show = Effect.fn("Review.Theme.show")(function* () {
  const raw = yield* (yield* Store).theme
  return Option.isSome(raw) ? report(yield* decode(raw.value), true) : report({}, false)
})

const change = Effect.fn("Review.Theme.change")(function* (
  edit: (before: Values) => Values,
  mode: "replace" | "edit" | "seed",
) {
  const store = yield* Store
  return yield* store.whileHoldingTheme(Effect.gen(function* () {
    const before = mode === "replace" ? report({}, false) : yield* show()
    if (mode === "seed" && before.configured) return before
    const values = edit(before.values)
    yield* store.saveTheme(JSON.stringify(values))
    return report(values, true)
  }))
})

export const set = Effect.fn("Review.Theme.set")(function* (name: string, given: string) {
  const value = yield* checked(name, given)
  return yield* change((before) => ({ ...before, [name]: value }), "edit")
})

export const apply = Effect.fn("Review.Theme.apply")(function* (raw: string, seed: boolean) {
  const values = yield* decode(raw)
  return yield* change(() => values, seed ? "seed" : "replace")
})

const without = (name: string) => (before: Values) =>
  Object.fromEntries(Object.entries(before).filter(([key]) => key !== name))

export const reset = Effect.fn("Review.Theme.reset")(function* (name: string | undefined) {
  if (name === undefined) return yield* change(() => ({}), "replace")
  if (!known.has(name)) return yield* invalid(name, "Unknown theme setting")
  return yield* change(without(name), "edit")
})

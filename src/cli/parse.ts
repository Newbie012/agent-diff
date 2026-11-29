import { text as readStream } from "node:stream/consumers"
import { Context, Effect, Layer, Option } from "effect"
import { WAIT_MOST } from "./catalog.ts"
import { BadOption, MissingOption, UnknownOption } from "./error.ts"

export type Options = Readonly<Record<string, string>>

export class Piped extends Context.Service<Piped, { readonly text: Effect.Effect<string> }>()(
  "adiff/Piped",
) {}

export const fromStdin: Layer.Layer<Piped> = Layer.succeed(Piped)({
  text: Effect.promise(() => readStream(process.stdin)),
})

const FLAG = /^--(?<name>[^=]+)(?:=(?<value>[\s\S]*))?$/

type Taken = {
  readonly options: Record<string, string>
  readonly held: string | undefined
  readonly bare: ReadonlyArray<string>
}

const REPEATED: ReadonlySet<string> = new Set(["choice"])

export const repeats = (name: string): boolean => REPEATED.has(name)

const MANY = "\n"

const withValue = (options: Record<string, string>, name: string, value: string): Record<string, string> => {
  const before = options[name]
  if (before === undefined || !REPEATED.has(name)) return { ...options, [name]: value }
  return { ...options, [name]: `${before}${MANY}${value}` }
}

const flagOn = (taken: Taken, token: string, valued: ReadonlySet<string>): Taken => {
  const found = FLAG.exec(token)?.groups
  if (found === undefined) return { ...taken, bare: [...taken.bare, token] }
  const name = found["name"] ?? ""
  const value = found["value"]
  if (value !== undefined) return { ...taken, options: withValue(taken.options, name, value) }
  if (valued.has(name)) return { ...taken, held: name }
  return { ...taken, options: { ...taken.options, [name]: "true" } }
}

const tokenOn = (taken: Taken, token: string, valued: ReadonlySet<string>): Taken =>
  taken.held === undefined
    ? flagOn(taken, token, valued)
    : { ...taken, options: withValue(taken.options, taken.held, token), held: undefined }

const takenFrom = (argv: ReadonlyArray<string>, valued: ReadonlySet<string>): Taken =>
  argv.reduce<Taken>((held, token) => tokenOn(held, token, valued), {
    options: {},
    held: undefined,
    bare: [],
  })

export const optionsFrom = (
  argv: ReadonlyArray<string>,
  valued: ReadonlySet<string> = new Set(),
): Options => {
  const taken = takenFrom(argv, valued)
  return taken.held === undefined ? taken.options : { ...taken.options, [taken.held]: "" }
}

export const bareIn = (
  argv: ReadonlyArray<string>,
  valued: ReadonlySet<string> = new Set(),
): ReadonlyArray<string> => takenFrom(argv, valued).bare

export const onlyKnown = (
  options: Options,
  known: ReadonlySet<string>,
): Effect.Effect<Options, UnknownOption> => {
  const strange = Object.keys(options).find((name) => !known.has(name))
  return strange === undefined
    ? Effect.succeed(options)
    : Effect.fail(new UnknownOption({ option: strange, known: [...known].toSorted() }))
}

export const oneOf = <A extends string>(
  options: Options,
  name: string,
  allowed: ReadonlyArray<A>,
  byDefault: A,
): Effect.Effect<A, BadOption> => {
  const given = options[name]
  if (given === undefined) return Effect.succeed(byDefault)
  const found = allowed.find((one) => one === given)
  return found === undefined
    ? Effect.fail(new BadOption({ option: name, given, allowed }))
    : Effect.succeed(found)
}

export const required = Effect.fn("Cli.required")(function* (options: Options, name: string) {
  const value = Option.fromNullishOr(options[name])
  return yield* Option.match(value, {
    onNone: () => new MissingOption({ option: name }),
    onSome: Effect.succeed,
  })
})

const STDIN = "-"

export const text = Effect.fn("Cli.text")(function* (options: Options, name: string) {
  const given = yield* required(options, name)
  const said = given === STDIN ? yield* (yield* Piped).text : given
  return yield* said.trim().length > 0
    ? Effect.succeed(given === STDIN ? said.trimEnd() : said)
    : new BadOption({ option: name, given, allowed: ["text, or - with the text on stdin"] })
})

export const numeric = Effect.fn("Cli.numeric")(function* (options: Options, name: string) {
  const raw = yield* required(options, name)
  const parsed = Number(raw)
  return yield* Number.isInteger(parsed) && parsed >= 1
    ? Effect.succeed(parsed)
    : new BadOption({ option: name, given: raw, allowed: ["a whole number of 1 or more"] })
})

const LAYER_ADDRESS = /^[1-9]\d*(?:\.[1-9]\d*)?$/

export const layerAddress = Effect.fn("Cli.layerAddress")(function* (options: Options, name: string) {
  const raw = yield* required(options, name)
  return yield* LAYER_ADDRESS.test(raw)
    ? Effect.succeed(raw)
    : new BadOption({
        option: name,
        given: raw,
        allowed: ["a layer's number, such as 2", "a sublayer's address, such as 2.2"],
      })
})

const SPOT = /^(?<side>new|old):(?<line>[1-9]\d*)$/

export const spot = Effect.fn("Cli.spot")(function* (options: Options, name: string) {
  const raw = yield* required(options, name)
  const found = SPOT.exec(raw)?.groups
  const side = found?.["side"] === "old" ? "old" : "new"
  return yield* found === undefined
    ? new BadOption({ option: name, given: raw, allowed: ["new:<line>", "old:<line>"] })
    : Effect.succeed({ side, line: Number(found["line"]) } as const)
})

const WHOLE = "all"

export const around = Effect.fn("Cli.around")(function* (options: Options, name: string) {
  const raw = options[name]
  if (raw === undefined) return undefined
  if (raw === WHOLE) return WHOLE
  const parsed = Number(raw)
  return yield* Number.isInteger(parsed) && parsed >= 0
    ? Effect.succeed(parsed)
    : new BadOption({ option: name, given: raw, allowed: ["a whole number of 0 or more", WHOLE] })
})

export const seconds = Effect.fn("Cli.seconds")(function* (options: Options, name: string) {
  const raw = options[name]
  if (raw === undefined) return 0
  const asked = Number(raw)
  return yield* Number.isInteger(asked) && asked >= 1 && asked <= WAIT_MOST
    ? Effect.succeed(asked)
    : new BadOption({
        option: name,
        given: raw,
        allowed: [`a whole number of seconds from 1 to ${WAIT_MOST}`],
      })
})

export const many = (options: Options, name: string): ReadonlyArray<string> => {
  const raw = options[name]
  return raw === undefined ? [] : raw.split(MANY)
}

const CHOICES_FEWEST = 2

const CHOICES_MOST = 4

export const choices = Effect.fn("Cli.choices")(function* (options: Options, name: string) {
  const offered = many(options, name).map((choice) => choice.trim())
  if (offered.length === 0) return offered
  const fits = offered.length >= CHOICES_FEWEST && offered.length <= CHOICES_MOST
  return yield* fits && offered.every((choice) => choice.length > 0)
    ? Effect.succeed(offered)
    : new BadOption({
        option: name,
        given: offered.join(" | "),
        allowed: [`${CHOICES_FEWEST} to ${CHOICES_MOST} choices, none of them empty`],
      })
})

export const oneLine = Effect.fn("Cli.oneLine")(function* (options: Options, name: string) {
  const said = (yield* text(options, name)).trim()
  return yield* !said.includes("\n")
    ? Effect.succeed(said)
    : new BadOption({ option: name, given: said, allowed: ["one line of text, not empty"] })
})

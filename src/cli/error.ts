import { Data } from "effect"

export class UnknownCommand extends Data.TaggedError("UnknownCommand")<{
  readonly name: string
  readonly didYouMean?: string
  readonly verbs?: ReadonlyArray<string>
}> {}

export class MissingOption extends Data.TaggedError("MissingOption")<{
  readonly option: string
  readonly command?: string
  readonly usage?: string
}> {}

export class UnknownField extends Data.TaggedError("UnknownField")<{
  readonly field: string
  readonly known: ReadonlyArray<string>
}> {}

export class UnknownOption extends Data.TaggedError("UnknownOption")<{
  readonly option: string
  readonly known: ReadonlyArray<string>
  readonly command?: string
  readonly usage?: string
  readonly didYouMean?: string
}> {}

export class RemovedOption extends Data.TaggedError("RemovedOption")<{
  readonly option: string
  readonly command: string
  readonly reason: string
}> {}

export class UnexpectedArgument extends Data.TaggedError("UnexpectedArgument")<{
  readonly argument: string
  readonly command: string
  readonly usage: string
}> {}

export class SeveralIds extends Data.TaggedError("SeveralIds")<{
  readonly ids: ReadonlyArray<string>
  readonly command: string
}> {}

export class IdGivenTwice extends Data.TaggedError("IdGivenTwice")<{
  readonly bare: string
  readonly id: string
  readonly command: string
}> {}

export class BadOption extends Data.TaggedError("BadOption")<{
  readonly option: string
  readonly given: string
  readonly allowed: ReadonlyArray<string>
}> {}

export class RegistryUnanswered extends Data.TaggedError("RegistryUnanswered")<{
  readonly url: string
  readonly reason: string
}> {}

export class NotServed extends Data.TaggedError("NotServed")<{
  readonly command: string
}> {}

export class BadRequest extends Data.TaggedError("BadRequest")<{
  readonly line: string
}> {}

export class PageNotShipped extends Data.TaggedError("PageNotShipped")<{
  readonly looked: ReadonlyArray<string>
}> {}

export class PageStopped extends Data.TaggedError("PageStopped")<{
  readonly port: number
  readonly said: string
}> {}

export class T3Unavailable extends Data.TaggedError("T3Unavailable")<{
  readonly reason: string
}> {}

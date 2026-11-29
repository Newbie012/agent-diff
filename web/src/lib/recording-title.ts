interface RecordingTitle {
  whenLine: string | null
  thenLine: string
}

const NESTED = ' > '
const SPLIT = /^(?<when>when\s.+?)\s+(?<then>then\s.+)$/isu
const THEN = /^then\s/iu

const splitNested = (title: string): RecordingTitle | null => {
  const parts = title.split(NESTED).map((part) => part.trim())
  const then = parts.at(-1) ?? ''
  const when = parts.slice(0, -1).join(' › ')

  return parts.length > 1 && THEN.test(then) && when !== ''
    ? { whenLine: when, thenLine: then }
    : null
}

const splitFlat = (title: string): RecordingTitle | null => {
  const groups = SPLIT.exec(title)?.groups

  return groups?.['when'] === undefined || groups['then'] === undefined
    ? null
    : { whenLine: groups['when'], thenLine: groups['then'] }
}

const parseRecordingTitle = (title: string): RecordingTitle => {
  const trimmed = title.trim()

  return splitNested(trimmed) ?? splitFlat(trimmed) ?? { whenLine: null, thenLine: trimmed }
}

export { parseRecordingTitle }
export type { RecordingTitle }

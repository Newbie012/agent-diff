const SECOND = 1000
const MINUTE = 60_000
const HOUR = 3_600_000
const DAY = 86_400_000
const WEEK = 604_800_000

const DATE = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' })

const getRelativeTime = (iso: string, now: number) => {
  const elapsed = now - Date.parse(iso)

  if (elapsed < MINUTE) {
    return 'now'
  }

  if (elapsed < HOUR) {
    return `${String(Math.floor(elapsed / MINUTE))}m`
  }

  if (elapsed < DAY) {
    return `${String(Math.floor(elapsed / HOUR))}h`
  }

  if (elapsed < WEEK) {
    return `${String(Math.floor(elapsed / DAY))}d`
  }

  return DATE.format(new Date(iso))
}

export { getRelativeTime, SECOND }

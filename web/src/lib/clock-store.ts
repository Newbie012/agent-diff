const TICK_MS = 30_000

let now = 0

const subscribeClock = (notify: () => void) => {
  now = Date.now()

  const timer = setInterval(() => {
    now = Date.now()
    notify()
  }, TICK_MS)

  return () => {
    clearInterval(timer)
  }
}

const getClock = () => now

const getServerClock = () => 0

export { getClock, getServerClock, subscribeClock }

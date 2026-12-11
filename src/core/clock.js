export function createClock(base = 600, increment = 0) {
  return { remaining: { w: base * 1000, b: base * 1000 }, increment: increment * 1000, active: null, startedAt: null }
}

export function remainingAt(clock, now) {
  if (clock.startedAt === null || !clock.active) return clock.remaining
  return {
    ...clock.remaining,
    [clock.active]: Math.max(0, clock.remaining[clock.active] - Math.max(0, now - clock.startedAt)),
  }
}

export function pauseClock(clock, now) {
  return { ...clock, remaining: remainingAt(clock, now), startedAt: null }
}

export function startClock(clock, color, now) {
  return { ...pauseClock(clock, now), active: color, startedAt: now }
}

export function switchClock(clock, from, to, now) {
  const paused = pauseClock(clock, now)
  paused.remaining = { ...paused.remaining, [from]: paused.remaining[from] + clock.increment }
  return startClock(paused, to, now)
}

export const isLowTime = ms => ms <= 10_000

export function formatClock(ms) {
  if (isLowTime(ms)) {
    const centiseconds = Math.ceil(ms / 10)
    const seconds = String(Math.floor(centiseconds / 100)).padStart(2, '0')
    const fraction = String(centiseconds % 100).padStart(2, '0')
    return `0:${seconds}.${fraction}`
  }
  const seconds = Math.ceil(ms / 1000)
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':')
}

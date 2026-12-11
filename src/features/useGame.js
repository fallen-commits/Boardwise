import { useEffect, useMemo, useRef, useState } from 'react'
import { drawClaim, newGame, opposite, outcome, position, restoreGame, submitMove } from '../core/game.js'
import { createClock, isLowTime, pauseClock, remainingAt, startClock, switchClock } from '../core/clock.js'

const key = 'boardwise.session.v1'
const now = () => Date.now()

function initialGame(initialFen, persist) {
  if (persist) {
    try {
      const stored = localStorage.getItem(key)
      if (stored) return restoreGame(stored)
    } catch { /* Begin a valid game if saved data is unavailable. */ }
  }
  return newGame(initialFen)
}

function useSessionState(initial) {
  const [value, setValue] = useState(initial)
  const ref = useRef(value)
  function commit(next) {
    ref.current = typeof next === 'function' ? next(ref.current) : next
    setValue(ref.current)
  }
  return [value, commit, ref]
}

export function useGame({ initialFen, playerColors, persist, onMove, externalClock, initialControl = '600+0' }) {
  const [game, setGame, gameRef] = useSessionState(() => initialGame(initialFen, persist))
  const [control, setControl] = useState(initialControl)
  const [clock, setClock, clockRef] = useSessionState(() => createClock(...initialControl.split('+').map(Number)))
  const [clockHistory, setClockHistory, clockHistoryRef] = useSessionState(() => Array.from({ length: game.moves.length + 1 }, () => clock))
  const [time, setTime] = useState(now)
  const chess = useMemo(() => position(game), [game])
  const atEnd = game.cursor === game.moves.length
  const turn = chess.turn()
  const result = useMemo(() => (atEnd ? game.result : null) ?? outcome(chess), [atEnd, game.result, chess])
  const activeClock = externalClock ?? clock
  const remaining = remainingAt(activeClock, time)
  const running = activeClock.startedAt !== null
  const precise = running && isLowTime(remaining[activeClock.active])
  const expired = !externalClock && clock.startedAt !== null && remainingAt(clock, now())[clock.active] <= 0

  function end(result) {
    setClock(current => pauseClock(current, now()))
    setGame(current => ({ ...current, result, offer: null }))
  }

  useEffect(() => {
    if (!running) return
    if (precise) {
      let frame
      function update() {
        setTime(now())
        frame = requestAnimationFrame(update)
      }
      frame = requestAnimationFrame(update)
      return () => cancelAnimationFrame(frame)
    }
    const timer = setInterval(() => setTime(now()), 100)
    return () => clearInterval(timer)
  }, [running, precise])

  useEffect(() => {
    if (!persist) return
    try { localStorage.setItem(key, JSON.stringify(game)) } catch { /* Storage is optional. */ }
  }, [game, persist])

  useEffect(() => {
    if (!expired || result) return
    const winner = opposite(clock.active)
    const pieces = chess.board().flat().filter(Boolean)
    const potential = pieces.filter(piece => piece.color === winner && piece.type !== 'k')
    const opponentMaterial = pieces.some(piece => piece.color !== winner && piece.type !== 'k')
    const canMate = potential.length > 1 || potential.some(piece => 'pqr'.includes(piece.type)) ||
      (potential.length === 1 && opponentMaterial)
    end({ reason: 'Time expired', winner: canMate ? winner : undefined })
  }, [expired, result, clock.active, chess, time])

  function move(input, external = false) {
    const game = gameRef.current
    const clock = clockRef.current
    const at = now()
    if (!externalClock && clock.startedAt !== null && remainingAt(clock, at)[clock.active] <= 0) return false
    const next = submitMove(game, input, external ? undefined : playerColors)
    if (!next) return false
    const finished = outcome(position(next.game))
    const nextClock = externalClock ? clock :
      switchClock(clock, next.move.color, opposite(next.move.color), at)
    const paused = pauseClock(nextClock, at)
    setTime(at)
    setClock(finished || (clock.active && clock.startedAt === null) ? paused : nextClock)
    setClockHistory([...clockHistoryRef.current.slice(0, game.cursor + 1), paused])
    setGame(next.game)
    onMove?.({ move: next.move, fen: next.move.after, game: next.game })
    return true
  }

  function navigate(cursor) {
    if (cursor < 0 || cursor > game.moves.length || cursor === game.cursor) return
    setGame({ ...game, cursor, offer: null })
    setClock(clockHistory[cursor] ?? pauseClock(clock, now()))
  }

  function load(nextGame) {
    position(nextGame, nextGame.moves.length)
    const [base, increment] = control.split('+').map(Number)
    const fresh = createClock(base, increment)
    setClock(fresh)
    setClockHistory(Array.from({ length: nextGame.moves.length + 1 }, () => fresh))
    setGame(structuredClone(nextGame))
  }

  function changeControl(value) {
    const [base, increment] = value.split('+').map(Number)
    const fresh = createClock(base, increment)
    setClock(fresh)
    setClockHistory(Array.from({ length: game.moves.length + 1 }, () => fresh))
    setControl(value)
  }

  return { game, chess, result, turn, atEnd, move, navigate, load, control, changeControl,
    readGame: () => gameRef.current,
    clockView: { remaining, running, active: activeClock.active, external: !!externalClock },
    toggleClock: () => {
      const at = now()
      setTime(at)
      setClock(running ? pauseClock(clock, at) : startClock(clock, turn, at))
    },
    offerDraw: () => setGame({ ...game, offer: turn }),
    declineDraw: () => setGame({ ...game, offer: null }),
    acceptDraw: () => end({ reason: 'Draw by agreement' }),
    resign: () => end({ reason: `${turn === 'w' ? 'White' : 'Black'} resigned`, winner: opposite(turn) }),
    claimDraw: intended => {
      const reason = drawClaim(chess, intended)
      if (reason) end({ reason })
      return !!reason
    },
  }
}

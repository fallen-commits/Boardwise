import { useEffect, useMemo } from 'react'
import { Chess } from 'chess.js'
import { PlayablePosition } from './board/LocalChessboard.jsx'
import { formatClock, isLowTime } from './core/clock.js'

export function OnlineFriendBoard({ game, appearance, onMove, mount }) {
  const chess = useMemo(() => {
    const position = new Chess()
    if (game.pgn) position.loadPgn(game.pgn)
    return position
  }, [game.pgn])
  const turn = chess.turn()
  const last = chess.history({ verbose: true }).at(-1)
  useEffect(() => {
    const times = [...document.querySelectorAll('.online-clock')]
    const colors = game.color === 'w' ? ['b', 'w'] : ['w', 'b']
    const received = performance.now()
    function displayClocks() {
      if (mount.hidden) return
      for (const [index, color] of colors.entries()) {
        const base = color === 'w' ? game.whiteMs : game.blackMs
        const elapsed = game.turnStartedAt && turn === color
          ? Math.max(0, game.serverTime - new Date(game.turnStartedAt).getTime() + performance.now() - received)
          : 0
        const remaining = Math.max(0, base - elapsed)
        times[index].querySelector('.online-clock-time').textContent = formatClock(remaining).replace(/^0(?=\d:)/, '')
        times[index].toggleAttribute('data-low-time', isLowTime(remaining))
      }
    }
    displayClocks()
    const timer = setInterval(displayClocks, 100)
    return () => clearInterval(timer)
  }, [game, mount, turn])

  const status = game.result || (turn === game.color ? 'Your turn' : 'Opponent’s turn')
  return <PlayablePosition chess={chess} last={last} finished={game.status !== 'active' || turn !== game.color}
    onMove={onMove} label="Online friend match" status={status} showStatus={false}
    appearance={{ ...appearance, flipped: game.color === 'b' }} />
}

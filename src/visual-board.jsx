import { useEffect, useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import { PlayablePosition } from './board/LocalChessboard.jsx'
import { colorName } from './board/geometry.js'
import { formatClock } from './core/clock.js'
import { useGame } from './features/useGame.js'
import './board.css'

const players = ['w', 'b']
const mount = document.querySelector('#visual-game')
const preview = document.querySelector('.online-board')
const start = document.querySelector('#online-new [data-open=match-preview]')
const clocks = [...document.querySelectorAll('.online-clock')]
const root = createRoot(mount)
let gameNumber = 0
let initialControl

function VisualGame({ appearance }) {
  const game = useGame({ initialControl, playerColors: players })
  const last = useMemo(() => game.chess.history({ verbose: true }).at(-1), [game.chess])
  const { remaining } = game.clockView

  useEffect(() => {
    function paintClocks() {
      if (location.hash !== '#online') return
      const order = appearance.flipped ? players : ['b', 'w']
      clocks.forEach((clock, index) => {
        const color = order[index]
        clock.textContent = formatClock(remaining[color]).replace(/^0(?=\d:)/, '')
        clock.setAttribute('aria-label', colorName(color) + ' time')
      })
    }
    paintClocks()
    window.addEventListener('hashchange', paintClocks)
    return () => window.removeEventListener('hashchange', paintClocks)
  }, [appearance.flipped, remaining.w, remaining.b])

  const result = game.result
  const status = result && (result.winner
    ? `${colorName(result.winner)} wins · ${result.reason}`
    : `Draw · ${result.reason}`)

  return <PlayablePosition chess={game.chess} last={last} finished={Boolean(result)}
    onMove={game.move} appearance={appearance} status={status || undefined} />
}

function render() {
  const colors = getComputedStyle(preview)
  const appearance = {
    squareColors: { light: colors.getPropertyValue('--light').trim(), dark: colors.getPropertyValue('--dark').trim() },
    flipped: mount.dataset.flipped === 'true',
    coordinates: mount.dataset.coordinates === 'inside',
    set: mount.dataset.pieces,
    theme: 'visual',
  }
  root.render(<VisualGame key={gameNumber} appearance={appearance} />)
}

function startLocalGame() {
  const [base, increment = '0'] = document.querySelector('#online-time').value.split('+')
  initialControl = Number(base) * 60 + '+' + increment
  delete mount.dataset.startRequested
  gameNumber += 1
  mount.dataset.active = 'true'
  mount.dispatchEvent(new Event('local-game-started'))
  render()
}

start.removeAttribute('data-open')
start.addEventListener('click', startLocalGame)
mount.addEventListener('local-game-request', startLocalGame)
if (mount.dataset.startRequested === 'true') startLocalGame()
mount.addEventListener('board-appearance', () => {
  if (gameNumber) render()
})
document.querySelector('.online-panel-footer > span').textContent = 'Local two-player'

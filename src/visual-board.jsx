import { useEffect, useMemo, useRef, useState } from 'react'
import confetti from 'canvas-confetti'
import { Trophy, X } from 'lucide-react'
import { createPortal } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { PlayablePosition } from './board/LocalChessboard.jsx'
import { colorName } from './board/geometry.js'
import { formatClock, isLowTime } from './core/clock.js'
import { position } from './core/game.js'
import { LiveGamePanel } from './features/LiveGamePanel.jsx'
import { CapturedPieces } from './features/Players.jsx'
import { useGame } from './features/useGame.js'
import { OnlineFriendBoard } from './OnlineFriendBoard.jsx'
import './board.css'

const players = ['w', 'b']
const blackFirst = ['b', 'w']
const mount = document.querySelector('#visual-game')
const preview = document.querySelector('.online-board')
const movesTab = document.querySelector('#tab-local-game')
const movesPanel = document.querySelector('#online-local-game')
const start = document.querySelector('#online-new [data-open=match-preview]')
const captureSlots = [...document.querySelectorAll('.online-player-captures')]
const clocks = [...document.querySelectorAll('.online-clock')]
const root = createRoot(mount)
const friendMount = document.querySelector('#online-friend-board')
const friendRoot = createRoot(friendMount)
let gameNumber = 0
let initialControl

function celebrateWin(board) {
  const bounds = board.getBoundingClientRect()
  if (!bounds.width || !bounds.height) return
  const origin = {
    x: (bounds.left + bounds.width / 2) / window.innerWidth,
    y: (bounds.top + bounds.height * 0.7) / window.innerHeight,
  }
  const bursts = [
    { particleCount: 50, spread: 26, startVelocity: 55 },
    { particleCount: 40, spread: 60 },
    { particleCount: 70, spread: 100, decay: 0.91, scalar: 0.8 },
    { particleCount: 20, spread: 120, startVelocity: 25, decay: 0.92, scalar: 1.2 },
    { particleCount: 20, spread: 120, startVelocity: 45 },
  ]
  for (const burst of bursts) {
    confetti({ ...burst, origin, colors: ['#ffffff'], disableForReducedMotion: true })
  }
}

function VictoryCard({ winner, reason, onDismiss, onReview }) {
  return <div className="victory-overlay">
    <section className="victory-card" data-tilt-card aria-labelledby="victory-title" onKeyDown={event => {
      if (event.key === 'Escape') onDismiss()
    }}>
      <button className="icon-button victory-close" type="button" aria-label="Close victory card" autoFocus
        onClick={onDismiss}><X size={18} aria-hidden="true" /></button>
      <div className="victory-emblem"><Trophy size={24} aria-hidden="true" /></div>
      <h2 id="victory-title">You win!</h2>
      <p>{colorName(winner)} wins · {reason}</p>
      <div className="victory-actions">
        <button className="btn start" type="button" onClick={onReview}>Review moves</button>
        <button className="btn" type="button" onClick={startLocalGame}>Play again</button>
      </div>
    </section>
  </div>
}

function VisualGame({ appearance, victoryConfetti }) {
  const game = useGame({ initialControl, playerColors: players })
  const history = useMemo(() => game.chess.history({ verbose: true }), [game.chess])
  const [reviewPly, setReviewPly] = useState(null)
  const [playing, setPlaying] = useState(false)
  const [victoryDismissed, dismissVictory] = useState(false)
  const cursor = reviewPly ?? history.length
  const reviewing = cursor < history.length
  const order = appearance.flipped ? players : blackFirst
  const captured = useMemo(() => {
    const pieces = { w: [], b: [] }
    for (const move of history.slice(0, cursor)) {
      if (move.captured) pieces[move.color].push(move.captured)
    }
    return pieces
  }, [cursor, history])
  const shownPosition = useMemo(
    () => reviewing ? position(game.game, cursor) : game.chess,
    [game.game, game.chess, cursor, reviewing],
  )
  const { remaining } = game.clockView

  useEffect(() => {
    function paintClocks() {
      if (location.hash !== '#online') return
      clocks.forEach((clock, index) => {
        const color = order[index]
        clock.querySelector('.online-clock-time').textContent = formatClock(remaining[color]).replace(/^0(?=\d:)/, '')
        clock.toggleAttribute('data-low-time', isLowTime(remaining[color]))
        clock.setAttribute('aria-label', colorName(color) + ' time')
      })
    }
    paintClocks()
    window.addEventListener('hashchange', paintClocks)
    return () => window.removeEventListener('hashchange', paintClocks)
  }, [order, remaining.w, remaining.b])

  const result = game.result
  const winHandled = useRef(false)
  useEffect(() => {
    if (!result?.winner || winHandled.current) return
    winHandled.current = true
    if (victoryConfetti && location.hash === '#online') {
      const board = mount.querySelector('.chessboard')
      if (board) celebrateWin(board)
    }
  }, [result?.winner, victoryConfetti])
  const status = result && (result.winner
    ? `${colorName(result.winner)} wins · ${result.reason}`
    : `Draw · ${result.reason}`)

  function closeVictory() {
    dismissVictory(true)
    movesTab.focus({ preventScroll: true })
  }

  function navigate(ply) {
    if (result?.winner) dismissVictory(true)
    setPlaying(false)
    setReviewPly(ply === history.length ? null : ply)
  }

  function toggleReplay() {
    if (result?.winner) dismissVictory(true)
    if (playing) {
      setPlaying(false)
      return
    }
    if (!reviewing) setReviewPly(0)
    setPlaying(true)
  }

  useEffect(() => {
    if (!playing || !reviewing) return
    const timer = setTimeout(() => {
      if (cursor + 1 >= history.length) {
        setReviewPly(null)
        setPlaying(false)
      } else setReviewPly(cursor + 1)
    }, 650)
    return () => clearTimeout(timer)
  }, [cursor, history.length, playing, reviewing])

  return <>
    <PlayablePosition chess={shownPosition} last={history[cursor - 1]} finished={reviewing || Boolean(result)}
      onMove={game.move} appearance={appearance} showTurn={false} showStatus={false}
      status={reviewing ? (cursor === 0 ? 'Starting Position' : 'Reviewing · ' + history[cursor - 1].san) : status || undefined}>
      {result?.winner && !victoryDismissed && <VictoryCard winner={result.winner} reason={result.reason}
        onDismiss={closeVictory} onReview={() => { navigate(0); closeVictory() }} />}
    </PlayablePosition>
    {order.map((color, index) => createPortal(
      <CapturedPieces color={color} captured={captured[color]} set={appearance.set} />, captureSlots[index], color))}
    {createPortal(<LiveGamePanel history={history} cursor={cursor} playing={playing}
      onNavigate={navigate} onToggleReplay={toggleReplay} game={game} />, movesPanel)}
  </>
}

function boardAppearance() {
  const colors = getComputedStyle(preview)
  return {
    squareColors: { light: colors.getPropertyValue('--light').trim(), dark: colors.getPropertyValue('--dark').trim() },
    flipped: mount.dataset.flipped === 'true',
    coordinates: mount.dataset.coordinates === 'inside',
    set: mount.dataset.pieces,
    theme: 'visual',
  }
}

function render() {
  root.render(<VisualGame key={gameNumber} appearance={boardAppearance()} victoryConfetti={mount.dataset.victoryConfetti === 'true'} />)
}

function startLocalGame() {
  const [base, increment = '0'] = document.querySelector('#online-time').value.split('+')
  initialControl = Number(base) * 60 + '+' + increment
  delete mount.dataset.startRequested
  gameNumber += 1
  mount.dataset.active = 'true'
  mount.dispatchEvent(new Event('local-game-started'))
  movesTab.hidden = false
  movesTab.closest('.online-tabs').classList.add('has-local-game')
  movesTab.click()
  render()
}

start.removeAttribute('data-open')
start.addEventListener('click', startLocalGame)
mount.addEventListener('local-game-request', startLocalGame)
if (mount.dataset.startRequested === 'true') startLocalGame()
mount.addEventListener('board-appearance', () => {
  if (gameNumber) render()
})
function renderFriendBoard() {
  const game = friendMount.game
  friendRoot.render(game ? <OnlineFriendBoard key={game.id} game={game} mount={friendMount}
    appearance={boardAppearance()} onMove={move => {
      friendMount.dispatchEvent(new CustomEvent('friend-move', { detail: move }))
      return true
    }} /> : null)
}

friendMount.addEventListener('friend-game', renderFriendBoard)
mount.addEventListener('board-appearance', renderFriendBoard)
renderFriendBoard()
document.querySelector('.online-panel-footer > span').textContent = 'Local two-player'

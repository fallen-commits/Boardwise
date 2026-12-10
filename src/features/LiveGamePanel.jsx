import { useEffect, useRef, useState } from 'react'
import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Flag, Handshake, Pause, Play } from 'lucide-react'
import { colorName } from '../board/geometry.js'
import { MoveList } from './GamePanel.jsx'

function GameDecision({ request, turn, onClose, onConfirm, finished }) {
  const ref = useRef(null)
  const resign = request === 'resign'
  const player = colorName(turn)
  const other = colorName(turn === 'w' ? 'b' : 'w')

  useEffect(() => {
    ref.current.showModal()
  }, [])

  return <dialog ref={ref} className="popup-card" aria-label={resign ? 'Resign game' : 'Draw request'} onClose={onClose}>
    <form method="dialog" className="popup-shell">
      <header className="settings-header"><h2>{resign ? 'Resign game?' : 'Draw request'}</h2></header>
      <div className="settings-body">
        <p>{finished ? 'This game has already ended.' : resign
          ? `${player} will resign.`
          : `${player} requests a draw. ${other}, do you accept?`}</p>
      </div>
      <footer className="settings-actions">
        <button className="btn" autoFocus>{resign ? 'Cancel' : 'Decline'}</button>
        <button type="button" className="btn start" disabled={finished} onClick={() => {
          ref.current.close()
          onConfirm()
        }}>{resign ? 'Resign' : 'Accept Draw'}</button>
      </footer>
    </form>
  </dialog>
}

export function LiveGamePanel({ history, cursor, playing, onNavigate, onToggleReplay, game }) {
  const [request, setRequest] = useState(null)
  const scroll = useRef(null)
  const end = history.length
  const finished = Boolean(game.result)
  const replayControls = [
    ['First move', ChevronFirst, () => onNavigate(0), cursor === 0],
    ['Previous move', ChevronLeft, () => onNavigate(cursor - 1), cursor === 0],
    [playing ? 'Pause replay' : 'Play replay', playing ? Pause : Play, onToggleReplay, end === 0],
    ['Next move', ChevronRight, () => onNavigate(cursor + 1), cursor === end],
    ['Last move', ChevronLast, () => onNavigate(end), cursor === end],
  ]

  useEffect(() => {
    const list = scroll.current
    const current = list.querySelector('[aria-current="step"]')
    if (!current) return
    const view = list.getBoundingClientRect()
    const move = current.getBoundingClientRect()
    if (move.top < view.top) list.scrollTop += move.top - view.top
    if (move.bottom > view.bottom) list.scrollTop += move.bottom - view.bottom
  }, [cursor])

  return <>
    <div ref={scroll} className="local-game-moves" aria-label="Algebraic move notation">
      <button type="button" className="local-position-row" aria-current={cursor === 0 ? 'step' : undefined}
        onClick={() => onNavigate(0)}>Starting Position</button>
      {end > 0 && <MoveList history={history} cursor={cursor} onNavigate={onNavigate} />}
    </div>
    <footer className="local-game-controls">
      <div className="local-replay-controls" role="group" aria-label="Move replay">
        {replayControls.map(([label, Icon, action, disabled]) =>
          <button type="button" key={label === 'Pause replay' ? 'Play replay' : label} className="btn"
            title={label} aria-label={label} onClick={action} disabled={disabled}>
            <Icon size={19} aria-hidden="true" />
          </button>)}
      </div>
      <div className="local-game-actions">
        <button type="button" className="btn" onClick={() => setRequest('resign')} disabled={finished}>
          <Flag size={16} aria-hidden="true" />Resign
        </button>
        <button type="button" className="btn" onClick={() => setRequest('draw')} disabled={finished}>
          <Handshake size={16} aria-hidden="true" />Request Draw
        </button>
      </div>
    </footer>
    {request && <GameDecision request={request} turn={game.turn} finished={finished}
      onClose={() => setRequest(null)}
      onConfirm={request === 'resign' ? game.resign : game.acceptDraw} />}
  </>
}

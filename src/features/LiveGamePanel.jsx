import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Flag, Handshake, Pause, Play } from 'lucide-react'
import { colorName } from '../board/geometry.js'
import { MoveList } from './GamePanel.jsx'
import openingPositions from '../core/openings.tsv?raw'

const openingNames = new Map(openingPositions.trimEnd().split('\n').slice(2).map(line => line.split('\t')))

function identifyOpening(history) {
  for (let index = history.length - 1; index >= 0; index--) {
    const position = history[index].after.split(' ').slice(0, 4).join(' ')
    const name = openingNames.get(position)
    if (name) return name
  }
  return 'Opening not yet identified'
}

function GameDecision({ request, turn, onClose, onConfirm }) {
  const resign = request === 'resign'
  const player = colorName(turn)
  const other = colorName(turn === 'w' ? 'b' : 'w')

  return <div id="local-game-decision" className="local-game-decision" data-request={request}
    role="group" aria-label={resign ? 'Resign game' : 'Draw request'}
    onKeyDown={event => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }}>
    {!resign && <p>{`${player} requests a draw. ${other}, do you accept?`}</p>}
    <div className="local-decision-actions">
      <button type="button" className="btn" autoFocus onClick={onClose}>{resign ? 'Cancel' : 'Decline'}</button>
      <button type="button" className={resign ? 'btn resign-confirm' : 'btn start'}
        onClick={onConfirm}>{resign ? 'Confirm' : 'Accept Draw'}</button>
    </div>
  </div>
}

export function LiveGamePanel({ history, cursor, playing, onNavigate, onToggleReplay, game }) {
  const [request, setRequest] = useState(null)
  const scroll = useRef(null)
  const resignButton = useRef(null)
  const drawButton = useRef(null)
  const opening = useMemo(() => identifyOpening(history), [history])
  const end = history.length
  const finished = Boolean(game.result)
  const decision = !finished && request?.ply === end ? request.kind : null

  function closeDecision() {
    setRequest(null)
    const trigger = decision === 'resign' ? resignButton : drawButton
    trigger.current?.focus()
  }

  function confirmDecision() {
    if (!decision) return
    setRequest(null)
    if (decision === 'resign') game.resign()
    else game.acceptDraw()
  }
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
      <p className="local-opening-name">{opening}</p>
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
        {decision && <GameDecision key={decision} request={decision} turn={game.turn}
          onClose={closeDecision} onConfirm={confirmDecision} />}
        <button type="button" className="btn" ref={resignButton}
          aria-expanded={decision === 'resign'} aria-controls={decision === 'resign' ? 'local-game-decision' : undefined}
          onClick={() => setRequest({ kind: 'resign', ply: end })} disabled={finished}>
          <Flag size={16} aria-hidden="true" />Resign
        </button>
        <button type="button" className="btn" ref={drawButton}
          aria-expanded={decision === 'draw'} aria-controls={decision === 'draw' ? 'local-game-decision' : undefined}
          onClick={() => setRequest({ kind: 'draw', ply: end })} disabled={finished}>
          <Handshake size={16} aria-hidden="true" />Request Draw
        </button>
      </div>
    </footer>
  </>
}

import { Clock3 } from 'lucide-react'
import { Piece } from '../board/Piece.jsx'
import { colorName } from '../board/geometry.js'
import { formatClock, isLowTime } from '../core/clock.js'

export function ChessClock({ remaining, active, running }) {
  const time = formatClock(remaining)
  return <div className={`clock ${active ? 'clock-active' : ''}`} data-low-time={isLowTime(remaining) || undefined}
    aria-label={`${time}, ${running ? 'running' : 'paused'}`}>
    <Clock3 size={16} aria-hidden="true" /><span>{time}</span>
  </div>
}

export function PlayerInfo({ color, current, remaining, active, running, captured = [], set, artwork }) {
  return <div className="player">
    <div className={`avatar avatar--${color}`}><Piece piece={{ color, type: 'k' }} set={set} artwork={artwork} /></div>
    <div className="player-label">
      <strong>{colorName(color)}</strong>
      <span>{current ? 'To move' : 'Local player'}</span>
    </div>
    <div className="captured" aria-label={`${captured.length} captured pieces`}>
      {captured.map((type, index) => <Piece key={index} piece={{ color: color === 'w' ? 'b' : 'w', type }} set={set} artwork={artwork} />)}
    </div>
    <ChessClock remaining={remaining} active={active} running={running} />
  </div>
}

import { Clock3 } from 'lucide-react'
import { Piece } from '../board/Piece.jsx'
import { colorName, pieceNames } from '../board/geometry.js'
import { formatClock, isLowTime } from '../core/clock.js'

export function ChessClock({ remaining, active, running }) {
  const time = formatClock(remaining)
  return <div className={`clock ${active ? 'clock-active' : ''}`} data-low-time={isLowTime(remaining) || undefined}
    aria-label={`${time}, ${running ? 'running' : 'paused'}`}>
    <Clock3 size={16} aria-hidden="true" /><span>{time}</span>
  </div>
}

export function CapturedPieces({ color, captured, set, artwork }) {
  if (!captured.length) return null
  const capturedColor = color === 'w' ? 'b' : 'w'
  const groups = new Map()
  for (const type of captured) groups.set(type, (groups.get(type) ?? 0) + 1)
  const names = [...groups].flatMap(([type, count]) => Array(count).fill(pieceNames[type])).join(', ')
  return <div className="captured" role="group" aria-label={`${colorName(color)} captured: ${names}`}>
    {[...groups].map(([type, count]) => <span className="captured-group" key={type}>
      {Array.from({ length: count }, (_, index) => <Piece key={index} piece={{ color: capturedColor, type }}
        set={set} artwork={artwork} />)}
    </span>)}
  </div>
}

export function PlayerInfo({ color, current, remaining, active, running, captured = [], set, artwork }) {
  return <div className="player">
    <div className={`avatar avatar--${color}`}><Piece piece={{ color, type: 'k' }} set={set} artwork={artwork} /></div>
    <div className="player-label">
      <strong>{colorName(color)}</strong>
      <span>{current ? 'To move' : 'Local player'}</span>
      <CapturedPieces color={color} captured={captured} set={set} artwork={artwork} />
    </div>
    <ChessClock remaining={remaining} active={active} running={running} />
  </div>
}

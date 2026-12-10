import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { centerOf, pieceNames } from './geometry.js'
import { Piece } from './Piece.jsx'
import { IconButton } from '../ui/primitives.jsx'

export function Promotion({ square, flipped, color, set, artwork, onChoose, onClose }) {
  const ref = useRef(null)
  const [x, y] = centerOf(square, flipped)
  useEffect(() => {
    const previous = document.activeElement
    ref.current.querySelector('button').focus()
    return () => { if (previous?.isConnected) previous.focus() }
  }, [])
  return <div ref={ref} className="promotion" role="dialog" aria-modal="true" aria-label="Choose promotion"
    style={{ left: `${Math.min(x - .5, 5.1) * 12.5}%`, top: y < 4 ? '3%' : 'auto', bottom: y >= 4 ? '3%' : 'auto' }}
    onKeyDown={event => {
      if (event.key === 'Escape') onClose()
      if (event.key === 'Tab') {
        const buttons = Array.from(ref.current.querySelectorAll('button'))
        const next = buttons.indexOf(document.activeElement) + (event.shiftKey ? -1 : 1)
        event.preventDefault()
        buttons[(next + buttons.length) % buttons.length].focus()
      }
    }}>
    {['q', 'r', 'b', 'n'].map(type => <IconButton key={type} label={`Promote to ${pieceNames[type]}`}
      onClick={() => onChoose(type)}><Piece piece={{ color, type }} set={set} artwork={artwork} /></IconButton>)}
    <IconButton label="Cancel promotion" onClick={onClose}><X size={16} /></IconButton>
  </div>
}

import { pieceArtwork } from './geometry.js'

const symbols = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }
export function Piece({ piece, set = 'classic', artwork = pieceArtwork }) {
  const src = artwork(piece, set)
  return src ? <img className="piece" src={src} alt="" draggable={false} />
    : <span className={`piece piece-symbol piece-symbol--${piece.color}`} aria-hidden="true">{symbols[piece.type]}</span>
}

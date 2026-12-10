import { pieceArtwork } from './geometry.js'

const symbols = {
  w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟\uFE0E' },
}
export function Piece({ piece, set = 'classic', artwork = pieceArtwork }) {
  const src = artwork(piece, set)
  return src ? <img className="piece" src={src} alt="" draggable={false} data-cburnett={set === 'classic' ? piece.type : undefined} />
    : <span className={`piece piece-symbol piece-symbol--${piece.type === 'p' && piece.color === 'b' ? 'pawn' : piece.color}`} aria-hidden="true">{symbols[piece.color][piece.type]}</span>
}

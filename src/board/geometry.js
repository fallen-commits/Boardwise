const files = 'abcdefgh'
const ranks = '87654321'
export const squaresFor = flipped => {
  const squares = Array.from(ranks, rank => Array.from(files, file => file + rank)).flat()
  return flipped ? squares.reverse() : squares
}
export const isDark = square => (files.indexOf(square[0]) + Number(square[1])) % 2 === 1
export const centerOf = (square, flipped) => {
  const index = squaresFor(flipped).indexOf(square)
  return [index % 8 + 0.5, Math.floor(index / 8) + 0.5]
}
export const pieceNames = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }
export const colorName = color => color === 'w' ? 'White' : 'Black'
export const pieceArtwork = (piece, set = 'classic') =>
  set === 'classic' ? `${import.meta.env.BASE_URL}pieces/${piece.color}${piece.type}.png` : null
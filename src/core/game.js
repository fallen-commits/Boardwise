import { Chess, DEFAULT_POSITION } from 'chess.js'

export const opposite = color => color === 'w' ? 'b' : 'w'
export const uci = move => move.from + move.to + (move.promotion ?? '')
const moveInput = move => typeof move === 'string' && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move)
  ? { from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] }
  : move

function validatedChess(fen) {
  const chess = new Chess(fen.trim().replace(/\s+/g, ' '))
  const pieces = chess.board().flat().filter(Boolean)
  const previousKing = pieces.find(piece => piece.type === 'k' && piece.color !== chess.turn())
  if (chess.isAttacked(previousKing.square, chess.turn()))
    throw new Error('The side that just moved cannot be in check.')
  const [, turn, castling, enPassant] = fen.trim().split(/\s+/)
  const castlePieces = {
    K: ['e1', 'h1', 'w'], Q: ['e1', 'a1', 'w'],
    k: ['e8', 'h8', 'b'], q: ['e8', 'a8', 'b'],
  }
  for (const right of castling ?? '-') {
    if (right === '-') continue
    const [kingSquare, rookSquare, color] = castlePieces[right]
    const king = chess.get(kingSquare)
    const rook = chess.get(rookSquare)
    if (king?.type !== 'k' || king.color !== color || rook?.type !== 'r' || rook.color !== color)
      throw new Error('Castling rights require a king and rook on their original squares.')
  }
  if (enPassant && enPassant !== '-') {
    const file = enPassant[0]
    const pawn = chess.get(file + (turn === 'w' ? '5' : '4'))
    const start = file + (turn === 'w' ? '7' : '2')
    if (pawn?.type !== 'p' || pawn.color === turn || chess.get(start) || chess.get(enPassant))
      throw new Error('En passant requires an opposing pawn that just advanced two squares.')
  }
  return chess
}

export function newGame(fen = DEFAULT_POSITION) {
  validatedChess(fen)
  return { fen, moves: [], cursor: 0, headers: {}, result: null, offer: null }
}

export function position(game, cursor = game.cursor) {
  const chess = validatedChess(game.fen)
  for (const move of game.moves.slice(0, cursor)) chess.move(moveInput(move))
  return chess
}

export const repetitionsKey = fen => fen.split(' ').slice(0, 4).join(' ')

export function drawState(chess) {
  const history = chess.history({ verbose: true })
  const key = repetitionsKey(chess.fen())
  const first = history[0]?.before ?? chess.fen()
  const repetitions = [first, ...history.map(move => move.after)]
    .filter(fen => repetitionsKey(fen) === key).length
  return { repetitions, halfmoves: Number(chess.fen().split(' ')[4]) }
}

export function outcome(chess) {
  if (chess.isCheckmate()) return { reason: 'Checkmate', winner: opposite(chess.turn()) }
  if (chess.isStalemate()) return { reason: 'Stalemate' }
  if (chess.isInsufficientMaterial()) return { reason: 'Insufficient material' }
  const { repetitions, halfmoves } = drawState(chess)
  if (repetitions >= 5) return { reason: 'Fivefold repetition' }
  if (halfmoves >= 150) return { reason: 'Seventy-five-move rule' }
  return null
}

export function drawClaim(chess, intended) {
  if (intended) {
    try { chess.move(moveInput(intended)) } catch { return null }
  }
  const { repetitions, halfmoves } = drawState(chess)
  if (intended) chess.undo()
  return repetitions >= 3 ? 'Threefold repetition' : halfmoves >= 100 ? 'Fifty-move rule' : null
}

export function submitMove(game, input, allowed = ['w', 'b']) {
  const chess = position(game)
  if (!allowed.includes(chess.turn()) || (game.result && game.cursor === game.moves.length) || outcome(chess)) return null
  try {
    const move = chess.move(moveInput(input))
    const moves = [...game.moves.slice(0, game.cursor), uci(move)]
    return { game: { ...game, moves, cursor: moves.length, result: null, offer: null }, move }
  } catch { return null }
}

export function importPgn(pgn) {
  const chess = new Chess()
  chess.loadPgn(pgn)
  const headers = chess.getHeaders()
  const history = chess.history({ verbose: true })
  const initialFen = headers.FEN ?? history[0]?.before ?? chess.fen()
  const result = { '1-0': { winner: 'w' }, '0-1': { winner: 'b' }, '1/2-1/2': {} }[headers.Result]
  return {
    ...newGame(initialFen),
    headers,
    moves: history.map(uci),
    cursor: history.length,
    result: result ? { ...result, reason: outcome(chess)?.reason ?? 'Imported result' } : null,
  }
}

export function exportPgn(game) {
  const chess = position(game)
  const result = (game.cursor === game.moves.length ? game.result : null) ?? outcome(chess)
  for (const [key, value] of Object.entries(game.headers))
    if (!['Result', 'FEN', 'SetUp'].includes(key)) chess.setHeader(key, value)
  chess.setHeader('Result', result ? ({ w: '1-0', b: '0-1' }[result.winner] ?? '1/2-1/2') : '*')
  return chess.pgn()
}

export function restoreGame(serialized) {
  const game = JSON.parse(serialized)
  if (!Array.isArray(game.moves) || !Number.isInteger(game.cursor) || game.cursor < 0 || game.cursor > game.moves.length)
    throw new Error('Invalid game history')
  position(game, game.moves.length)
  return game
}

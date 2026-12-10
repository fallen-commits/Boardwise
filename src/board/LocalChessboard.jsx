import { useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { Chessboard } from './Chessboard.jsx'
import { Promotion } from './Promotion.jsx'
import { colorName } from './geometry.js'

function positionStatus(chess) {
  const player = colorName(chess.turn())
  if (chess.isCheckmate()) return `Checkmate · ${colorName(chess.turn() === 'w' ? 'b' : 'w')} wins`
  if (chess.isStalemate()) return 'Draw · Stalemate'
  if (chess.isInsufficientMaterial()) return 'Draw · Insufficient material'
  if (chess.isThreefoldRepetition()) return 'Draw · Threefold repetition'
  if (chess.isDrawByFiftyMoves()) return 'Draw · Fifty-move rule'
  return `${player} to move${chess.isCheck() ? ' · Check' : ''}`
}

export function LocalChessboard({ initialFen }) {
  const game = useRef(null)
  if (!game.current) game.current = new Chess(initialFen)
  const chess = game.current
  const [last, setLast] = useState([])
  const [promotion, setPromotion] = useState(null)

  const pieces = Object.fromEntries(chess.board().flat().filter(Boolean).map(piece => [piece.square, piece]))
  const legal = {}
  const finished = chess.isGameOver()
  const turn = chess.turn()

  if (!finished) {
    for (const move of chess.moves({ verbose: true })) (legal[move.from] ??= []).push(move)
  }

  const check = chess.isCheck()
    ? Object.keys(pieces).find(square => pieces[square].color === turn && pieces[square].type === 'k')
    : undefined

  function play(input) {
    if (chess.isGameOver()) return
    const move = chess.move(input)
    setLast([move.from, move.to])
    setPromotion(null)
  }

  function moveIntent(from, to) {
    if (promotion || finished) return
    const destination = legal[from]?.find(move => move.to === to)
    if (destination?.promotion) setPromotion({ from, to })
    else if (destination) play({ from, to })
  }

  return <section className="local-chessboard" aria-label="Local chess game">
    <p className="board-status" role="status">{positionStatus(chess)}</p>
    <Chessboard positionKey={chess.fen()} pieces={pieces} legal={legal}
      allowed={!finished && !promotion} onIntent={moveIntent} last={last} check={check}>
      {promotion && <Promotion square={promotion.to} color={turn}
        onChoose={choice => play({ ...promotion, promotion: choice })}
        onClose={() => setPromotion(null)} />}
    </Chessboard>
  </section>
}

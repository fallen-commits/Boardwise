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
  const [last, setLast] = useState(null)

  function play(input) {
    if (chess.isGameOver()) return false
    setLast(chess.move(input))
    return true
  }

  return <PlayablePosition chess={chess} last={last} finished={chess.isGameOver()} onMove={play} />
}

export function PlayablePosition({ chess, last, finished, onMove, status, showTurn = true, showStatus = true, appearance = {}, children, label = 'Local chess game' }) {
  const [promotion, setPromotion] = useState(null)
  const pieces = Object.fromEntries(chess.board().flat().filter(Boolean).map(piece => [piece.square, piece]))
  const legal = {}
  const turn = chess.turn()

  if (!finished) {
    for (const move of chess.moves({ verbose: true })) (legal[move.from] ??= []).push(move)
  }

  const check = chess.isCheck()
    ? Object.keys(pieces).find(square => pieces[square].color === turn && pieces[square].type === 'k')
    : undefined

  function moveIntent(from, to) {
    if (promotion || finished) return
    const destination = legal[from]?.find(move => move.to === to)
    if (destination?.promotion) setPromotion({ from, to })
    else if (destination) onMove({ from, to })
  }

  const defaultStatus = positionStatus(chess)
  const visibleStatus = status ?? (showTurn || finished ? defaultStatus : check ? 'Check' : '')

  return <section className="local-chessboard" aria-label={label}>
    <p className={showStatus && visibleStatus ? 'board-status' : 'board-status board-status--visually-hidden'} role="status">
      {visibleStatus || defaultStatus}
    </p>
    <Chessboard {...appearance} positionKey={chess.fen()} pieces={pieces} legal={legal}
      allowed={!finished && !promotion} onIntent={moveIntent} last={last ? [last.from, last.to] : []} check={check}>
      {promotion && !finished && <Promotion square={promotion.to} color={turn}
        flipped={appearance.flipped} set={appearance.set}
        onChoose={choice => {
          if (onMove({ ...promotion, promotion: choice })) setPromotion(null)
        }}
        onClose={() => setPromotion(null)} />}
      {children}
    </Chessboard>
  </section>
}

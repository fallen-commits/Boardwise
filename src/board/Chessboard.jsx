import { Piece } from './Piece.jsx'
import { Annotations } from './Annotations.jsx'
import { colorName, isDark, pieceNames, squaresFor } from './geometry.js'
import { useMoveAnimation } from './useMoveAnimation.js'
import { useBoardInput } from './useBoardInput.js'

export function BoardSquare({ square, piece, index, flags, set, artwork, input, coordinates }) {
  return <button type="button" data-square={square}
    aria-label={piece ? `${square}, ${colorName(piece.color)} ${pieceNames[piece.type]}` : square}
    aria-pressed={flags.selected} tabIndex={input.focus === square ? 0 : -1}
    className={['square', isDark(square) ? 'dark' : 'light',
      ...Object.keys(flags).filter(key => flags[key])].join(' ')}
    onFocus={() => input.setFocus(square)} onKeyDown={event => input.keyDown(event, square)}
    onPointerDown={event => input.pointerDown(event, square)} onPointerMove={input.pointerMove}
    onPointerUp={event => input.pointerUp(event, square)} onPointerCancel={input.cancelPointer}
    onClick={event => { if (!event.defaultPrevented) input.activate(square, event.detail) }}>
    {coordinates && index % 8 === 0 && <span className="coordinate rank" aria-hidden="true">{square[1]}</span>}
    {coordinates && index >= 56 && <span className="coordinate file" aria-hidden="true">{square[0]}</span>}
    {piece && !flags.dragging && <Piece piece={piece} set={set} artwork={artwork} />}
    {flags.target && <span className={piece ? 'target-ring' : 'target-dot'} aria-hidden="true" />}
  </button>
}

export function Chessboard({ positionKey, pieces, legal = {}, onIntent, allowed = false, flipped = false, last = [],
  check, marks = [], onAnnotate, annotationTool, set, artwork, squareColors, theme = 'grove', showLegal = true, animate = true, coordinates = true, children }) {
  const board = useMoveAnimation({ positionKey, last, flipped, animate })
  const squares = squaresFor(flipped)
  const input = useBoardInput({ positionKey, legal, onIntent, allowed, squares, onAnnotate, annotationTool })
  const targets = legal[input.selected]?.map(move => move.to) ?? []
  return <div ref={board} className={`chessboard ${animate ? '' : 'no-motion'}`} data-theme={theme}
    style={squareColors && { '--board-light': squareColors.light, '--board-dark': squareColors.dark }}
    role="group" aria-label="Chessboard" onContextMenu={onAnnotate ? event => event.preventDefault() : undefined}>
    {squares.map((square, index) => <BoardSquare key={square} square={square} index={index} piece={pieces[square]}
      input={input} set={set} artwork={artwork} coordinates={coordinates} flags={{
        draggable: allowed && !annotationTool && Boolean(legal[square]?.length),
        selected: input.selected === square, last: last.includes(square), check: check === square,
        target: showLegal && targets.includes(square), rejected: input.rejected === square,
        dragging: input.drag?.from === square,
      }} />)}
    {marks.length > 0 && <Annotations marks={marks} flipped={flipped} />}
    {input.drag && pieces[input.drag.from] && <span className="drag-piece" style={{ left: input.drag.x, top: input.drag.y }}>
      <Piece piece={pieces[input.drag.from]} set={set} artwork={artwork} /></span>}
    {children}
  </div>
}

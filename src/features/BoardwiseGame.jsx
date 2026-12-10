import { useImperativeHandle, useMemo, useState } from 'react'
import { ArrowUpRight, CircleHelp, Clock3, Plus } from 'lucide-react'
import { Chessboard } from '../board/Chessboard.jsx'
import { Promotion } from '../board/Promotion.jsx'
import { colorName } from '../board/geometry.js'
import { drawClaim, exportPgn, importPgn, newGame, position } from '../core/game.js'
import { Button, Confirmation, Modal, Notification, Select } from '../ui/primitives.jsx'
import { GamePanel, TimeControls } from './GamePanel.jsx'
import { PlayerInfo } from './Players.jsx'
import { useGame } from './useGame.js'

const both = ['w', 'b']

export function BoardwiseGame({ initialFen, playerColors = both, onMove, externalClock, artwork,
  persist = false, ref, squareColors, initialTheme = 'grove', initialPieceSet = 'classic', annotations = [], showLegal = true, animate = true }) {
  const session = useGame({ initialFen, playerColors, onMove, externalClock, persist })
  const { game, chess, turn, result, atEnd, clockView } = session
  const [flipped, flip] = useState(false)
  const [theme, setTheme] = useState(initialTheme)
  const [set, setSet] = useState(initialPieceSet)
  const [marks, setMarks] = useState([])
  const [annotationTool, setAnnotationTool] = useState('')
  const [panel, setPanel] = useState('moves')
  const [promotion, setPromotion] = useState(null)
  const [dialog, setDialog] = useState(null)
  const [message, setMessage] = useState('')
  const [notation, setNotation] = useState('')
  const [format, setFormat] = useState('FEN')
  const [error, setError] = useState('')
  const [claimMove, setClaimMove] = useState('')

  const { pieces, legal, past, last, check } = useMemo(() => {
    const board = chess.board().flat().filter(Boolean)
    const past = chess.history({ verbose: true })
    const latest = past.at(-1)
    const legal = {}
    for (const move of result ? [] : chess.moves({ verbose: true })) (legal[move.from] ??= []).push(move)
    return {
      pieces: Object.fromEntries(board.map(piece => [piece.square, piece])), legal, past,
      last: latest ? [latest.from, latest.to] : [],
      check: chess.isCheck() ? board.find(piece => piece.type === 'k' && piece.color === chess.turn())?.square : undefined,
    }
  }, [chess, result])
  const history = useMemo(() => atEnd ? past : position(game, game.moves.length).history({ verbose: true }), [atEnd, game, past])
  const canAct = !result && playerColors.includes(turn)
  const activePromotion = !result && promotion
  const activeStatus = result ? (result.winner ? `${colorName(result.winner)} wins` : 'Draw') : `${colorName(turn)} to move`

  useImperativeHandle(ref, () => ({
    getPosition: () => position(session.readGame()).fen(),
    getGame: () => structuredClone(session.readGame()),
    getPgn: () => exportPgn(session.readGame()),
    submitExternalMove: input => {
      const moved = session.move(input, true)
      if (moved) setPromotion(null)
      return moved
    },
    restore: next => { session.load(next); setPromotion(null) },
  }), [session])

  function open(name) {
    setError('')
    setNotation('')
    setClaimMove('')
    setDialog(name)
  }

  function moveIntent(from, to) {
    if (legal[from]?.some(move => move.to === to && move.promotion)) setPromotion({ from, to })
    else session.move({ from, to })
  }

  function navigate(cursor) {
    setPromotion(null)
    session.navigate(cursor)
  }

  function restart(fen = game.fen) {
    session.load(newGame(fen))
    setPromotion(null)
    setMarks([])
    setDialog(null)
    setMessage('')
  }

  async function copy(kind) {
    const value = kind === 'FEN' ? chess.fen() : exportPgn(game)
    try {
      await navigator.clipboard.writeText(value)
      setMessage(`${kind} copied.`)
    } catch {
      setNotation(value)
      setDialog('copy')
    }
  }

  function importPosition() {
    try {
      if (!notation.trim()) throw new Error('Paste a position or game first.')
      const next = format === 'FEN' ? newGame(notation.trim()) : importPgn(notation.trim())
      session.load(next)
      setDialog(null)
      setPromotion(null)
      setMarks([])
      setMessage(`${format} imported.`)
    } catch (failure) { setError(failure.message) }
  }

  function annotate(mark) {
    setMarks(current => {
      const index = current.findIndex(item => item.kind === mark.kind && item.from === mark.from && item.to === mark.to)
      return index < 0 ? [...current, mark] : current.filter((_, i) => i !== index)
    })
  }

  function player(color) {
    return <PlayerInfo color={color} current={!result && turn === color}
      active={!result && turn === color} running={clockView.running && clockView.active === color}
      remaining={clockView.remaining[color]} captured={past.filter(move => move.color === color && move.captured).map(move => move.captured)}
      set={set} artwork={artwork} />
  }

  const close = () => setDialog(null)

  return <main className="workspace">
    <header className="workspace-heading">
      <div><div className="eyebrow"><span /> CHESS WORKSPACE</div>
        <h1>Local analysis<span>.</span></h1>
        <p>Play both sides, explore positions, and review your moves.</p>
      </div>
      <Button className="new-game" variant="primary" onClick={() => game.moves.length || game.result ? open('new') : restart(initialFen)}>
        <Plus size={19} /> New game
      </Button>
    </header>

    <div className="play-layout">
      <section className="play-area" aria-label="Local game">
        <div className="board-toolbar">
          <div className="game-status" role="status"><span />{activeStatus}</div>
          <TimeControls control={session.control} changeControl={session.changeControl} running={clockView.running}
            external={clockView.external} disabled={!!result} toggle={session.toggleClock} />
        </div>
        {player(flipped ? 'w' : 'b')}
        <Chessboard positionKey={chess.fen()} pieces={pieces} legal={canAct ? legal : {}}
          allowed={canAct && !activePromotion} onIntent={moveIntent} flipped={flipped} last={last} check={check}
          marks={[...annotations, ...marks]} onAnnotate={annotate} annotationTool={annotationTool} theme={theme}
          set={set} artwork={artwork} squareColors={squareColors} showLegal={showLegal} animate={animate}>
          {activePromotion && <Promotion square={activePromotion.to} flipped={flipped} color={turn} set={set}
            artwork={artwork} onChoose={type => { session.move({ ...activePromotion, promotion: type }); setPromotion(null) }}
            onClose={() => setPromotion(null)} />}
        </Chessboard>
        {player(flipped ? 'b' : 'w')}
      </section>

      <GamePanel history={history} game={game} navigate={navigate} flip={() => flip(!flipped)} restart={() => open('restart')}
        copy={copy} openImport={() => open('import')} openResign={() => open('resign')}
        canClaim={!!drawClaim(chess)} openClaim={() => open('claim')} offer={session.offerDraw}
        accept={session.acceptDraw} decline={session.declineDraw} canEnd={atEnd && canAct}
        result={result} theme={theme} setTheme={setTheme} set={set} setSet={setSet}
        annotationTool={annotationTool} setAnnotationTool={setAnnotationTool} clearMarks={() => setMarks([])}
        panel={panel} setPanel={setPanel} />
    </div>

    <footer className="workspace-footer">
      <span><Clock3 size={14} /> Local game</span>
      <Button variant="ghost" onClick={() => open('help')}><CircleHelp size={16} /> Board shortcuts <ArrowUpRight size={14} /></Button>
    </footer>
    {message && <Notification>{message}<Button size="small" variant="ghost" onClick={() => setMessage('')}>Dismiss</Button></Notification>}

    {['new', 'restart', 'resign'].includes(dialog) && <Confirmation
      title={dialog === 'resign' ? 'Resign game?' : dialog === 'new' ? 'Start a new game?' : 'Restart this position?'}
      message={dialog === 'resign' ? `${colorName(turn)} will concede the game.` : 'The current move history will be cleared.'}
      action={dialog === 'resign' ? 'Resign' : dialog === 'new' ? 'New game' : 'Restart'}
      onClose={close} onConfirm={() => {
        if (dialog === 'resign') { session.resign(); close() }
        else if (dialog === 'new') restart(initialFen ?? newGame().fen)
        else restart()
      }} />}
    {dialog === 'import' && <Modal title="Import position or game" onClose={close}>
      <Select aria-label="Notation format" value={format} onChange={e => setFormat(e.target.value)}>
        <option>FEN</option><option>PGN</option>
      </Select>
      <textarea aria-label={`Paste ${format}`} placeholder={`Paste ${format} here`} value={notation} onChange={e => setNotation(e.target.value)} />
      {error && <p role="alert" className="error">{error}</p>}
      <div className="modal-actions"><Button onClick={close}>Cancel</Button><Button variant="primary" onClick={importPosition}>Import {format}</Button></div>
    </Modal>}
    {dialog === 'copy' && <Modal title="Copy notation" onClose={close}>
      <textarea aria-label="Notation" readOnly value={notation} onFocus={event => event.target.select()} />
    </Modal>}
    {dialog === 'claim' && <Modal title="Claim a draw" onClose={close}>
      <p>Claim after three repetitions or 50 moves by each side without a pawn move or capture. You can also claim with an intended legal move.</p>
      <label className="field">Intended move (optional)<input placeholder="e.g. Nf3 or g1f3" value={claimMove} onChange={e => setClaimMove(e.target.value)} /></label>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="modal-actions"><Button variant="primary" onClick={() => {
        if (session.claimDraw(claimMove.trim())) close()
        else setError('This position or intended move does not qualify for a draw.')
      }}>Claim draw</Button></div>
    </Modal>}
    {dialog === 'help' && <Modal title="Board shortcuts" onClose={close}>
      <dl className="shortcuts"><dt>Move a piece</dt><dd>Drag, or select a piece and then its destination.</dd>
        <dt>Keyboard</dt><dd>Tab to the board. Use arrow keys to move focus, Enter or Space to select, and Escape to clear selection.</dd>
        <dt>Annotate</dt><dd>Right-click for a circle or right-drag for an arrow. Board tools also has tap and keyboard annotation modes.</dd></dl>
    </Modal>}
  </main>
}

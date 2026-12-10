import { ArrowDownUp, BookOpen, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Circle,
  Flag, Handshake, List, MousePointer2, Pause, Play, Redo2, RotateCcw, Undo2 } from 'lucide-react'
import { Button, IconButton, Select, Tabs } from '../ui/primitives.jsx'

export function MoveList({ history, cursor, onNavigate }) {
  const rows = []
  history.forEach((move, index) => {
    const number = Number(move.before.split(' ')[5])
    if (!rows.length || rows.at(-1).number !== number) rows.push({ number })
    rows.at(-1)[move.color] = { move, ply: index + 1 }
  })
  return <div className="move-list">
    <div className="move-table-head"><span>#</span><span>White</span><span>Black</span></div>
    {rows.length ? <div className="move-table-body">
      {rows.map(({ number, w, b }) => <div className="move-row" key={number}>
        <span>{number}.</span>{[w, b].map((entry, index) => entry
          ? <Button key={index} variant="ghost" aria-current={cursor === entry.ply ? 'step' : undefined}
            onClick={() => onNavigate(entry.ply)}>{entry.move.san}</Button> : <span key={index} />)}
      </div>)}
    </div> : <div className="empty-moves">
      <div className="empty-icon"><List size={23} strokeWidth={1.6} /></div><strong>No moves yet</strong>
      <span>Play a move to start recording.</span>
    </div>}
  </div>
}

export function HistoryControls({ cursor, length, onNavigate }) {
  const entries = [
    ['First position', ChevronFirst, 0, cursor === 0],
    ['Previous move', ChevronLeft, cursor - 1, cursor === 0],
    ['Next move', ChevronRight, cursor + 1, cursor === length],
    ['Latest position', ChevronLast, length, cursor === length],
  ]
  return <div className="history-controls">
    {entries.map(([label, Icon, index, disabled]) => <IconButton key={label} label={label} variant="ghost"
      disabled={disabled} onClick={() => onNavigate(index)}><Icon size={19} /></IconButton>)}
  </div>
}

export function GamePanel({ history, game, navigate, flip, restart, copy, openImport, openResign,
  canClaim, openClaim, offer, accept, decline, canEnd, result, theme, setTheme, set, setSet,
  annotationTool, setAnnotationTool, clearMarks, panel, setPanel }) {
  const { cursor, moves } = game
  return <aside className="sidebar" aria-label="Game controls">
    <section className="game-panel">
      <Tabs label="Game panel" value={panel} onChange={setPanel} items={[
        { id: 'moves', label: <><List size={17} /> Moves</> },
        { id: 'board', label: <><BookOpen size={16} /> Board tools</> },
      ]} />
      {panel === 'moves' ? <>
        <MoveList history={history} cursor={cursor} onNavigate={navigate} />
        <HistoryControls cursor={cursor} length={moves.length} onNavigate={navigate} />
      </> : <div className="board-tools">
        <label>Board theme<Select aria-label="Board theme" value={theme} onChange={e => setTheme(e.target.value)}>
          <option value="grove">Grove</option><option value="slate">Slate</option><option value="walnut">Walnut</option>
        </Select></label>
        <label>Piece set<Select aria-label="Piece set" value={set} onChange={e => setSet(e.target.value)}>
          <option value="classic">Cburnett</option><option value="symbols">Symbols</option>
        </Select></label>
        <label>Annotation<Select aria-label="Annotation" value={annotationTool} onChange={e => setAnnotationTool(e.target.value)}>
          <option value="">Play moves</option><option value="arrow">Draw arrow</option>
          <option value="circle">Draw circle</option><option value="square">Highlight square</option>
        </Select></label>
        <Button onClick={clearMarks}>Clear annotations</Button>
        <p>Right-click a square to circle it, or right-drag to draw an arrow.</p>
      </div>}
      <div className="game-actions">
        <Button onClick={flip}><ArrowDownUp size={17} /> Flip board</Button>
        <Button onClick={restart}><RotateCcw size={16} /> Restart</Button>
        <Button onClick={() => navigate(cursor - 1)} disabled={!cursor}><Undo2 size={17} /> Undo</Button>
        <Button onClick={() => navigate(cursor + 1)} disabled={cursor === moves.length}><Redo2 size={17} /> Redo</Button>
      </div>
      <div className="panel-footer">
        <Button variant="ghost" onClick={openResign} disabled={!canEnd}><Flag size={15} /> Resign</Button>
        {game.offer ? <>
          <Button variant="ghost" onClick={accept}>Accept draw</Button>
          <Button variant="ghost" onClick={decline}>Decline</Button>
        </> : <Button variant="ghost" onClick={offer} disabled={!canEnd}><Handshake size={17} /> Offer draw</Button>}
        <Button variant="ghost" onClick={openClaim} disabled={!canEnd}><Circle size={14} /> {canClaim ? 'Claim draw' : 'Draw claim'}</Button>
      </div>
    </section>
    <section className="position-panel">
      <div className="position-title"><MousePointer2 size={16} /><h2>Position</h2></div>
      <div className="position-actions">
        <Button onClick={() => copy('FEN')}>Copy FEN</Button>
        <Button onClick={() => copy('PGN')}>Copy PGN</Button>
        <Button onClick={openImport}>Import</Button>
      </div>
      {result && <p className="result-detail">{result.reason}</p>}
    </section>
  </aside>
}

export function TimeControls({ control, changeControl, running, external, disabled, toggle }) {
  return <div className="time-controls">
    <Select aria-label="Time control" value={control} disabled={external} onChange={e => changeControl(e.target.value)}>
      <option value="60+0">1 min</option><option value="180+2">3 min + 2 sec</option><option value="300+0">5 min</option>
      <option value="600+0">10 min</option><option value="900+10">15 min + 10 sec</option>
      <option value="1800+0">30 min</option>
    </Select>
    <IconButton label={running ? 'Pause clock' : 'Start clock'} disabled={external || disabled}
      onClick={toggle}>{running ? <Pause size={17} /> : <Play size={17} />}</IconButton>
  </div>
}

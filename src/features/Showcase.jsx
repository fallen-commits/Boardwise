import { useState } from 'react'
import { ArrowUpRight, Plus } from 'lucide-react'
import { Checkbox, Button, IconButton, Toggle, Select, Tabs, Dropdown, Modal, Confirmation,
  Tooltip, Notification, LoadingIndicator } from '../ui/primitives.jsx'
import { Chessboard } from '../board/Chessboard.jsx'
import { Promotion } from '../board/Promotion.jsx'
import { ChessClock, PlayerInfo } from './Players.jsx'
import { HistoryControls, MoveList, TimeControls } from './GamePanel.jsx'

export function Showcase() {
  const [enabled, enable] = useState(true)
  const [tab, setTab] = useState('one')
  const [dialog, setDialog] = useState(null)
  const [message, setMessage] = useState('')
  const [promote, setPromote] = useState(false)
  const [theme, setTheme] = useState('grove')
  const [control, setControl] = useState('600+0')
  const [running, setRunning] = useState(false)
  const inform = text => setMessage(text)
  return <main className="workspace showcase">
    <header className="workspace-heading"><div>
      <div className="eyebrow"><span /> BOARDWISE DESIGN SYSTEM</div><h1>Components<span>.</span></h1>
      <p>Inspect shared controls, board elements, and interactive states.</p>
    </div></header>
    <div className="showcase-grid">
      <section><h2>Buttons</h2><div className="sample">
        {['primary','secondary','ghost','danger'].map(variant => <Button key={variant} variant={variant}
          onClick={() => inform(variant + ' button')}>{variant}</Button>)}
        <Button disabled>Disabled</Button><Button loading>Loading</Button>
        <Button size="small" onClick={() => inform('Small button')}>Small</Button>
        <IconButton label="Add" onClick={() => inform('Icon button')}><Plus size={18} /></IconButton>
      </div></section>
      <section><h2>Inputs and navigation</h2><div className="sample">
        <Toggle checked={enabled} onChange={() => enable(!enabled)}>Enabled</Toggle>
        <Checkbox defaultChecked>Show legal moves</Checkbox>
        <Select aria-label="Board theme" value={theme} onChange={e => setTheme(e.target.value)}>
          <option value="grove">Grove</option><option value="slate">Slate</option><option value="walnut">Walnut</option>
        </Select>
        <Dropdown label="Actions"><Button variant="ghost" onClick={() => inform('Dropdown action selected')}>Select action</Button></Dropdown>
        <Tabs label="Sample tabs" value={tab} onChange={setTab} items={[{ id: 'one', label: 'One' }, { id: 'two', label: 'Two' }]} />
      </div></section>
      <section><h2>Feedback and dialogs</h2><div className="sample">
        <Button onClick={() => setDialog('modal')}>Open modal</Button>
        <Button onClick={() => setDialog('confirm')}>Open confirmation</Button>
        <Button onClick={() => inform('Notification preview')}>Show notification</Button>
        <Tooltip text="Tooltip preview"><Button onClick={() => inform('Tooltip button')}><ArrowUpRight size={16} /> Tooltip</Button></Tooltip>
        <LoadingIndicator />
      </div></section>
      <section><h2>Players and clocks</h2>
        <PlayerInfo color="w" current remaining={598200} active running />
        <PlayerInfo color="b" remaining={600000} captured={['p','r']} />
        <div className="sample"><ChessClock remaining={5300} active />
          <TimeControls control={control} changeControl={setControl} running={running} toggle={() => setRunning(!running)} /></div>
      </section>
      <section><h2>Move list and history</h2><MoveList history={[]} cursor={0} /><HistoryControls cursor={0} length={0} /></section>
      <section><h2>Board squares and promotion</h2>
        <Button onClick={() => setPromote(!promote)}>{promote ? 'Hide' : 'Show'} promotion</Button>
        <div className="sample-board"><Chessboard theme={theme} pieces={{ e1: {color:'w',type:'k'}, e8: {color:'b',type:'k'}, a7:{color:'w',type:'p'} }}
          last={['a6','a7']} marks={[{from:'e4',kind:'circle'},{from:'d2',to:'d4',kind:'arrow'},{from:'c4',kind:'square'}]}>
          {promote && <Promotion square="a8" color="w" onChoose={type => { inform('Selected ' + type); setPromote(false) }} onClose={() => setPromote(false)} />}
        </Chessboard></div>
      </section>
    </div>
    {dialog === 'modal' && <Modal title="Sample modal" onClose={() => setDialog(null)}><p>Use Escape or the close button to dismiss this dialog.</p></Modal>}
    {dialog === 'confirm' && <Confirmation title="Confirm action?" message="Choose Cancel or Confirm to close this dialog." action="Confirm"
      onClose={() => setDialog(null)} onConfirm={() => { setDialog(null); inform('Action confirmed') }} />}
    {message && <Notification>{message}<Button variant="ghost" onClick={() => setMessage('')}>Dismiss</Button></Notification>}
  </main>
}

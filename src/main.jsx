import React from 'react'
import { createRoot } from 'react-dom/client'
import { Blocks } from 'lucide-react'
import { BoardwiseGame } from './features/BoardwiseGame.jsx'
import { Showcase } from './features/Showcase.jsx'
import './tokens.css'
import './ui.css'
import './board.css'
import './workspace.css'

const showcase = location.pathname === '/components'
const playLink = showcase ? undefined : 'page'

function App() {
  return <>
    <header className="site-header"><div className="header-inner">
      <a className="brand" href="/" aria-label="Boardwise home">
        <span className="brand-mark" aria-hidden="true"><i /><i /><i /><i /></span>
        <span>boardwise<span className="brand-dot">.</span></span>
      </a>
      <nav aria-label="Main navigation">
        <a href="/" aria-current={playLink}>Analysis</a>
        <a href="/components" aria-current={showcase ? 'page' : undefined}><Blocks size={15} /> Components</a>
      </nav>
      <span className="header-mode"><span /> LOCAL MODE</span>
    </div></header>
    {showcase ? <Showcase /> : <BoardwiseGame persist />}
  </>
}

createRoot(document.getElementById('root')).render(<App />)

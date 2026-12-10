import { useEffect, useState } from 'react'
import { Dashboard } from './Dashboard.jsx'
import { BoardwiseGame } from '../features/BoardwiseGame.jsx'
import { Button } from '../ui/primitives.jsx'
import './app.css'

function readPage() {
  return window.location.hash === '#/play' ? 'play' : 'home'
}

export function App() {
  const [page, setPage] = useState(readPage)

  useEffect(() => {
    const sync = () => setPage(readPage())
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])

  function navigate(next) {
    const hash = next === 'play' ? '#/play' : '#/'
    if (window.location.hash === hash) setPage(next)
    else window.location.hash = hash
  }

  return <div className="app-shell">
    <header className="app-header">
      <a className="app-brand" href="#/" aria-label="Boardwise home">
        <span className="app-brand-mark" aria-hidden="true"><i /><i /><i /><i /></span>
        <span>boardwise<span className="app-brand-period">.</span></span>
      </a>
      <nav className="app-nav" aria-label="Main navigation">
        <button type="button" className={page === 'home' ? 'active' : ''} onClick={() => navigate('home')}>home</button>
        <button type="button" className={page === 'play' ? 'active' : ''} onClick={() => navigate('play')}>play</button>
      </nav>
      <span className="app-status"><i /> local mode</span>
    </header>

    {page === 'home'
      ? <Dashboard onPlay={() => navigate('play')} />
      : <main className="app-game">
          <div className="app-game-heading">
            <div>
              <p className="app-eyebrow">BOARDWISE / PLAY</p>
              <h1>local game<span>.</span></h1>
              <p> a two-player game on this device.</p>
            </div>
            <Button variant="secondary" onClick={() => navigate('home')}>back to dashboard</Button>
          </div>
          <BoardwiseGame playerColors={['w', 'b']} />
        </main>}
  </div>
}

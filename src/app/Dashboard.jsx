import { ArrowUpRight, BookOpen, CircleHelp, Gamepad2, Users } from 'lucide-react'
import { Button } from '../ui/primitives.jsx'

const upcoming = [
  { title: 'online matchmaking', detail: 'Find an opponent and play a live game.', icon: Users, status: 'not connected' },
  { title: 'puzzles & lessons', detail: 'Practice tactics and learn chess concepts.', icon: BookOpen, status: 'not available yet' },
]

export function Dashboard({ onPlay }) {
  return <main className="dashboard">
    <section className="dashboard-welcome">
      <div>
        <p className="app-eyebrow">YOUR CHESS SPACE</p>
        <h1>make your next<br />move<span>.</span></h1>
        <p className="dashboard-intro">play, learn, and follow your progress. welcome to Boardwise.</p>
      </div>
      <div className="dashboard-mark" aria-hidden="true">♞</div>
    </section>

    <section className="dashboard-section">
      <div className="section-heading">
        <div><p className="app-eyebrow">GET STARTED</p><h2>play chess</h2></div>
      </div>
      <article className="feature-card feature-card-primary">
        <div className="feature-icon"><Gamepad2 size={23} /></div>
        <div className="feature-copy">
          <p className="feature-kicker">AVAILABLE NOW</p>
          <h3>local game</h3>
          <p>play as both white and black on this device. legal moves, castling, en passant, and promotion are handled by the chess rules engine.</p>
        </div>
        <Button variant="primary" onClick={onPlay}>open game <ArrowUpRight size={16} /></Button>
      </article>
    </section>

    <section className="dashboard-section">
      <div className="section-heading">
        <div><p className="app-eyebrow">IN DEVELOPMENT</p><h2>more ways to play</h2></div>
      </div>
      <div className="upcoming-grid">
        {upcoming.map(({ title, detail, icon: Icon, status }) => <article className="feature-card feature-card-muted" key={title}>
          <div className="feature-icon"><Icon size={21} /></div>
          <div className="feature-copy"><h3>{title}</h3><p>{detail}</p><span className="feature-status">{status}</span></div>
        </article>)}
      </div>
    </section>

    <footer className="dashboard-footer">
      <span><CircleHelp size={15} /> Boardwise is being built in stages.</span>
      <span>the board first. the platform next.</span>
    </footer>
  </main>
}

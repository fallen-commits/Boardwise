import { createRoot } from 'react-dom/client'
import { App } from './app/App.jsx'
import './tokens.css'
import './ui.css'
import './board.css'
import './workspace.css'

createRoot(document.getElementById('root')).render(<App />)

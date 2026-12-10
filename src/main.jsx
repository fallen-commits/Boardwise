import { createRoot } from 'react-dom/client'
import { LocalChessboard } from './board/LocalChessboard.jsx'
import './tokens.css'
import './ui.css'
import './board.css'

createRoot(document.getElementById('root')).render(<LocalChessboard />)

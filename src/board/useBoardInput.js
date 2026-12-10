import { useEffect, useRef, useState } from 'react'

export function useBoardInput({ positionKey, allowed, legal, onIntent, onAnnotate, annotationTool, squares }) {
  const [selected, select] = useState(null)
  const [drag, setDrag] = useState(null)
  const [rejected, reject] = useState(null)
  const [focus, setFocus] = useState('e2')
  const pointer = useRef(null)
  const timeout = useRef(null)
  const dragged = useRef(false)
  const annotateFrom = useRef(null)

  useEffect(() => { select(null) }, [positionKey, annotationTool])
  useEffect(() => () => clearTimeout(timeout.current), [])

  function submit(from, to) {
    if (legal[from]?.some(move => move.to === to)) {
      select(null)
      onIntent(from, to)
    } else {
      reject(to)
      clearTimeout(timeout.current)
      timeout.current = setTimeout(() => reject(null), 260)
    }
  }

  function mark(from, to, kind) {
    onAnnotate?.({ kind, from, ...(kind === 'arrow' ? { to } : {}) })
  }

  function activate(square) {
    if (dragged.current) { dragged.current = false; return }
    if (annotationTool) {
      if (annotationTool !== 'arrow') mark(square, square, annotationTool)
      else if (selected && selected !== square) {
        mark(selected, square, 'arrow')
        select(null)
      } else select(square)
      return
    }
    if (!allowed) return
    if (selected === square) select(null)
    else if (legal[square]) select(square)
    else if (selected) submit(selected, square)
  }

  function keyDown(event, square) {
    const index = squares.indexOf(square)
    const offset = { ArrowUp: -8, ArrowDown: 8, ArrowLeft: -1, ArrowRight: 1 }[event.key]
    if (event.key === 'Escape') select(null)
    if (!offset) return
    event.preventDefault()
    if ((offset === -1 && index % 8 === 0) || (offset === 1 && index % 8 === 7)) return
    const next = squares[index + offset]
    if (next) event.currentTarget.closest('.chessboard').querySelector(`[data-square="${next}"]`).focus()
  }

  function pointerDown(event, square) {
    dragged.current = false
    if (event.button === 2) { annotateFrom.current = square; return }
    if (event.button !== 0 || event.pointerType === 'touch' || annotationTool || !allowed || !legal[square]) return
    pointer.current = { square, x: event.clientX, y: event.clientY, id: event.pointerId }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function pointerMove(event) {
    const start = pointer.current
    if (!start || start.id !== event.pointerId) return
    if (drag || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 6) {
      select(start.square)
      setDrag({ from: start.square, x: event.clientX, y: event.clientY })
    }
  }

  function pointerUp(event, square) {
    if (event.button === 2 && annotateFrom.current) {
      const from = annotateFrom.current
      mark(from, square, from === square ? 'circle' : 'arrow')
      annotateFrom.current = null
      return
    }
    if (!pointer.current) return
    const from = pointer.current.square
    pointer.current = null
    if (!drag) return
    dragged.current = true
    setDrag(null)
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-square]')
    if (target && target.closest('.chessboard') === event.currentTarget.closest('.chessboard'))
      submit(from, target.dataset.square)
  }

  return { selected, drag, rejected, focus, setFocus, activate, keyDown, pointerDown, pointerMove, pointerUp,
    cancelPointer: () => { pointer.current = null; setDrag(null) } }
}

import { useLayoutEffect, useRef } from 'react'
import { centerOf } from './geometry.js'

export function useMoveAnimation({ positionKey, last, flipped, animate }) {
  const board = useRef(null)
  const previous = useRef(positionKey)

  useLayoutEffect(() => {
    if (positionKey === previous.current) return
    previous.current = positionKey
    if (!animate || last.length !== 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const [from, to] = last
    const piece = board.current?.querySelector(`[data-square="${to}"] .piece`)
    if (!piece?.animate) return

    const squareSize = board.current.clientWidth / 8
    const [fromX, fromY] = centerOf(from, flipped)
    const [toX, toY] = centerOf(to, flipped)
    const duration = parseFloat(getComputedStyle(board.current).getPropertyValue('--move-duration'))
    const square = piece.closest('.square')
    square.classList.add('moving')
    const animation = piece.animate([
      { transform: `translate(${(fromX - toX) * squareSize}px, ${(fromY - toY) * squareSize}px)` },
      { transform: 'translate(0, 0)' },
    ], { duration, easing: 'ease-out' })
    animation.onfinish = () => square.classList.remove('moving')
    return () => {
      animation.cancel()
      square.classList.remove('moving')
    }
  }, [positionKey, last, flipped, animate])

  return board
}

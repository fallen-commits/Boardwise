import { useId } from 'react'
import { centerOf } from './geometry.js'

export function Annotations({ marks, flipped }) {
  const id = useId()
  return <svg className="annotations" viewBox="0 0 8 8" aria-hidden="true">
    <defs><marker id={id} markerWidth="3" markerHeight="3" refX="2.4" refY="1.5" orient="auto">
      <path d="M0 0L3 1.5L0 3Z" fill="context-stroke" /></marker></defs>
    {marks.map(({ from, to, color, kind = 'circle' }, index) => {
      const [x, y] = centerOf(from, flipped)
      const ink = color ?? 'var(--annotation)'
      if (kind === 'square') return <rect key={index} x={x - 0.5} y={y - 0.5} width="1" height="1" fill={ink} opacity=".4" />
      if (kind === 'arrow' && to) {
        const [targetX, targetY] = centerOf(to, flipped)
        const angle = Math.atan2(targetY - y, targetX - x)
        return <line key={index} x1={x} y1={y} x2={targetX - Math.cos(angle) * .14} y2={targetY - Math.sin(angle) * .14}
          stroke={ink} strokeWidth=".16" strokeLinecap="round" markerEnd={`url(#${id})`} />
      }
      return <circle key={index} cx={x} cy={y} r=".43" fill="none" stroke={ink} strokeWidth=".075" />
    })}
  </svg>
}

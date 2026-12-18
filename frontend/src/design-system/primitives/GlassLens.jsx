import { useId } from 'react'

// Decorative only. The enclosing link or button supplies the action and label.
export default function GlassLens({ children }) {
  const gradient = useId()
  return (
    <span className="glass-lens" aria-hidden="true">
      {children ?? (
        <svg viewBox="0 0 48 48">
          <defs>
            <linearGradient id={gradient} x1=".25" y1=".1" x2=".7" y2=".92">
              <stop stopColor="#ff7951"/>
              <stop offset=".25" stopColor="#ffd65b"/>
              <stop offset=".48" stopColor="#fff"/>
              <stop offset=".66" stopColor="#d3edff"/>
              <stop offset="1" stopColor="#2280ff"/>
            </linearGradient>
          </defs>
          <path fill={`url(#${gradient})`} d="M22 3Q24 -1 26 3Q30 18 45 22Q49 24 45 26Q30 30 26 45Q24 49 22 45Q18 30 3 26Q-1 24 3 22Q18 18 22 3"/>
        </svg>
      )}
    </span>
  )
}

import { useEffect, useId, useRef } from 'react'
import { useTheme } from '../../context/ThemeContext'

// Static SVG is also the reduced-motion and offline fallback.
export default function Liquid({ level }) {
  const id = useId()
  const root = useRef(null)
  const { reducedMotion, highContrast } = useTheme()
  useEffect(() => {
    if (reducedMotion || highContrast || navigator.connection?.saveData || matchMedia('(max-width: 767px)').matches) return
    const element = root.current
    let disposed = false, observer, scene
    import('gsap').then(({ gsap }) => {
      if (disposed) return
      scene = gsap.context(() => {
        const timeline = gsap.timeline({ paused: true, repeat: -1, yoyo: true })
        timeline.to('[data-wave]', {
          xPercent: -22, duration: 14, stagger: .48, ease: 'sine.inOut',
        })
        observer = new IntersectionObserver(([entry]) => {
          if (entry.isIntersecting) timeline.play()
          else timeline.pause()
        })
        observer.observe(element)
      }, element)
    }).catch(() => {}) // Decoration should never block the workspace.
    return () => {
      disposed = true
      observer?.disconnect()
      scene?.revert()
    }
  }, [reducedMotion, highContrast])

  return (
    <div ref={root} aria-hidden="true" className={level == null ? 'liquid-banner' : 'water-level'}>
      <svg viewBox="0 0 1000 180" preserveAspectRatio="none"
        style={level == null ? undefined : { transform: `translateX(${Math.min(1, level)*100-100}%)` }}>
        <defs>
          <linearGradient id={id} x2="1" y2=".25">
            <stop stopColor="var(--flow-a)"/><stop offset="1" stopColor="var(--flow-b)"/>
          </linearGradient>
        </defs>
        {[0,1,2].map(i => <path key={i} data-wave fill={`url(#${id})`} opacity={.27+i*.12}
          d={`M0 ${95+i*28} Q200 ${200-i*35} 420 112 T830 ${60+i*37} T1260 45 T1700 96 V185H0Z`}/>)}
      </svg>
    </div>
  )
}

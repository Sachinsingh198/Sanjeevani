import { useEffect, useId, useRef } from 'react'
import { useTheme } from '../../context/ThemeContext'

// Static SVG is also the reduced-motion and offline fallback.
export default function Liquid({ orb = false, level }) {
  const id = useId()
  const root = useRef(null)
  const { reducedMotion, highContrast } = useTheme()
  useEffect(() => {
    if (reducedMotion || highContrast || navigator.connection?.saveData) return
    const element = root.current
    let disposed = false, observer, scene
    import('gsap').then(({ gsap }) => {
      if (disposed) return
      scene = gsap.context(() => {
        const timeline = gsap.timeline({ paused: true, repeat: -1, yoyo: true })
        timeline.to('[data-wave]', {
          xPercent: -22, duration: orb ? 3 : 7, stagger: .48, ease: 'sine.inOut',
        })
        if (orb) timeline.to('[data-drop]', {
          y: -11, x: 5, duration: 2, stagger: .42, ease: 'sine.inOut'
        }, 0)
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
  }, [orb, reducedMotion, highContrast])

  if (orb) return (
    <svg ref={root} aria-hidden="true" className="liquid-orb" viewBox="0 0 128 128">
      <defs>
        <radialGradient id={id} cx=".28" cy=".18" r=".85">
          <stop stopColor="#ecffff"/><stop offset=".28" stopColor="#82eedf"/>
          <stop offset=".72" stopColor="#229fb2"/><stop offset="1" stopColor="#5554bf"/>
        </radialGradient>
        <clipPath id={id+'clip'}><circle cx="64" cy="64" r="46"/></clipPath>
      </defs>
      <circle cx="64" cy="64" r="55" stroke="currentColor" opacity=".22" fill="none"/>
      <circle cx="64" cy="64" r="46" fill={`url(#${id})`}/>
      <g clipPath={`url(#${id}clip)`}>
        <path data-wave fill="#124a9c" opacity=".5" d="M0 66Q34 37 75 68T160 54V130H0Z"/>
        <path data-wave fill="#b3fffa" opacity=".52" d="M0 85Q35 99 79 72T170 94V130H0Z"/>
        <path data-wave fill="#00869f" opacity=".65" d="M0 80Q45 54 80 87T180 80V130H0Z"/>
        <ellipse cx="49" cy="36" rx="17" ry="7" fill="white" opacity=".48" transform="rotate(-25 49 36)"/>
        <path d="M43 63h12l6-13 8 26 6-13h10" stroke="white" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
      </g>
      <circle data-drop cx="108" cy="38" r="7" fill={`url(#${id})`}/>
      <circle data-drop cx="19" cy="97" r="5" fill={`url(#${id})`}/>
    </svg>
  )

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

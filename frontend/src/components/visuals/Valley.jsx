import { useEffect, useRef } from 'react'

// Deterministic silhouettes keep the landscape identical across renders.
const noise = i => (Math.sin(i * 431.92) + Math.sin(i * 17.3) + 2) / 4
function ridge(points, roughness) {
  return points.slice(1).map(([x,y],i) => {
    const [a,b] = points[i]
    const count = Math.ceil(Math.abs(x-a)/3)
    return Array.from({length:count}, (_,j) => {
      const t = (j+1)/count
      return 'L'+Math.round(a+(x-a)*t)+' '+Math.round(b+(y-b)*t+(1-t)*roughness*(noise(j+a)-.5))
    }).join('')
  }).join('')
}

function Peak({x,y,w,h}) {
  const left = [[-w,h],[-w*.57,h*.43],[-w*.45,h*.45],[-w*.24,h*.19],[-w*.17,h*.21],[0,0]]
  const right = [[0,0],[w*.16,h*.14],[w*.21,h*.13],[w*.4,h*.39],[w*.47,h*.34],[w,h]]
  return <g transform={`translate(${x} ${y})`}>
    <path fill="url(#rock)" d={`M${-w} ${h}`+ridge([...left,...right.slice(1)],16)+'Z'}/>
    <path fill="var(--sunlit-snow,#fdf8e9)" d={`M${-w} ${h}`+ridge(left,16)+ridge([[0,0],[-w*.12,h*.33],[-w*.08,h*.29],[-w*.27,h*.64],[-w*.24,h*.43],[-w*.5,h*.69],[-w*.4,h*.5],[-w*.68,h*.77]],22)+'Z'}/>
    <path fill="var(--shaded-snow,#dbe9e5)" d={'M0 0'+ridge(right,16)+ridge([[w,h],[w*.48,h*.49],[w*.59,h*.69],[w*.23,h*.24],[w*.34,h*.55]],15)+'Z'}/>
    <path fill="var(--peak-shadow,#517987)" opacity=".7" d={`M0 0 l${w*.08} ${h*.37} -20 -10 -45 120 35 -130Z`}/>
  </g>
}

function Forest({height, size, color, count}) {
  const trees = Array.from({length:count},(_,i)=>{
    const x = i*920/count
    const y = height(x)
    return <use key={i} href="#deodar" transform={`translate(${x},${y+4}) scale(${size*(.22+noise(i+size))})`}/>
  })
  const line = Array.from({length:93},(_,i)=>[i*10,height(i*10)])
  return <g fill={color}><path d={'M0 600 L'+line.join(' L')+' V600Z'}/>{trees}</g>
}

const panorama = <svg viewBox="0 0 900 580" preserveAspectRatio="none">
  <defs>
    <radialGradient id="daylight">
      <stop stopColor="#fff9cb" stopOpacity=".95"/>
      <stop offset=".46" stopColor="#ffce83" stopOpacity=".45"/>
      <stop offset="1" stopColor="#ffd699" stopOpacity="0"/>
    </radialGradient>
    <radialGradient id="cloud">
      <stop stopColor="#fff9e7" stopOpacity=".92"/>
      <stop offset="1" stopColor="#fbfffa" stopOpacity="0"/>
    </radialGradient>
    <linearGradient id="pasture" x2=".15" y2="1"><stop stopColor="#d8c078"/><stop offset="1" stopColor="#638763"/></linearGradient>
    <linearGradient id="sky" x2="0" y2="1"><stop stopColor="#aed7d9"/><stop offset=".47" stopColor="#fff2d6"/></linearGradient>
    <linearGradient id="rock" x2="0" y2="1"><stop stopColor="#5b8292"/><stop offset="1" stopColor="#d5e5df"/></linearGradient>
    <linearGradient id="misty" x2="0" y2="1"><stop stopColor="#40837e"/><stop offset="1" stopColor="#cee1cc"/></linearGradient>
    <path id="deodar" d="M0 -100L-6 -76L-3 -78L-10 -62L-5 -65L-13 -48L-7 -51L-16 -34L-9 -38L-20 -17L-12 -20L-22 -6L-2 -9V2H2V-9L20 -5L11 -21L18 -18L8 -39L15 -35L6 -54L12 -49L5 -68L9 -64L3 -80L6 -76Z"/>
    <g id="cottage">
      <path fill="var(--cottage-wall,#ffeec5)" d="M0 0V-29L20 -50L40 -29V0Z"/>
      <path fill="var(--cottage-side,#ceab7d)" d="M40 0V-29H83V0Z"/>
      <path fill="var(--roof,#b95534)" d="M20 -50H64L89 -26H42Z"/>
      <path stroke="#673b2b" strokeWidth="4" fill="none" d="M-5 -25L20 -50L42 -26H89"/>
      <path fill="var(--windows,#283f3b)" d="M14 0V-19H26V0M49 -19H58V-8H49ZM66 -19H75V-8H66Z"/>
    </g>
  </defs>
  <path fill="url(#sky)" d="M0 0H900V580H0Z"/>
  <g className="valley-stars" fill="#e8fff9">
    {Array.from({ length: 116 }, (_, i) => (
      <circle key={i} cx={noise(i+77)*900} cy={noise(i+13)*195} r={i%9 ? .9 : 1.65} opacity={.3+noise(i+73)*.7}/>
    ))}
  </g>
  <circle className="daylight" cx="482" cy="149" r="268" fill="url(#daylight)"/>
  <circle className="valley-sun" cx="482" cy="149" r="61" fill="#fff4c3"/>
  <path className="high-clouds" fill="#fff9ed" opacity=".6" d="M120 142Q232 132 325 135Q360 106 410 134L532 143ZM625 77Q680 66 730 68Q760 48 820 68L900 76Z"/>
  <g className="summits">
  <Peak x={331} y={162} w={218} h={210}/>
  <Peak x={825} y={118} w={220} h={240}/>
  <Peak x={615} y={77} w={304} h={293}/>
  </g>
  <g fill="url(#cloud)" className="high-mist">
    <ellipse cx="533" cy="301" rx="365" ry="87"/>
    <ellipse cx="802" cy="265" rx="190" ry="42"/>
  </g>
  <Forest height={x=>310+32*Math.sin(x/75)+8*Math.cos(x/21)} size={.13} color="var(--far-trees,#85aaa5)" count={108}/>
  <Forest height={x=>355+44*Math.sin(x/85+2)+9*Math.cos(x/25)} size={.26} color="url(#misty)" count={116}/>
  <g className="low-mist" fill="url(#cloud)">
    <ellipse cx="465" cy="354" rx="350" ry="55"/>
    <ellipse cx="741" cy="326" rx="222" ry="48"/>
  </g>
  <Forest height={x=>403+57*Math.cos(x/112+2)} size={.48} color="var(--trees,#37746a)" count={124}/>
  <path fill="var(--pasture,#84a777)" d="M0 451Q260 365 460 441T900 390V580H0Z"/>
  <path fill="url(#pasture)" d="M225 496Q390 422 510 449T900 410V580H0Z"/>
  <Forest height={x=>535-136*Math.exp(-(((x-835)/205)**2))} size={.67} color="var(--hillside,#1b574c)" count={100}/>
  <path fill="var(--meadow,#81a062)" d="M0 570Q280 465 435 490C613 521 617 369 900 440V580H0Z"/>
  <use href="#cottage" transform="translate(560 476) scale(.54)"/>
  <use href="#cottage" transform="translate(704 436) scale(.72)"/>
  <use href="#cottage" transform="translate(642 453) scale(.96)"/>
  <path fill="var(--path,#f6d89b)" d="M660 450C555 476 795 462 525 520Q435 537 466 580H582C431 527 826 488 668 467Q617 462 665 450Z"/>
  <g className="near-pines">
  <Forest height={x=>615-205*Math.exp(-(((x-914)/174)**2))-150*Math.exp(-(((x-130)/218)**2))} size={1.04} color="var(--pines,#103f39)" count={75}/>
  <g fill="var(--canopy,#0d3531)"><use href="#deodar" transform="translate(870 499) scale(2.55)"/><use href="#deodar" transform="translate(815 525) scale(1.76)"/></g>
  </g>
</svg>

export default function Valley({still}) {
  const canvas = useRef(null)
  useEffect(()=>{
    const desktop = matchMedia('(min-width:901px) and (prefers-reduced-motion: no-preference)')
    if (still || navigator.connection?.saveData || !window.IntersectionObserver) return
    const layer = canvas.current
    const scene = layer.parentElement
    let visible = false, active = false, stop, disposed = false
    function sync() {
      const run = !disposed && visible && desktop.matches && !document.hidden
      if (run === active) return
      active = run
      scene.classList.toggle('atmospheric',run)
      if (!run) {
        stop?.()
        stop = null
        return
      }
      import('./skyLight').then(({ paintSky }) => {
        if (active) paintSky(scene.querySelector('.sky-light'))
      }).catch(() => {}) // Keep the CSS sky on unsupported devices.
      import('./flight').then(({startFlight}) => {
        if (active && !stop) stop = startFlight(layer)
      }).catch(() => scene.classList.remove('atmospheric'))
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      sync()
    })
    observer.observe(scene)
    desktop.addEventListener('change',sync)
    document.addEventListener('visibilitychange',sync)
    return () => {
      disposed = true
      sync()
      observer.disconnect()
      desktop.removeEventListener('change',sync)
      document.removeEventListener('visibilitychange',sync)
    }
  },[still])
  return <div className="valley" aria-hidden="true">{panorama}{!still && <i className="sky-light"/>}<canvas ref={canvas} width="1080" height="270"/></div>
}

import { useId } from 'react'
import './aurora.css'

// A small set of composited ribbons, shared by the voice shortcuts and live room.
export default function Aurora({ landscape = false }) {
  const id = useId()
  const light = `url(#${id})`
  return (
    <svg className="aurora" viewBox="0 0 600 190" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={id}>
          {['#34dcff','#74ffff','#8b8bff','#ec91ff','#ffac88','#ffdbac'].map((color,i) =>
            <stop key={color} offset={i/5} stopColor={color}/>)}
        </linearGradient>
        <path id={id+'-a'} d="M-180 116C-90 30 8 182 98 112S224 138 315 83S457 64 550 105S700 37 790 85"/>
        <path id={id+'-b'} d="M-180 92Q-20 43 75 82T275 107T439 97T629 88T790 105"/>
        <path id={id+'-ridge'} d="M0 104L28 111 46 103 61 109 81 96 90 100 96 98 129 115 145 110 161 121 179 117 208 128 228 125 240 119 265 128 301 121 325 126 340 121 355 123 385 106 404 114 420 110 427 115 459 102 473 100 506 82 515 87 530 84 563 102 600 93V144H0Z"/>
      </defs>
      {landscape && <g fill="white">
        {Array.from({length:48},(_,i) => <circle key={i} cx={(i * 263) % 600} cy={8 + i*i % 92} r={i%5 ? .65 : 1.2} opacity={.25 + .14*(i%5)}/>)}
      </g>}
      <g fill="none" stroke={light}>
        {['a','b'].map(key => (
          <g key={key} className={'aurora-'+key}>
            <use href={`#${id}-${key}`} strokeWidth="36" opacity=".48" style={{filter:'blur(18px)'}}/>
            <use href={`#${id}-${key}`} strokeWidth="9" style={{filter:'blur(6px)'}}/>
            <use href={`#${id}-${key}`} strokeWidth="2"/>
          </g>
        ))}
      </g>
      {landscape && <g className="aurora-horizon">
        <use href={'#'+id+'-ridge'} fill="#0d142c"/>
        <use href={'#'+id+'-ridge'} fill="#090f23" transform="translate(0 288) scale(1 -1)" opacity=".76"/>
        <path d="M0 144H600M97 150H192M146 159H221M390 155H520M324 164H419M148 182H321" stroke={light} opacity=".32"/>
      </g>}
    </svg>
  )
}

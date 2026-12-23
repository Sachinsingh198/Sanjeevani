import { useRef, useState } from 'react'
import { Maximize2 } from 'lucide-react'
import { useTheme } from '../context/ThemeContext'
import { useLanguage } from '../context/LanguageContext'
import { Weather, Sound } from './Atmosphere'
import './landscape.css'
import './retreat.css'

export default function Retreat({phase,active,cycles}) {
  const {l}=useLanguage()
  const {reducedMotion,saveData,highContrast}=useTheme()
  const [scene,select]=useState(()=>localStorage.sjRetreat || 'dawn')
  const el=useRef(null)
  const still=reducedMotion || saveData || highContrast
  const labels={dawn:l('सूर्योदय','Sunrise'),forest:l('वन','Forest'),river:l('नदी','River'),snow:l('हिमपात','Snowfall'),night:l('तारे','Starlight')}
  return <>
    <div className="sj-retreat" aria-hidden="true" data-scene={scene} data-expanding={!still && active && ['inhale','hold-in'].includes(phase)}>
      <svg width="100%" height="100%" viewBox="0 0 960 620" preserveAspectRatio="xMidYMid slice">
        <circle cx="608" cy="191" r="63" fill="#fff2c2"/>
        <path fill="#567685" d="M0 378L125 175L213 224L348 95L530 290L735 127L960 305V620H0Z"/>
        <path fill="#f0fff4" d="M214 224L348 95L437 190L366 159L330 185L325 147ZM626 214L735 127L827 200L732 160L683 194L696 173Z"/>
        <path fill="#255555" d="M0 232Q246 233 447 410Q624 248 960 205V620H0Z"/>
        <path fill="#093935" d="M0 371Q223 305 606 447Q775 346 960 330V620H0Z"/>
        {scene==='river' && <path fill="#74c5cb" d="M525 427Q300 458 512 494T338 620H697Q750 516 534 478T525 427"/>}
        {Array.from({length:42},(_,i)=>{
          const x=(i*71)%960
          const scale=(scene==='forest'?1.9:.8)*(.5+(i%8)*.16)
          return <path key={i} transform={'translate('+x+' '+(360+Math.min(x,960-x)*.22)+') scale('+scale+')'} d="M0-130L-16-75H-9L-28-40H-19L-39 0H39L19-40H28L9-75H16Z" fill={i%2?'#143e3d':'#0e2e30'}/>
        })}
      </svg>
      <Weather scene={scene==='forest'?'sunset':scene} still={still}/>
      {!still && active && phase==='exhale' && <div className="sj-release">{Array.from({length:22},(_,i)=><i key={i} style={{rotate:i*16.36+'deg'}}/>)}</div>}
    </div>
    <div className="sj-retreat-controls" ref={el}>
      <select aria-label={l('शांत दृश्य','Wellness environment')} value={scene} onChange={e=>{select(e.target.value);localStorage.sjRetreat=e.target.value}}>
        {Object.entries(labels).map(([key,label])=><option value={key} key={key}>{label}</option>)}
      </select>
      <Sound key={scene} scene={scene}/>
      {document.fullscreenEnabled && <button aria-label={l('पूरी स्क्रीन','Toggle fullscreen')} onClick={()=>document.fullscreenElement?document.exitFullscreen():el.current.parentElement.requestFullscreen()}><Maximize2 size={17}/></button>}
      {cycles>0 && <span key={cycles} className="sj-cycle">✧ {cycles}</span>}
    </div>
  </>
}

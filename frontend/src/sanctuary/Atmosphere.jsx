import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { MoonStar, Volume2, VolumeX, MountainSnow, House, Sprout, Hospital, Sun } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import { soundscape } from './sound'

export function Sound({scene}) {
  const stop = useRef()
  const [active,setActive] = useState(false)
  const {l}=useLanguage()
  useEffect(()=> () => stop.current?.(),[])
  const title = active ? l('ध्वनि बंद','Mute landscape') : l('प्रकृति सुनें','Play nature sounds')
  return <button type="button" aria-pressed={active} aria-label={title} title={title} onClick={()=>{
    if (active) stop.current?.()
    else stop.current=soundscape(scene)
    setActive(Boolean(!active && stop.current))
  }}>{active ? <Volume2 size={18}/> : <VolumeX size={18}/>}</button>
}

export function Weather({scene,still=false}) {
  if (still || !['rain','snow','night','sunset','river'].includes(scene)) return null
  return <div className={'sj-weather sj-'+scene} aria-hidden="true">
    {Array.from({length:46},(_,i)=><i key={i} style={{left:(i*17.31%100)+'%',top:(i*31.73%100)+'%',animationDelay:-(i*.63)+'s','--speed':(6+i%9)+'s'}}/>)}
  </div>
}

export default function Atmosphere({children,still}) {
  const {l}=useLanguage()
  const [preference,choose]=useState(()=>localStorage.sjLandscape || 'auto')
  const [hour,tick]=useState(()=>new Date().getHours())
  const [discovery,reveal]=useState(false)
  const [forecast,updateWeather]=useState(null)
  const local=hour<5 || hour>=20 ? 'night' : hour<9 ? 'dawn':hour<17?'day':'sunset'
  const scene=preference==='auto' ? local : preference==='weather'?forecast?.effect||local:preference
  useEffect(()=>{
    if(preference!=='weather')return
    let active=true, controller
    async function load(){
      controller?.abort()
      controller=new AbortController()
      try{
        const response=await fetch('https://api.open-meteo.com/v1/forecast?latitude=30.4079&longitude=79.3176&current=temperature_2m,rain,showers,snowfall',{signal:controller.signal,referrerPolicy:'no-referrer',credentials:'omit'})
        const {current}=await response.json()
        if(!response.ok||!Number.isFinite(current?.temperature_2m))throw Error()
        if(active)updateWeather({temp:Math.round(current.temperature_2m),effect:current.snowfall>0?'snow':current.rain>0||current.showers>0?'rain':null})
      }catch{if(active)updateWeather({unavailable:true})}
    }
    load()
    const timer=setInterval(load,1800000)
    return ()=>{active=false;clearInterval(timer);controller?.abort()}
  },[preference])
  const scenes={auto:l('स्थानीय समय','Local time'),dawn:l('भोर','Sunrise'),day:l('दिन','Daylight'),sunset:l('साँझ','Sunset'),night:l('रात','Moonlight'),rain:l('बरसात','Monsoon'),snow:l('बर्फ़','Winter')}
  useEffect(()=>{
    const timer=setInterval(()=>tick(new Date().getHours()),60000)
    return ()=>clearInterval(timer)
  },[])
  const explore=[
    [House,'/care/family',l('परिवार','Family overview'),69,72],
    [Hospital,'/care/nearby',l('पास की सेवाएँ','Nearby care'),82,67],
    [Sprout,'/care/garden',l('बगीचा','Herb garden'),53,81]
  ]
  function move(e) {
    if(still || e.pointerType!=='mouse') return
    const r=e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty('--drift',(e.clientX-r.left-r.width/2)*.018+'px')
  }
  return <div className="sj-landscape" data-scene={scene} onPointerMove={move} onPointerLeave={e=>e.currentTarget.style.removeProperty('--drift')}>
    {children}
    {!still&&<svg className="sj-village-line" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
      <path d="M53 81 Q59 62 69 72 Q75 58 82 67" fill="none" stroke="#fff4bc" strokeWidth=".32" strokeDasharray="1 1.5"/>
      {[[53,81],[69,72],[82,67]].map(([x,y])=><circle key={x} cx={x} cy={y} r="1.4" fill="#ffdda1"/>)}
    </svg>}
    <Weather scene={scene} still={still}/>
    <button className="sj-peak" aria-expanded={discovery} aria-label={l('पहाड़ का रहस्य','Discover the mountains')} onClick={()=>reveal(!discovery)}><MountainSnow size={18}/></button>
    {discovery && <div role="status" className="sj-discovery">{l('बुरांश के फूल बगीचे में खोजें।','Look for the scarlet buransh in the garden.')} <Link to="/care/garden">↗</Link></div>}
    {explore.map(([Icon,path,label,x,y])=><Link className="sj-marker" key={path} to={path} title={label} aria-label={label} style={{left:x+'%',top:y+'%'}}><Icon size={17}/><span>{label}</span></Link>)}
    <div className="sj-climate">
      <label>{scene==='night'?<MoonStar size={16}/>:<Sun size={16}/>}
        <select aria-label={l('दृश्य','Landscape')} value={preference} onChange={e=>{localStorage.sjLandscape=e.target.value;choose(e.target.value)}}>
          {Object.entries(scenes).map(([key,label])=><option key={key} value={key}>{label}</option>)}
          <option value="weather">{l('गोपेश्वर मौसम','Gopeshwar weather')} · Open-Meteo</option>
        </select>
      </label>
      <Sound key={scene} scene={scene}/>
      {preference==='weather'&&<a href="https://open-meteo.com/" target="_blank" rel="noreferrer" style={{fontSize:11}}>Open-Meteo · {forecast?.temp!=null?forecast.temp+'°C':forecast?.unavailable?'Offline':'…'}</a>}
    </div>
  </div>
}

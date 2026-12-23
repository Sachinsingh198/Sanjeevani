import { useEffect, useRef } from 'react'
import { Leaf, PhoneCall, Volume2, X } from 'lucide-react'
import { useTheme } from '../context/ThemeContext'
import { useLanguage } from '../context/LanguageContext'
import { useEmergency } from '../context/EmergencyContext'
import { narrate, soundscape } from '../sanctuary/sound'
import '../sanctuary/arrival.css'

export default function AppSplashScreen({visible,onComplete}) {
  const {reducedMotion,saveData,highContrast}=useTheme()
  const {l,lang}=useLanguage()
  const {openEmergencyModal}=useEmergency()
  const dialog=useRef(null)
  const audio=useRef()
  const complete=useRef(onComplete)
  useEffect(()=>{complete.current=onComplete},[onComplete])
  function close() {
    try {
      sessionStorage.sanjeevani_splash_seen='1'
      localStorage.sjAwakened='1'
    } catch { /* storage is optional */ }
    complete.current()
  }
  useEffect(()=>{
    document.getElementById('initial-pwa-splash')?.remove()
    if (!visible) return
    if (reducedMotion || saveData || highContrast) { close(); return }
    const node=dialog.current
    node.showModal()
    const timer=setTimeout(close,3700)
    return ()=>{ clearTimeout(timer); node.close(); audio.current?.() }
  },[visible,reducedMotion,saveData,highContrast])
  if (!visible) return null
  return <dialog className="sj-arrival" ref={dialog} id="app-launch-splash" data-testid="app-launch-splash"
    onCancel={close} aria-label={l('संजीवनी परिचय','Welcome to Sanjeevani')}>
    <div className="sj-dawn" aria-hidden="true">
      <div className="sj-rise"/>
      <svg className="sj-massif" viewBox="0 0 900 300" preserveAspectRatio="none">
        <path fill="#235456" d="M0 180L105 62L139 100L200 36L339 173L487 128L564 177L700 39L740 76L802 10L900 132V300H0Z"/>
        <path fill="#6d9891" d="M105 62L139 100L200 36L250 86L202 59L194 100L181 77L140 125ZM700 39L740 76L802 10L851 71L803 37L781 83L778 60L743 111Z"/>
        <path fill="#0b3534" d="M0 105Q240 140 446 253Q652 103 900 96V300H0Z"/>
      </svg>
      {Array.from({length:38},(_,i)=><i key={i} style={{left:(i*27.3%100)+'%',top:(24+i*13%70)+'%',animationDelay:i%9*.08+'s'}}/>)}
    </div>
    <div className="sj-arrival-tools">
      <button onClick={()=>{close();openEmergencyModal({source:'launch_sos'})}}><PhoneCall size={15}/> SOS 108</button>
      <button onClick={close}>{l('आगे बढ़ें','Skip')} <X size={16}/></button>
    </div>
    <div className="sj-welcome">
      <Leaf size={66}/>
      <svg viewBox="0 0 300 76" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" pathLength="1" d="M0 45H80L94 32L105 48H124L137 5L151 71L161 34L171 45H194L201 36L212 45H300"/></svg>
      <strong>Sanjeevani</strong>
      <span>{l('आपकी सेहत, आपकी भाषा में।','Your health, in your language.')}</span>
    </div>
    <button className="sj-sound-start" onClick={()=>{
      audio.current?.()
      const stop=soundscape('welcome')
      const end=narrate(l('नमस्ते। मैं संजीवनी हूँ।','Namaste. I am Sanjeevani.'),lang==='en'?'en':'hi')
      audio.current=()=>{stop?.();end?.()}
    }}><Volume2 size={18}/>{l('ध्वनि के साथ','Play greeting')}</button>
  </dialog>
}

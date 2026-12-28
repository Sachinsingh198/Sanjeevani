import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Mic, Volume2 } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import { matchCommand } from './care'
import {useAuth} from '../context/AuthContext'

export default function VoiceMenu() {
  const {lang,l} = useLanguage()
  const navigate = useNavigate()
  const [message,setMessage] = useState('')
  const [pending,setPending] = useState(null)
  const [listening,setListening] = useState(false)
  const current = useRef(null)
  const {user}=useAuth()
  const choices = [
    ...(user?.role==='admin'?[['/admin?tab=district',l('ज़िला','District')]]:[]),
    ...(user?.role==='asha'?[['/asha',l('आशा डायरी','Field diary')]]:[]),
    ['/doctor',l('डॉक्टर कक्ष','Doctor workspace')],['/journey?tab=queue',l('मेरी मुलाकातें','My visits')],
    ['/journey?tab=book',l('डॉक्टर का समय','Book a visit')],['/mitra/wellness',l('योग','Yoga')],
    ['/mitra/screen',l('कैमरा','Screening')],['/care/history',l('इतिहास','History')],
    ['/care/passport',l('पासपोर्ट','Passport')],['/mitra',l('डैशबोर्ड','Dashboard')],
    ['/journey',l('देखभाल यात्रा','Care journey')],['/mitra/saathi',l('साथी','Saathi')],
    ['/care/alerts',l('सूचनाएँ','Alerts')],
    ['/care/cabinet',l('दवा','Medicine')],['/care/recovery',l('तबीयत','Recovery')],
    ['/care/community',l('आशा','ASHA')],['/care/nearby',l('अस्पताल','Hospital')],
    ['/care/reports',l('रिपोर्ट','Reports')],['/care/family',l('परिवार','Family')],
    ['/mitra/chat?voice=true',l('परामर्श','Consult')]
  ]
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
  const native = window.Capacitor?.Plugins?.OfflineVoice
  const local = native || !!Recognition && 'processLocally' in Recognition.prototype
  const language = lang === 'en' ? 'en-IN' : 'hi-IN'
  useEffect(() => () => {
    const engine = current.current
    current.current = null
    engine?.abort()
    window.Capacitor?.Plugins?.OfflineVoice?.cancel().catch(()=>{})
    window.speechSynthesis?.cancel()
  },[])
  const read = (text, onEnd) => {
    const voice = window.speechSynthesis?.getVoices().find(v => v.localService && v.lang.startsWith(language.slice(0,2)))
    if (!voice) return false
    window.speechSynthesis.cancel()
    const speech = new SpeechSynthesisUtterance(text)
    speech.lang = language
    speech.voice = voice
    if (onEnd) speech.onend = onEnd
    window.speechSynthesis.speak(speech)
    return true
  }
  const listen = (confirming = pending) => {
    if (!local || listening) return
    window.speechSynthesis?.cancel()
    if(native){
      setListening(true)
      const session={abort:()=>{}}
      current.current=session
      native.listen({language}).then(({text})=>{
        if(current.current!==session)return
        if (confirming && /^(yes|हाँ|हां|open|खोलें)[.!।]?$/i.test(text.trim())) return navigate(confirming[0])
        const choice=choices.find(([url])=>url===matchCommand(text.trim()))
        setPending(choice||null)
        const prompt=choice?choice[1]+l(' खोलें? हाँ बोलें।','? Say yes to open.'):l('फिर प्रयास करें','Try again')
        setMessage(prompt)
        if(choice)read(prompt,()=>{if(current.current===session)listen(choice)})
      }).catch(()=>setMessage(l('ऑफ़लाइन पैक और माइक जाँचें','Check microphone and offline language pack'))).finally(()=>setListening(false))
      return
    }
    const engine = new Recognition()
    current.current = engine
    engine.processLocally = true
    engine.lang = language
    engine.onresult = event => {
      if (current.current !== engine) return
      const text = event.results[0][0].transcript.trim()
      if (confirming && /^(yes|हाँ|हां|open|खोलें)[.!।]?$/i.test(text)) return navigate(confirming[0])
      const choice = choices.find(([url]) => url === matchCommand(text))
      setPending(choice || null)
      const prompt = choice ? choice[1]+l(' खोलें? हाँ बोलें।','? Say yes to open.') : l('फिर बोलें','Please repeat one choice')
      setMessage(prompt)
      read(prompt, () => {
        if (choice && current.current === engine) listen(choice)
      })
    }
    engine.onend = () => {if (current.current === engine) setListening(false)}
    engine.onerror = () => {if (current.current === engine) setMessage(l('स्थानीय भाषा पैक और माइक जाँचें।','Check the local language pack and microphone access.'))}
    try { engine.start(); setListening(true) } catch { setMessage(l('माइक उपलब्ध नहीं','Microphone unavailable')) }
  }
  return <>
    <section className="jr-card">
      {lang!=='en'&&<small>हिन्दी में बोलें। गढ़वाली विकल्प भी हिन्दी पहचान का उपयोग करता है।</small>}
      <p>{l('सेवा का नाम बोलें। पहचान डिवाइस पर होगी।','Say one service name. This menu uses device-only recognition.')}</p>
      <button onClick={() => {if(!read(choices.map(c => c[1]).join('. '))) setMessage(l('स्थानीय आवाज़ नहीं मिली','No local voice installed'))}}>
        <Volume2/>{l('दोहराएँ','Read choices again')}</button>
      {(native||Recognition?.install)&&<button disabled={listening} onClick={async()=>{
        try{
          if(native)await native.install({language})
          else if(!await Recognition.install({langs:[language],processLocally:true}))throw Error()
          setMessage(native?'Download requested. Check Android language settings.':'Language pack ready')
        }catch{setMessage(l('डिवाइस की भाषा सेटिंग देखें','Pack unavailable. Check device language settings.'))}
      }}>{l('ऑफ़लाइन पैक डाउनलोड करें','Download offline pack')} · {language}</button>}
      {local ? <button className="jr-primary" onClick={() => listen()} disabled={listening}><Mic/>{listening ? l('सुन रहे हैं','Listening…'):l('बोलें','Speak')}</button> :
        <p>{l('स्थानीय आवाज़ पहचान उपलब्ध नहीं है। विकल्प चुनें।','Local recognition unavailable. Choose a button below.')}</p>}
      <p role="status">{message}</p>
      {pending && <button onClick={() => navigate(pending[0])}>{pending[1]} →</button>}
    </section>
    {choices.map(([url,label]) => <Link key={url} className="jr-line" to={url}>{label}</Link>)}
    <Link to="/care/offline">{l('ऑडियो गाइड सहेजें','Save an offline audio guide')}</Link>
  </>
}

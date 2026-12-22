import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Mic, Volume2 } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import { matchCommand } from './care'

export default function VoiceMenu() {
  const {lang,l} = useLanguage()
  const navigate = useNavigate()
  const [message,setMessage] = useState('')
  const [pending,setPending] = useState(null)
  const [listening,setListening] = useState(false)
  const current = useRef(null)
  const choices = [
    ['/care/cabinet',l('दवा','Medicine')],['/care/recovery',l('तबीयत','Recovery')],
    ['/care/community',l('आशा','ASHA')],['/care/nearby',l('अस्पताल','Hospital')],
    ['/care/reports',l('रिपोर्ट','Reports')],['/care/family',l('परिवार','Family')],
    ['/mitra/chat?voice=true',l('परामर्श','Consult')]
  ]
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
  const local = !!Recognition && 'processLocally' in Recognition.prototype
  const language = lang === 'en' ? 'en-IN' : 'hi-IN'
  useEffect(() => () => {
    const engine = current.current
    current.current = null
    engine?.abort()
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
      <p>{l('सेवा का नाम बोलें। पहचान डिवाइस पर होगी।','Say one service name. This menu uses device-only recognition.')}</p>
      <button onClick={() => {if(!read(choices.map(c => c[1]).join('. '))) setMessage(l('स्थानीय आवाज़ नहीं मिली','No local voice installed'))}}>
        <Volume2/>{l('दोहराएँ','Read choices again')}</button>
      {local ? <button className="jr-primary" onClick={() => listen()} disabled={listening}><Mic/>{listening ? l('सुन रहे हैं','Listening…'):l('बोलें','Speak')}</button> :
        <p>{l('स्थानीय आवाज़ पहचान उपलब्ध नहीं है। विकल्प चुनें।','Local recognition unavailable. Choose a button below.')}</p>}
      <p role="status">{message}</p>
      {pending && <button onClick={() => navigate(pending[0])}>{pending[1]} →</button>}
    </section>
    {choices.map(([url,label]) => <Link key={url} className="jr-line" to={url}>{label}</Link>)}
    <Link to="/care/offline">{l('ऑडियो गाइड सहेजें','Save an offline audio guide')}</Link>
  </>
}

import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLanguage } from '../context/LanguageContext'
import { useJournal } from './JournalProvider'
import { processOfflineConsultation } from '../lib/offlineTriageEngine'
import { api } from '../api/client'
import { speak } from './journal'
import BodyMap from './BodyMap'
import toast from 'react-hot-toast'

export function Guest() {
  const { l, lang } = useLanguage()
  const [history, setHistory] = useState([])
  const [text, setText] = useState('')
  const [map, setMap] = useState(false)
  const [online, allow] = useState(false)
  const [busy, wait] = useState(false)
  const conversation = useRef(null)
  const active = useRef(null)
  useEffect(() => () => active.current?.abort(),[])
  const clear = () => {
    active.current?.abort()
    conversation.current = null
    setHistory([]); setText(''); setMap(false); wait(false)
  }
  const send = async e => {
    e.preventDefault()
    if (!text.trim() || busy) return
    const local = processOfflineConsultation(text, [], null, history, undefined, lang)
    const turns = [...history,{ sender:'user', text }]
    setText('')
    setHistory(turns)
    let reply = local
    if (online && !local.escalation_triggered && navigator.onLine) {
      wait(true)
      const controller = new AbortController()
      active.current = controller
      const timer = setTimeout(() => controller.abort('timeout'),45000)
      try {
        conversation.current ||= crypto.randomUUID()
        // Use an unauthenticated request even when the household has a session.
        const response = await fetch(api.defaults.baseURL + '/chat/message', {
          method:'POST', credentials:'omit', cache:'no-store', signal:controller.signal,
          headers:{'Content-Type':'application/json'},
          body:JSON.stringify({message:text, conversation_id:conversation.current, message_id:crypto.randomUUID(),
            language_hint:lang, include_audio:false}),
        })
        if (response.ok) {
          const data = await response.json()
          if (data.reply_text) reply = data
        }
      } catch {
        if (controller.signal.aborted && controller.signal.reason !== 'timeout') return
      } finally { clearTimeout(timer) }
      if (controller.signal.aborted && controller.signal.reason !== 'timeout') return
      wait(false)
    }
    setHistory([...turns,{ ...reply, sender:'bot', text:reply.reply_text }])
  }
  return <section className="jr-card">
    <p>{l('सीमित स्थानीय सहायता। इस ब्राउज़र में इतिहास नहीं सहेजा जाता।','Limited on-device guidance by default. No guest history saved in this browser.')}</p>
    <label className="jr-check"><input type="checkbox" checked={online} onChange={e => {
      active.current?.abort(); conversation.current = null; wait(false); allow(e.target.checked)
    }}/>{l('ऑनलाइन परामर्श के लिए आगे के संदेश सर्वर पर भेजने और सहेजने की अनुमति है। नाम और निजी पहचान न लिखें।','Allow online consultation. New messages go to the server and may be retained. Leave out identifying details.')}</label>
    <div className="jr-row"><button onClick={() => setMap(!map)}>{l('शरीर का नक्शा','Body map')}</button>
      <Link to="/login">{l('लॉगिन','Sign in')}</Link>
      <button onClick={() => { clear(); allow(false) }}>{l('यहाँ से मिटाएँ','Clear on device')}</button></div>
    {map && <BodyMap onDraft={value => {setMap(false); setText(value)}}/>}
    <div role="log">{history.map((m,i) => <p key={i} className={m.sender === 'user' ? 'jr-note' : 'py-3'}>{m.is_offline_fallback && <small>{l('स्थानीय • ','On device • ')}</small>}{m.text}</p>)}</div>
    {busy && <p role="status">{l('उत्तर की प्रतीक्षा…','Waiting for a reply…')}</p>}
    <form onSubmit={send}>
      <label>{l('कैसा लग रहा है?','How do you feel?')}<textarea value={text} maxLength={1500} onChange={e => setText(e.target.value)}/></label>
      <button className="jr-primary" disabled={busy || !text.trim()}>{l('भेजें','Send')}</button>
    </form>
  </section>
}

export function ReviewTurn({ msg, question, onAsk }) {
  const { l, lang } = useLanguage()
  const { save,carry } = useJournal()
  const navigate = useNavigate()
  const [recount, setRecount] = useState('')
  const [saved, setSaved] = useState(false)
  const flags = (Array.isArray(msg.flags) ? msg.flags : []).filter(x => typeof x === 'string')
  const plan = msg.consultation_summary?.condition || question
  return <details className="journey jr-card">
    <summary>{l('उत्तर समझें और सहेजें','Understand & save this answer')}</summary>
    <h3>{l('आपने बताया','What you said')}</h3><p>{question}</p>
    {flags.length > 0 && <p>{l('दर्ज संकेत','Recorded flags')} · {flags.join(', ')}</p>}
    {msg.tier && msg.tier !== 'NOT_ASSESSED' && <p>{l('प्राथमिकता','Priority')} · {msg.tier}</p>}
    {msg.symptom_profile?.chief_complaint && <p>{l('मुख्य शिकायत','Main concern')} · {String(msg.symptom_profile.chief_complaint)}</p>}
    {msg.blocked_remedies?.map((r,i) => r?.reason && <p key={i}>{r.remedy_name} · {r.reason}</p>)}
    <p>{msg.is_offline_fallback ? l('केवल स्थानीय जाँच उपलब्ध थी।','Only the offline check was available.') :
      msg.safety_assessment === 'possible' ? l('बताए लक्षणों की पुष्टि बाकी है।','A possible warning sign needs clarification.') :
      msg.consultation_status === 'ACTIVE' ? l('जानकारी अधूरी है। परामर्श जारी है।','The consultation is still gathering information. Assessment is incomplete.') :
      !msg.clinical_turn ? l('यह सामान्य बातचीत थी, जाँच नहीं।','This was a general conversation. No clinical assessment was made.') :
      l('ऊपर दर्ज संकेत और परामर्श के उत्तर उपलब्ध हैं। अतिरिक्त कारण दर्ज नहीं है।','These are the recorded findings. No additional rationale was supplied.')}</p>
    <p>{l('यह अनुमान है। जाँच और पुष्टि के लिए डॉक्टर से बात करें।','This guidance may be incomplete. A clinician can check the findings.')}</p>
    <div className="jr-row">
      <button onClick={() => speak(msg.text,lang)}>{l('दोहराएँ','Listen again')}</button>
      <button disabled={saved} onClick={async () => {
        if (await save(d => {
          const match = d.events.find(e => msg.conversation_id && e.kind === 'consult' && e.conversationId === msg.conversation_id)
          const entry = {kind:'consult',id:crypto.randomUUID(),at:new Date().toISOString(),title:plan,detail:msg.text,tier:msg.tier,conversationId:msg.conversation_id}
          return {...d,events:match ? d.events.map(e => e === match ? {...e,answer:msg.text} : e) : [entry,...d.events]}
        })) {
          setSaved(true)
          toast.success(l('सहेजा गया','Saved on this device'))
        }
      }}>{saved ? '✓' : l('जर्नल में सहेजें','Save to journal')}</button>
      <button onClick={() => navigate('/care/community?service=review',carry([question,msg.text].filter(Boolean).join(' → ').slice(0,1200)))}>
        {l('डॉक्टर से उत्तर की समीक्षा कराएँ','Flag for clinician review')}</button>
      <Link to="/care/recovery">{l('तबीयत दर्ज करें','Track recovery')}</Link>
      <Link to="/care/visit">{l('डॉक्टर की तैयारी','Prepare visit')}</Link>
      <Link to="/ai-care">{l('योजना बनाएँ','Plan care')}</Link>
    </div>
    <label>{l('अपने शब्दों में बताइए, अगला कदम क्या है?','In your words, what will you do next?')}
      <textarea value={recount} onChange={e => setRecount(e.target.value)} maxLength={500}/></label>
    <button disabled={!recount.trim()} onClick={() => onAsk(l('मेरी समझ जाँचें। पिछले उत्तर से मिलाकर सरल भाषा में समझाएँ। मेरी समझ है — ','Please check my understanding against your last answer and explain any difference simply. I understood — ')+recount)}>{l('मेरी समझ जाँचें','Check my understanding')}</button>
  </details>
}
import { Passport } from '../sanctuary/PersonalTools'
import Caregivers from './Caregivers'
import Alerts from './Alerts'
import { useFeed, when } from '../staff/useStaff'
import { myVisits } from './planning'
import Cabinet from './Cabinet'
import Recovery from './Recovery'
import VoiceMenu from './VoiceMenu'
import { Family, Summary, Women } from './Personal'
import { Schemes, Camps } from './FieldTools'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Mic, Search, Settings2 } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import { useAuth } from '../context/AuthContext'
import { useJournal } from './JournalProvider'
import { stopSpeaking } from './journal'
import {
  getVoiceProviderConfig,
  startMediaRecorderCapture,
  stopAllVoiceAudio,
  transcribeAudio,
  warmVoiceBackend,
} from '../api/voiceClient'
import BodyMap from './BodyMap'
import { Guest } from './ConsultTools'
import FamilyCalendar from './FamilyCalendar'
import HealthTrends from './HealthTrends'
import { History, Memory, Settings, Garden } from './Records'
import { Reports, Visit } from './Visit'
import { Nearby, Offline, Community } from './Community'

function Finder({ tools }) {
  const { l,lang } = useLanguage()
  const [q, search] = useState('')
  const { data, member } = useJournal()
  const term = q.trim().toLowerCase()
  const feed = useFeed(member && term.length>=2 ? '/community/inbox' : null)
  const records = !member || term.length<2 ? [] : [
    ...(data.medicines||[]).map(m=>[m.name,'/care/cabinet',l('दवा','Medicine')]),
    ...data.events.filter(e=>['report','visit-note','diary','consult'].includes(e.kind))
      .map(e=>[e.title||e.reading?.label,'/care/history',when(e.at),e.detail,e.reading?.label]),
    ...(data.documents||[]).map(d=>[d.name,'/mitra',d.folder]),
    ...myVisits(feed.data?.items,member.id).map(v=>[v.clinician_name||v.title,
      '/journey?tab='+(['done','cancelled'].includes(v.status)?'done':'queue'),when(v.when||v.created),v.title]),
  ].filter(row=>[row[0],...row.slice(2)].join(' ').toLowerCase().includes(term)).slice(0,20)
  const [status, setStatus] = useState('')
  const [listening, setListening] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const mic = useRef(null)
  const recorderRef = useRef(null)
  const streamRef = useRef(null)
  const navigate = useNavigate()
  const Recognition = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)
  const canRecord = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined'

  useEffect(() => () => {
    mic.current?.abort()
    const ctrl = recorderRef.current
    recorderRef.current = null
    try { ctrl?.recorder?.stop() } catch {}
    try { streamRef.current?.getTracks().forEach(t => t.stop()) } catch {}
    streamRef.current = null
  },[])

  const match = value => {
    const term = value.trim().toLowerCase().replace(/[.।?!]+$/,'')
    return tools.filter(([path,name,words]) => [name,words,path.split('/').pop()].join(' ').toLowerCase().includes(term))
  }
  const applyVoiceResult = text => {
    const cleaned = (text || '').trim()
    if (!cleaned) {
      setStatus(l('आवाज़ स्पष्ट नहीं मिली। दोबारा बोलें या लिखें।','Could not hear clearly. Try again or type.'))
      return
    }
    search(cleaned)
    setStatus('')
    const results = match(cleaned)
    if (results.length === 1) navigate(results[0][0])
  }
  const stopAndTranscribe = async () => {
    const ctrl = recorderRef.current
    recorderRef.current = null
    setListening(false)
    let blob = null
    try { blob = ctrl ? await ctrl.stop() : null } catch {}
    try { streamRef.current?.getTracks().forEach(t => t.stop()) } catch {}
    streamRef.current = null
    if (!blob || blob.size < 150) {
      setStatus(l('कोई आवाज़ रिकॉर्ड नहीं हुई।','No audio recorded.'))
      return
    }
    setTranscribing(true)
    setStatus(l('समझ रहे हैं…','Transcribing…'))
    try {
      const res = await transcribeAudio(blob, { language: lang === 'en' ? 'en-IN' : 'hi-IN' })
      applyVoiceResult(res?.transcript || '')
    } catch {
      setStatus(l('बोलकर खोज नहीं हुई। लिखें।','Voice unavailable. Try typing.'))
    } finally {
      setTranscribing(false)
    }
  }
  const listen = async () => {
    if (listening) {
      if (recorderRef.current) {
        await stopAndTranscribe()
      } else {
        mic.current?.stop()
        setListening(false)
      }
      return
    }
    // Prefer backend Sarvam / Bhashini STT when online and MediaRecorder is supported.
    if (canRecord && navigator.onLine !== false) {
      try {
        warmVoiceBackend()
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
        streamRef.current = stream
        recorderRef.current = startMediaRecorderCapture(stream, 200)
        setListening(true)
        setStatus(l('सुन रहे हैं… बोलकर दोबारा दबाएं','Listening… tap again to search'))
        return
      } catch {
        try { streamRef.current?.getTracks().forEach(t => t.stop()) } catch {}
        streamRef.current = null
        recorderRef.current = null
      }
    }
    if (!Recognition) {
      setStatus(l('बोलकर खोज नहीं हुई। लिखें।','Voice unavailable. Try typing.'))
      return
    }
    mic.current?.abort()
    const recognizer = new Recognition()
    mic.current = recognizer
    recognizer.lang = lang === 'en' ? 'en-IN':'hi-IN'
    recognizer.onresult = e => applyVoiceResult(e.results[0][0].transcript)
    recognizer.onerror = () => {
      setListening(false)
      setStatus(l('बोलकर खोज नहीं हुई। लिखें।','Voice unavailable. Try typing.'))
    }
    recognizer.onend = () => {
      setListening(false)
      setStatus(s => s === '…' ? '' : s)
    }
    setListening(true)
    setStatus('…')
    recognizer.start()
  }
  return <>
    <section className="jr-card">
      <label>{l('कौन सी सेवा चाहिए?','What do you need?')}<input type="search" value={q} onChange={e => search(e.target.value)}/></label>
      {(canRecord || Recognition) && <><button disabled={transcribing} onClick={listen}><Mic/>{listening ? l('रोकें और खोजें','Stop & search') : l('सेवा का नाम बोलें','Say a tool name')}</button>
        <small>{l('आवाज़ संजीवनी की Sarvam / Bhashini सेवा से पहचानी जाती है। केवल सेवा का नाम बोलें।','Voice is transcribed via Sanjeevani’s Sarvam / Bhashini speech service. Say only the tool name.')}</small></>}
      <p role="status">{status || (!records.length && !match(q).length && l('कोई परिणाम नहीं','No matches'))}</p>
    </section>
    {records.length>0 && <section className="jr-card">
      <h2>{l('रिकॉर्ड','Records')} · {member.name}</h2>
      {records.map(([title,to,label],i)=><Link key={i} className="jr-line" to={to}>{title} · {label} →</Link>)}
    </section>}
    <div className="jr-grid">{match(q).map(([to,name]) => <Link className="jr-tile" key={to} to={to}>{name}</Link>)}</div>
  </>
}

export default function Journey() {
  const { pane } = useParams()
  const navigate = useNavigate()
  const { l } = useLanguage()
  const { isAuthenticated } = useAuth()
  const { member,draft,carry } = useJournal()
  useEffect(() => {
    getVoiceProviderConfig().catch(() => {})
  },[])
  useEffect(() => {
    window.scrollTo(0,0)
    return () => {
      stopSpeaking()
      stopAllVoiceAudio()
    }
  },[pane])
  const pages = {
    caregivers:[l('देखभालकर्ता','Caregiver dashboard'),Caregivers,'caregiver share check-ins'],
    alerts:[l('सूचनाएँ','Notification centre'),Alerts,'alerts notifications reminders'],
    passport:[l('स्वास्थ्य पास','Health passport'),Passport,'passport health card QR पास'],
    cabinet:[l('दवा सूची','Medicine cabinet'),Cabinet,'medicine stock tablet refill expiry दवा'],
    recovery:[l('तबीयत की निगरानी','Recovery tracker'),Recovery,'plan recovery follow-up referral'],
    summary:[l('मासिक सारांश','Monthly summary'),Summary,'trends reports monthly'],
    calendar:[l('परिवार कैलेंडर','Family calendar'),FamilyCalendar,'visits plans reminders appointments vaccination टीकाकरण'],
    trends:[l('स्वास्थ्य रुझान','Health trends'),HealthTrends,'charts blood pressure glucose measurements readings'],
    family:[l('परिवार की सेहत','Family overview'),Family,'family check-ins reminders परिवार'],
    schemes:[l('सरकारी योजनाएँ','Government schemes'),Schemes,'PM-JAY coverage maternity benefits'],
    women:[l('महिला स्वास्थ्य','Women’s health'),Women,'period maternal pregnancy private महिला'],
    voice:[l('आवाज़ से चुनें','Voice menu'),VoiceMenu,'offline speak hands-free'],
    camps:[l('शिविर रजिस्टर','Camp attendance'),Camps,'camp registration ASHA'],
    body:[l('शरीर का नक्शा','Body map'),BodyMap,'pain दर्द शरीर'],
    memory:[l('मेरी जानकारी','Health memory'),Memory,'allergies medicine history दवा एलर्जी'],
    history:[l('मेरी सेहत','My health'),History,'timeline week recap health history इतिहास'],
    visit:[l('डॉक्टर से मुलाक़ात','Doctor visit'),Visit,'prescription reminders appointment पर्चा डॉक्टर'],
    reports:[l('रिपोर्ट की तुलना','Compare reports'),Reports,'lab result report रिपोर्ट'],
    garden:[l('स्वास्थ्य बगीचा','My garden'),Garden,'goal journey बगीचा'],
    nearby:[l('पास की सेवाएँ','Nearby care'),Nearby,'hospital clinic phc calendar road map अस्पताल शिविर'],
    community:[l('आशा और परिवार','ASHA & family'),Community,'doctor appointment review callback visit caregiver language dialect help आशा परिवार'],
    offline:[l('ऑफ़लाइन पैक','Offline pack'),Offline,'sync download data बिना इंटरनेट'],
    guest:[l('अतिथि सहायता','Guest consult'),Guest,'guest अतिथि'],
    settings:[l('प्राथमिकताएँ','Preferences'),Settings,'privacy simple mode settings lock सरल'],
    search:[l('सेवा खोजें','Find care'),Finder,''],
  }
  if (!pages[pane]) return <Navigate replace to="/care/search"/>
  if (!isAuthenticated && !['guest','search','nearby','offline','schemes','voice'].includes(pane)) return <Navigate to="/login" replace state={{careTool:'/care/'+pane}}/>
  const [title,Page] = pages[pane]
  const tools = [
    ['/journey',l('देखभाल यात्रा','Care journey'),'timeline appointments visits doctor'],
    ['/mitra/chat',l('परामर्श','Consult'),'chat speak चैट परामर्श'],
    ['/mitra/screen',l('कैमरा जाँच','Scan'),'screen camera जाँच'],
    ...Object.entries(pages).filter(([k]) => k !== 'search').map(([k,[name,,words]]) => ['/care/'+k,name,words]),
    ['/mitra/wellness',l('योग और ध्यान','Wellness'),'yoga meditation ध्यान योग'],
    ['/mitra/saathi',l('साथी','Saathi'),'stories साथी'],
    ['/ai-care',l('योजना','AI care plan'),'plan care योजना'],
    ['/profile',l('प्रोफ़ाइल','Profile'),'profile खाता'],
  ]
  return <div className="journey">
    <div className="jr-row jr-between">
      <Link className="jr-btn" to={isAuthenticated ? '/mitra':'/'}><ArrowLeft/>{l('होम','Home')}</Link>
      {pane !== 'guest' && member && <small>{member.name}</small>}
      <Link className="jr-btn" aria-label={l('खोजें','Search')} to="/care/search"><Search/></Link>
      {isAuthenticated && <Link className="jr-btn" aria-label={l('प्राथमिकताएँ','Preferences')} to="/care/settings"><Settings2/></Link>}
    </div>
    <h1>{title}</h1>
    <Page key={pane} tools={tools} question={draft} onDraft={careDraft => navigate('/mitra/chat',carry(careDraft))}/>
  </div>
}
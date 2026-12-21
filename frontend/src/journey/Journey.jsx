import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Mic, Search, Settings2 } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import { useAuth } from '../context/AuthContext'
import { useJournal } from './JournalProvider'
import BodyMap from './BodyMap'
import { Guest } from './ConsultTools'
import { History, Memory, Settings, Garden } from './Records'
import { Reports, Visit } from './Visit'
import { Nearby, Offline, Community } from './Community'

function Finder({ tools }) {
  const { l,lang } = useLanguage()
  const [q, search] = useState('')
  const [status, setStatus] = useState('')
  const mic = useRef(null)
  const navigate = useNavigate()
  useEffect(() => () => mic.current?.abort(),[])
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
  const match = value => {
    const term = value.trim().toLowerCase().replace(/[.।?!]+$/,'')
    return tools.filter(([path,name,words]) => [name,words,path.split('/').pop()].join(' ').toLowerCase().includes(term))
  }
  const listen = () => {
    mic.current?.abort()
    const recognizer = new Recognition()
    mic.current = recognizer
    recognizer.lang = lang === 'en' ? 'en-IN':'hi-IN'
    recognizer.onresult = e => {
      const text = e.results[0][0].transcript
      search(text)
      const results = match(text)
      if (results.length === 1) navigate(results[0][0])
    }
    recognizer.onerror = () => setStatus(l('बोलकर खोज नहीं हुई। लिखें।','Voice unavailable. Try typing.'))
    recognizer.onend = () => setStatus(s => s === '…' ? '' : s)
    setStatus('…')
    recognizer.start()
  }
  return <>
    <section className="jr-card">
      <label>{l('कौन सी सेवा चाहिए?','What do you need?')}<input type="search" value={q} onChange={e => search(e.target.value)}/></label>
      {Recognition && <><button onClick={listen}><Mic/>{l('सेवा का नाम बोलें','Say a tool name')}</button>
        <small>{l('ब्राउज़र आवाज़ ऑनलाइन भेज सकता है। केवल सेवा का नाम बोलें।','Browser speech recognition may use the network. Say only the tool name.')}</small></>}
      <p role="status">{status || (!match(q).length && l('कोई परिणाम नहीं','No matches'))}</p>
    </section>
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
    window.scrollTo(0,0)
    return () => window.speechSynthesis?.cancel()
  },[pane])
  const pages = {
    body:[l('शरीर का नक्शा','Body map'),BodyMap,'pain दर्द शरीर'],
    memory:[l('मेरी जानकारी','Health memory'),Memory,'allergies medicine history दवा एलर्जी'],
    history:[l('मेरी सेहत','My health'),History,'timeline week recap health history इतिहास'],
    visit:[l('डॉक्टर से मुलाक़ात','Doctor visit'),Visit,'prescription reminders appointment पर्चा डॉक्टर'],
    reports:[l('रिपोर्ट की तुलना','Compare reports'),Reports,'lab result report रिपोर्ट'],
    garden:[l('स्वास्थ्य बगीचा','My garden'),Garden,'goal journey बगीचा'],
    nearby:[l('पास की सेवाएँ','Nearby care'),Nearby,'hospital clinic phc calendar road map अस्पताल शिविर'],
    community:[l('आशा और परिवार','ASHA & family'),Community,'callback visit caregiver language dialect help आशा परिवार'],
    offline:[l('ऑफ़लाइन पैक','Offline pack'),Offline,'sync download data बिना इंटरनेट'],
    guest:[l('अतिथि सहायता','Guest consult'),Guest,'guest अतिथि'],
    settings:[l('प्राथमिकताएँ','Preferences'),Settings,'privacy simple mode settings lock सरल'],
    search:[l('सेवा खोजें','Find care'),Finder,''],
  }
  if (!pages[pane]) return <Navigate replace to="/care/search"/>
  if (!isAuthenticated && !['guest','search','nearby','offline'].includes(pane)) return <Navigate to="/login" replace state={{careTool:'/care/'+pane}}/>
  const [title,Page] = pages[pane]
  const tools = [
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
    <Page tools={tools} question={draft} onDraft={careDraft => navigate('/mitra/chat',carry(careDraft))}/>
  </div>
}
import Waitlist from './Waitlist'
import HealthViews from '../components/HealthViews'
import Week from './Week'
import Briefing from './Briefing'
import {useFeed} from '../staff/useStaff'
import PatientServices from '../components/PatientServices'
import { Rhythm } from '../sanctuary/PersonalTools'
import { Pill, ClipboardCheck, CalendarCheck, Heart, AudioLines, Landmark, Pin } from 'lucide-react'
import { activeCases, remaining } from './care'
import { Link, useNavigate } from 'react-router-dom'
import { Accessibility, PhoneCall, Camera, ChevronRight, FileHeart, Footprints, HeartPulse, MapPin, Mic, NotebookPen, Search, Sprout, Stethoscope, Users, Volume2, WifiOff } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import { useEmergency } from '../context/EmergencyContext'
import { useJournal } from './JournalProvider'
import { getLocalDateKey } from '../lib/dailyWellnessStore'
import FamilyProfileSelector from '../components/FamilyProfileSelector'
import FollowUpBanner from '../components/FollowUpBanner'
import { speak, stopSpeaking } from './journal'
import { getVoiceProviderConfig } from '../api/voiceClient'
import { useEffect, useState } from 'react'

export default function Today() {
  const { data, add, member, save } = useJournal()
  const { l, lang } = useLanguage()
  const navigate = useNavigate()
  const { openEmergencyModal } = useEmergency()
  const [simple, setSimple] = useState(() => localStorage.sjSimple === '1')
  const feed = useFeed('/community/inbox',{},60000)
  useEffect(() => {
    getVoiceProviderConfig().catch(() => {})
    return () => stopSpeaking()
  }, [])
  const hour = new Date().getHours()
  const today = getLocalDateKey()
  const mood = data.events.find(e => e.kind === 'mood' && getLocalDateKey(e.at) === today)
  const concern = activeCases(data.events)[0]
  const low = (data.medicines || []).filter(m => remaining(m) <= m.low)
  const greeting = hour < 12 ? l('सुप्रभात','Good morning') : hour < 17 ? l('नमस्ते','Good afternoon') : l('शुभ संध्या','Good evening')
  const categories = [
    [l('देखभाल और मुलाकातें','Care and appointments'),[
      ['/care/cabinet',Pill,l('दवा सूची','Medicine cabinet')],
      ['/care/recovery',ClipboardCheck,l('तबीयत','Recovery tracker')],
      ['/care/body',Footprints,l('शरीर का नक्शा','Body map')],
      ['/care/visit',Stethoscope,l('डॉक्टर से मिलें','Doctor visit')],
      ['/care/community?service=appointment',CalendarCheck,l('डॉक्टर का समय','Doctor appointment')],
      ['/care/nearby',MapPin,l('पास की सेवाएँ','Nearby care')],
    ]],
    [l('परिवार और रिकॉर्ड','Family and records'),[
      ['/care/caregivers',Users,l('देखभालकर्ता','Caregivers')],
      ['/care/calendar',CalendarCheck,l('परिवार कैलेंडर','Family calendar')],
      ['/care/trends',HeartPulse,l('स्वास्थ्य रुझान','Health trends')],
      ['/care/family',Users,l('परिवार','Family overview')],
      ['/care/community',Users,l('आशा व परिवार','ASHA & family')],
      ['/care/reports',FileHeart,l('रिपोर्ट','Reports')],
      ['/care/history',HeartPulse,l('मेरी सेहत','My health')],
      ['/care/memory',NotebookPen,l('मेरी जानकारी','Health memory')],
      ['/care/summary',HeartPulse,l('मासिक सारांश','Monthly summary')],
      ['/care/women',Heart,l('महिला स्वास्थ्य','Women’s health')],
    ]],
    [l('अन्य सेवाएँ','More tools'),[
      ['/mitra/saathi',AudioLines,l('साथी','Saathi')],
      ['/care/garden',Sprout,l('मेरा बगीचा','My garden')],
      ['/care/voice',AudioLines,l('आवाज़ से चुनें','Voice menu')],
      ['/care/offline',WifiOff,l('ऑफलाइन पैक','Offline pack')],
      ['/care/schemes',Landmark,l('सरकारी योजनाएँ','Government schemes')],
    ]],
  ]
  const tools = [...categories.flatMap(([,group])=>group), ['/mitra/screen',Camera,l('कैमरा जाँच','Scan')]]
  const pins = data.pins || []
  const used = new Map()
  for (const e of data.events.slice(0,60)) {
    const path = {report:'/care/reports',consult:'/care/recovery',followup:'/care/recovery',screening:'/mitra/screen','visit-note':'/care/visit',diary:'/mitra/saathi'}[e.kind]
    if (path) used.set(path,(used.get(path)||0)+1)
  }
  used.set('/care/cabinet',(data.medicines||[]).reduce((n,m)=>n+m.movements.length,0))
  const frequent = tools.filter(([path])=>used.get(path)>1 && !pins.includes(path))
    .sort(([a],[b])=>used.get(b)-used.get(a)).slice(0,3)
  const groups = [
    [l('पसंदीदा सेवाएँ','Favourites'),tools.filter(([path])=>pins.includes(path))],
    [l('अक्सर इस्तेमाल की सेवाएँ','Frequently used'),frequent],
    ...categories.map(([title,group])=>[title,group.filter(t=>!pins.includes(t[0])&&!frequent.includes(t))]),
  ]
  const large = [
    ['/mitra/chat?voice=true',Mic,l('अपनी समस्या बताएं','Speak about symptoms')],
    [null,PhoneCall,l('तुरंत मदद','Urgent help')],
    ['/care/cabinet',Pill,l('मेरी दवाइयाँ','My medicines')],
    ['/care/community?service=appointment',Stethoscope,l('डॉक्टर का समय लें','Book a doctor visit')],
    ['/care/history',FileHeart,l('मेरे रिकॉर्ड','My records')],
  ]
  const feelings = [l('अच्छा','Well'),l('ठीक','Okay'),l('उदास','Low'),l('परेशान','Worried')]
  const setFeeling = i => mood ? save(d => ({...d,events:d.events.map(e => e.id === mood.id ? {...e,title:feelings[i],value:i} : e)}))
    : add({kind:'mood',title:feelings[i],value:i})
  return <div className={'journey jr-home ' + (simple ? 'jr-simple' : '')}>
    <div className="patient-top">
      <HealthViews/>
      <div className="jr-row jr-between">
        <button aria-pressed={simple} onClick={() => { localStorage.sjSimple = simple ? '0':'1'; setSimple(!simple) }}>
          <Accessibility/>{simple ? l('पूरा मोड','Full mode') : l('सरल मोड','Simple mode')}</button>
        <Link className="jr-btn" to="/care/search"><Search/>{l('खोजें','Find care')}</Link>
      </div>
    </div>
    <details className="jr-family"><summary><Users/> {member?.name} · {l('सदस्य बदलें','Switch member')}</summary><FamilyProfileSelector/></details>
    <FollowUpBanner onEscalate={() => navigate('/mitra/chat')} />
    <section className={'care-panel jr-hero ' + (hour >= 18 || hour < 6 ? 'evening':'')}>
      <div className="jr-eyebrow">{new Date().toLocaleDateString(lang === 'en' ? 'en-IN':'hi-IN',{weekday:'long',day:'numeric',month:'long'})}</div>
      <h1>{greeting}, {member?.name?.split(' ')[0]}</h1>
      {!simple && <>
        <p>{l('आज आप कैसा महसूस कर रहे हैं?','How are you feeling today?')}</p>
        <div className="jr-row">{feelings.map((name,i) => <button key={name} onClick={() => setFeeling(i)}
          aria-pressed={mood?.value === i}><span aria-hidden>{['🙂','😌','😔','😟'][i]}</span>{name}</button>)}</div>
      </>}
      <svg className="jr-peaks" viewBox="0 0 420 140" aria-hidden="true">
        <circle cx="322" cy="40" r="25" fill="#ffd48d"/>
        <path fill="#91bcb2" d="M0 140 88 58 146 95 230 5 292 71 350 33 420 110V140"/>
        <path fill="#fff" d="M175 64 230 5 268 46 236 30 227 46 215 30Z"/>
        <path fill="#337665" d="M0 140 90 107 160 125 290 76 320 99 420 61V140"/>
        <path fill="#19463c" d="M0 140Q140 143 420 89V140"/>
      </svg>
    </section>
    <nav className="jr-main-actions" aria-label={l('मुख्य विकल्प','Main actions')}>
      {large.map(([path,Icon,label]) => path
        ? <Link className="jr-btn" key={path} to={path}><Icon/>{label}</Link>
        : <button className="jr-btn jr-urgent" key="sos" onClick={() => openEmergencyModal({source:'today'})}><Icon/>{label}</button>)}
    </nav>
    {simple && <button onClick={() => speak(large.map(t => t[2]).join('. '),lang)}><Volume2/>{l('विकल्प सुनें','Read choices aloud')}</button>}
    {data.events.some(e => e.kind === 'plan' && !e.completed && e.due <= today) &&
      <Link className="jr-line" to="/care/history">{l('फ़ॉलोअप की तारीख आ गई है','Care follow-up due')}<ChevronRight/></Link>}
    <Briefing key={member.id} feed={feed} low={low.length} concern={concern}/>
    <Waitlist/>
    {!simple && <>
      {groups.slice(0,2).map(([title,group])=>group.length>0 && <section key={title} className="patient-section">
        <h2>{title}</h2>
        <div className="jr-row">{group.map(([path,Icon,name])=>
          <Link key={path} className="jr-btn" to={path}><Icon/>{name}</Link>)}</div>
      </section>)}
      <PatientServices/>
      <Week key={member.id} feed={feed}/>
      <Rhythm/>
      <Link className="jr-line" to="/mitra?tab=overview"><HeartPulse/>{l('मेरा पूरा डैशबोर्ड','Full dashboard & consultations')}<ChevronRight/></Link>
      <details><summary><Pin/> {l('पसंदीदा सेवाएँ','Pin favourite tools')} · {pins.length}/3</summary>
        <div className="jr-grid">{tools.map(([path,Icon,label]) => <button key={path} disabled={!pins.includes(path) && pins.length >= 3}
          aria-pressed={pins.includes(path)} onClick={() => save(d => ({...d,pins:pins.includes(path) ? pins.filter(p => p !== path):[...pins,path]}))}>
          <Icon/>{label}</button>)}</div></details>
      {groups.slice(2).map(([title, group]) => {
        if (!group.length) return null
        return <section className="patient-section" key={title}>
          <h2>{title}</h2>
          <div className="jr-grid">{group.map(([path,Icon,name]) =>
            <Link className="jr-tile" key={path} to={path}><Icon/>{name}</Link>)}</div>
        </section>
      })}
      <Link to="/care/settings" className="jr-line">{l('गोपनीयता और प्राथमिकताएँ','Privacy & preferences')}<ChevronRight/></Link>
    </>}
  </div>
}

import { Pill, ClipboardCheck, CalendarCheck, Heart, AudioLines, Landmark, Pin } from 'lucide-react'
import { activeCases, forMember, remaining } from './care'
import { Link, useNavigate } from 'react-router-dom'
import { Accessibility, CalendarDays, Camera, ChevronRight, FileHeart, Footprints, HeartPulse, MapPin, MessageCircle, Mic, NotebookPen, Search, Sprout, Stethoscope, Users, Volume2, WifiOff } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import { useNotifications } from '../context/NotificationContext'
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
  const { schedules } = useNotifications()
  const navigate = useNavigate()
  const [simple, setSimple] = useState(() => localStorage.sjSimple === '1')
  useEffect(() => {
    getVoiceProviderConfig().catch(() => {})
    return () => stopSpeaking()
  }, [])
  const hour = new Date().getHours()
  const today = getLocalDateKey()
  const mood = data.events.find(e => e.kind === 'mood' && getLocalDateKey(e.at) === today)
  const next = forMember(schedules,member.id)[0]
  const concern = activeCases(data.events)[0]
  const low = (data.medicines || []).filter(m => remaining(m) <= m.low)
  const greeting = hour < 12 ? l('सुप्रभात','Good morning') : hour < 17 ? l('नमस्ते','Good afternoon') : l('शुभ संध्या','Good evening')
  const tools = [
    ['/care/cabinet',Pill,l('दवा सूची','Medicine cabinet')],
    ['/care/recovery',ClipboardCheck,l('तबीयत','Recovery tracker')],
    ['/care/family',Users,l('परिवार','Family overview')],
    ['/care/community?service=appointment',CalendarCheck,l('डॉक्टर का समय','Doctor appointment')],
    ['/care/body',Footprints,l('शरीर का नक्शा','Body map')],
    ['/mitra/screen',Camera,l('कैमरा जाँच','Scan')],
    ['/care/reports',FileHeart,l('रिपोर्ट','Reports')],
    ['/care/visit',Stethoscope,l('डॉक्टर से मिलें','Doctor visit')],
    ['/care/history',HeartPulse,l('मेरी सेहत','My health')],
    ['/care/memory',NotebookPen,l('मेरी जानकारी','Health memory')],
    ['/care/nearby',MapPin,l('पास की सेवाएँ','Nearby care')],
    ['/care/community',Users,l('आशा व परिवार','ASHA & family')],
    ['/care/garden',Sprout,l('मेरा बगीचा','My garden')],
    ['/care/offline',WifiOff,l('ऑफलाइन पैक','Offline pack')],
    ['/care/summary',HeartPulse,l('मासिक सारांश','Monthly summary')],
    ['/care/voice',AudioLines,l('आवाज़ से चुनें','Voice menu')],
    ['/care/schemes',Landmark,l('सरकारी योजनाएँ','Government schemes')],
    ['/care/women',Heart,l('महिला स्वास्थ्य','Women’s health')],
  ]
  const pins = data.pins || []
  const ordered = [...tools.filter(t => pins.includes(t[0])),...tools.filter(t => !pins.includes(t[0]))]
  const large = [
    ['/mitra/chat?voice=true',Mic,l('अपनी समस्या बताएं','Speak about symptoms')],
    ['/mitra?tab=remedies',CalendarDays,l('मेरी दवाइयाँ','My checklist')],
    tools[0],tools[4],tools[10],['/care/voice',AudioLines,l('आवाज़ से चुनें','Voice menu')],['/care/search',Search,l('अन्य सेवाएँ','Find other services')],
  ]
  const feelings = [l('अच्छा','Well'),l('ठीक','Okay'),l('उदास','Low'),l('परेशान','Worried')]
  const setFeeling = i => mood ? save(d => ({...d,events:d.events.map(e => e.id === mood.id ? {...e,title:feelings[i],value:i} : e)}))
    : add({kind:'mood',title:feelings[i],value:i})
  return <div className={'journey jr-home ' + (simple ? 'jr-simple' : '')}>
    <nav aria-label={l('मेरा स्वास्थ्य दृश्य', 'My Health view')} className="inline-flex flex-wrap items-center gap-1 p-1 mb-2 rounded-2xl bg-surface-secondary border border-border-subtle">
      <span aria-current="page" className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold bg-surface text-primary shadow-2xs border border-border-subtle min-h-[40px] inline-flex items-center">
        {l('आज', 'Today')}
      </span>
      <Link to="/mitra?tab=overview" className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-secondary hover:text-primary min-h-[40px] inline-flex items-center">
        {l('डैशबोर्ड व इतिहास', 'Dashboard & Records')}
      </Link>
      <Link to="/mitra?tab=remedies" className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-secondary hover:text-primary min-h-[40px] inline-flex items-center">
        {l('दैनिक सूची', 'Daily Checklist')}
      </Link>
    </nav>
    <div className="jr-row jr-between">
      <button aria-pressed={simple} onClick={() => { localStorage.sjSimple = simple ? '0':'1'; setSimple(!simple) }}>
        <Accessibility/>{simple ? l('पूरा मोड','Full mode') : l('सरल मोड','Simple mode')}</button>
      <Link className="jr-btn" to="/care/search"><Search/>{l('खोजें','Find care')}</Link>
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
    {simple ? <>
      <button onClick={() => speak(large.map(t => t[2]).join('. '),lang)}><Volume2/>{l('विकल्प सुनें','Read choices aloud')}</button>
      {large.map(([path,Icon,label]) => <Link className="jr-btn" key={path} to={path}><Icon/>{label}</Link>)}
    </> : <>
      <div className="jr-actions">
        <Link className="jr-btn jr-primary" to="/mitra/chat?voice=true"><Mic/>{l('बोलकर पूछें','Start voice consult')}</Link>
        <Link className="jr-btn" to="/mitra/chat"><MessageCircle/>{l('चैट','Chat')}</Link>
      </div>
      {(next || low.length > 0 || concern) && <section className="jr-card">
        <h2>{l('अगले कदम','Up next')}</h2>
        {next && <Link to={next.target_url?.startsWith('/care/') ? next.target_url : '/care/history'}>{localStorage.sjShared === '1' ? l('रिमाइंडर','Reminder') : next.title} · {new Date(next.next_due_at).toLocaleString()}</Link>}
        {concern && <Link to="/care/recovery">{l('तबीयत दर्ज करें','Check in')} · {concern.title}</Link>}
        {low.length > 0 && <Link to="/care/cabinet">{l('कम स्टॉक','Low stock')} · {low.length}</Link>}
      </section>}
      <details><summary><Pin/> {l('पसंदीदा सेवाएँ','Pin favourite tools')} · {pins.length}/3</summary>
        <div className="jr-grid">{tools.map(([path,Icon,label]) => <button key={path} disabled={!pins.includes(path) && pins.length >= 3}
          aria-pressed={pins.includes(path)} onClick={() => save(d => ({...d,pins:pins.includes(path) ? pins.filter(p => p !== path):[...pins,path]}))}>
          <Icon/>{label}</button>)}</div></details>
      <div className="jr-grid">{ordered.slice(0,4).map(([path,Icon,name]) =>
        <Link className="jr-tile" key={path} to={path}><Icon/>{name}</Link>)}</div>
      <section className="jr-card">
        <h2>{l('आज की देखभाल','Today’s care')}</h2>
        <button className="jr-line" onClick={() => navigate('/mitra?tab=remedies')}><CalendarDays/>{l('दैनिक देखभाल सूची','Daily Care Checklist')}<ChevronRight/></button>
        <Link className="jr-line" to="/ai-care"><NotebookPen/>{l('अगले कदम की योजना बनाएँ','Plan my next steps')}<ChevronRight/></Link>
        <Link className="jr-line" to="/mitra?tab=overview"><HeartPulse/>{l('मेरा पूरा डैशबोर्ड','Full dashboard & consultations')}<ChevronRight/></Link>
      </section>
      <div className="jr-grid">{ordered.slice(4).map(([path,Icon,name]) =>
        <Link className="jr-tile" key={path} to={path}><Icon/>{name}</Link>)}</div>
      <Link to="/care/settings" className="jr-line">{l('गोपनीयता और प्राथमिकताएँ','Privacy & preferences')}<ChevronRight/></Link>
    </>}
  </div>
}
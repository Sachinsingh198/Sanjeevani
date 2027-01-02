import {useEffect,useState} from 'react'
import {useNavigate} from 'react-router-dom'
import {ChevronLeft,ChevronRight} from 'lucide-react'
import {useJournal} from './JournalProvider'
import {readJournal} from './journal'
import {useAuth} from '../context/AuthContext'
import {useLanguage} from '../context/LanguageContext'
import {useNotifications} from '../context/NotificationContext'
import {getFamilyMembers,setActiveFamilyMember} from '../lib/familyStore'
import {useFeed} from '../staff/useStaff'
import {calendarRows,monthDays,localDay} from './careDates'

export default function FamilyCalendar() {
  const {user}=useAuth()
  const {l,lang}=useLanguage()
  const {member,data}=useJournal()
  const {familySchedules}=useNotifications()
  const visits=useFeed('/community/inbox',{},60000)
  const navigate=useNavigate()
  const locale=lang==='en'?'en-IN':'hi-IN'
  const today=localDay(new Date())
  const [month,move]=useState(today.slice(0,7))
  const [selected,pick]=useState('')
  const [filter,choose]=useState(member.id)
  const [profiles,show]=useState([])
  const shared=localStorage.sjShared==='1'
  useEffect(()=>{
    let active=true
    Promise.all(getFamilyMembers(user).map(async m=>{
      const journal=m.id===member.id ? {data} : await readJournal(user.id+'/'+m.id).catch(()=>null)
      return {id:m.id,name:m.name,events:journal?.data?.events?.filter(e=>e.kind==='plan')}
    })).then(values=>{if(active)show(values)})
    return ()=>{active=false}
  },[data,member.id,user])
  const first=new Date(month+'-01T12:00:00')
  const days=monthDays(month)
  const rows=calendarRows(profiles.filter(m=>!filter || filter===m.id),
    Array.isArray(visits.data?.items)?visits.data.items:[],familySchedules,month)
  const shown=rows.filter(r=>!selected || selected===r.day)
  const change=delta=>{
    const next=new Date(first.getFullYear(),first.getMonth()+delta,1,12)
    move(localDay(next).slice(0,7))
    pick('')
  }
  const labels={appointment:l('डॉक्टर से भेंट','Appointment'),plan:l('फ़ॉलोअप','Follow-up'),reminder:l('रिमाइंडर','Reminder')}
  const destinations={appointment:'/journey?tab=queue',plan:'/care/history',reminder:'/care/alerts'}
  const format=day=>new Date(day+'T12:00:00').toLocaleDateString(locale,{weekday:'short',day:'numeric',month:'short'})
  return <>
    <section className="jr-card">
      <label>{l('प्रोफ़ाइल','Calendar profile')}<select value={filter} onChange={e=>{choose(e.target.value);pick('')}}>
        <option value="">{l('सभी खुले प्रोफ़ाइल','All unlocked profiles')}</option>
        {profiles.map(p=><option key={p.id} value={p.id} disabled={!p.events}>{p.name}{!p.events?' · '+l('लॉक','Locked'):''}</option>)}
      </select></label>
      <div className="jr-row jr-between">
        <button aria-label={l('पिछला महीना','Previous month')} onClick={()=>change(-1)}><ChevronLeft/></button>
        <h2 aria-live="polite">{first.toLocaleDateString(locale,{month:'long',year:'numeric'})}</h2>
        <button aria-label={l('अगला महीना','Next month')} onClick={()=>change(1)}><ChevronRight/></button>
      </div>
      <div className="care-month">
        {Array.from({length:7},(_,i)=><small key={i}>{new Date(2023,0,i+1).toLocaleDateString(locale,{weekday:'short'})}</small>)}
        {days.map((day,i)=>{
          const count=rows.filter(r=>r.day===day).length
          return <button key={day} style={{gridColumnStart:i===0?first.getDay()+1:undefined}}
            aria-current={day===today?'date':undefined} aria-pressed={day===selected}
            aria-label={format(day)+' · '+count+' '+l('प्रविष्टियाँ','items')}
            onClick={()=>pick(day===selected?'':day)}>
            {i+1}{count>0 && <span aria-hidden="true">{count}</span>}
          </button>
        })}
      </div>
      <div className="jr-row">
        <button onClick={()=>{move(today.slice(0,7));pick(today)}}>{l('आज','Today')}</button>
        <button aria-pressed={!selected} onClick={()=>pick('')}>{l('पूरा महीना','Whole month')}</button>
      </div>
      <small>{l('संख्या में योजनाएँ, रिमाइंडर और स्वीकृत भेंट शामिल हैं।','Counts include care plans, reminders and accepted appointments.')}</small>
      {visits.error && <p role="status">{l('भेंट अपडेट उपलब्ध नहीं हैं।','Appointment updates unavailable.')}</p>}
    </section>
    <h2>{selected ? format(selected) : l('इस महीने','This month')} · {shown.length}</h2>
    {!shown.length && <p>{l('इस चयन में कोई प्रविष्टि नहीं।','Nothing scheduled for this selection.')}</p>}
    {shown.map((r,i)=><button key={i} className="jr-line" onClick={()=>{
      if(r.member!==member.id) setActiveFamilyMember(r.member,user)
      navigate(destinations[r.kind])
    }}>
      <small>{format(r.day)} {r.at && new Date(r.at).toLocaleTimeString(locale,{hour:'numeric',minute:'2-digit'})} · {r.name}</small>
      <strong>{(!shared && r.title) || labels[r.kind]} {r.done && ' · '+l('पूरा','Completed')}</strong>
    </button>)}
  </>
}

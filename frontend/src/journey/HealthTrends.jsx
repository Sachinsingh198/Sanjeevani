import {useState} from 'react'
import {Link} from 'react-router-dom'
import {useLanguage} from '../context/LanguageContext'
import {useJournal} from './JournalProvider'
import {measurementSeries,localDay} from './careDates'
import {shiftLocalDateKey} from '../lib/dailyWellnessStore'

export default function HealthTrends() {
  const {data,member}=useJournal()
  const {l,lang}=useLanguage()
  const [range,setRange]=useState(30)
  const [metric,choose]=useState('')
  const [selected,pick]=useState(null)
  const today=localDay(new Date())
  const since=range ? shiftLocalDateKey(today,1-range) : ''
  const all=measurementSeries(data.events,since,today)
  const series=all.find(s=>s.key===metric) || all[0]
  const points=series?.points || []
  const values=points.map(p=>p.value)
  const min=Math.min(...values),max=Math.max(...values)
  const index=points.findIndex(p=>p.id===selected)
  const active=index<0 ? points.length-1 : index
  const names={Systolic:l('ऊपरी रक्तचाप','Systolic'),Diastolic:l('निचला रक्तचाप','Diastolic'),'Blood glucose':l('ब्लड शुगर','Blood glucose')}
  const label=s=>(Object.hasOwn(names,s.label)?names[s.label]:s.label)+' · '+s.unit
  const date=day=>new Date(day+'T12:00:00').toLocaleDateString(lang==='en'?'en-IN':'hi-IN',{day:'numeric',month:'short',year:'numeric'})
  const chart=points.map((p,i)=>({...p,x:points.length===1 ? 160 : 12+296*i/(points.length-1),
    y:max===min?75:134-118*(p.value-min)/(max-min)}))
  const change=Number((values.at(-1)-values[0]).toPrecision(6))
  const movements=(data.medicines||[]).flatMap(m=>m.movements||[]).filter(r=>{
    const day=localDay(new Date(r.at))
    return day>=since && day<=today
  })
  return <>
    <div className="jr-row" role="group" aria-label={l('अवधि','Time range')}>
      {[7,30,90,0].map(n=><button key={n} aria-pressed={range===n} onClick={()=>{setRange(n);pick(null)}}>
        {n?n+l(' दिन',' days'):l('सभी','All time')}
      </button>)}
    </div>
    <section className="jr-card">
      <h2>{member.name} · {l('माप','Measurements')}</h2>
      {!series ? <p>{l('इस अवधि में कोई माप नहीं।','No readings in this range.')}</p> : <>
        <label>{l('माप और इकाई','Measurement and unit')}
          <select value={series.key} onChange={e=>{choose(e.target.value);pick(null)}}>
            {all.map(s=><option key={s.key} value={s.key}>{label(s)}</option>)}
          </select>
        </label>
        <div aria-live="polite" className="jr-row jr-between">
          <strong>{points[active].value} {series.unit}</strong><span>{date(points[active].day)}</span>
        </div>
        <div className="care-chart">
          <svg viewBox="0 0 320 150" role="img" aria-label={label(series)+' · '+points.length+' '+l('माप','readings')}>
            {[16,75,134].map(y=><path key={y} d={'M12 '+y+' H308'} stroke="currentColor" opacity=".18" strokeDasharray="4 4"/>)}
            <polyline points={chart.map(p=>p.x+','+p.y).join(' ')} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round"/>
            {chart.map((p,i)=><circle key={i} cx={p.x} cy={p.y} r={i===active?6:3} fill="currentColor"
              stroke="var(--surface)" strokeWidth="1.5" onClick={()=>pick(p.id)}/>)}
          </svg>
          <div className="jr-row jr-between"><small>{date(points[0].day)}</small><small>{date(points.at(-1).day)}</small></div>
        </div>
        {points.length>1 ? <>
          <label>{l('माप चुनें','Explore reading')} · {active+1}/{points.length}
            <input type="range" min="0" max={points.length-1} value={active}
              aria-valuetext={date(points[active].day)+' '+points[active].value+' '+series.unit}
              onChange={e=>pick(points[Number(e.target.value)].id)}/>
          </label>
          <p>{l('पहले से अंतिम माप तक बदलाव','First to latest change')} · {change>0?'+':''}{change} {series.unit}</p>
          <small>{l('न्यूनतम से अधिकतम','Range')} · {min} – {max} {series.unit}</small>
        </> : <small>{l('बदलाव के लिए दूसरा माप जोड़ें।','Add another reading to see the change.')}</small>}
        <small>{l('बिंदु माप के क्रम में हैं। इकाइयाँ अलग रखी गई हैं।','Points follow reading order. Each unit is shown separately.')}</small>
        <details><summary>{l('सभी माप देखें','View all readings')}</summary>
          {points.map((p,i)=><p key={i}>{date(p.day)} · {p.value} {series.unit}</p>)}
        </details>
      </>}
      <Link to="/care/history">{l('माप जोड़ें','Add readings')} →</Link>
    </section>
    <section className="jr-card">
      <h2>{l('दवा का रिकॉर्ड','Medication log')}</h2>
      <p>{l('ली गई','Taken')} · {movements.filter(m=>m.action==='taken').length} / {l('छोड़ी गई','Skipped')} · {movements.filter(m=>m.action==='skip').length}</p>
      <small>{l('केवल दर्ज प्रविष्टियाँ गिनी गई हैं।','Only logged actions are counted.')}</small>
      <Link to="/care/cabinet">{l('दवा सूची','Medicine cabinet')} →</Link>
    </section>
  </>
}

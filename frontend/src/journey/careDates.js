const pad = n => String(n).padStart(2,'0')
export const localDay = date => [date.getFullYear(),pad(date.getMonth()+1),pad(date.getDate())].join('-')

export function reminderAt(day, time, lead, now = Date.now()) {
  const date = new Date(day+'T'+time+':00')
  if (!Number.isFinite(date.getTime()) || localDay(date)!==day || ![0,1,7].includes(lead)) return null
  date.setDate(date.getDate()-lead)
  if (pad(date.getHours())+':'+pad(date.getMinutes()) !== time || date.getTime()<=now) return null
  return date.toISOString()
}

export function monthDays(month) {
  const start = new Date(month+'-01T12:00:00')
  const end = new Date(start.getFullYear(),start.getMonth()+1,0)
  return Array.from({length:end.getDate()},(_,i)=>month+'-'+pad(i+1))
}

// A journal can be missing or locked. Never infer who owns an unavailable entry.
export function calendarRows(profiles, visits, schedules, month) {
  const days = monthDays(month)
  const rows = []
  for (const profile of profiles) {
    if (!profile.events) continue
    const add = (day,kind,at,title,done=false) => {
      if (days.includes(day)) rows.push({day,kind,at,title,done,member:profile.id,name:profile.name})
    }
    const plans = profile.events.filter(e=>e.kind==='plan')
    for (const plan of plans) add(plan.due,'plan',null,plan.title,!!plan.completed)
    const appointments = visits.filter(v=>v.mine && v.kind==='appointment' &&
      (v.member || 'self')===profile.id && v.status==='accepted' && Number.isFinite(Date.parse(v.when)))
    for (const visit of appointments) add(localDay(new Date(visit.when)),'appointment',visit.when)
    for (const s of schedules) {
      if (s.status!=='active' || (s.meta?.memberId || 'self')!==profile.id || !Number.isFinite(Date.parse(s.next_due_at))) continue
      const start=new Date(s.next_due_at)
      const first=localDay(start)
      if (s.meta?.planId && plans.some(p=>p.id===s.meta.planId && p.due===first)) continue
      const suffix=profile.id==='self' ? '' : '-'+profile.id
      if (appointments.some(v=>['clinic-','visit-'].some(prefix=>s.client_uid===prefix+v.id+suffix) &&
        Date.parse(v.when)===start.getTime())) continue
      if (s.schedule_kind==='daily') {
        for (const day of days) if(day>=first) {
          const date=new Date(day+'T12:00:00')
          date.setHours(start.getHours(),start.getMinutes(),0,0)
          add(day,'reminder',date.toISOString(),s.title)
        }
      } else add(first,'reminder',s.next_due_at,s.title)
    }
  }
  return rows.sort((a,b)=>a.day.localeCompare(b.day) || (Date.parse(a.at)||0)-(Date.parse(b.at)||0))
}

export function measurementSeries(events, since, today) {
  const series=new Map()
  for(const {reading:r,at,id} of events) {
    if(!r?.date || r.date<since || r.date>today || !r.label?.trim() || !r.unit?.trim() ||
      !String(r.value ?? '').trim() || !Number.isFinite(Number(r.value))) continue
    const key=JSON.stringify([r.label.trim().toLowerCase(),r.unit.trim()])
    if(!series.has(key)) series.set(key,{key,label:r.label.trim(),unit:r.unit.trim(),points:[]})
    series.get(key).points.push({day:r.date,value:Number(r.value),at,id})
  }
  for(const line of series.values()) line.points.sort((a,b)=>a.day.localeCompare(b.day) || Date.parse(a.at)-Date.parse(b.at))
  return [...series.values()]
}

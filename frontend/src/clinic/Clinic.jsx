import { useState, useEffect } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  CalendarDays,
  CalendarPlus,
  ClipboardList,
  CircleCheck,
  ScanLine,
  Clock,
  RefreshCw,
  Waypoints,
  Stethoscope,
} from 'lucide-react'
import { Workspace, Hero, Panel, FeedState } from '../staff/Workspace'
import { when, list, useFeed } from '../staff/useStaff'
import { useJournal } from '../journey/JournalProvider'
import { useLanguage } from '../context/LanguageContext'
import { useNotifications } from '../context/NotificationContext'
import { Draft, useAction } from './Sharing'
import VideoVisit from './Video'
import { ScheduleTools, BookingSummary, Waiting, VisitDocument } from './VisitDesk'
import { DoctorApplication } from './DoctorAccess'
import toast from 'react-hot-toast'
import './clinic.css'
import {VisitFile, DocumentReader, AfterVisit, CheckIns} from './Continuity'
import {Handoff, NoteBuilder, Rounds} from './Rounds'
import Waitlist from '../journey/Waitlist'
import { useAuth } from '../context/AuthContext'
import { listSessions } from '../lib/sessionStore'
import { activeCases } from '../journey/care'
import OfflineInput from '../journey/OfflineInput'
import {slotNumber} from '../journey/commands'

function Reader() {
  const [token, edit] = useState(() => new URLSearchParams(location.hash.slice(1)).get('pass') || '')
  const [result, set] = useState('')
  const { busy, send } = useAction()
  useEffect(() => {
    if (location.hash.startsWith('#pass='))
      history.replaceState(history.state, '', location.pathname + '?tab=pass')
    const clear = () => {
      if (document.hidden) {
        edit('')
        set('')
      }
    }
    document.addEventListener('visibilitychange', clear)
    return () => document.removeEventListener('visibilitychange', clear)
  }, [])
  return (
    <Panel title="One-use passport" icon={ScanLine}>
      <form
        className="st-grid"
        onSubmit={(e) => {
          e.preventDefault()
          set('')
          send('/clinic/read', { token: token.split('#pass=').pop().trim() }, (r) => {
            edit('')
            set(r.summary)
          })
        }}
      >
        <label>
          Scan with your phone camera or paste the pass link
          <input value={token} required autoComplete="off" onChange={(e) => edit(e.target.value)} />
        </label>
        <button disabled={busy} className="st-btn primary">
          Open once and log access
        </button>
      </form>
      {result && (
        <>
          <p className="cx-text">{result}</p>
          <button className="st-btn" onClick={() => set('')}>
            Close
          </button>
        </>
      )}
    </Panel>
  )
}

function Openings({ host, refresh, referral, doctors }) {
  const feed = useFeed('/clinic/slots', {}, 30000)
  const { member } = useJournal()
  const [chosen, select] = useState('')
  const { busy, send } = useAction()
  const { l } = useLanguage()
  const [day, chooseDay] = useState('')
  const [query, search] = useState('')
  const all = list(feed).filter((s) => s.mine === host)
  const slots = all.filter(s => host ? (!day || new Date(s.when).toDateString() === new Date(day+'T12:00').toDateString()) :
    [s.clinician_name,s.specialty,s.languages].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  return (
    <Panel
      title={host ? 'My availability' : l('उपलब्ध समय', 'Available visits')}
      icon={CalendarDays}
      aside={
        <button className="st-btn" onClick={feed.reload}>
          <RefreshCw />
          Refresh
        </button>
      }
    >
      {!host && <Waitlist doctors={doctors} openings={feed}/>}
      {host ? (
        <form
          className="st-line"
          onSubmit={(e) => {
            e.preventDefault()
            const form = e.currentTarget
            send('/clinic/slots', { when: new Date(form.elements.time.value).toISOString() }, () => {
              form.reset()
              feed.reload()
            })
          }}
        >
          <label>
            15-minute opening · local time
            <input type="datetime-local" required step={900} name="time" />
          </label>
          <button disabled={busy} className="st-btn primary">
            Publish opening
          </button>
        </form>
      ) : (
        <p>
          {l(
            'समय चुनने के बाद पुष्टि करें।',
            'Choose a time and review exactly what you share. Times are local.',
          )}
        </p>
      )}
      {host ? <ScheduleTools slots={all} day={day} select={chooseDay}/> : <input type="search" aria-label="Find doctor" placeholder="Name, specialty or language" value={query} onChange={e=>search(e.target.value)}/>}
      <FeedState feed={feed} empty={!slots.length}>
        {host ? 'Publish a time to begin.' : 'No open slots. You can still request a time.'}
      </FeedState>
      {!host && slots.length>0 && <div className="st-line">
        <OfflineInput key={slots.map(s=>s.id).join(',')} label={l('विकल्प संख्या बोलें','Say an option number')} onText={text=>{
          const match=slots[slotNumber(text)-1]
          if(!match)return toast.error(l('विकल्प संख्या जाँचें','Check the option number'))
          select(match.id)
          document.getElementById('choice-'+match.id)?.scrollIntoView({block:'center'})
        }}/>
      </div>}
      {slots.map((slot,index) => (
        <article key={slot.id} className="st-item">
          <div className="st-between">
            <div>
              <strong id={'choice-'+slot.id}>{!host&&(index+1)+' · '}{when(slot.when)}</strong>
              <p>{slot.clinician_name}</p>
              <small>{[slot.specialty,slot.languages].filter(Boolean).join(' · ')}</small>
            </div>
            <button
              className="st-btn"
              disabled={busy}
              onClick={() =>
                host
                  ? send('/clinic/slots/' + slot.id + '/withdraw', {}, feed.reload)
                  : select(chosen === slot.id ? '' : slot.id)
              }
            >
              {host ? 'Withdraw' : chosen === slot.id ? 'Close' : 'Choose'}
            </button>
          </div>
          {chosen === slot.id && (
            <form
              className="st-grid"
              onSubmit={(e) => {
                e.preventDefault()
                const detail = e.currentTarget.elements.detail.value.trim()
                send(
                  '/clinic/slots/' + slot.id + '/book',
                  { detail, history:new FormData(e.currentTarget).getAll('history'), member: member.id, consent: true, referral: referral?.id || '' },
                  () => {
                    toast.success('Visit booked')
                    select('')
                    feed.reload()
                    refresh()
                  },
                )
              }}
            >
                <div key={member.id}>Visit summary for {member.name}<BookingSummary initial={referral?.response}/></div>
              <label className="st-check">
                <input type="checkbox" required />I approve sharing this summary and selected history with {slot.clinician_name}.
              </label>
              <button disabled={busy} className="st-btn primary">
                Confirm booking
              </button>
            </form>
          )}
        </article>
      ))}
      {!host && (
        <Link className="st-btn" to="/care/community?service=appointment">
          Request a different time
        </Link>
      )}
    </Panel>
  )
}

function Visit({ row: r, host, reload, clock, doctors }) {
  const { busy, send } = useAction()
  const [note, edit] = useState('')
  const [write, toggle] = useState(false)
  const { scheduleReminder } = useNotifications()
  const { data: journal, add, carry } = useJournal()
  const navigate = useNavigate()
  const clinical = ['appointment', 'review'].includes(r.kind)
  const act = (key, body) =>
    send('/community/items/' + r.id + '/' + key, body, () => {
      toggle(false)
      reload()
    })
  const patient = !host && r.mine
  const [focus, zoom] = useState(false)
  return (
    <article className={'st-item cx-visit'+(focus?' care-focus':'')}>
      {host && clinical && r.status==='accepted' && <button type="button" className="st-btn" aria-pressed={focus} onClick={e=>{zoom(!focus);e.currentTarget.closest('article').scrollIntoView({block:'start'})}}>{focus?'Show all visits':'Focus on this visit'}</button>}
      {host && clinical && r.status==='done' && <Handoff row={r} host doctors={doctors} reload={reload}/>}
      {patient && clinical && r.status==='done' && <Handoff row={r} reload={reload}/>}
      <div className="st-between">
        <span className="st-overline">
          {r.kind} · {r.id.slice(0, 6)}
        </span>
        <span className="st-tag">{r.status}</span>
      </div>
      <h3>{r.title}</h3>
      <small>
        {r.clinician_name} {r.when ? when(r.when) : when(r.created)}
      </small>
      <p className="cx-text">{r.detail}</p>
      {r.cancelled_by && <p>Cancelled by {r.cancelled_by}</p>}
      {!!r.history?.length && <details><summary>Shared history · {r.history.length}</summary><ol className="cx-track">{r.history.map((line,i)=><li key={i}>{line}</li>)}</ol></details>}
      {r.kind==='appointment' && r.status==='accepted' && <Waiting row={r} host={host} reload={reload} clock={clock}/>}
      {r.phone && (
        <a href={'tel:' + r.phone}>
          {r.place} · {r.phone}
        </a>
      )}
      {r.response && (
        <div className="cx-letter">
          <b>
            {r.author || r.clinician_name} · {when(r.reviewed)}
          </b>
          <p>{r.response}</p>
          {r.prescription && (
            <>
              <strong>Medication instructions</strong>
              <p>{r.prescription}</p>
              {patient && clinical && r.status==='done' && <button className="st-btn" onClick={()=>
                navigate('/care/cabinet',carry({prescription:r.prescription,author:r.author||r.clinician_name}))}>
                Review in medicine cabinet
              </button>}
            </>
          )}
          {r.followup && <p>Follow-up · {when(r.followup)}</p>}
        </div>
      )}
      {clinical && r.response && <VisitDocument row={r}/>}
      {r.kind === 'appointment' && r.status === 'accepted' && <VideoVisit id={r.id} host={host} />}
      {!patient && r.status === 'pending' && (
        <button className="st-btn primary" disabled={busy} onClick={() => act('accept')}>
          Accept request
        </button>
      )}
      {!patient && r.status === 'accepted' && (
        <>
          <button className="st-btn" onClick={() => toggle(!write)}>
            {write ? 'Cancel' : clinical ? 'Write consultation note' : 'Send visit outcome'}
          </button>
          {write && (
            <form
              className="cx-form"
              onSubmit={(e) => {
                e.preventDefault()
                const body = Object.fromEntries(new FormData(e.currentTarget))
                if (body.followup) body.followup = new Date(body.followup).toISOString()
                else delete body.followup
                act('complete', body)
              }}
            >
              {clinical && <Draft source={[r.detail,...(r.history||[])].join('\n').slice(0,2000)} apply={(s) => edit(s.slice(0, 1200))} />}
              <label>
                {clinical ? 'Reviewed consultation note' : 'Outcome or referral recommendation'}
                <textarea
                  name="note"
                  required
                  maxLength={1200}
                  value={note}
                  onChange={(e) => edit(e.target.value)}
                />
              </label>
              {clinical && (
                <>
                  <NoteBuilder note={note} edit={edit}/>
                  <label>
                    Suggested follow-up
                    <input type="datetime-local" name="followup" />
                  </label>
                </>
              )}
              <label className="st-check">
                <input type="checkbox" required />I reviewed this message for the requester.
              </label>
              <button className="st-btn primary" disabled={busy || !note.trim()}>
                Send and complete
              </button>
            </form>
          )}
        </>
      )}
      {patient && (
        <div className="st-line">
          {r.status === 'done' && r.response && !journal.events.some((e) => e.visitId === r.id) && (
            <button
              className="st-btn"
              onClick={async () => {
                if (
                  await add({
                    kind: 'visit-note',
                    title: r.title,
                    visitId: r.id,
                    detail: [r.author, r.response, r.prescription, r.followup].filter(Boolean).join(' · '),
                  })
                )
                  toast.success('Copy saved to this device')
              }}
            >
              Keep a local copy
            </button>
          )}
          {(r.followup || (r.when && r.status === 'accepted')) &&
            Date.parse(r.followup || r.when) > clock && (
              <button
                className="st-btn"
                onClick={async () => {
                  try {
                    await scheduleReminder({
                      category: 'followup',
                      client_uid: 'clinic-' + r.id,
                      meta: {memberId:r.member || 'self'},
                      title: 'Care visit',
                      body: 'Open your care journey',
                      schedule_kind: 'once',
                      next_due_at: r.followup || r.when,
                      target_url: '/journey',
                    })
                    toast.success('Reminder saved')
                  } catch {
                    toast.error('Could not schedule reminder')
                  }
                }}
              >
                Remind me
              </button>
            )}
          {!clinical && r.status === 'done' && (
            <Link className="st-btn" to={'/journey?tab=book&referral=' + r.id}>
              Review referral and book
            </Link>
          )}
          <button
            className="st-btn"
            disabled={busy}
            onClick={() => {
              if (
                confirm(
                  'Remove this request and its response for both people? Saved copies cannot be recalled.',
                )
              )
                act('remove')
            }}
          >
            Remove
          </button>
        </div>
      )}
      {clinical && patient && r.status==='accepted' && <VisitFile row={r}/>}
      {clinical && patient && r.status==='done' && <AfterVisit row={r} reload={reload}/>}
      <small>Shared until {when(r.expires)}</small>
    </article>
  )
}

function Timeline({ rows }) {
  const { data, member } = useJournal()
  const { user } = useAuth()
  const { l } = useLanguage()
  const follow = useFeed('/clinic/follow',{},30000)
  const [category, choose] = useState('')
  const open = activeCases(data.events)
  const actions = [
    ...rows.filter(r=>r.handoff?.state==='proposed').map(r=>[l('रेफ़रल देखें','Review referral'),r.title,'done']),
    ...list(follow).filter(r=>r.mine && r.member===member.id && r.state==='planned').map(r=>[l('हालचाल भेजें','Send check-in'),when(r.due),'checkins']),
    ...rows.filter(r=>['pending','accepted'].includes(r.status)).sort((a,b)=>Date.parse(a.when||a.created)-Date.parse(b.when||b.created))
      .map(r=>[r.status==='pending'?l('उत्तर की प्रतीक्षा','Awaiting reply'):l('भेंट देखें','View visit'),r.title+(r.when?' · '+when(r.when):''),'queue']),
    ...open.map(c=>[l('तबीयत दर्ज करें','Update recovery'),c.title,'/care/recovery']),
  ]
  const events = data.events
    .filter(v => ['consult','followup','visit-note','diary','screening','visit'].includes(v.kind))
    .map((v) => ({ at: v.at, title: v.title, detail: v.detail || v.outcome, source: l('जर्नल','Journal'), group:'local', to:['consult','followup'].includes(v.kind)?'/care/recovery':'/care/history' }))
  for (const s of listSessions(user.id).filter(s=>s.memberId===member.id && !data.events.some(e=>e.conversationId===s.conversationId))) {
    events.push({at:s.updatedAt,title:s.summary,source:l('परामर्श','Consultation'),group:'local',to:'/mitra/chat?conv='+encodeURIComponent(s.conversationId)})
  }
  for (const r of rows) {
    const group = ['visit','callback'].includes(r.kind) ? 'ASHA' : 'doctor'
    const meta = {group,to:'/journey?tab='+(['done','cancelled'].includes(r.status)?'done':'queue')}
    events.push({ ...meta, at: r.created, title: r.title, detail: r.clinician_name || r.kind, source: 'Requested' })
    if (r.accepted_at)
      events.push({
        ...meta, at: r.accepted_at,
        title: r.title,
        detail: r.clinician_name || r.kind,
        source: 'Accepted',
      })
    if (r.status === 'cancelled')
      events.push({...meta,at:r.reviewed,title:r.title,detail:r.clinician_name,source:'Cancelled by '+r.cancelled_by})
    if (r.status === 'done')
      events.push({ ...meta, at: r.reviewed, title: r.title, detail: [r.response,r.prescription,r.followup && l('फ़ॉलोअप','Follow-up')+' · '+when(r.followup)].filter(Boolean).join(' · '), source: l('पूर्ण','Completed') })
    if (r.handoff) events.push({...meta,at:r.reviewed,title:l('रेफ़रल','Referral'),detail:r.handoff.name,source:r.handoff.state})
  }
  const shown = events.filter(e=>!category || category===e.group).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))
  return (
    <Panel title={l('देखभाल का इतिहास', 'Care timeline')} icon={Waypoints}>
      <h3>{l('अगले कदम','Next steps')}</h3>
      {actions.map(([label,detail,to],i)=><Link key={i} className="st-btn" to={to.startsWith('/')?to:'/journey?tab='+to}>{label} · {detail} →</Link>)}
      {follow.error && <small>{l('हालचाल उपलब्ध नहीं','Check-ins unavailable')}</small>}
      <div className="st-line">
        <Link className="st-btn" to="/mitra/chat">{l('लक्षण बताएँ','Describe symptoms')}</Link>
        <Link className="st-btn" to="/journey?tab=book">{l('समय लें','Book a visit')}</Link>
        <Link className="st-btn" to="/care/cabinet">{l('दवा सूची','Medicine cabinet')}</Link>
      </div>
      <h3>{l('हाल की गतिविधि','Recent activity')}</h3>
      <div className="st-line">{[['',l('सभी','All')],['local',l('जर्नल','Journal')],['ASHA',l('आशा','ASHA')],['doctor',l('डॉक्टर','Doctor')]].map(([key,label])=>
        <button className="st-btn" key={key} aria-pressed={category===key} onClick={()=>choose(key)}>{label}</button>)}</div>
      <ol className="cx-track">
        {shown.map((r, i) => (
          <li key={i}>
            <small>
              {when(r.at)} · {r.source}
            </small>
            <Link to={r.to}><strong>{r.group==='local'?'':(r.group==='doctor'?l('डॉक्टर','Doctor'):l('आशा','ASHA'))+' · '}{r.title} →</strong></Link>
            <p>{r.detail}</p>
          </li>
        ))}
      </ol>
      {!shown.length && <p>{l('इस दृश्य में कोई गतिविधि नहीं।','No activity in this view.')}</p>}
      <div className="st-line">
        <Link className="st-btn" to="/care/recovery">
          Record recovery
        </Link>
        <Link className="st-btn" to="/care/community?service=visit">
          Request ASHA help
        </Link>
      </div>
    </Panel>
  )
}

export default function Clinic() {
  const { pathname, hash } = useLocation()
  const host = pathname === '/doctor',
    worker = pathname === '/field-inbox'
  const [params, set] = useSearchParams()
  const { l } = useLanguage()
  const { member } = useJournal()
  const inbox = useFeed('/community/inbox', {}, 20000)
  const [search, filter] = useState('')
  const [todayOnly, restrict] = useState(false)
  const rows = (inbox.data?.items || []).filter((r) =>
    host
      ? !r.mine && ['appointment', 'review'].includes(r.kind)
      : worker
        ? !r.mine && ['visit', 'callback'].includes(r.kind)
        : r.mine &&
          ['visit', 'callback', 'appointment', 'review'].includes(r.kind) &&
          (r.member || 'self') === member.id,
  )
  const clock = inbox.at || 0
  const upcoming = rows
    .filter((r) => r.status === 'accepted' && Date.parse(r.when) > clock)
    .sort((a, b) => Date.parse(a.when) - Date.parse(b.when))
  const today = rows.filter(
    (r) =>
      r.when && r.status === 'accepted' && new Date(r.when).toDateString() === new Date(clock).toDateString(),
  )
  const done = rows.filter((r) => ['done','cancelled'].includes(r.status))
  const tabs =
    host || worker
      ? [
          ['queue', l('अनुरोध', 'Requests'), ClipboardList, rows.length - done.length],
          ['done', l('पूरे', 'Completed'), CircleCheck],
          ...(host
            ? [
                ['hours', 'Availability', CalendarPlus],
                ['rounds', 'Follow-ups', CalendarDays],
                ['pass', 'Open pass', ScanLine],
              ]
            : []),
        ]
      : [
          ['progress', l('यात्रा', 'Timeline'), Waypoints],
          ['book', l('समय लें', 'Book'), CalendarPlus],
          ['queue', l('भेंट', 'Visits'), Stethoscope],
          ['done', l('नोट्स', 'Notes'), CircleCheck],
          ['checkins', l('हालचाल', 'Check-ins'), CalendarDays],
        ]
  const tab =
    (hash.startsWith('#pass=') || hash.startsWith('#document=')) && host
      ? 'pass'
      : tabs.find(([k]) => params.get('tab') === k)?.[0] || tabs[0][0]
  const listRows = (
    tab === 'done' ? done : todayOnly && host ? today : rows.filter((r) => !done.includes(r))
  )
    .filter((r) =>
      [r.title, r.detail, r.id, r.clinician_name]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
    )
    .sort((a, b) => Number(!!b.arrived)-Number(!!a.arrived) || Date.parse(a.arrived||a.when || a.created) - Date.parse(b.arrived||b.when || b.created))
  const allowed = host ? inbox.data?.clinician : worker ? inbox.data?.staff : true
  const go = (tab) => {
    filter('')
    set({ tab })
  }
  if (host && !allowed) {
    return (
      <div className="staff field dr-application">
        <div className="st-title">
          <div>
            <span className="st-overline">{l('चिकित्सक पंजीकरण', 'Doctor registration')}</span>
            <h1>{l('चिकित्सक कक्ष', 'Doctor workspace')}</h1>
          </div>
        </div>
        <div className="st-body">
          <FeedState feed={inbox} />
          {inbox.data && <DoctorApplication reload={inbox.reload} />}
        </div>
      </div>
    )
  }
  return (
    <Workspace
      heading={
        host
          ? l('चिकित्सक कक्ष', 'Doctor workspace')
          : worker
            ? l('भेंट अनुरोध', 'Patient requests')
            : l('देखभाल यात्रा', 'Care journey')
      }
      subheading={host ? 'Clinical care' : worker ? 'ASHA' : member.name}
      tabs={tabs}
      active={tab}
      select={go}
      action={
        <button className="st-btn" onClick={inbox.reload}>
          <RefreshCw />
          Refresh
        </button>
      }
    >
      <FeedState feed={inbox} />
      {!allowed ? (
        inbox.data && (
          <Panel title="Verification required">
            <p>Access is limited to verified accounts. Contact the clinic administrator.</p>
            <Link to="/journey">My care journey</Link>
          </Panel>
        )
      ) : (
        <>
          {tab === 'checkins' ? <CheckIns/> : tab === 'rounds' && host ? <><CheckIns host/><Rounds rows={rows} clock={clock} open={r=>{go('done');filter(r.id)}}/></> : tab === 'hours' || tab === 'book' ? (
            <Openings
              doctors={inbox.data?.doctors || []}
              host={host}
              referral={rows.find(
                (r) =>
                  r.id === params.get('referral') &&
                  r.status === 'done' &&
                  ['visit', 'callback'].includes(r.kind),
              )}
              refresh={() => {
                inbox.reload()
                go('queue')
              }}
            />
          ) : tab === 'pass' ? (
            <><DocumentReader hash={hash}/><Reader /></>
          ) : (
            <>
              <Hero
                label={upcoming.length ? 'Next booking' : host ? 'Consultations' : 'Care desk'}
                title={
                  upcoming.length
                    ? when(upcoming[0].when)
                    : host
                      ? 'Visit queue'
                      : worker
                        ? 'Assigned to you'
                        : member.name
                }
              >
                <p>
                  {rows.length - done.length} open · {done.filter(r=>r.status==='done').length} completed{done.some(r=>r.status==='cancelled') && ' · '+done.filter(r=>r.status==='cancelled').length+' cancelled'}
                </p>
                <button
                  className="st-btn"
                  onClick={() => go(host ? 'hours' : worker || upcoming.length ? 'queue' : 'book')}
                >
                  <Clock />
                  {host ? 'Set availability' : worker || upcoming.length ? 'Open visits' : 'Book a visit'}
                </button>
              </Hero>
              {tab === 'progress' ? (
                <Timeline rows={rows} />
              ) : (
                <Panel title={tab === 'done' ? 'Completed' : 'Open requests'}>
                  {host && tab !== 'done' && (
                    <div className="st-line">
                      <button className="st-btn" aria-pressed={!todayOnly} onClick={() => restrict(false)}>
                        All open
                      </button>
                      <button className="st-btn" aria-pressed={todayOnly} onClick={() => restrict(true)}>
                        Today · {today.length}
                      </button>
                    </div>
                  )}
                  <input
                    aria-label="Search visits"
                    placeholder="Search by title or reference"
                    value={search}
                    onChange={(e) => filter(e.target.value)}
                  />
                  {!listRows.length && !inbox.busy && !inbox.error && <p>No matching visits.</p>}
                  {listRows.map((r) => (
                    <Visit key={r.id} row={r} doctors={inbox.data?.doctors || []} clock={clock} host={host} reload={inbox.reload} />
                  ))}
                </Panel>
              )}
            </>
          )}
          <div className="st-line">
            <Link className="st-btn" to="/access">
              Privacy & devices
            </Link>
            <Link className="st-btn" to="/care/passport">
              Passport
            </Link>
            {inbox.data?.clinician && !host && (
              <Link className="st-btn" to="/doctor">
                Doctor workspace
              </Link>
            )}
            <Link className="st-btn" to="/care/community">
              Community
            </Link>
          </div>
        </>
      )}
    </Workspace>
  )
}

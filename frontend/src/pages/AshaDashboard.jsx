import { Planner } from '../staff/Operations'
import { useState, useEffect, useRef, useEffectEvent } from 'react'
import { Link, useSearchParams, useNavigate } from 'react-router-dom'
import {
  House,
  ClipboardList,
  Bell,
  CalendarCheck,
  Plus,
  CloudUpload,
  RefreshCw,
  MapPin,
  ArrowRight,
  Users,
  Clock,
  Phone,
  Copy,
  Stethoscope,
  ShieldCheck,
  Activity,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useJournal } from '../journey/JournalProvider'
import { useAuth } from '../context/AuthContext'
import { useEmergency } from '../context/EmergencyContext'
import { useLanguage } from '../context/LanguageContext'
import { uploadEncounters } from '../journey/care'
import { syncAshaBatch } from '../api/client'
import { staffGet } from '../api/authClient'
import { Workspace, Hero, Panel, Metric, Inbox, SearchBox } from '../staff/Workspace'
import { useFeed, useInbox, list, when, message } from '../staff/useStaff'
import { classifyEncounterTier, needsReview, today, mergeVisits } from '../staff/visits'
import PageVoiceGuide from '../components/PageVoiceGuide'

const levels = ['Red', 'Yellow', 'Green']
const empty = {
  name: '',
  village: '',
  symptom: '',
  tier: 'Green',
  spo2: '',
  temp: '',
  pulse: '',
  reviewOn: '',
  household: '',
}

import {FieldCalendar} from '../staff/ServiceDesk'
import {Dictate} from '../clinic/VisitDesk'
import FieldKit from '../staff/FieldKit'
import OfflineInput from '../journey/OfflineInput'
export default function AshaDashboard() {
  const { user } = useAuth()
  const { l } = useLanguage()
  const { data, save, carry, protected: locked } = useJournal()
  const navigate = useNavigate()
  const { openEmergencyModal } = useEmergency()
  const [params, setParams] = useSearchParams()
  const inbox = useInbox('asha')
  const notice = useFeed('/admin/broadcast', { village: user.village || 'all' }, 60000)
  const [draft, edit] = useState(empty)
  const [search, find] = useState('')
  const filter = params.get('filter') || 'all'
  function choose(value) {
    const next = new URLSearchParams(params)
    if (value === 'all') next.delete('filter')
    else next.set('filter', value)
    setParams(next, { replace: true })
  }
  const [busy, setBusy] = useState(false)
  const [autoSync, automate] = useState(() => !!data.autoFieldSync)
  const [online, setOnline] = useState(navigator.onLine)
  const writing = useRef(false)
  const [error, fail] = useState('')
  const [conflict, compare] = useState(null)
  const [page, more] = useState(15)
  const [recent, setRecent] = useState(null)
  const rows = data.encounters || []
  const pending = rows.filter((r) => !r.synced)
  const review = rows.filter(needsReview)
  const urgent = review.filter((r) => r.tier === 'Red')
  const open = (inbox.alerts.summary?.total ?? list(inbox.alerts).length) + list(inbox.requests).filter((t) => !t.completed_at).length
  const tabs = [
    ['overview', l('आज', 'Today'), House],
    ['patients', l('दौरे', 'Visits'), ClipboardList],
    ['followups', l('फ़ॉलो-अप', 'Follow-ups'), CalendarCheck, review.length],
    ['alerts', l('इनबॉक्स', 'Inbox'), Bell, open],
    ['route', l('मार्ग', 'Route'), MapPin],
    ['register', l('रजिस्टर', 'Register'), CalendarCheck],
    ['kit', l('फ़ील्ड किट', 'Field kit'), ClipboardList],
    ['sync', l('सिंक', 'Sync'), CloudUpload, pending.length],
  ]
  const active = [...tabs.map((t) => t[0]), 'new'].includes(params.get('tab'))
    ? params.get('tab')
    : 'overview'
  function go(tab, next = 'all') {
    find('')
    more(15)
    setParams(tab === 'overview' ? {} : { tab, ...(next === 'all' ? {} : { filter: next }) })
    window.scrollTo(0, 0)
  }
  const change = (update) => save((d) => ({ ...d, encounters: update(d.encounters || []) }))
  const priority = classifyEncounterTier(draft.symptom, draft.spo2, draft.temp, draft.tier)
  const update = (key) => (e) => edit({ ...draft, [key]: e.target.value })

  async function guarded(task) {
    if (writing.current) return
    writing.current = true
    setBusy(true)
    fail('')
    try {
      await task()
    } catch (e) {
      const issue =
        e.response?.status === 409
          ? l(
              'रिकॉर्ड में अंतर है। सहायता लें।',
              'Conflicting visit. Keep this copy and contact your administrator.',
            )
          : message(
              e,
              l(
                'सिंक नहीं हुआ। दोबारा प्रयास करें।',
                'Could not finish. Your local records are unchanged for any unconfirmed visits.',
              ),
            )
      fail(issue)
      toast.error(issue)
    } finally {
      writing.current = false
      setBusy(false)
    }
  }
  function assertAccount() {
    if (String(JSON.parse(localStorage.getItem('sanjeevani_user_profile') || '{}').id) !== String(user.id))
      throw Error()
  }
  const sync = (batch = pending) =>
    guarded(async () => {
      if (!navigator.onLine || !batch.length) return
      const count = await uploadEncounters(
        batch,
        async (visits) => {
          assertAccount()
          const response = await syncAshaBatch(visits.map((v) => {
            const payload = { ...v, reviewOn: v.reviewOn || null }
            delete payload.household
            return payload
          }))
          // An older API can acknowledge the visit without saving its follow-up.
          return {
            ids: visits
              .filter(
                (v) =>
                  response.ids?.includes(v.id) &&
                  (!v.reviewOn || Array.isArray(response.completed_ids)) &&
                  (!v.followedUp || response.completed_ids?.includes(v.id)),
              )
              .map((v) => v.id),
          }
        },
        (ids) => change((prev) => prev.map((v) => (ids.has(v.id) ? { ...v, synced: true } : v))),
      )
      inbox.alerts.reload()
      toast.success(count + ' ' + l('सिंक हुए', 'visits synced'))
    })
  const background = useEffectEvent(() => {
    if (autoSync && pending.length && navigator.onLine && !writing.current && !error) sync()
  })
  useEffect(() => {
    if (!autoSync) return
    const timer = setInterval(background, 45000)
    const visible = () => {
      if (!document.hidden) background()
    }
    document.addEventListener('visibilitychange', visible)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [autoSync])
  const reconnect = useEffectEvent(() => {
    if (pending.length) sync()
  })
  useEffect(() => {
    const online = () => {
      setOnline(true)
      reconnect()
    }
    const offline = () => setOnline(false)
    const listener = window.Capacitor?.Plugins?.Network?.addListener('networkStatusChange', (s) => {
      if (s.connected && !navigator.onLine) return
      if (!s.connected) offline()
      else online()
    })
    window.addEventListener('offline', offline)
    window.addEventListener('online', online)
    return () => {
      if (listener)
        Promise.resolve(listener)
          .then((s) => s.remove())
          .catch(() => {})
      window.removeEventListener('online', online)
      window.removeEventListener('offline', offline)
    }
  }, [])
  const compareVisit = (row) =>
    guarded(async () => {
      assertAccount()
      const server = await staffGet('/asha/encounters', { mine: true, limit: 500 })
      const remote = server.find((r) => r.id === row.id)
      if (!remote) throw Error()
      compare({ row, remote })
    })
  const restore = () =>
    guarded(async () => {
      assertAccount()
      const items = await staffGet('/asha/encounters', { mine: true, limit: 500 })
      if (!Array.isArray(items) || items.some((t) => !t.id || t.id.includes(':') || !t.synced)) throw Error()
      assertAccount()
      if (await change((prev) => mergeVisits(prev, items)))
        toast.success(l('दौरे मिलाए गए', 'Visit register updated'))
    })
  function record(e) {
    e.preventDefault()
    if (!draft.name.trim() || !draft.symptom.trim())
      return toast.error(l('नाम व लक्षण आवश्यक हैं।', 'Enter a name and symptoms.'))
    guarded(async () => {
      const row = {
        id: crypto.randomUUID(),
        name: draft.name.trim(),
        village: draft.village.trim() || user.village || '',
        symptom: draft.symptom.trim(),
        tier: priority,
        createdAt: new Date().toISOString(),
        reviewOn: draft.reviewOn,
        household: draft.household,
        vitals: { spo2: draft.spo2 || '--', temp: draft.temp || '--', pulse: draft.pulse || '--' },
        synced: false,
        followedUp: false,
      }
      if (await change((prev) => [row, ...prev])) {
        setRecent(row.id)
        edit(empty)
        go('patients')
        toast.success(l('डिवाइस पर सहेजा', 'Visit saved on this device'))
      }
    })
  }
  const complete = (row) =>
    guarded(async () => {
      if (
        await change((prev) =>
          prev.map((v) => (v.id === row.id ? { ...v, followedUp: true, synced: false } : v)),
        )
      ) {
        toast.success(l('फ़ॉलो-अप सहेजा। सिंक बाकी है।', 'Follow-up saved. Sync pending.'))
      }
    })
  async function copyUrgent() {
    try {
      await navigator.clipboard.writeText(
        urgent.map((r) => [r.name, r.village, r.symptom].join(' · ')).join('\n'),
      )
      toast.success(l('कॉपी हो गया', 'Copied to clipboard'))
    } catch {
      toast.error(l('कॉपी नहीं हो सका', 'Clipboard unavailable'))
    }
  }
  const start = (
    <button className="st-btn primary" onClick={() => go('new')}>
      <Plus />
      {l('नया दौरा', 'New visit')}
    </button>
  )
  const syncButton = (
    <button className="st-btn primary" disabled={busy || !pending.length || !online} onClick={() => sync()}>
      <CloudUpload />
      {busy ? l('कृपया रुकें', 'Working…') : l('सिंक करें', 'Sync now')}
    </button>
  )
  function visits(items) {
    return items.length ? (
      items.map((r) => (
        <article key={r.id} className="st-item st-visit">
          <div className="st-between">
            <strong>{r.name}</strong>
            <span className={'st-tag ' + r.tier?.toLowerCase()}>{r.tier}</span>
          </div>
          <small>
            <MapPin /> {r.village || '—'} · {when(r.createdAt || r.synced_at)}
          </small>
          <p>{r.symptom}</p>
          <div className="st-line">
            <small>
              SpO₂ {r.vitals?.spo2 || '—'}% · {r.vitals?.temp || '—'} °F · {r.vitals?.pulse || '—'} bpm
            </small>
          </div>
          <div className="st-line">
            <span className={'st-tag ' + (r.synced ? '' : 'amber')}>
              {r.synced ? l('सिंक हुआ', 'Synced') : l('सिंक बाकी', 'Pending sync')}
            </span>
            {r.followedUp ? (
              <span className="st-tag">{l('फ़ॉलो-अप पूरा', 'Followed up')}</span>
            ) : (
              r.reviewOn && (
                <span className={'st-tag ' + (r.reviewOn < today() ? 'red' : '')}>{r.reviewOn}</span>
              )
            )}
          </div>
          <div className="st-line">
            {r.tier === 'Red' && !r.followedUp && (
              <button
                className="st-btn danger"
                onClick={() => openEmergencyModal({ source: 'asha_patient_row', reason: r.symptom })}
              >
                <Phone /> SOS
              </button>
            )}
            {!r.followedUp && (
              <button className="st-btn" disabled={busy} onClick={() => complete(r)}>
                <CalendarCheck />
                {l('फ़ॉलो-अप पूरा करें', 'Mark followed up')}
              </button>
            )}
            {!r.synced && error && (
              <button className="st-btn" disabled={busy || !online} onClick={() => compareVisit(r)}>
                Compare server copy
              </button>
            )}
            {!r.synced && (
              <button className="st-btn" disabled={busy || !online} onClick={() => sync([r])}>
                <CloudUpload />
                {l('सिंक करें', 'Sync visit')}
              </button>
            )}
            <button
              className="st-btn"
              onClick={() => {
                if (
                  window.confirm(
                    l(
                      'परामर्श में मौजूदा प्रोफ़ाइल का उपयोग होगा। लक्षण ड्राफ़्ट में ले जाएँ?',
                      'Chat uses the currently selected profile. Copy symptoms into a draft for review?',
                    ),
                  )
                )
                  navigate('/mitra/chat', carry(r.symptom))
              }}
            >
              <Stethoscope />
              {l('परामर्श', 'Consult')}
            </button>
          </div>
        </article>
      ))
    ) : (
      <div className="st-empty">{l('इस सूची में कोई दौरा नहीं है।', 'No visits in this list.')}</div>
    )
  }
  const source = active === 'followups' ? review : active === 'sync' ? pending : rows
  const matches = source
    .filter((r) => {
      const hit = [r.name, r.village, r.symptom].join(' ').toLowerCase().includes(search.trim().toLowerCase())
      return (
        hit &&
        (filter === 'all' ||
          r.tier === filter ||
          (filter === 'priority' && ['Red', 'Yellow'].includes(r.tier)) ||
          (filter === 'pending' && !r.synced) ||
          (filter === 'due' && r.reviewOn && r.reviewOn <= today() && !r.followedUp) ||
          (filter === 'done' && r.followedUp))
      )
    })
    .sort((a, b) =>
      active === 'patients'
        ? (b.id === recent) - (a.id === recent)
        : levels.indexOf(a.tier) - levels.indexOf(b.tier) ||
          (a.reviewOn || 'z').localeCompare(b.reviewOn || 'z'),
    )
  return (
    <Workspace tabs={tabs} active={active} select={go} action={active === 'new' ? null : start}>
      {error && (
        <div className="st-note amber" role="alert">
          {error}
        </div>
      )}
      {conflict && (
        <Panel title="Review the two copies">
          {[conflict.row, conflict.remote].map((v, i) => (
            <div className="st-item" key={i}>
              <strong>
                {i ? 'Server' : 'Device'} · {v.tier}
              </strong>
              <p>
                {v.name} · {v.village} · {v.symptom}
              </p>
              <small>{JSON.stringify(v.vitals)}</small>
            </div>
          ))}
          <p>
            Creating a separate visit gives the local entry a new ID and keeps the original on the server.
            Only do this for two distinct visits.
          </p>
          <button className="st-btn" onClick={() => compare(null)}>
            Keep both unchanged
          </button>
          <button
            className="st-btn"
            disabled={busy}
            onClick={() =>
              guarded(async () => {
                const id = crypto.randomUUID()
                if (
                  await change((rows) =>
                    rows.flatMap((v) =>
                      v.id === conflict.row.id ? [{ ...v, id, synced: false }, conflict.remote] : [v],
                    ),
                  )
                )
                  compare(null)
              })
            }
          >
            These are different visits
          </button>
        </Panel>
      )}
      {(active === 'overview' || active === 'alerts') && notice.data?.message && (
        <div className="st-note">
          <strong>{notice.data.title}</strong> {notice.data.message}
        </div>
      )}
      {active === 'overview' && (
        <>
          <Hero
            label={user.village || l('फ़ील्ड कार्य', 'Field work')}
            title={l('नमस्ते, ', 'Hello, ') + (user.name || '').split(' ')[0]}
          >
            <p>
              {review.length
                ? review.length +
                  ' ' +
                  l('फ़ॉलो-अप खुले हैं।', review.length === 1 ? 'follow-up is open.' : 'follow-ups are open.')
                : l('दौरा दर्ज करें।', 'Ready to record a visit.')}
            </p>
            <button className="st-btn" onClick={() => go(review.length ? 'followups' : 'new')}>
              {review.length ? l('सूची खोलें', 'View follow-ups') : l('दौरा शुरू करें', 'Start a visit')}
              <ArrowRight />
            </button>
          </Hero>
          <div className="st-metrics">
            <Metric
              icon={Users}
              value={rows.length}
              label={l('कुल दौरे', 'Visits')}
              onClick={() => go('patients')}
            />
            <Metric
              icon={Activity}
              value={urgent.length}
              tone="red"
              label={l('लाल श्रेणी', 'Open red')}
              onClick={() => go('followups', 'Red')}
            />
            <Metric
              icon={Clock}
              value={review.length}
              label={l('फ़ॉलो-अप', 'Follow-ups')}
              onClick={() => go('followups')}
            />
            <Metric
              icon={CloudUpload}
              value={pending.length}
              tone="amber"
              label={l('सिंक बाकी', 'Pending sync')}
              onClick={() => go('sync')}
            />
          </div>
          {!!open && (
            <button className="st-note amber" onClick={() => go('alerts')}>
              <Bell />
              {open} {l('अलर्ट और खुले अनुरोध', 'alerts and open requests')}
              <ArrowRight />
            </button>
          )}
          {(inbox.alerts.error || inbox.requests.error) && (
            <Link to="?tab=alerts" className="st-note amber">
              {l('इनबॉक्स जाँचें', 'Inbox update unavailable. Check inbox.')}
            </Link>
          )}
          <div className="st-columns">
            <Panel
              icon={CalendarCheck}
              title={l('अगले फ़ॉलो-अप', 'Next follow-ups')}
              aside={
                <button className="st-btn" onClick={() => go('followups')}>
                  {l('सभी', 'View all')}
                </button>
              }
            >
              {!review.length && rows.length > 0 && (
                <small>
                  {l('कोई फ़ॉलो-अप बाकी नहीं।', 'No open follow-ups. Recent visits appear below.')}
                </small>
              )}
              {!review.length && rows.length > 0
                ? visits(rows.slice(0, 2))
                : visits(
                    [...review]
                      .sort(
                        (a, b) =>
                          levels.indexOf(a.tier) - levels.indexOf(b.tier) ||
                          (a.reviewOn || 'z').localeCompare(b.reviewOn || 'z'),
                      )
                      .slice(0, 3),
                  )}
              {!rows.length && (
                <button className="st-btn" onClick={() => go('sync')}>
                  {l('दौरे वापस लाएँ', 'Restore synced visits')}
                </button>
              )}
            </Panel>
            <Panel title={l('फ़ील्ड साधन', 'Field tools')}>
              {[
                [l('मरीज़ अनुरोध', 'Patient requests'), '/field-inbox'],
                [l('शिविर उपस्थिति', 'Camp attendance'), '/care/camps'],
                [l('समुदाय अनुरोध', 'Community requests'), '/care/community'],
                [l('ऑफ़लाइन जाँच', 'Offline readiness'), '/care/offline'],
                [l('रिकॉर्ड सुरक्षा', 'Protect records'), '/care/settings'],
              ].map(([label, url]) => (
                <Link key={url} className="st-link" to={url}>
                  {label}
                  <ArrowRight />
                </Link>
              ))}
              <div className="st-line">
                <button
                  className="st-btn danger"
                  onClick={() => openEmergencyModal({ source: 'asha_dispatcher' })}
                >
                  <Phone />
                  SOS
                </button>
                <a className="st-btn" href="tel:104">
                  <Phone />
                  104
                </a>
              </div>
              <PageVoiceGuide pageKey="asha" />
            </Panel>
          </div>
        </>
      )}
      {active === 'kit' && <FieldKit/>}
      {active === 'new' && (
        <Panel title={l('नया दौरा दर्ज करें', 'Record a visit')} icon={ClipboardList}>
          <form className="st-grid" onSubmit={record}>
            <div className="st-line st-full">
              <OfflineInput label={l('नाम बोलें','Dictate name offline')} onText={name=>edit(old=>({...old,name:name.slice(0,150)}))}/>
              <OfflineInput label={l('गाँव बोलें','Dictate village offline')} onText={village=>edit(old=>({...old,village:village.slice(0,150)}))}/>
              <OfflineInput label={l('नोट बोलें','Dictate notes offline')} onText={text=>edit(old=>({...old,symptom:(old.symptom+' '+text).trim().slice(0,3000)}))}/>
            </div>
            {!!data.households?.length && <label>{l('परिवार कोड · इस फ़ोन पर','Household code · device only')}
              <select value={draft.household} onChange={update('household')}>
                <option value="">—</option>
                {data.households.map(h=><option key={h.code} value={h.code}>{h.code} · {h.village}</option>)}
              </select>
            </label>}
            <label>
              {l('रोगी का नाम', 'Patient name')}
              <input required maxLength={150} value={draft.name} onChange={update('name')} />
            </label>
            <label>
              {l('गाँव', 'Village')}
              <input
                maxLength={150}
                value={draft.village}
                placeholder={user.village || ''}
                onChange={update('village')}
              />
            </label>
            <label className="st-full">
              {l('लक्षण और विवरण', 'Symptoms and notes')}
              <textarea
                required
                maxLength={3000}
                rows={3}
                value={draft.symptom}
                onChange={update('symptom')}
              />
            </label>
            <Dictate onText={text=>edit(old=>({...old,symptom:(old.symptom+' '+text).trim().slice(0,3000)}))}/>
            <div className="st-full st-vitals">
              {[
                ['spo2', 'SpO₂ (%)', 100],
                ['temp', l('तापमान (°F)', 'Temp (°F)')],
                ['pulse', l('नाड़ी (bpm)', 'Pulse (bpm)')],
              ].map(([key, title, max]) => (
                <label key={key}>
                  {title}
                  <input
                    type="number"
                    inputMode="decimal"
                    min="1"
                    max={max}
                    step={key === 'temp' ? 0.1 : 1}
                    value={draft[key]}
                    onChange={update(key)}
                  />
                </label>
              ))}
            </div>
            <label>
              {l('कार्यकर्ता की प्राथमिकता', 'Worker priority')}
              <select value={draft.tier} onChange={update('tier')}>
                {levels.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label>
              {l('अगला फ़ॉलो-अप (वैकल्पिक)', 'Follow-up date (optional)')}
              <input type="date" min={today()} value={draft.reviewOn} onChange={update('reviewOn')} />
            </label>
            <div className="st-note st-full" role="status">
              <span className={'st-tag ' + priority.toLowerCase()}>{priority}</span>
              {l(
                'प्राथमिकता केवल समीक्षा के लिए है। सिंक से पहले डेटा इस उपकरण पर रहता है।',
                'Priority is a review flag. Visits stay on this device until sync.',
              )}
              {priority === 'Red' && (
                <strong>{l('सहेजने से मदद नहीं बुलाई जाती।', 'Saving does not dispatch help.')}</strong>
              )}
            </div>
            <div className="st-line st-full">
              <button className="st-btn primary" disabled={busy}>
                {l('दौरा सहेजें', 'Save visit')}
              </button>
              <button
                type="button"
                className="st-btn"
                onClick={() => {
                  edit(empty)
                  go('overview')
                }}
              >
                {l('रद्द करें', 'Discard')}
              </button>
            </div>
          </form>
        </Panel>
      )}
      {active === 'register' && <FieldCalendar/>}
      {active === 'route' && (
        <Planner
          start={(village) => {
            edit((old) => ({ ...old, village }))
            go('new')
          }}
        />
      )}
      {active === 'alerts' && <Inbox inbox={inbox} />}
      {active === 'sync' && (
        <Panel title={l('डिवाइस पर रिकॉर्ड', 'Device records')} icon={ShieldCheck} aside={syncButton}>
          <p>
            {l(
              'नेटवर्क लौटने पर दौरे और फ़ॉलो-अप की तारीखें सिंक होंगी।',
              'Visits and follow-up dates retry when you reconnect with this page open.',
            )}
          </p>
          <div className="st-line">
            <label className="st-check">
              <input
                type="checkbox"
                checked={autoSync}
                onChange={async (e) => {
                  const value = e.target.checked
                  if (await save((d) => ({ ...d, autoFieldSync: value }))) automate(value)
                }}
              />
              {l('खुली डायरी में ऑटो सिंक', 'Auto-sync while diary is open and unlocked')}
            </label>
            <button className="st-btn" disabled={busy || !online} onClick={restore}>
              <RefreshCw />
              {l('सिंक किए दौरे वापस लाएँ', 'Restore synced visits')}
            </button>
            <Link className="st-btn" to="/care/settings">
              {locked ? l('लॉक चालू', 'Lock enabled') : l('लॉक लगाएँ', 'Protect records')}
            </Link>
          </div>
          <small>
            {l(
              'इस खाते के हाल के 500 दौरे उपकरण पर जोड़े जाएँगे।',
              'Restore adds up to 500 recent visits from your account to this device.',
            )}
          </small>
        </Panel>
      )}
      {['patients', 'followups', 'sync'].includes(active) && (
        <Panel
          title={tabs.find((t) => t[0] === active)[1] + ' · ' + matches.length}
          aside={active === 'patients' && pending.length > 0 ? syncButton : null}
        >
          <div className="st-filters">
            <SearchBox
              label={l('नाम, गाँव या लक्षण', 'Name, village or symptom')}
              value={search}
              set={find}
            />
            <select aria-label="Filter visits" value={filter} onChange={(e) => choose(e.target.value)}>
              <option value="all">{l('सभी', 'All priorities')}</option>
              <option value="priority">{l('लाल और पीला', 'Red and yellow')}</option>
              {levels.map((t) => (
                <option key={t}>{t}</option>
              ))}
              <option value="due">{l('आज तक', 'Due or overdue')}</option>
              {active !== 'sync' && <option value="pending">{l('सिंक बाकी', 'Pending sync')}</option>}
              {active !== 'followups' && <option value="done">{l('फ़ॉलो-अप पूरा', 'Followed up')}</option>}
            </select>
          </div>
          {active === 'followups' && urgent.length > 0 && (
            <button className="st-btn" onClick={copyUrgent}>
              <Copy />
              {l('लाल श्रेणी का विवरण कॉपी करें', 'Copy all open red visit details')}
            </button>
          )}
          {visits(matches.slice(0, page))}
          {matches.length > page && (
            <button className="st-btn" onClick={() => more(page + 15)}>
              {l('और देखें', 'Show more')}
            </button>
          )}
        </Panel>
      )}
    </Workspace>
  )
}

import { useState, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  House,
  Users,
  Bell,
  BarChart3,
  ClipboardList,
  Megaphone,
  Sliders,
  RefreshCw,
  Plus,
  Search,
  ArrowRight,
  Activity,
  HeartPulse,
  Download,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useLanguage } from '../context/LanguageContext'
import { useAuth } from '../context/AuthContext'
import { staffPost } from '../api/authClient'
import { Workspace, Hero, Panel, Metric, Inbox, FeedState, SearchBox } from '../staff/Workspace'
import { useFeed, list, when, useInbox, message, csv } from '../staff/useStaff'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '../design-system/primitives/Dialog'
import AdminSurveillanceHub from '../components/AdminSurveillanceHub'
import AdminBroadcastManager from '../components/AdminBroadcastManager'
import AdminSystemConfigPanel from '../components/AdminSystemConfigPanel'
import Directory from '../staff/Directory'
import { DoctorReviews } from '../clinic/DoctorAccess'
import { OperationsDesk } from '../staff/ServiceDesk'
import PageVoiceGuide from '../components/PageVoiceGuide'

import District from '../staff/District'
export default function AdminDashboard() {
  const { l } = useLanguage()
  const [params, setParams] = useSearchParams()
  const [palette, show] = useState(false)
  const [query, search] = useState('')
  const inbox = useInbox('admin')
  const count = (inbox.alerts.summary?.total ?? list(inbox.alerts).length)
  const waiting = list(inbox.requests).filter((t) => !t.worker_id).length
  const tabs = [
    ['overview', l('सारांश', 'Overview'), House],
    ['alerts', l('फ़ील्ड कार्य', 'Field desk'), Bell, count + waiting],
    ['surveillance', l('रिपोर्ट', 'Reports'), BarChart3],
    ['users', l('खाते', 'Accounts'), Users],
    ['doctors', l('डॉक्टर', 'Doctors'), Stethoscope],
    ['operations', l('संचालन', 'Operations'), Activity],
    ['district', l('ज़िला', 'District'), BarChart3],
    ['broadcast', l('सूचनाएँ', 'Notices'), Megaphone],
    ['audit', l('गतिविधि', 'Activity'), ClipboardList],
    ['system-config', l('सेटिंग', 'Settings'), Sliders],
  ]
  const active = tabs.find((t) => t[0] === params.get('tab'))?.[0] || 'overview'
  function go(tab, extra = {}) {
    show(false)
    search('')
    setParams({ tab, ...extra })
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    const key = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        show((value) => !value)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  const jump = (
    <button className="st-btn" onClick={() => show(true)}>
      <Search />
      {l('खोजें', 'Jump to')}
      <kbd>Ctrl K</kbd>
    </button>
  )
  return (
    <Workspace admin tabs={tabs} active={active} select={go} action={jump}>
      {inbox.alerts.summary?.overdue > 0 && <div role="alert" className="st-note amber">
        <strong>{l('पर्यवेक्षक की समीक्षा बाकी','Supervisor review needed')} · {inbox.alerts.summary.overdue}</strong>
        <p>{l('इतने मिनट से अनदेखे अलर्ट','Unacknowledged for at least this many minutes')} · {inbox.alerts.summary.escalation_minutes}</p>
        {inbox.alerts.error && <p>{l('पिछली जानकारी दिख रही है।','Showing the last available count.')}</p>}
        <button className="st-btn" onClick={() => { inbox.alerts.setPage(1); go('alerts') }}>{l('देरी वाले अलर्ट देखें','Review overdue alerts')}</button>
      </div>}
      <Dialog open={palette} onOpenChange={show}>
        <DialogContent className="staff st-dialog">
          <DialogTitle>{l('अनुभाग खोजें', 'Jump to a workspace')}</DialogTitle>
          <DialogDescription>{l('अनुभाग का नाम दर्ज करें', 'Search by section name')}</DialogDescription>
          <SearchBox label={l('खोजें', 'Search sections')} value={query} set={search} />
          {tabs
            .filter((t) => t[1].toLowerCase().includes(query.toLowerCase()))
            .map(([key, label, Icon]) => (
              <button key={key} className="st-link" onClick={() => go(key)}>
                <Icon />
                {label}
                <ArrowRight />
              </button>
            ))}
        </DialogContent>
      </Dialog>
      {active === 'overview' && <Overview go={go} inbox={inbox} waiting={waiting} />}
      {active === 'alerts' && (
        <>
          <FieldRequest key={params.get('village')} village={params.get('village')} inbox={inbox} />
          <Inbox inbox={inbox} />
        </>
      )}
      {active === 'surveillance' && <AdminSurveillanceHub go={go} />}
      {active === 'users' && <Directory />}
      {active === 'doctors' && <DoctorReviews />}
      {active === 'operations' && <OperationsDesk />}
      {active === 'district' && <District/>}
      {active === 'audit' && <Audit />}
      {active === 'broadcast' && (
        <AdminBroadcastManager key={params.get('village')} village={params.get('village')} />
      )}
      {active === 'system-config' && <AdminSystemConfigPanel />}
    </Workspace>
  )
}

function Overview({ go, inbox, waiting }) {
  const { l } = useLanguage()
  const { user } = useAuth()
  const stats = useFeed('/admin/stats')
  const health = useFeed('/health', {}, 60000)
  const analytics = useFeed('/admin/analytics/summary', { days: 30 })
  const s = stats.data || {},
    h = health.data || {},
    a = analytics.data || {}
  const refresh = () => [stats, health, analytics, inbox.alerts, inbox.requests].forEach((f) => f.reload())
  const count = (inbox.alerts.summary?.total ?? list(inbox.alerts).length)
  return (
    <>
      <Hero
        label={user.district || l('जिला कार्यालय', 'District office')}
        title={l('नमस्ते, ', 'Hello, ') + (user.name || '').split(' ')[0]}
      >
        <p>
          {inbox.alerts.error || inbox.requests.error
            ? l('फ़ील्ड डेटा अधूरा है।', 'Field updates are incomplete.')
            : inbox.alerts.busy || inbox.requests.busy
              ? l('अपडेट हो रहा है…', 'Checking for updates…')
              : count +
                ' ' +
                l('खुले अलर्ट', count === 1 ? 'open alert' : 'open alerts') +
                ' · ' +
                waiting +
                ' ' +
                l('अनुरोध लंबित', waiting === 1 ? 'request waiting' : 'requests waiting')}
        </p>
        <button className="st-btn" onClick={() => go('alerts')}>
          {l('फ़ील्ड कार्य', 'Open field desk')}
          <ArrowRight />
        </button>
      </Hero>
      <div className="st-between">
        <h2>{l('कुल आँकड़े', 'District totals')}</h2>
        <button className="st-btn" disabled={stats.busy} onClick={refresh}>
          <RefreshCw />
          {l('ताज़ा करें', 'Refresh')}
        </button>
      </div>
      <FeedState feed={stats} />
      <div className="st-metrics">
        <Metric
          icon={Users}
          label={l('खाते', 'Accounts')}
          value={s.total_users}
          onClick={() => go('users')}
        />
        <Metric
          icon={ShieldCheck}
          label={l('आशा कार्यकर्ता', 'ASHA workers')}
          value={s.asha_workers}
          onClick={() => go('users', { role: 'asha' })}
        />
        <Metric
          icon={HeartPulse}
          label={l('परामर्श', 'Consultations')}
          value={s.total_consultations}
          onClick={() => go('surveillance')}
        />
        <Metric
          icon={Bell}
          label={l('खुले अलर्ट', 'Open alerts')}
          tone="red"
          value={inbox.alerts.data ? count : null}
          onClick={() => go('alerts')}
        />
      </div>
      <div className="st-columns">
        <div className="st-stack">
          <Inbox inbox={inbox} compact open={() => go('alerts')} />
          <Panel
            title={l('पिछले 30 दिन', 'Last 30 days')}
            icon={BarChart3}
            aside={
              <button className="st-btn" onClick={() => go('surveillance')}>
                {l('रिपोर्ट', 'Reports')}
              </button>
            }
          >
            <FeedState feed={analytics} />
            {[
              [l('शुरू हुए परामर्श', 'Consultations started'), a.consultations_started],
              [l('पूरे हुए', 'Concluded'), a.consultations_concluded],
              [l('आपात मामले', 'Emergency escalations'), a.emergency_escalations],
              [l('सक्रिय दिन', 'Active days'), a.active_days],
            ].map(([label, n]) => (
              <div className="st-between" key={label}>
                <span>{label}</span>
                <strong>{n ?? '—'}</strong>
              </div>
            ))}
          </Panel>
        </div>
        <div className="st-stack">
          <Panel title={l('त्वरित कार्य', 'Quick actions')}>
            <button className="st-link" onClick={() => go('users', { new: '1' })}>
              <Plus />
              {l('खाता बनाएँ', 'Add account')}
              <ArrowRight />
            </button>
            <button className="st-link" onClick={() => go('broadcast')}>
              <Megaphone />
              {l('सूचना बनाएँ', 'Draft notice')}
              <ArrowRight />
            </button>
            <Link className="st-link" to="/care/community">
              {l('समुदाय समीक्षा', 'Community review')}
              <ArrowRight />
            </Link>
            <Link className="st-link" to="/asha">
              {l('फ़ील्ड डायरी', 'Field diary')}
              <ArrowRight />
            </Link>
          </Panel>
          <Panel title={l('पंजीकरण और जाँच', 'Registration and screening')}>
            {[
              [l('नए खाते · 7 दिन', 'New accounts · 7 days'), s.recent_registrations_7d],
              [l('मरीज़', 'Patients'), s.patients],
              [l('कैमरा जाँच', 'Photo observations'), s.total_vision_screenings],
            ].map(([label, value]) => (
              <div className="st-between" key={label}>
                {label}
                <strong>{value ?? '—'}</strong>
              </div>
            ))}
            <details>
              <summary>{l('गाँव के अनुसार खाते', 'Top villages by accounts')}</summary>
              {s.village_distribution?.map((row) => (
                <p key={row.village} className="st-between">
                  {row.village}
                  <strong>{row.count}</strong>
                </p>
              ))}
            </details>
          </Panel>
          <Panel icon={Activity} title={l('सेवा स्थिति', 'Service health')}>
            <FeedState feed={health} />
            {Object.entries({
              API: h.status,
              Database: h.database,
              'Staff storage': h.dependencies?.staff_storage?.status,
              'Database latency': h.dependencies?.database?.latency_ms!=null?h.dependencies.database.latency_ms+' ms':null,
              Search: h.qdrant,
              AI: h.llm_provider,
            }).map(([key, value]) => (
              <div key={key} className="st-between">
                {key}
                <span
                  className={
                    'st-tag ' +
                    (!value || ['error', 'none', 'unreachable', 'unhealthy', 'degraded'].includes(value)
                      ? 'amber'
                      : '')
                  }
                >
                  {value || '—'}
                </span>
              </div>
            ))}
            {health.at && (
              <small>
                {l('अंतिम जाँच', 'Checked')} · {when(health.at)}
              </small>
            )}
          </Panel>
          <PageVoiceGuide pageKey="admin" />
        </div>
      </div>
    </>
  )
}

function FieldRequest({ village, inbox }) {
  const { l } = useLanguage()
  const [open, toggle] = useState(!!village)
  const [busy, setBusy] = useState(false)
  const users = useFeed(open ? '/admin/users' : null)
  const [target, select] = useState(village || '')
  const workers = list(users).filter(
    (u) =>
      u.role === 'asha' &&
      u.village?.trim() &&
      !['all', 'local ward', 'unspecified ward'].includes(u.village.trim().toLowerCase()),
  )
  const villages = [...new Set(workers.map((u) => u.village.trim()))].sort()
  const assigned = workers.filter(
    (u) => u.village.trim().toLowerCase() === target.trim().toLowerCase(),
  ).length
  async function submit(e) {
    e.preventDefault()
    const values = new FormData(e.target)
    const payload = {
      village: target,
      disease: values.get('subject').trim(),
      notes: values.get('notes').trim(),
    }
    if (!payload.disease || !payload.notes || !assigned || busy) return
    setBusy(true)
    try {
      const res = await staffPost('/admin/surveillance/dispatch', payload)
      if (res.status !== 'REQUESTED') throw Error()
      toast.success(l('अनुरोध पोस्ट किया', 'Request posted to the field inbox'))
      toggle(false)
      select('')
      inbox.requests.reload()
    } catch (err) {
      toast.error(message(err, 'Could not confirm request. Check the inbox before retrying.'))
    } finally {
      setBusy(false)
    }
  }
  if (!open)
    return (
      <div className="st-between">
        <h2>{l('फ़ील्ड कार्य', 'Field desk')}</h2>
        <button className="st-btn primary" onClick={() => toggle(true)}>
          <Plus />
          {l('नया अनुरोध', 'New request')}
        </button>
      </div>
    )
  return (
    <Panel title={l('फ़ील्ड अनुरोध भेजें', 'Post a field request')}>
      <p>
        {l(
          'यह गाँव के इनबॉक्स में दिखेगा। इसमें मरीज़ की निजी जानकारी न डालें।',
          'Visible to workers assigned to this village. Leave out patient details. This is not an emergency dispatch.',
        )}
      </p>
      <FeedState feed={users} />
      <form className="st-grid" onSubmit={submit}>
        <label>
          {l('गाँव', 'Village')}
          <select required value={target} onChange={(e) => select(e.target.value)}>
            <option value="">{l('चुनें', 'Choose a village')}</option>
            {target && !villages.includes(target) && <option>{target}</option>}
            {villages.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          <small>
            {assigned} {l('आशा कार्यकर्ता', 'assigned workers')}
          </small>
        </label>
        <label>
          {l('विषय', 'Subject')}
          <input name="subject" required maxLength={100} />
        </label>
        <label className="st-full">
          {l('निर्देश', 'Instructions')}
          <textarea required name="notes" maxLength={1200} />
        </label>
        <div className="st-line">
          <button className="st-btn primary" disabled={busy || !assigned}>
            {l('भेजें', 'Post request')}
          </button>
          <button type="button" className="st-btn" disabled={busy} onClick={() => toggle(false)}>
            {l('रद्द करें', 'Cancel')}
          </button>
        </div>
      </form>
    </Panel>
  )
}

function Audit() {
  const { l } = useLanguage()
  const [filters, set] = useState({ search: '', role: '', action: '' })
  const [offset, page] = useState(0)
  const change = (key, value) => {
    page(0)
    set({ ...filters, [key]: value })
  }
  const limit = 25
  const audit = useFeed('/activity/admin', { ...filters, offset, limit }, 0, 250)
  const rows = audit.data?.activities || []
  const total = audit.data?.total || 0
  return (
    <Panel
      title={l('गतिविधि', 'Activity log')}
      icon={ClipboardList}
      aside={
        <button className="st-btn" disabled={audit.busy} onClick={audit.reload}>
          <RefreshCw />
          {l('ताज़ा करें', 'Refresh')}
        </button>
      }
    >
      <div className="st-filters">
        <SearchBox
          label={l('नाम या विवरण', 'Name or description')}
          value={filters.search}
          set={(v) => change('search', v)}
        />
        <select aria-label="Role" value={filters.role} onChange={(e) => change('role', e.target.value)}>
          <option value="">All roles</option>
          {['admin', 'asha', 'patient'].map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
        <input
          aria-label="Action"
          placeholder="Action, e.g. ASHA_SYNC"
          value={filters.action}
          onChange={(e) => change('action', e.target.value.toUpperCase())}
        />
      </div>
      <FeedState feed={audit} empty={!rows.length}>
        {l('कोई गतिविधि नहीं।', 'No matching activity.')}
      </FeedState>
      <div className="st-between">
        <small>
          {total} {l('परिणाम', 'results')} · {audit.data?.metrics?.active_users_24h ?? '—'}{' '}
          {l('सक्रिय खाते', 'active users in 24h')}
        </small>
        <button
          className="st-btn"
          disabled={!rows.length}
          onClick={() =>
            csv('activity', [
              ['Date', 'Account', 'Role', 'Action', 'Description'],
              ...rows.map((r) => [r.created_at, r.user_name, r.user_role, r.action, r.description]),
            ])
          }
        >
          <Download />
          Export page
        </button>
      </div>
      {rows.map((r) => (
        <div className="st-item" key={r.id}>
          <div className="st-between">
            <strong>
              {r.user_name || 'System'} · {r.user_role}
            </strong>
            <span className="st-tag">{r.action}</span>
          </div>
          <p>{r.description}</p>
          <small>
            {when(r.created_at)} · {r.village} {r.ip_address}
          </small>
        </div>
      ))}
      <div className="st-between">
        <button className="st-btn" disabled={!offset} onClick={() => page(offset - limit)}>
          Previous
        </button>
        {total > 0 && (
          <small>
            {offset + 1}–{offset + rows.length} / {total}
          </small>
        )}
        <button className="st-btn" disabled={offset + limit >= total} onClick={() => page(offset + limit)}>
          Next
        </button>
      </div>
    </Panel>
  )
}

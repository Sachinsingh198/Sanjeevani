import { Link } from 'react-router-dom'
import { useLanguage } from '../context/LanguageContext'
import { useAuth } from '../context/AuthContext'
import {
  ArrowUpRight,
  CircleCheck,
  RefreshCw,
  CloudOff,
  Bell,
  ClipboardList,
  Phone,
  MapPin,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { list, when } from './useStaff'
import './workspace.css'

export function Workspace({ heading, subheading, admin = false, tabs, active, select, children, action }) {
  const { l } = useLanguage()
  const { user } = useAuth()
  const [online, connect] = useState(navigator.onLine)
  useEffect(() => {
    const check = () => connect(navigator.onLine)
    window.addEventListener('online', check)
    window.addEventListener('offline', check)
    return () => {
      window.removeEventListener('online', check)
      window.removeEventListener('offline', check)
    }
  }, [])
  return (
    <div className={'staff ' + (admin ? 'district' : 'field')}>
      <div className="st-title">
        <div>
          <span className="st-overline">
            {subheading || (admin ? l('जिला प्रशासन', 'District administration') : l('आशा कार्यकर्ता', 'ASHA field worker'))}
          </span>
          <h1>{heading || (admin ? l('जिला डैशबोर्ड', 'District dashboard') : l('फ़ील्ड डायरी', 'Field diary'))}</h1>
        </div>
        <div className="st-line">
          {!online && (
            <span className="st-tag amber">
              <CloudOff />
              Offline
            </span>
          )}
          {action}
        </div>
      </div>
      <div className="st-layout">
        <aside className="st-side">
          <nav aria-label={heading || (admin ? 'Admin' : 'ASHA')}>
            {tabs.map(([key, title, Icon, count]) => (
              <button
                type="button"
                key={key}
                aria-current={active === key ? 'page' : undefined}
                onClick={() => select(key)}
              >
                <Icon />
                <span>{title}</span>
                {count > 0 && <b>{count}</b>}
              </button>
            ))}
          </nav>
          <Link className="st-user" to="/profile">
            <strong>{user?.name}</strong>
            <small>
              {user?.village || user?.district || l('प्रोफ़ाइल', 'Profile')} <ArrowUpRight />
            </small>
          </Link>
        </aside>
        <section className="st-body" key={active}>
          {children}
        </section>
      </div>
    </div>
  )
}

export function Hero({ label, title, children, action }) {
  return (
    <div className="st-hero">
      <svg aria-hidden="true" viewBox="0 0 380 205" preserveAspectRatio="xMaxYMax meet">
        <circle cx="266" cy="85" r="74" fill="#ffd992" opacity=".12" />
        <circle cx="266" cy="85" r="48" fill="#ffe1a2" />
        <path fill="#7eacb0" d="M0 200L108 97L134 112L190 44L250 109L293 75L380 125V205H0" />
        <path fill="#ecf6ef" d="M150 93L190 44L228 86L202 74L191 87L180 68L171 84Z" />
        <path fill="#457e83" d="M24 205L121 120L178 142L244 89L282 132L380 79V205" />
        <path fill="#205d62" d="M34 206Q175 169 245 156T380 101V206" />
        <path fill="#113c48" d="M0 205Q145 115 253 172L380 194V205" />
        {[105, 134, 304, 326, 357].map((x, i) => (
          <path
            key={x}
            fill="#103d43"
            transform={'translate(' + x + ' ' + (i < 2 ? 142 : 143 - i * 6) + ')'}
            d="M0 -28L-9 -8H-5L-14 10H-3V23H3V10H14L5 -8H9Z"
          />
        ))}
        <path fill="#fff5d8" d="M207 143V119L232 103L256 119V154H207Z" />
        <path fill="#df8b5d" d="M197 123L232 99L265 123H253L232 110L211 123Z" />
        <path fill="#216761" d="M222 154V136H240V154M229 118H235V123H240V129H235V134H229V129H224V123H229Z" />
        <path fill="#9ec9a3" d="M127 205Q180 157 300 142L380 144V205" />
        <path fill="#31766c" d="M180 205Q276 143 380 160V205" />
        <path fill="#f5da99" d="M235 155Q300 162 243 179T271 205H229Q187 191 231 178T230 155Z" />
      </svg>
      <div>
        <span className="st-overline">{label}</span>
        <h2>{title}</h2>
        {children}
        {action}
      </div>
    </div>
  )
}

export function Metric({ icon: Icon, label, value, onClick, tone = '' }) {
  return (
    <button type="button" className={'st-card st-metric ' + tone} onClick={onClick}>
      <span className="st-symbol">
        <Icon />
      </span>
      <span>
        <strong>{value ?? '—'}</strong>
        <small>{label}</small>
      </span>
      <ArrowUpRight />
    </button>
  )
}

export function FeedState({ feed, empty = false, children }) {
  const { l } = useLanguage()
  if (feed.error)
    return (
      <div role="alert" className="st-note amber">
        {feed.at
          ? l('पुरानी जानकारी दिखाई गई है।', 'Showing the last successful update.')
          : l('डेटा नहीं मिला।', 'Could not load this list.')}
        <button className="st-btn" onClick={feed.reload} disabled={feed.busy}>
          <RefreshCw />
          {l('दोबारा', 'Retry')}
        </button>
      </div>
    )
  if (feed.busy && feed.data == null)
    return (
      <div role="status" className="st-empty">
        {l('लोड हो रहा है…', 'Loading…')}
      </div>
    )
  return empty ? <div className="st-empty">{children}</div> : null
}

export function Panel({ title, aside, children, icon: Icon }) {
  return (
    <section className="st-card st-panel">
      <div className="st-between">
        <h2>
          {Icon && <Icon />}
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

export function Inbox({ inbox, compact = false, open }) {
  const { l } = useLanguage()
  const { user } = useAuth()
  const { alerts, requests, role, busy, act } = inbox
  const [done, showDone] = useState(false)
  const urgent = list(alerts).filter(a => a.status !== 'closed')
  const outcomes = {
    contacted: l('संपर्क हुआ', 'Contacted'),
    unreachable: l('संपर्क नहीं हुआ', 'Unreachable'),
    referred: l('रेफर किया', 'Referred'),
    closed: l('फ़ॉलोअप पूरा', 'Close follow-up'),
  }
  const actions = { acknowledged: ['contacted','unreachable'], unreachable: ['contacted','unreachable'],
    contacted: ['referred','closed'], referred: ['closed'] }
  const {summary} = alerts
  const pending = summary?.unseen ?? urgent.filter(a => !a.acknowledged).length
  const total = summary?.total ?? urgent.length
  const tasks = list(requests).filter((t) => Boolean(t.completed_at) === done)
  return (
    <>
      <Panel
        title={l('खुले अलर्ट', 'Open alerts')}
        icon={Bell}
        aside={
          <button type="button" className="st-btn" onClick={alerts.reload} disabled={alerts.busy}>
            <RefreshCw />
            {l('ताज़ा करें', 'Refresh')}
          </button>
        }
      >
        {!!urgent.length && <small>{l('नए','Unseen')} · {pending} / {l('फ़ॉलोअप','Follow-up')} · {total - pending}</small>}
        <FeedState feed={alerts} empty={!urgent.length}>
          {l('फ़िलहाल कोई नया अलर्ट नहीं।', 'No open alerts.')}
        </FeedState>
        {urgent.slice(0, compact ? 2 : undefined).map((a) => (
          <article className="st-item" key={a.id}>
            <div className="st-between">
              <strong>{a.patient_name}</strong>
              <span className="st-tag red">{a.tier || 'Red'}</span>
            </div>
            <small>
              {a.village} · {when(a.created_at)}
            </small>
            {a.clinical_flags?.[0]?.startsWith?.('offline_report:') && <p>
              {l('देर से मिली ऑफ़लाइन रिपोर्ट','Delayed offline report')} · {when(a.clinical_flags[0].slice(15))}
            </p>}
            {a.demo && <b>{l('डेमो अलर्ट','Demo alert')}</b>}
            {a.escalated && <p className="st-note amber">{l('देखने में देरी · पर्यवेक्षक की सूची में','Overdue · flagged for supervisor review')}</p>}
            <p>{a.symptoms}</p>
            {a.acknowledged && <small>{a.acknowledged_by} · {l('देख लिया','Acknowledged')}
              {a.events?.map(e => <span key={e.step}> · {outcomes[e.status]} {when(e.created_at)}</span>)}
            </small>}
            <div className="st-line">
              {/^\+?[\d -]{7,18}$/.test(a.phone) && (
                <a className="st-btn" href={'tel:' + a.phone}>
                  <Phone />
                  {a.phone}
                </a>
              )}
              {a.acknowledged ? (actions[a.status || 'acknowledged'] || []).map(status =>
                <button type="button" key={status} className="st-btn" disabled={busy} onClick={() => {
                  if (status === 'closed' && !confirm(l('फ़ॉलोअप पूरा हो गया?', 'Close this follow-up?'))) return
                  act('/asha/alerts/' + a.id + '/outcome', alerts, {status, expected_step: a.events?.at(-1)?.step || 0})
                }}>{outcomes[status]}</button>
              ) : <button
                className="st-btn"
                disabled={busy}
                onClick={() => act('/' + role + '/alerts/' + a.id + '/acknowledge', alerts)}
              >
                <CircleCheck />
                {l('देख लिया', 'Acknowledge')}
              </button>}
            </div>
          </article>
        ))}
        {!!urgent.length && (
          <small>
            {l(
              'देखने की पुष्टि से एम्बुलेंस नहीं बुलती।',
              'Acknowledging marks an alert as seen. It does not dispatch help.',
            )}
          </small>
        )}
        {!compact && summary?.pages > 1 && <div className="st-line">
          <button className="st-btn" disabled={alerts.busy || summary.page === 1}
            onClick={() => alerts.setPage(summary.page-1)}>{l('पिछले अलर्ट','Previous alerts')}</button>
          <span>{summary.page} / {summary.pages}</span>
          <button className="st-btn" disabled={alerts.busy || summary.page === summary.pages}
            onClick={() => alerts.setPage(summary.page+1)}>{l('अगले अलर्ट','Next alerts')}</button>
        </div>}
        {compact && total > 2 && (
          <button className="st-btn" onClick={open}>
            {l('सभी देखें', 'View all alerts')}
          </button>
        )}
      </Panel>
      {!compact && (
        <Panel
          icon={ClipboardList}
          title={l('फ़ील्ड अनुरोध', 'Field requests')}
          aside={
            <div className="st-line">
              <button className="st-btn" onClick={() => showDone(!done)}>
                {done ? l('खुले', 'Open') : l('पूरे हुए', 'Completed')}
              </button>
              <button className="st-btn" aria-label="Refresh requests" onClick={requests.reload}>
                <RefreshCw />
              </button>
            </div>
          }
        >
          <FeedState feed={requests} empty={!tasks.length}>
            {l('कोई अनुरोध नहीं।', 'No requests in this view.')}
          </FeedState>
          {tasks.map((t) => (
            <article key={t.id} className="st-item">
              <div className="st-between">
                <strong>
                  <MapPin /> {t.village} · {t.disease}
                </strong>
                <span className="st-tag">
                  {done
                    ? l('पूरा हुआ', 'Completed')
                    : t.worker_id
                      ? l('स्वीकार किया', 'Accepted')
                      : l('प्रतीक्षा में', 'Awaiting acceptance')}
                </span>
              </div>
              <p>{t.notes}</p>
              <small>
                #{t.id} · {t.initiated_by} · {when(t.created_at)}
              </small>
              {t.worker_name && (
                <small>
                  {t.worker_name} · {when(t.completed_at || t.claimed_at)}
                </small>
              )}
              {role === 'asha' && !done && (!t.worker_id || t.worker_id === user.id) && (
                <button
                  className="st-btn primary"
                  disabled={busy}
                  onClick={() =>
                    act('/asha/requests/' + t.id + (t.worker_id ? '/complete' : '/accept'), requests)
                  }
                >
                  {t.worker_id ? l('पूरा करें', 'Mark complete') : l('स्वीकार करें', 'Accept request')}
                </button>
              )}
            </article>
          ))}
        </Panel>
      )}
    </>
  )
}

export function SearchBox({ value, set, label }) {
  return (
    <div className="st-search">
      <input
        type="search"
        placeholder={label}
        aria-label={label}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
      {value && (
        <button type="button" aria-label="Clear search" onClick={() => set('')}>
          <X />
        </button>
      )}
    </div>
  )
}

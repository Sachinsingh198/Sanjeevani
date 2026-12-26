import { useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Link, useLocation } from 'react-router-dom'
import { CalendarDays, Mic, Printer, Clock, UserCheck } from 'lucide-react'
import toast from 'react-hot-toast'
import { useNotifications } from '../context/NotificationContext'
import { list, useFeed, when } from '../staff/useStaff'
import { useJournal } from '../journey/JournalProvider'
import { useLanguage } from '../context/LanguageContext'
import { staffPost } from '../api/authClient'
import { useAction } from './Sharing'
import './desk.css'

export function Dictate({ onText }) {
  const { lang, l } = useLanguage()
  const [listening, set] = useState(false)
  const [engine, hold] = useState(null)
  useEffect(
    () => () => {
      engine?.abort()
    },
    [engine],
  )
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
  if (!Recognition && !window.Capacitor?.Plugins?.OfflineVoice) return null
  async function listen() {
    if (listening) {
      engine?.stop()
      return
    }
    const language = lang === 'en' ? 'en-IN' : 'hi-IN'
    set(true)
    try {
      if (window.Capacitor?.Plugins?.OfflineVoice) {
        const { text } = await window.Capacitor.Plugins.OfflineVoice.listen({ language })
        onText(text)
        set(false)
        return
      }
      const rec = new Recognition()
      hold(rec)
      rec.lang = language
      rec.onresult = (e) => onText(e.results[0][0].transcript)
      rec.onerror = () => toast.error('Speech unavailable. Type instead.')
      rec.onend = () => set(false)
      rec.start()
    } catch {
      set(false)
      toast.error('Check microphone and language support')
    }
  }
  return (
    <div className="sd-dictate">
      <button type="button" className="st-btn" onClick={listen}>
        <Mic />
        {listening ? l('रोकें', 'Stop listening') : l('बोलकर लिखें', 'Dictate')}
      </button>
      <small>
        {l(
          'ब्राउज़र ऑडियो को ऑनलाइन भेज सकता है। पहले पाठ जाँचें।',
          'Browser speech may send audio online. Review text before saving.',
        )}
      </small>
    </div>
  )
}

export function BookingSummary({ initial }) {
  const { data } = useJournal()
  const [summary, edit] = useState(initial || '')
  const history = data.events
    .filter((e) => ['report', 'visit-note', 'consult', 'followup'].includes(e.kind))
    .slice(0, 8)
  return (
    <div className="sd-stack">
      <textarea
        name="detail"
        aria-label="Visit summary"
        required
        maxLength={1200}
        value={summary}
        onChange={(e) => edit(e.target.value)}
      />
      <Dictate onText={(s) => edit((summary + ' ' + s).trim().slice(0, 1200))} />
      {!!history.length && (
        <details>
          <summary>Share selected history · optional</summary>
          {history.map((e) => {
            const line = [
              when(e.at),
              e.title,
              e.detail,
              e.reading && [e.reading.label, e.reading.value, e.reading.unit].join(' '),
            ]
              .filter(Boolean)
              .join(' · ')
              .slice(0, 700)
            return (
              <label key={e.id || e.at} className="st-check">
                <input type="checkbox" name="history" value={line} />
                {line}
              </label>
            )
          })}
        </details>
      )}
    </div>
  )
}

export function ScheduleTools({ slots, select, day }) {
  const leave = useFeed('/clinic/leave'),
    profile = useFeed('/clinic/profile')
  const { busy, send } = useAction()
  const [month, setMonth] = useState(() => dateKey(new Date()).slice(0, 7))
  const [y, m] = month.split('-').map(Number)
  const days = new Date(y, m, 0).getDate()
  const due = profile.data?.renewal
  const daysOff = list(leave)
  return (
    <>
      <div className="sd-calendar">
        <div className="st-between">
          <strong>
            <CalendarDays size={18} /> Availability
          </strong>
          <input
            aria-label="Calendar month"
            type="month"
            value={month}
            onChange={(e) => {
              if (e.target.value) {
                setMonth(e.target.value)
                select('')
              }
            }}
          />
        </div>
        <div className="sd-days">
          {'SMTWTFS'.split('').map((v, i) => (
            <small key={i}>{v}</small>
          ))}
          {Array.from({ length: days }, (_, i) => {
            const date = new Date(y, m - 1, i + 1),
              id = dateKey(date)
            const count = slots.filter((s) => dateKey(new Date(s.when)) === id).length
            const off = daysOff.some(
              (s) => new Date(s.starts) < new Date(y, m - 1, i + 2) && new Date(s.ends) > date,
            )
            return (
              <button
                key={id}
                style={i ? {} : { gridColumnStart: date.getDay() + 1 }}
                type="button"
                aria-label={id + ' · ' + count + ' openings' + (off ? ' · leave' : '')}
                aria-pressed={day === id}
                className={count ? 'has-slots' : ''}
                onClick={() => select(day === id ? '' : id)}
              >
                {i + 1}
                <small>{off ? 'Leave' : count || ''}</small>
              </button>
            )
          })}
        </div>
        {day && (
          <button className="st-btn" onClick={() => select('')}>
            Show all openings
          </button>
        )}
      </div>
      {(!due || Date.parse(due) - profile.at < 30 * 864e5) && (
        <p className="st-note amber">
          {due
            ? 'Credential review due ' + when(due)
            : 'Ask your administrator to schedule your next credential review.'}
        </p>
      )}
      <details>
        <summary>Profile & leave</summary>
        <form
          className="sd-stack"
          key={profile.at}
          onSubmit={(e) => {
            e.preventDefault()
            send('/clinic/languages', { languages: e.currentTarget.elements.languages.value }, () => {
              profile.reload()
              toast.success('Languages updated')
            })
          }}
        >
          <p>
            {profile.data?.specialty || 'Specialty pending administrator verification'} ·{' '}
            {due ? 'Next review ' + when(due) : 'Review date pending'}
          </p>
          <label>
            Languages you speak
            <input name="languages" maxLength={120} defaultValue={profile.data?.languages || ''} />
          </label>
          <button className="st-btn" disabled={busy}>
            Update languages
          </button>
        </form>
        <form
          className="sd-stack"
          onSubmit={(e) => {
            e.preventDefault()
            const f = e.currentTarget
            send(
              '/clinic/leave',
              {
                starts: new Date(f.elements.starts.value).toISOString(),
                ends: new Date(f.elements.ends.value).toISOString(),
              },
              () => {
                f.reset()
                leave.reload()
              },
            )
          }}
        >
          <label>
            Leave begins
            <input type="datetime-local" name="starts" required />
          </label>
          <label>
            Leave ends
            <input type="datetime-local" name="ends" required />
          </label>
          <button className="st-btn" disabled={busy}>
            Block leave
          </button>
        </form>
        {daysOff.map((r) => (
          <button
            key={r.id}
            className="st-btn"
            disabled={busy}
            onClick={() => send('/clinic/leave/' + r.id + '/remove', {}, leave.reload)}
          >
            Remove leave · {when(r.starts)} – {when(r.ends)}
          </button>
        ))}
      </details>
    </>
  )
}

function dateKey(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}

export function Waiting({ row, host, reload, clock }) {
  const { removeReminder } = useNotifications()
  const path = '/clinic/visits/' + row.id
  const delta = Date.parse(row.when) - clock
  const windowOpen = delta <= 1800000 && delta >= -7200000
  const [action, ask] = useState('')
  const { busy, send } = useAction()
  const q = useFeed(windowOpen && row.arrived ? path + '/queue' : null, {}, 15000)
  const feed = useFeed(action === 'move' ? '/clinic/slots' : null)
  const choices = list(feed).filter((r) => r.doctor === Number(row.doctor || row.slot?.split('-')[1]))
  const refresh = async (operation) => {
    if (!host && (operation === 'move' || operation === 'cancel')) {
      const suffix = row.member && row.member!=='self' ? '-'+row.member : ''
      const cleared=await removeReminder('clinic-'+row.id+suffix)
      if(cleared===false) toast.error('Visit updated. The old reminder could not be cleared. Check your reminders.')
      else if(operation==='move') toast.success('Time changed. Set a new reminder for this visit.')
    }
    ask('')
    reload()
    q.reload()
  }
  return (
    <div className="sd-stack">
      {row.previous && <small>Moved from {when(row.previous)}</small>}
      {windowOpen ? (
        <div className="sd-wait" role="status">
          <Clock size={18} />
          {row.called
            ? 'Ready for video · join below'
            : row.arrived
              ? q.data?.position
                ? 'Queue #' +
                  q.data.position +
                  ' · ' +
                  (q.data.estimate_minutes ? 'about ' + q.data.estimate_minutes + ' min' : 'next in line')
                : 'Checking queue…'
              : 'Check-in open'}
          {((!host && !row.arrived) || (host && row.arrived && !row.called)) && (
            <button
              className="st-btn primary"
              disabled={busy}
              onClick={() => send(path + '/arrive', {}, () => refresh('arrive'))}
            >
              {host ? 'Call next patient' : 'Check in'}
            </button>
          )}
        </div>
      ) : (
        delta > 0 && <small>Check-in opens 30 minutes before the visit.</small>
      )}
      {delta > 0 && (
        <div className="st-line">
          {!host && (
            <button className="st-btn" onClick={() => ask('move')}>
              Reschedule
            </button>
          )}
          <button className="st-btn danger" onClick={() => ask('cancel')}>
            Cancel visit
          </button>
        </div>
      )}
      {action && (
        <div className="sd-stack">
          {action === 'move' ? (
            <>
              <strong>Choose a replacement time with the same doctor</strong>
              {!feed.busy && !choices.length && (
                <p>
                  {feed.error
                    ? 'Openings unavailable. Please retry.'
                    : 'No replacement openings. Your time is unchanged.'}
                </p>
              )}
              {choices.map((r) => (
                <button
                  key={r.id}
                  className="st-btn"
                  disabled={busy}
                  onClick={() => send(path + '/move', { slot: r.id }, () => refresh('move'))}
                >
                  Confirm · {when(r.when)}
                </button>
              ))}
            </>
          ) : (
            <button
              className="st-btn danger"
              disabled={busy}
              onClick={() => send(path + '/cancel', {}, () => refresh('cancel'))}
            >
              Confirm cancellation
            </button>
          )}
          <button className="st-btn" disabled={busy} onClick={() => ask('')}>
            Keep current time
          </button>
        </div>
      )}
    </div>
  )
}

export function VisitDocument({ row }) {
  const [url, set] = useState('')
  const [code, show] = useState('')
  const { author, response, prescription, followup, reviewed, id } = row
  useEffect(() => {
    let live = true
    if (!crypto.subtle) return
    const data = JSON.stringify([id, reviewed, author || '', response, prescription || '', followup || ''])
    crypto.subtle.digest('SHA-256', new TextEncoder().encode(data)).then((d) => {
      if (!live) return
      const hex = Array.from(new Uint8Array(d), (v) => v.toString(16).padStart(2, '0')).join('')
      const origin = window.Capacitor?.isNativePlatform?.()
        ? import.meta.env.VITE_SHARE_ORIGIN || 'https://sanjeevani-weld.vercel.app'
        : location.origin
      set(origin + '/verify-note#' + id + '.' + hex)
      show(hex.slice(0, 12))
    })
    return () => {
      live = false
    }
  }, [id, reviewed, author, response, prescription, followup])
  return (
    <details>
      <summary>Consultation document</summary>
      <div className="sd-print">
        <h2>Sanjeevani · Consultation note</h2>
        <strong>{author}</strong>
        <p>{when(reviewed)}</p>
        <p>{response}</p>
        {prescription && <p>Medication instructions · {prescription}</p>}
        {followup && <p>Follow-up · {when(followup)}</p>}
        {url && <QRCodeSVG value={url} size={138} marginSize={4} />}
        {url ? <p>
          Record reference · {code}. Check before {when(row.expires)}. This QR identifies the original record.
          It cannot authenticate edits to a printed copy. Unsigned note.
        </p> : <p>Printing requires a record reference. Use a secure connection.</p>}
      </div>
      <button
        className="st-btn"
        disabled={!url}
        onClick={(e) => {
          const sheet = e.currentTarget.previousElementSibling.cloneNode(true)
          sheet.id = 'sj-print'
          document.body.append(sheet)
          try {
            window.print()
          } finally {
            sheet.remove()
          }
        }}
      >
        <Printer /> Print / Save PDF
      </button>
    </details>
  )
}

export function VerifyNote() {
  const { hash } = useLocation()
  const [result, set] = useState(null)
  const [key, digest] = hash.slice(1).split('.')
  const valid = /^[a-f0-9-]{36}$/.test(key) && /^[a-f0-9]{64}$/.test(digest)
  useEffect(() => {
    let active = true
    if (!valid) return
    staffPost('/clinic/verify', { key, digest })
      .then((r) => {
        if (active) set(r)
      })
      .catch(() => {
        if (active) set({ error: true })
      })
    return () => {
      active = false
    }
  }, [key, digest, valid])
  return (
    <div className="journey jr-narrow">
      <section className="jr-card">
        <h1>Consultation record</h1>
        {result?.valid ? (
          <>
            <UserCheck />
            <h2>Record found · {result.author}</h2>
            <p>
              {when(result.issued)} · {digest.slice(0, 12)}
            </p>
            <p>
              This confirms the record reference only. Compare the text with the patient’s original before
              relying on a printed copy.
            </p>
          </>
        ) : (
          <p>
            {result?.error
              ? 'Could not check. Retry when online.'
              : result || !valid
                ? 'No current match. This reference may have expired.'
                : 'Checking record…'}
          </p>
        )}
        <Link to="/">Return home</Link>
      </section>
    </div>
  )
}

export function CredentialCheck({ row, reload }) {
  const { busy, send } = useAction()
  return (
    <details>
      <summary>Specialty & credential renewal</summary>
      <form
        className="sd-stack"
        onSubmit={(e) => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          send(
            '/clinic/applications/' + row.uid + '/renew',
            {
              specialty: data.get('specialty'),
              date: new Date(data.get('date') + 'T12:00:00').toISOString(),
              reference: data.get('reference'),
              checked: true,
            },
            reload,
          )
        }}
      >
        <label>
          Verified specialty
          <input required maxLength={100} name="specialty" defaultValue={row.specialty || ''} />
        </label>
        <label>
          Next review date
          <input required type="date" name="date" />
        </label>
        <label>
          Source reference
          <input minLength={4} maxLength={160} required name="reference" />
        </label>
        <label className="st-check">
          <input required type="checkbox" />I verified registration and specialty with the issuing body.
        </label>
        <button className="st-btn" disabled={busy}>
          Record review
        </button>
      </form>
    </details>
  )
}

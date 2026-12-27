import { useState, useEffect } from 'react'
import { CalendarCheck, Paperclip } from 'lucide-react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { useJournal } from '../journey/JournalProvider'
import { useLanguage } from '../context/LanguageContext'
import { useAction } from './Sharing'
import { staffPost } from '../api/authClient'
import { useFeed, list, when } from '../staff/useStaff'
import { FeedState, Panel } from '../staff/Workspace'

const path = (id) => '/clinic/visits/' + id + '/'
const types = ['image/png', 'image/jpeg', 'application/pdf']
function base64(bytes) {
  let str = ''
  for (let i = 0; i < bytes.length; i += 16384) str += String.fromCharCode(...bytes.subarray(i, i + 16384))
  return btoa(str)
}
const decode = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))
const aad = (id) => new TextEncoder().encode('visit-document/' + id)
const options = (iv, id) => ({ name: 'AES-GCM', iv, additionalData: aad(id) })

export function VisitFile({ row }) {
  const { data, protected: secured } = useJournal()
  const [file, pick] = useState('')
  const [share, set] = useState(null)
  const [busy, wait] = useState(false)
  const files = data.documents || []
  const selected = files.find((f) => f.id === file)
  const { l } = useLanguage()
  useEffect(() => {
    if (!share) return
    const timer = setTimeout(() => set(null), Math.max(0, Date.parse(share.expires) - Date.now()))
    return () => clearTimeout(timer)
  }, [share])
  async function create(e) {
    e.preventDefault()
    if (!selected || busy) return
    wait(true)
    try {
      const [prefix, body] = selected.content.split(',')
      const type = types.indexOf(prefix.slice(5, -7))
      if (type === -1) throw Error()
      const bytes = decode(body)
      const secret = crypto.getRandomValues(new Uint8Array(32))
      const key = await crypto.subtle.importKey('raw', secret, 'AES-GCM', false, ['encrypt'])
      const iv = crypto.getRandomValues(new Uint8Array(12))
      const plain = new Uint8Array(bytes.length + 1)
      plain[0] = type
      plain.set(bytes, 1)
      const encrypted = await crypto.subtle.encrypt(options(iv, row.id), key, plain)
      const payload = new Uint8Array(12 + encrypted.byteLength)
      payload.set(iv)
      payload.set(new Uint8Array(encrypted), 12)
      const result = await staffPost(path(row.id) + 'file', { ciphertext: base64(payload), consent: true })
      const origin = window.Capacitor?.isNativePlatform?.()
        ? import.meta.env.VITE_SHARE_ORIGIN || 'https://sanjeevani-weld.vercel.app'
        : location.origin
      set({
        expires: result.expires,
        url:
          origin +
          '/doctor#document=' +
          row.id +
          '.' +
          base64(secret).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, ''),
      })
    } catch {
      toast.error('Could not create a file link. Check connection and file format.')
    } finally {
      wait(false)
    }
  }
  async function revoke() {
    wait(true)
    try {
      await staffPost(path(row.id) + 'revoke/file')
      set(null)
      toast.success('File link revoked')
    } catch (e) {
      if (e.response?.status === 404) {
        set(null)
        toast('No active file')
      } else toast.error('Could not confirm revocation')
    } finally {
      wait(false)
    }
  }
  return (
    <details className="care-inset">
      <summary>
        <Paperclip size={16} /> {l('दस्तावेज़ साझा करें', 'Share a vault file')}
      </summary>
      <p>
        Only {row.clinician_name} can open a link during this accepted visit. It expires after ten minutes. A
        new link replaces the current one. Saved copies cannot be recalled.
      </p>
      {!share &&
        (secured && files.length ? (
          <form className="st-grid" onSubmit={create}>
            <label>
              Vault file
              <select value={file} required onChange={(e) => pick(e.target.value)}>
                <option value="">Select one file</option>
                {files.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="st-check">
              <input type="checkbox" key={file} required />I checked this file and approve the encrypted
              upload for this doctor.
            </label>
            <button className="st-btn" disabled={busy || !selected}>
              Create private link
            </button>
          </form>
        ) : (
          <Link to="/mitra">Add a file in your protected document vault</Link>
        ))}
      {share && (
        <>
          <p>Send privately to your doctor after sign-in. Valid until {when(share.expires)}.</p>
          <input
            readOnly
            aria-label="Private document link"
            value={share.url}
            onFocus={(e) => e.target.select()}
          />
          <button
            className="st-btn"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(share.url)
                toast.success('Link copied')
              } catch {
                toast.error('Select and copy the link above')
              }
            }}
          >
            Copy link
          </button>
        </>
      )}
      <button className="st-btn" disabled={busy} onClick={revoke}>
        Revoke current file
      </button>
    </details>
  )
}

export function DocumentReader({ hash }) {
  const [token, edit] = useState(hash.startsWith('#document=') ? hash : '')
  const [busy, wait] = useState(false)
  useEffect(() => {
    if (hash.startsWith('#document=')) history.replaceState(history.state, '', '/doctor?tab=pass')
    const clear = () => {
      if (document.hidden) edit('')
    }
    document.addEventListener('visibilitychange', clear)
    return () => document.removeEventListener('visibilitychange', clear)
  }, [hash])
  async function read(e) {
    e.preventDefault()
    const match = token.trim().match(/#document=([a-f0-9-]{36})\.([\w-]{43})$/)
    if (!match) return toast.error('Check the document link')
    wait(true)
    try {
      const [, id, secret] = match
      const payload = await staffPost(path(id) + 'open-file')
      const file = decode(payload.ciphertext)
      const key = await crypto.subtle.importKey(
        'raw',
        decode(secret.replaceAll('-', '+').replaceAll('_', '/')),
        'AES-GCM',
        false,
        ['decrypt'],
      )
      const raw = new Uint8Array(
        await crypto.subtle.decrypt(options(file.slice(0, 12), id), key, file.slice(12)),
      )
      if (!types[raw[0]]) throw Error()
      const url = URL.createObjectURL(new Blob([raw.subarray(1)], { type: types[raw[0]] }))
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = 'visit-document.' + ['png', 'jpg', 'pdf'][raw[0]]
      anchor.click()
      setTimeout(() => URL.revokeObjectURL(url), 30000)
      edit('')
    } catch {
      toast.error('Check the link, assigned account and expiry.')
    } finally {
      wait(false)
    }
  }
  return (
    <Panel title="Visit document" icon={Paperclip}>
      <form onSubmit={read} className="st-grid">
        <label>
          Private link from patient
          <input
            type="password"
            autoComplete="off"
            value={token}
            required
            onChange={(e) => edit(e.target.value)}
          />
        </label>
        <small>Only download expected attachments on a trusted device. Access is logged.</small>
        <button className="st-btn" disabled={busy}>
          Download document
        </button>
      </form>
    </Panel>
  )
}

export function AfterVisit({ row, reload }) {
  const { busy, send } = useAction()
  const [rated, set] = useState(row.feedback_given)
  const [enabled, show] = useState(row.follow_enabled)
  return (
    <details className="care-inset">
      <summary>Check-in & visit feedback</summary>
      {row.followup && !enabled && (
        <form
          className="st-grid"
          onSubmit={(e) => {
            e.preventDefault()
            send(path(row.id) + 'follow', { consent: true }, () => {
              show(true)
              reload()
            })
          }}
        >
          <label className="st-check">
            <input required type="checkbox" />
            Allow {row.clinician_name} to review one status update for up to 90 days. This permission remains
            separate from the original visit. Revoke it under Check-ins.
          </label>
          <button disabled={busy} className="st-btn">
            Enable check-in
          </button>
        </form>
      )}
      {enabled && <Link to="/journey?tab=checkins">View check-ins</Link>}
      {rated ? (
        <p role="status">Feedback received</p>
      ) : (
        <form
          className="st-grid"
          onSubmit={(e) => {
            e.preventDefault()
            send(path(row.id) + 'feedback', { stars: Number(e.currentTarget.elements.rating.value) }, () => {
              set(true)
              reload()
            })
          }}
        >
          <label>
            Visit experience
            <select required name="rating" defaultValue="">
              <option disabled value="">
                Choose a rating
              </option>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n} / 5
                </option>
              ))}
            </select>
          </label>
          <small>
            One rating per visit, linked to the visit for 90 days. Administrators see district totals.
          </small>
          <button disabled={busy} className="st-btn">
            Submit feedback
          </button>
        </form>
      )}
    </details>
  )
}

export function CheckIns({ host }) {
  const feed = useFeed('/clinic/follow', {}, 30000)
  const { member } = useJournal()
  const { busy, send } = useAction()
  const rows = list(feed).filter((r) => (host ? !r.mine : r.mine && r.member === member.id))
  return (
    <Panel title="Shared check-ins" icon={CalendarCheck}>
      <FeedState feed={feed} />
      <small>
        Reviewed manually by the assigned doctor. For time-sensitive concerns contact your clinic directly.
      </small>
      {!rows.length && !feed.busy && !feed.error && <p>No check-ins shared.</p>}
      {rows.map((r) => (
        <div className="st-item" key={r.visit}>
          <strong>
            {r.clinician} · #{r.visit.slice(0, 6)}
          </strong>
          <p>
            Suggested date · {when(r.due)} · {r.state}
          </p>
          {r.answer && <p>Patient update · {r.answer}</p>}
          {!host && r.state === 'planned' && (
            <>
              <p>How have you been feeling since your visit?</p>
              <div className="st-line">
                {['better', 'same', 'worse'].map((state) => (
                  <button
                    className="st-btn"
                    key={state}
                    disabled={busy}
                    onClick={() => {
                      if (confirm('Send “' + state + '” to ' + r.clinician + '?'))
                        send(path(r.visit) + 'checkin', { state }, feed.reload)
                    }}
                  >
                    {state}
                  </button>
                ))}
              </div>
            </>
          )}
          {host && r.state === 'sent' && (
            <button
              className="st-btn"
              disabled={busy}
              onClick={() => send(path(r.visit) + 'checkin', { state: 'reviewed' }, feed.reload)}
            >
              Acknowledge check-in
            </button>
          )}
          <small>Shared until {when(r.expires)}</small>
          {!host && (
            <button
              className="st-btn"
              disabled={busy}
              onClick={() => send(path(r.visit) + 'revoke/checkin', {}, feed.reload)}
            >
              Revoke check-in
            </button>
          )}
        </div>
      ))}
    </Panel>
  )
}

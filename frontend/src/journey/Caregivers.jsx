import { useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { useJournal } from './JournalProvider'
import { useLanguage } from '../context/LanguageContext'
import { useNotifications } from '../context/NotificationContext'
import { useAuth } from '../context/AuthContext'
import { useFeed, when } from '../staff/useStaff'
import { api } from '../api/client'
import { forMember } from './care'
import { myVisits } from './planning'

export default function Caregivers() {
  const { data, member } = useJournal()
  const { user } = useAuth()
  const { l } = useLanguage()
  const { schedules, nowTick } = useNotifications()
  const feed = useFeed('/community/inbox', {}, 30000)
  const [selected, choose] = useState([])
  const [recipient, address] = useState('')
  const [busy, working] = useState(false)
  const items = feed.error ? [] : (feed.data?.items || []).filter((r) => Date.parse(r.expires) > nowTick)
  const shares = items.filter((r) => r.kind === 'share' && (!r.mine || (r.member || 'self') === member.id))
  const choices = [
    ...forMember(schedules, member.id).map((s) => [
      'r-' + s.client_uid,
      when(s.next_due_at) + ' · ' + s.title,
    ]),
    ...myVisits(items, member.id)
      .filter((v) => v.kind === 'appointment' && v.status === 'accepted' && Date.parse(v.when) > nowTick)
      .map((v) => [
        'v-' + v.id,
        when(v.when) + ' · ' + l('डॉक्टर से भेंट', 'Appointment') + ' · ' + v.clinician_name,
      ]),
    ...data.events
      .filter((e) => ['diary', 'mood', 'followup'].includes(e.kind))
      .slice(0, 10)
      .map((e) => ['e-' + e.id, when(e.at) + ' · ' + [e.title, e.detail].filter(Boolean).join(' · ')]),
  ]
  const detail = choices
    .filter(([key]) => selected.includes(key))
    .map(([, text]) => text)
    .join('\n')
  const title = l('देखभाल अपडेट', 'Care update') + ' · ' + member.name.slice(0, 90)
  async function post(path, body) {
    working(true)
    try {
      const response = await api.post('/community/items' + path, body)
      if (!response.data.status) throw Error()
      if (!path) {
        choose([])
        address('')
      }
      toast.success(l('सहेजा', 'Saved'))
      await feed.reload()
    } catch {
      toast.error(l('खाता और कनेक्शन जाँचें', 'Check recipient and connection'))
    } finally {
      working(false)
    }
  }
  return (
    <>
      <p>
        {l('आपकी खाता आईडी', 'Your account ID')} · {user.id}
      </p>
      {feed.error && <button onClick={feed.reload}>{l('फिर से खोलें', 'Retry inbox')}</button>}
      {['received', 'sent'].map((side) => (
        <section key={side} className="jr-card">
          <h2>
            {side === 'sent'
              ? l('साझा किए अपडेट', 'Shared by you')
              : l('मिले अपडेट', 'Shared with your account')}
          </h2>
          {shares
            .filter((s) => s.mine === (side === 'sent'))
            .map((s) => (
              <div className="jr-card" key={s.id}>
                <strong>{s.title}</strong>
                <p style={{ whiteSpace: 'pre-wrap' }}>{s.detail}</p>
                <small>
                  {when(s.created)} → {when(s.expires)}
                </small>
                <button disabled={busy} onClick={() => post('/' + s.id + '/remove', {})}>
                  {s.mine ? l('अनुमति हटाएँ', 'Revoke access') : l('हटाएँ', 'Remove')}
                </button>
              </div>
            ))}
          {!shares.some((s) => s.mine === (side === 'sent')) && (
            <small>{feed.busy ? '…' : l('कोई अपडेट नहीं', 'No current updates')}</small>
          )}
        </section>
      ))}
      <form
        className="jr-card"
        onSubmit={(e) => {
          e.preventDefault()
          if (detail && detail.length <= 1200)
            post('', {
              kind: 'share',
              recipient: Number(recipient),
              title,
              detail,
              member: member.id,
              consent: true,
            })
        }}
      >
        <h2>{l('चुनकर साझा करें', 'Choose what to share')}</h2>
        <p>
          {l(
            'सिर्फ चुनी जानकारी सात दिनों के लिए। बदलाव अपने आप नहीं भेजे जाएंगे। प्राप्तकर्ता इसकी कॉपी रख सकता है।',
            'Only the preview is shared for seven days. Changes need a new share. The recipient can keep copies.',
          )}
        </p>
        {choices.map(([key, text]) => (
          <label className="jr-check" key={key}>
            <input
              type="checkbox"
              checked={selected.includes(key)}
              onChange={(e) =>
                choose(e.target.checked ? [...selected, key] : selected.filter((k) => k !== key))
              }
            />
            {text}
          </label>
        ))}
        {!choices.length && <Link to="/mitra/saathi">{l('हालचाल लिखें', 'Record a check-in')}</Link>}
        {detail && (
          <>
            <strong>{title}</strong>
            <p style={{ whiteSpace: 'pre-wrap' }}>{detail}</p>
            <small>{detail.length}/1200</small>
            <label>
              {l('देखभालकर्ता खाता आईडी', 'Caregiver account ID')}
              <input
                required
                inputMode="numeric"
                pattern="[1-9][0-9]*"
                value={recipient}
                onChange={(e) => address(e.target.value)}
              />
            </label>
            <label className="jr-check">
              <input key={JSON.stringify([title, detail, recipient])} type="checkbox" required />
              {l(
                'आईडी जाँची और साझा करने की अनुमति है।',
                'I verified the recipient ID and have permission to share the preview.',
              )}
            </label>
            <button
              className="jr-primary"
              disabled={busy || detail.length > 1200 || Number(recipient) === user.id}
            >
              {l('सात दिन साझा करें', 'Share for seven days')}
            </button>
          </>
        )}
      </form>
    </>
  )
}

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useJournal } from './JournalProvider'
import { useLanguage } from '../context/LanguageContext'
import { useAuth } from '../context/AuthContext'
import { list, useFeed, when } from '../staff/useStaff'
import { newOpenings } from './planning'
import { useNotifications } from '../context/NotificationContext'

export default function Waitlist({ doctors, openings }) {
  const { data, save } = useJournal()
  const { user } = useAuth()
  const { l } = useLanguage()
  const { nowTick } = useNotifications()
  const [doctor, pick] = useState('')
  const watch = data.waitlist?.until > nowTick ? data.waitlist : null
  const poll = useFeed(watch && !openings ? '/clinic/slots' : null, {}, 60000)
  const feed = openings || poll
  const available = newOpenings(watch, feed.error ? [] : list(feed), nowTick)
  const next = available[0]
  const alert = l('डॉक्टर का समय उपलब्ध है', 'A doctor’s time has opened up')
  useEffect(() => {
    if (!next || !watch || !watch.notify || window.Notification?.permission !== 'granted') return
    const key = 'sj-opening-' + watch.id
    const seen = next.id + '-' + (next.reviewed || next.created)
    try {
      if (sessionStorage[key] === seen) return
      const notice = new Notification(alert, { tag: key })
      notice.onclick = () => {
        window.focus()
        notice.close()
      }
      sessionStorage[key] = seen
    } catch {
      /* The in-app notice remains visible. */
    }
  }, [next, watch, alert])
  if (!watch && !doctors) return null
  const choices = doctors?.filter((d) => d.id !== user.id) || []
  return (
    <div className="care-inset">
      <strong>{l('प्रतीक्षा सूची', 'Waiting list')}</strong>
      {watch ? (
        <>
          <p>
            {watch.name} · {l('तक', 'until')} {when(watch.until)}
          </p>
          {feed.error && <p>{l('उपलब्ध समय नहीं देख पाए', 'Could not check openings')}</p>}
          {next && (
            <p role="status">
              <Link className="st-btn" to="/journey?tab=book">
                {alert} · {when(next.when)} →
              </Link>
            </p>
          )}
          <button className="st-btn" onClick={() => save((d) => ({ ...d, waitlist: null }))}>
            {l('सूची छोड़ें', 'Leave waiting list')}
          </button>
        </>
      ) : (
        <form
          className="sd-stack"
          onSubmit={async (e) => {
            e.preventDefault()
            const entry = choices.find((d) => d.id === Number(doctor))
            if (!entry) return
            const notify =
              e.currentTarget.elements.notify.checked &&
              (await window.Notification?.requestPermission().catch(() => false)) === 'granted'
            await save((d) => ({
              ...d,
              waitlist: {
                id: crypto.randomUUID(),
                doctor: entry.id,
                name: entry.name,
                since: Date.now(),
                until: Date.now() + 30 * 86400000,
                notify,
              },
            }))
          }}
        >
          <label>
            {l('डॉक्टर चुनें', 'Choose a doctor')}
            <select required value={doctor} onChange={(e) => pick(e.target.value)}>
              <option value="">—</option>
              {choices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
          {doctor && window.Notification && (
            <label>
              <input type="checkbox" name="notify" /> {l('ब्राउज़र सूचना', 'Browser alert')}
            </label>
          )}
          <button className="st-btn" disabled={!doctor}>
            {l('30 दिन के लिए जुड़ें', 'Join for 30 days')}
          </button>
        </form>
      )}
      <small>
        {l(
          'होम या बुकिंग खुली होने पर नए समय दिखेंगे। बुकिंग अलग से करें।',
          'Checks new and reopened slots while Today, Alerts or Book is open. No automatic reservation.',
        )}
      </small>
    </div>
  )
}

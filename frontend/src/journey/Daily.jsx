import { useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { useFeed, when } from '../staff/useStaff'
import { useJournal } from './JournalProvider'
import { useLanguage } from '../context/LanguageContext'
import { useNotifications } from '../context/NotificationContext'
import { getLocalDateKey, shiftLocalDateKey } from '../lib/dailyWellnessStore'
import { activeCases, remaining } from './care'
import { Dictate } from '../clinic/VisitDesk'
import OfflineInput from './OfflineInput'
import Briefing from './Briefing'

export default function Daily() {
  const { member, data, add } = useJournal()
  const { l } = useLanguage()
  const { nowTick } = useNotifications()
  const feed = useFeed('/community/inbox', {}, 60000)
  const [text, edit] = useState('')
  const [busy, working] = useState(false)
  const today = getLocalDateKey(nowTick)
  const first = shiftLocalDateKey(today, -6)
  const recent = data.events.filter((e) => getLocalDateKey(e.at) >= first && getLocalDateKey(e.at) <= today)
  const entries = recent.filter((e) => ['diary', 'mood', 'followup'].includes(e.kind))
  const days = new Set(entries.map((e) => getLocalDateKey(e.at))).size
  const notes = entries.filter((e) => e.kind === 'diary')
  const append = (value) => edit((prev) => [prev, value].join(' ').trim().slice(0, 600))
  const weekly =
    l('सात दिन में हालचाल वाले दिन', 'Check-in days this week') +
    ' · ' +
    days +
    '/7 · ' +
    l('अभ्यास', 'Practices') +
    ' · ' +
    recent.filter((e) => e.kind === 'practice').length
  if (!member) return null
  return (
    <div className="journey sj-daily">
      <Briefing
        feed={feed}
        concern={activeCases(data.events)[0]}
        low={(data.medicines || []).filter((m) => remaining(m) <= m.low).length}
        weekly={weekly}
      />
      <form
        className="jr-card"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!text.trim() || busy) return
          working(true)
          if (await add({ kind: 'diary', title: l('आज का हाल', 'Daily check-in'), detail: text.trim() })) {
            edit('')
            toast.success(l('जर्नल में सहेजा', 'Saved to your journal'))
          }
          working(false)
        }}
      >
        <h2>{l('आज आप कैसा महसूस कर रहे हैं?', 'How are you feeling today?')}</h2>
        <small>
          {member.name} ·{' '}
          {l('जाँचने के बाद इस फ़ोन पर सहेजें।', 'Review your entry before saving it on this device.')}
        </small>
        <OfflineInput label={l('ऑफ़लाइन बोलें', 'Dictate offline')} onText={append} />
        {!window.Capacitor?.Plugins?.OfflineVoice && <Dictate onText={append} />}
        <label>
          {l('डायरी', 'Diary entry')}
          <textarea maxLength={600} rows={3} required value={text} onChange={(e) => edit(e.target.value)} />
        </label>
        <button className="jr-primary" disabled={busy || !text.trim()}>
          {l('जर्नल में सहेजें', 'Save check-in')}
        </button>
        {notes.length > 0 && (
          <details>
            <summary>
              {l('सात दिन की डायरी', 'Diary this week')} · {notes.length}
            </summary>
            {notes.map((n) => (
              <p key={n.id}>
                {when(n.at)} · {n.detail}
              </p>
            ))}
          </details>
        )}
        <div className="jr-row">
          <Link to="/care/history">{l('साप्ताहिक सारांश', 'Weekly recap')} →</Link>
          <Link to="/care/caregivers">{l('चुनकर साझा करें', 'Share selected updates')} →</Link>
        </div>
      </form>
    </div>
  )
}

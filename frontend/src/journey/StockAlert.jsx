import { useState } from 'react'
import { useNotifications } from '../context/NotificationContext'
import { useLanguage } from '../context/LanguageContext'
import { useJournal } from './JournalProvider'
import { alertTime } from './planning'
import { when } from '../staff/useStaff'

export default function StockAlert({ type, id, date }) {
  const { schedules, scheduleReminder, removeReminder, nowTick } = useNotifications()
  const { member } = useJournal()
  const { l } = useLanguage()
  const [busy, set] = useState(false)
  const [failed, fail] = useState(false)
  const doc = type === 'document'
  const key = type + '-' + id
  const active = schedules.find(
    (r) => r.client_uid === key + (member.id === 'self' ? '' : '-' + member.id) && r.status === 'active',
  )
  const due = alertTime(date, type === 'refill' ? 3 : 30, new Date(nowTick))
  const title = doc
    ? l('दस्तावेज़ की तारीख जाँचें', 'Check document expiry')
    : type === 'refill'
      ? l('दवा का स्टॉक जाँचें', 'Check medicine supply')
      : l('दवा की तारीख जाँचें', 'Check medicine expiry')
  if (!active && !due) return null
  return (
    <div>
      <button
        disabled={busy}
        onClick={async () => {
          set(true)
          try {
            if (active) fail(!(await removeReminder(active.client_uid)))
            else {
              await scheduleReminder({
                category: doc ? 'followup' : 'medicine',
                client_uid: key,
                title,
                body: l('संजीवनी खोलें', 'Open Sanjeevani'),
                schedule_kind: 'once',
                next_due_at: due,
                target_url: doc ? '/mitra' : '/care/cabinet',
                meta: { alertType: type, ...(!doc && { medicineId: id }) },
              })
              fail(false)
            }
          } catch {
            fail(true)
          } finally {
            set(false)
          }
        }}
      >
        {active ? l('अलर्ट हटाएँ', 'Cancel alert') : l('खाते में अलर्ट जोड़ें', 'Add account alert')} ·{' '}
        {title} · {when(active?.next_due_at || due)}
      </button>
      {active && type === 'refill' && due && Date.parse(active.next_due_at) !== Date.parse(due) && (
        <small>
          {l(
            'अनुमान बदला है। तारीख बदलने के लिए अलर्ट हटाकर फिर जोड़ें।',
            'Estimate changed. Cancel and add the alert again to change its date.',
          )}
        </small>
      )}
      {failed && <small role="alert">{l('फिर प्रयास करें', 'Please retry')}</small>}
    </div>
  )
}

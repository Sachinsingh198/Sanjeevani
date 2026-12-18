import { useState } from 'react'
import { Bell, Plus } from 'lucide-react'
import toast from 'react-hot-toast'
import { useLanguage } from '../context/LanguageContext'
import { useNotifications } from '../context/NotificationContext'
import { remedyMatchesCurrentSlot } from '../lib/dailyWellnessStore'
import Button from '../design-system/primitives/Button'
import Switch from '../design-system/primitives/Switch'
import CareChecklist from './CareChecklist'

function Reminder({ item, onSave }) {
  const { l, toEnglishDigits } = useLanguage()
  const { schedules } = useNotifications()
  const schedule = schedules.find(s => s.client_uid === `med-${item.id}`)
  const time = schedule ? (schedule.status === 'active' && schedule.time_of_day) : item.alertTime
  const [editing, setEditing] = useState(false)

  return (
    <div className="flex flex-wrap gap-2 items-center">
      <button type="button" className="care-review" aria-expanded={editing}
        onClick={() => setEditing(!editing)}>
        <Bell size={18}/>{time ? toEnglishDigits(time.slice(0, 5)) : l('अलर्ट लगाएँ', 'Set alert')}
        <span className="sr-only">{l(`${item.name} का अलर्ट`, `Reminder for ${item.name}`)}</span>
      </button>
      {editing && (
        <form className="flex flex-wrap gap-2" onSubmit={event => {
          event.preventDefault()
          const value = event.currentTarget.elements.time.value
          onSave(item, value)
          setEditing(false)
          toast.success(l(`${value} पर अलर्ट सेट हुआ`, `Daily alert set for ${value}`))
        }}>
          <input className="care-input" required name="time" type="time" defaultValue={time || '08:00'}
            aria-label={l(`${item.name} का समय`, `Set live alert time for ${item.name}`)}/>
          <Button type="submit">{l('सहेजें', 'Save')}</Button>
        </form>
      )}
    </div>
  )
}

export default function DailyRemedies({ remedies, hour, onToggle, onAdd, onLoadSample }) {
  const { l } = useLanguage()
  const { openDrawer, scheduleReminder } = useNotifications()
  const [adding, setAdding] = useState(false)
  const [notify, setNotify] = useState(true)
  const slots = {
    'Subah (Morning)': l('सुबह', 'Morning'),
    'Dophar (Afternoon)': l('दोपहर', 'Afternoon'),
    'Shaam (Evening)': l('शाम', 'Evening'),
    'Raat (Night)': l('रात', 'Night'),
  }

  function setAlert(item, time) {
    scheduleReminder({
      client_uid: `med-${item.id}`,
      category: 'medicine',
      title: item.name,
      body: `${item.timing} — ${l('दवा / नुस्खा लेने का समय हो गया है।', 'Time to take your scheduled dosage.')}`,
      schedule_kind: 'daily',
      time_of_day: time,
      meta: { remedyId: item.id, timingLabel: item.timing },
    })
  }

  function addItem(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = form.get('name').trim()
    if (!name) return
    const item = {
      id: `rem-${Date.now()}`,
      name,
      timing: form.get('timing'),
      alertTime: notify ? form.get('time') : null,
      completed: false,
    }
    onAdd(item)
    if (item.alertTime) setAlert(item, item.alertTime)
    setAdding(false)
    toast.success(l('सूची में जोड़ा गया', 'Added to your daily care list'))
  }

  const entries = remedies.map(item => ({
    ...item,
    detail: <>
      <span className="text-sage font-semibold">{slots[item.timing] || item.timing}</span>
      {!item.completed && remedyMatchesCurrentSlot(item.timing, hour) &&
        <span className="ml-2 px-2 rounded-full bg-tier-yellow-bg text-tier-yellow-text">{l('अभी का समय', 'Due now')}</span>}
      {item.note && <span className="block">{item.note}</span>}
    </>,
    controls: <Reminder item={item} onSave={setAlert}/>,
  }))

  return (
    <CareChecklist title={l('आज की देखभाल', 'Today’s care')} items={entries} onToggle={onToggle}
      actions={
        <div className="flex flex-wrap gap-2">
          <Button leftIcon={adding ? undefined : Plus} aria-expanded={adding} onClick={() => setAdding(!adding)}>
            {adding ? l('रद्द करें', 'Cancel') : l('नया जोड़ें', 'Add Item')}
          </Button>
          <Button variant="secondary" leftIcon={Bell} onClick={openDrawer}>{l('सभी अलर्ट', 'Reminders')}</Button>
        </div>
      }
      empty={!adding && <div className="space-y-4">
        <p className="text-secondary">{l('अपनी दवा या नुस्खा जोड़ें। हर दिन टिक अपने आप हट जाते हैं।', 'Add a medicine or remedy to track. Checkmarks reset each day.')}</p>
        <Button variant="secondary" onClick={onLoadSample}>{l('नमूना सूची लोड करें', 'Load Sample Routine')}</Button>
      </div>}>
      {adding && (
        <form onSubmit={addItem} className="grid gap-4 rounded-2xl p-4 bg-surface-secondary">
          <label className="grid gap-1">{l('नुस्खा / दवा का नाम', 'Remedy / Medicine Name')}
            <input className="care-input" name="name" required pattern=".*\S.*" placeholder={l('जैसे तुलसी काढ़ा', 'e.g. Tulsi Kadha')}/>
          </label>
          <label className="grid gap-1">{l('समय अवधि', 'Schedule Slot')}
            <select className="care-input" name="timing">
              {Object.entries(slots).map(([value,label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="flex items-center min-h-12 gap-3 cursor-pointer">
            <Switch checked={notify} onChange={setNotify} aria-label={l('रोज़ अलर्ट', 'Daily alert')}/>
            {l('रोज़ अलर्ट', 'Daily alert')}
          </label>
          {notify && <label className="grid gap-1">{l('अलर्ट का समय', 'Alert time')}
            <input className="care-input" name="time" type="time" required defaultValue="08:00"/>
          </label>}
          <Button type="submit">{notify ? l('सूची व अलर्ट जोड़ें', 'Save Remedy & Alert') : l('सहेजें', 'Save Remedy')}</Button>
        </form>
      )}
    </CareChecklist>
  )
}

import { Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { CalendarClock, ChevronRight } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import { useFeed, when } from '../staff/useStaff'

export default function Next({ member }) {
  const feed = useFeed('/community/inbox', {}, 60000)
  const { l } = useLanguage()
  const [clock, set] = useState(Date.now)
  useEffect(() => {
    const id = setInterval(() => set(Date.now()), 30000)
    return () => clearInterval(id)
  }, [])
  const upcoming = (feed.data?.items || [])
    .filter(
      (x) =>
        x.mine &&
        (x.member || 'self') === (member?.id || 'self') &&
        x.kind === 'appointment' &&
        x.status === 'accepted' &&
        Date.parse(x.when) > clock,
    )
    .sort((a, b) => Date.parse(a.when) - Date.parse(b.when))[0]
  const minutes = upcoming ? Math.ceil((Date.parse(upcoming.when) - clock) / 60000) : 0
  return (
    <div className="flex flex-wrap gap-2 items-center">
      <Link className="care-next" to={upcoming ? '/journey?tab=queue' : '/journey'}>
        <CalendarClock size={18} />
        {upcoming
          ? minutes < 60
            ? minutes + l(' मिनट में', ' min to visit')
            : when(upcoming.when)
          : l('मेरी देखभाल यात्रा', 'My care journey')}
        <ChevronRight size={16} />
      </Link>
      <Link className="care-next" to="/journey?tab=book">
        {l('समय लें', 'Book a visit')}
      </Link>
      {feed.data?.clinician && (
        <Link className="care-next" to="/doctor">
          {l('चिकित्सक कक्ष', 'Doctor workspace')}
        </Link>
      )}
    </div>
  )
}

import { Link } from 'react-router-dom'
import { useLanguage } from '../context/LanguageContext'
import './patient-layout.css'

export default function HealthViews({active='today'}) {
  const { l } = useLanguage()
  const views = [
    ['today', '/mitra', l('आज', 'Today')],
    ['overview', '/mitra?tab=overview', l('डैशबोर्ड व इतिहास', 'Dashboard & Records')],
    ['remedies', '/mitra?tab=remedies', l('दैनिक सूची', 'Daily Checklist')],
  ]
  return <nav className="patient-views" aria-label={l('मेरा स्वास्थ्य दृश्य', 'My Health view')}>
    {views.map(([id, to, label]) =>
      <Link className="patient-view" key={id} to={to} aria-current={active===id ? 'page' : undefined}>{label}</Link>
    )}
  </nav>
}

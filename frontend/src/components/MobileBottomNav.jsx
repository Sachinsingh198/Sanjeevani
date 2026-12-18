import { useLanguage } from '../context/LanguageContext'
import { NavItem } from './NavigationControls'

export default function MobileBottomNav({ items }) {
  const { l } = useLanguage()
  return <nav className="nav-bottom" aria-label={l('त्वरित नेविगेशन', 'Mobile quick navigation')}>
    <div>{items.map(item => <NavItem key={item.label} item={item} mobile />)}</div>
  </nav>
}

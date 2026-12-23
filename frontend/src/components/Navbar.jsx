import { lazy, Suspense, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import * as Menu from '@radix-ui/react-dropdown-menu'
import * as Dialog from '@radix-ui/react-dialog'
import { Accessibility, Check, Contrast, Languages, Menu as MenuIcon, Minus, Moon,
  PhoneCall, Plus, Wind } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import { useEmergency } from '../context/EmergencyContext'
import { useTheme } from '../context/ThemeContext'
import { useNotifications } from '../context/NotificationContext'
import { NotificationBell } from './NotificationCenter'
import { Dropdown, NavItem, NavRows, NavSheet } from './NavigationControls'
import { languages, useNavEntrance } from './useNavigation'
import './navigation.css'

const VoiceProviderSwitcher = lazy(() => import('./VoiceProviderSwitcher'))

function LanguagePicker({ compact }) {
  const { lang, setLang, l } = useLanguage()
  const label = l('भाषा बदलें', 'Change language')
  const current = languages.find(option => option.id === lang) || languages[0]
  if (compact) return <div className="nav-languages" role="group" aria-label={label}>
    {languages.map(({ id, name }) => <button key={id} type="button" lang={id === 'hi' ? 'hi' : 'en'}
      aria-pressed={current.id === id} onClick={() => setLang(id)}>{name}</button>)}
  </div>
  return <Dropdown trigger={<button type="button" className="nav-icon nav-language"
    title={label} aria-label={label + ', ' + current.name}><Languages size={20} />{current.short}</button>}>
    <Menu.RadioGroup value={current.id} onValueChange={setLang} aria-label={label}>
      {languages.map(({ id, name }) => <Menu.RadioItem key={id} value={id} className="nav-row"
        lang={id === 'hi' ? 'hi' : 'en'}>{name}<Menu.ItemIndicator><Check size={18}/></Menu.ItemIndicator></Menu.RadioItem>)}
    </Menu.RadioGroup>
  </Dropdown>
}

function Setting({ icon: Icon, label, value, onChange, disabled }) {
  return <button type="button" className="nav-row" role="switch" aria-checked={value}
    disabled={disabled} onClick={onChange}>
    <Icon size={20} aria-hidden />{label}<span className="nav-switch" />
  </button>
}

function Preferences() {
  const { theme, toggleTheme, highContrast, toggleHighContrast, reducedMotion, systemReduced, toggleReducedMotion } = useTheme()
  const { l, textScale, setTextScale } = useLanguage()
  return <>
    <Setting icon={Moon} label={l('डार्क मोड', 'Dark mode')} value={theme === 'dark'} onChange={toggleTheme}/>
    <Setting icon={Contrast} label={l('ज़्यादा कंट्रास्ट', 'High contrast')} value={highContrast} onChange={toggleHighContrast}/>
    <Setting icon={Wind} disabled={systemReduced} value={reducedMotion} onChange={toggleReducedMotion}
      label={systemReduced ? l('कम एनिमेशन (सिस्टम)', 'Reduce motion (system)') : l('कम एनिमेशन', 'Reduce motion')}/>
    <div className="nav-scale">
      <span>{l('अक्षर आकार', 'Text size')}</span>
      <div>
        <button className="nav-icon" disabled={textScale <= 0.9} aria-label={l('अक्षर छोटे करें', 'Decrease text size')}
          onClick={() => setTextScale(textScale - 0.1)}><Minus size={20}/></button>
        <output>{Math.round(textScale * 100)}%</output>
        <button className="nav-icon" disabled={textScale >= 1.4} aria-label={l('अक्षर बड़े करें', 'Increase text size')}
          onClick={() => setTextScale(textScale + 0.1)}><Plus size={20}/></button>
      </div>
    </div>
    <div className="nav-voice">
      <div>{l('वाणी इंजन', 'Voice engine')}
        <Dialog.Close asChild><Link to="/profile">{l('सभी मॉडल', 'All models')}</Link></Dialog.Close>
      </div>
      <Suspense fallback={<div className="nav-placeholder"/>}>
        <VoiceProviderSwitcher mode="compact" className="w-full" />
      </Suspense>
    </div>
  </>
}

function Profile({ user, account }) {
  const { l } = useLanguage()
  const label = l('प्रोफ़ाइल', 'Profile')
  const initial = user?.name?.trim().slice(0, 1).toUpperCase() || 'S'
  if (!user) return <Link to="/login" className="nav-signin">{account[0].label}</Link>
  return <Dropdown trigger={<button className="nav-icon" title={label} aria-label={label + ', ' + user.name}>
      <span className="nav-avatar">{initial}</span>
    </button>}>
    <Menu.Label className="nav-person">{user.name}<small>{user.village || user.role}</small></Menu.Label>
    <NavRows items={account}/>
  </Dropdown>
}

function Controls({ compact, nav }) {
  const { l } = useLanguage()
  const { dueCount } = useNotifications()
  const settings = l('दिखावट और सुगमता', 'Display & accessibility')
  const label = compact ? l('मेनू खोलें', 'Open navigation menu') : settings
  return <NavSheet title={compact ? l('मेनू', 'Menu') : settings} trigger={
    <button className="nav-icon" type="button" aria-label={label} title={label}>
      {compact ? <MenuIcon size={24}/> : <Accessibility size={22}/>}
      {compact && dueCount > 0 && <span className="nav-alert">{dueCount > 9 ? '9+' : dueCount}</span>}
    </button>
  }>
    {compact && <>
      <LanguagePicker compact />
      <Dialog.Close asChild><NotificationBell expanded /></Dialog.Close>
      <NavRows items={[...(!nav.user || nav.work.length ? [nav.health] : []), ...nav.work, ...nav.account]} sheet />
      <h3>{settings}</h3>
    </>}
    <Preferences/>
  </NavSheet>
}

export default function Navbar({ compact, nav }) {
  const { l } = useLanguage()
  const { openEmergencyModal } = useEmergency()
  const header = useRef(null)
  const row = useNavEntrance('.nav-brand, .nav-primary, .nav-tools')
  useEffect(() => {
    const node = header.current
    const handleScroll = () => node.toggleAttribute('data-scrolled', window.scrollY > 6)
    handleScroll()
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])
  const sos = l('SOS 108 आपातकालीन सहायता', 'SOS 108 emergency assistance')
  return <header className="care-header" ref={header}>
    <div ref={row} className="nav-inner">
      <Link to="/" onClick={e => {
        if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
          window.scrollTo({top:0, behavior:'instant'})
        }
      }} className="nav-brand" aria-label={'Sanjeevani · ' + nav.home.label}>
        <img src="/favicon.svg" alt="" width="38" height="38" />
        <span lang="en">Sanjeevani</span>
      </Link>
      {!compact && <nav className="nav-primary" aria-label={l('मुख्य नेविगेशन', 'Primary navigation')}>
        {nav.desktop.map(item => <NavItem key={item.label} item={item}/>)}
      </nav>}
      <div className="nav-tools">
        {!compact && <LanguagePicker/>}
        <Controls key="controls" compact={compact} nav={nav}/>
        <button type="button" className="nav-sos" title={sos} aria-label={sos}
          onClick={() => openEmergencyModal({ source: 'navbar_sos', reason: 'Emergency SOS Quick Dial' })}>
          <PhoneCall size={17} aria-hidden />SOS 108
        </button>
        {!compact && <><NotificationBell/><Profile user={nav.user} account={nav.account}/></>}
      </div>
    </div>
  </header>
}

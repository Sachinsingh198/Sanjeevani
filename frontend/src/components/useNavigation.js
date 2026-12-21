import { startTransition, useEffect, useRef, useMemo, useSyncExternalStore } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Activity, ClipboardCheck, Compass, Eye, HeartHandshake, House, Info, Layers, Leaf,
  LogIn, LogOut, Shield, Sparkles, Stethoscope, UserRound, UserRoundPlus } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useTheme } from '../context/ThemeContext'

// Keep animation optional. A late chunk must never replay an entrance over a user's interaction.
export function useNavEntrance(selector) {
  const ref = useRef(null)
  const { reducedMotion, saveData } = useTheme()
  useEffect(() => {
    const node = ref.current
    if (!node || reducedMotion || saveData) return
    const start = performance.now()
    let cancelled = false
    let timeline
    import('gsap').then(({ gsap }) => {
      if (cancelled || performance.now() - start > 120) return
      const items = node.querySelectorAll(selector)
      if (!items.length) return
      timeline = gsap.timeline().from(items, {
        y: -4, opacity: 0.65, duration: 0.16, stagger: 0.025, ease: 'power2.out',
        clearProps: 'transform,opacity',
      })
    }).catch(() => {}) // CSS and native keyboard controls work independently.
    return () => {
      cancelled = true
      timeline?.revert()
    }
  }, [reducedMotion, saveData, selector])
  return ref
}

export function useCompactNavigation() {
  const { textScale } = useLanguage()
  // Keep the full row only when its labels fit at the reader's chosen size.
  const [subscribe, read] = useMemo(() => {
    const media = matchMedia(`(min-width: ${62 * Math.max(1, textScale)}em)`)
    return [
      listener => {
        media.addEventListener('change', listener)
        return () => media.removeEventListener('change', listener)
      },
      () => !media.matches,
    ]
  }, [textScale])
  return useSyncExternalStore(subscribe, read)
}

export const languages = [
  { id: 'hi', name: 'हिन्दी', short: 'हि' },
  { id: 'en', name: 'English', short: 'EN' },
  { id: 'hinglish', name: 'Hinglish', short: 'Hing' },
]

export function useNavigation() {
  const { user, isAuthenticated, isAsha, isAdmin, logout } = useAuth()
  const { l } = useLanguage()
  const navigate = useNavigate()
  const path = useLocation().pathname.replace(/\/$/, '') || '/'
  const link = (to, label, icon, description, aliases = []) => ({
    to, label, icon, description,
    active: [to, ...aliases].some(route => path === route || path.startsWith(route + '/') && route !== '/mitra'),
  })
  const group = (label, icon, items) => ({ label, icon, items, active: items.some(item => item.active) })
  const health = link('/mitra', l('मेरा स्वास्थ्य', 'My Health'), House)
  const work = []
  if (isAdmin) work.push(link('/admin', l('कमांड सेंटर', 'Command Center'), Shield))
  if (isAdmin || isAsha) work.push(link('/asha', l('आशा कार्यक्षेत्र', 'ASHA workspace'), Activity))
  const home = link(work[0]?.to || (isAuthenticated ? '/mitra' : '/'), l('होम', 'Home'), House)
  const ai = group(l('AI केयर', 'AI Care'), Sparkles, [
    link('/ai-care', l('AI केयर सहायक', 'AI Care Agent'), ClipboardCheck,
      l('देखभाल के अगले कदम तय करें', 'Plan your next steps'), ['/care-agent', '/mitra/care-agent']),
    link('/mitra/saathi', l('साथी', 'Saathi'), HeartHandshake,
      l('मन की बात कहें या कहानियाँ सुनें', 'Talk or listen to stories')),
  ])
  const consult = link('/mitra/chat', l('परामर्श', 'Consult'), Stethoscope)
  const about = link('/about', l('परिचय व सुरक्षा', 'About & safety'), Info)
  const explore = group(l('खोजें', 'Explore'), Compass, [
    link('/mitra/screen', l('जाँच', 'Screening'), Eye, l('आँख, मुँह और त्वचा की जाँच', 'Eye, oral and skin checks')),
    link('/mitra/wellness', l('वेलनेस', 'Wellness'), Leaf, l('योग और ध्यान', 'Yoga and meditation'),
      ['/mitra/yoga', '/mitra/meditation']),
    about,
  ])
  const profile = link(isAuthenticated ? '/profile' : '/login', l('प्रोफ़ाइल', 'Profile'), UserRound)
  const tools = link('/care/search', l('सेवा खोजें','Find care'), Compass)
  const community = link('/care/community', l('समुदाय','Community'), HeartHandshake)
  const preferences = link('/care/settings', l('प्राथमिकताएँ','Preferences'), UserRound)
  const more = group(l('अन्य','More'), Layers, [
    tools, ...ai.items, ...explore.items.slice(1), ...(isAuthenticated ? [community,preferences] : []), profile,
  ])
  const account = isAuthenticated ? [
    tools, community, preferences,
    link('/profile', l('प्रोफ़ाइल और सेटिंग्स', 'Profile & settings'), UserRound),
    about, link('/design-system', l('डिज़ाइन सिस्टम', 'Design system'), Layers),
    { label: l('लॉग आउट', 'Sign out'), icon: LogOut, action: () => {
      startTransition(() => {
        navigate('/', { replace: true })
        logout()
      })
    } },
  ] : [
    link('/login', l('लॉगिन', 'Sign in'), LogIn),
    link('/register', l('पंजीकरण', 'Register'), UserRoundPlus),
  ]
  return {
    home, user, account, health, work,
    desktop: [work.length ? group(health.label, House, [health, ...work]) : health, ai, consult, explore],
    mobile: isAuthenticated
      ? [home, consult, link('/mitra/screen',l('जाँच','Scan'),Eye), link('/care/history',l('सेहत','My health'),HeartHandshake), more]
      : [home, ai, consult, explore, profile],
  }
}

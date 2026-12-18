import { useNavEntrance } from './useNavigation'
import { Link } from 'react-router-dom'
import * as Dialog from '@radix-ui/react-dialog'
import * as Menu from '@radix-ui/react-dropdown-menu'
import { motion } from 'framer-motion'
import { Check, ChevronDown, X } from 'lucide-react'
import { useTheme } from '../context/ThemeContext'
import { useLanguage } from '../context/LanguageContext'

function Row({ item, ...props }) {
  const Icon = item.icon
  const content = <>
    <Icon size={21} aria-hidden />
    <span>{item.label}{item.description && <small>{item.description}</small>}</span>
    {item.active && <Check size={17} aria-hidden />}
  </>
  return item.action
    ? <button type="button" className="nav-row" {...props} onClick={event => { props.onClick?.(event); item.action() }}>{content}</button>
    : <Link className="nav-row" to={item.to} aria-current={item.active ? 'page' : undefined} {...props}>{content}</Link>
}

export function NavRows({ items, sheet = false }) {
  const Wrapper = sheet ? Dialog.Close : Menu.Item
  return items.map(item => <Wrapper key={item.to || item.label} asChild>
    <Row item={item} />
  </Wrapper>)
}

function MenuPanel({ children, align }) {
  const ref = useNavEntrance('[role^="menuitem"]')
  return <Menu.Content ref={ref} className="nav-panel nav-popover" align={align}
    sideOffset={10} collisionPadding={10} loop>{children}</Menu.Content>
}

export function Dropdown({ trigger, children, align = 'end' }) {
  return <Menu.Root modal={false}>
    <Menu.Trigger asChild>{trigger}</Menu.Trigger>
    <Menu.Portal><MenuPanel align={align}>{children}</MenuPanel></Menu.Portal>
  </Menu.Root>
}

export function NavSheet({ trigger, title, children }) {
  const { l } = useLanguage()
  return <Dialog.Root>
    <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="nav-shade" />
      <Dialog.Content className="nav-panel nav-sheet" aria-describedby={undefined}>
        <div className="nav-heading">
          <Dialog.Title>{title}</Dialog.Title>
          <Dialog.Close className="nav-icon" aria-label={l('बंद करें', 'Close')}><X size={22}/></Dialog.Close>
        </div>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}

export function NavItem({ item, mobile = false }) {
  const { reducedMotion } = useTheme()
  const Icon = item.icon
  const content = <>
    {item.active && <motion.span className="nav-pill" aria-hidden
      layoutId={reducedMotion ? undefined : mobile ? 'quick-pill' : 'primary-pill'}
      transition={{ duration: 0.22, ease: [0.2, 0.75, 0.3, 1] }} />}
    {mobile && <Icon size={22} aria-hidden />}
    <span>{item.label}</span>
    {!mobile && item.items && <ChevronDown className="nav-caret" size={15} aria-hidden />}
  </>
  if (!item.items) return <Link className="nav-tab" to={item.to}
    aria-current={item.active ? 'page' : undefined}>{content}</Link>
  const trigger = <button className="nav-tab" type="button"
    aria-current={item.active ? 'location' : undefined}>{content}</button>
  return mobile
    ? <NavSheet trigger={trigger} title={item.label}><NavRows items={item.items} sheet /></NavSheet>
    : <Dropdown trigger={trigger} align="center"><NavRows items={item.items}/></Dropdown>
}

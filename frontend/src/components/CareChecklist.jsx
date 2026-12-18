import { useId, useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useIsPresent } from 'framer-motion'
import { Check, ChevronDown, RotateCcw } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import { useTheme } from '../context/ThemeContext'
import { EASE_OUT_EXPO, MOTION_DURATION } from '../design-system/motion'
import CareBag, { CareObject } from './visuals/CareBag'
import './care-checklist.css'

// Animate the actual destination object so rapid checks and unmounts leave no floating copies.
function moveObject(from, target, packing) {
  const to = target.getBoundingClientRect()
  const x = from.left + from.width / 2 - to.left - to.width / 2
  const y = from.top + from.height / 2 - to.top - to.height / 2
  const size = packing ? .5 : 1.8
  target.animate([
    { transform: `translate(${x}px,${y}px) scale(${size})` },
    { transform: `translate(${x * .4}px,${Math.min(0, y) - 48}px) rotate(-14deg) scale(1.15)`, offset: .52 },
    { transform: 'translateY(4px) scale(.96)', offset: .88 },
    { transform: 'none' },
  ], { duration: MOTION_DURATION.slow * 1000, easing: 'ease-in-out' })
}

function ChecklistRow({ item, toggle, animate }) {
  const { l } = useLanguage()
  const exiting = !useIsPresent()
  const checked = item.completed || exiting
  return (
    <motion.li className="care-row" inert={exiting}
      exit={animate ? { opacity: 0, y: 8 } : undefined}
      transition={{ duration: MOTION_DURATION.fast, delay: MOTION_DURATION.instant, ease: EASE_OUT_EXPO }}>
      <button type="button" data-pending={checked ? undefined : item.id}
        className="care-toggle" onClick={event => toggle(item, event)}>
        <span className="sr-only">{checked ? l('वापस करें', 'Undo') : l('पूरा करें', 'Mark done')}</span>
        <span className="care-tick">{checked && <Check size={18} strokeWidth={3}/>}</span>
        <span className="min-w-0 flex-1">
          <strong className={checked ? 'line-through' : ''}>{item.name}</strong>
          {item.detail && <span className="block text-secondary">{item.detail}</span>}
        </span>
        {item.completed ? <RotateCcw size={20}/> :
          !exiting && <span className="care-thumbnail"><CareObject kind={item.kind}/></span>}
      </button>
      {item.controls}
    </motion.li>
  )
}

export default function CareChecklist({ title, items, onToggle, actions, empty, children }) {
  const { l, toEnglishDigits } = useLanguage()
  const { reducedMotion, highContrast, saveData } = useTheme()
  const [expanded, setExpanded] = useState(false)
  const [order, setOrder] = useState([])
  const root = useRef(null)
  const review = useRef(null)
  const transfer = useRef(null)
  const heading = useId()
  const pending = items.filter(item => !item.completed)
  const packed = items.filter(item => item.completed)
    .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
  const complete = items.length > 0 && !pending.length
  const count = toEnglishDigits(packed.length)
  const total = toEnglishDigits(items.length)
  const animate = !reducedMotion && !highContrast && !saveData

  function toggle(item, event) {
    const row = event.currentTarget
    const packing = !item.completed
    const index = pending.indexOf(item)
    const origin = packing ? row.querySelector('.care-thumbnail')
      : Array.from(root.current.querySelectorAll('[data-packed]')).find(el => el.dataset.packed === String(item.id))
    transfer.current = { packing, index, id: item.id, from: origin?.getBoundingClientRect(), keyboard: event.detail === 0 }
    setOrder(previous => [...previous.filter(id => id !== item.id), item.id])
    onToggle(item.id)
  }

  useLayoutEffect(() => {
    const change = transfer.current
    if (!change) return
    transfer.current = null
    const { packing, index, id, from, keyboard } = change
    const list = root.current
    const rows = Array.from(list.querySelectorAll('[data-pending]'))
    const restored = rows.find(row => row.dataset.pending === String(id))
    if (keyboard) {
      const next = packing ? rows[index] || rows.at(-1) || review.current : restored
      next?.focus()
    }
    if (!animate || !from) return
    const target = packing ? Array.from(list.querySelectorAll('[data-packed]')).find(el => el.dataset.packed === String(id))
      : restored?.querySelector('.care-thumbnail')
    if (target?.animate) moveObject(from, target, packing)
  }, [items, animate])

  const row = item => <ChecklistRow key={item.id} item={item} toggle={toggle} animate={animate}/>

  return (
    <section ref={root} className="care-list clean-card" aria-labelledby={heading}>
      <div className="care-board">
        <div className="care-summary">
          <h2 id={heading} className="font-serif font-bold text-2xl">{title}</h2>
          <span role="status" className="care-count">
            {complete && <Check size={18}/>}
            {count}/{total}
            <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true">
              <circle cx="16" cy="16" r="13" stroke="var(--border-strong)" fill="none" strokeWidth="3"/>
              {packed.length > 0 && <circle cx="16" cy="16" r="13" pathLength="1" transform="rotate(-90 16 16)"
                stroke="currentColor" strokeWidth="4" fill="none" strokeLinecap="round" strokeDasharray={`${packed.length / items.length} 1`}/>}
            </svg>
            <span className="sr-only">{l('पूरे हुए', 'completed')}</span>
          </span>
        </div>
        {actions}
        {children}
        {!items.length && empty}
        <ul className="empty:hidden"><AnimatePresence initial={false}>{pending.map(row)}</AnimatePresence></ul>
        {packed.length > 0 && (
          <div>
            <button ref={review} type="button" className="care-review" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
              <Check size={20}/>
              {l(`पूरे हुए देखें (${count})`, `Review completed (${count})`)}
              <ChevronDown size={18} className={expanded ? 'rotate-180' : ''}/>
            </button>
            {expanded && <ul>{packed.map(row)}</ul>}
          </div>
        )}
      </div>
      <div className="care-scene">
        <CareBag packed={packed} complete={complete}/>
        <strong>{complete ? l('सभी काम पूरे!', 'All done!') : l('आपका देखभाल बैग', 'Your care bag')}</strong>
        <span>{complete ? l('सूची में हर काम पर टिक लग गया।', 'Every item is checked off.')
          : items.length ? l('काम पूरा होने पर उस पर टैप करें।', 'Tap each item when you finish it.')
          : l('अपनी सूची बनाने से शुरुआत करें।', 'Start by adding a routine.')}</span>
      </div>
    </section>
  )
}

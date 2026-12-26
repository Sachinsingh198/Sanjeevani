import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { AudioLines, X } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'

const Menu = lazy(() => import('./VoiceMenu'))

export default function VoiceDock() {
  const { l } = useLanguage()
  const [visible, show] = useState(() => localStorage.sjVoiceDock === '1')
  const [opened, open] = useState(false)
  const dialog = useRef(null)
  useEffect(() => {
    const shortcut = (e) => {
      if (
        e.altKey &&
        e.key.toLowerCase() === 'v' &&
        !e.repeat &&
        !document.querySelector('dialog[open],[role="dialog"]')
      ) {
        e.preventDefault()
        open(true)
      }
    }
    window.addEventListener('keydown', shortcut)
    const sync = () => show(localStorage.sjVoiceDock === '1')
    window.addEventListener('sj-preferences', sync)
    return () => {
      window.removeEventListener('keydown', shortcut)
      window.removeEventListener('sj-preferences', sync)
    }
  }, [])
  useEffect(() => {
    if (opened) dialog.current.showModal()
  }, [opened])
  return (
    <>
      {visible && (
        <button
          type="button"
          aria-keyshortcuts="Alt+V"
          aria-label={l('आवाज़ मेनू', 'Open voice shortcut')}
          className="care-mic"
          onClick={() => open(true)}
        >
          <AudioLines />
        </button>
      )}
      {opened && (
        <dialog
          ref={dialog}
          className="care-dock"
          aria-label={l('आवाज़ मेनू', 'Voice shortcuts')}
          onClose={() => open(false)}
        >
          <div className="journey">
            <div className="jr-row jr-between">
              <button
                onClick={() => {
                  localStorage.sjVoiceDock = visible ? '0' : '1'
                  show(!visible)
                }}
              >
                {visible ? l('बटन छुपाएँ', 'Hide shortcut') : l('बटन दिखाएँ', 'Pin shortcut')}
              </button>
              <button onClick={() => dialog.current.close()}>
                <X size={16} />
                {l('बंद करें', 'Close')}
              </button>
            </div>
            <Suspense fallback={<p role="status">…</p>}>
              <Menu />
            </Suspense>
          </div>
        </dialog>
      )}
    </>
  )
}

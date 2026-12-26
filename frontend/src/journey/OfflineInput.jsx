import { useState, useRef, useEffect } from 'react'
import { Mic } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import toast from 'react-hot-toast'

export default function OfflineInput({ label, onText }) {
  const { l, lang } = useLanguage()
  const engine = useRef(null)
  const [busy, set] = useState(false)
  const native = window.Capacitor?.Plugins?.OfflineVoice
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
  useEffect(
    () => () => {
      const running = engine.current
      engine.current = null
      if (running === native) native?.cancel().catch(() => {})
      else running?.abort()
    },
    [native],
  )
  if (!native && !(Recognition && 'processLocally' in Recognition.prototype)) return null
  const listen = async () => {
    if (engine.current) return
    const language = lang === 'en' ? 'en-IN' : 'hi-IN'
    const error = () =>
      toast.error(l('ऑफ़लाइन भाषा पैक और माइक जाँचें', 'Check microphone and offline language pack'))
    set(true)
    try {
      if (native) {
        engine.current = native
        const { text } = await native.listen({ language })
        if (engine.current === native) {
          engine.current = null
          set(false)
          onText(text.trim())
        }
        return
      }
      const rec = new Recognition()
      engine.current = rec
      rec.lang = language
      rec.processLocally = true
      rec.onend = () => {
        if (engine.current === rec) {
          engine.current = null
          set(false)
        }
      }
      rec.onerror = () => {
        if (engine.current === rec) error()
      }
      rec.onresult = (e) => {
        if (engine.current === rec) onText(e.results[0][0].transcript.trim())
      }
      rec.start()
    } catch {
      engine.current = null
      set(false)
      error()
    }
  }
  return (
    <button type="button" className="st-btn" disabled={busy} onClick={listen}>
      <Mic size={16} />
      {busy ? l('सुन रहे हैं…', 'Listening…') : label}
    </button>
  )
}

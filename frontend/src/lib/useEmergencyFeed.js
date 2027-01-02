import { useEffect, useState } from 'react'

// Limit reads to an open, visible panel. An older response cannot replace a
// newer one or show a previous profile's status after a switch.
export function useEmergencyFeed(enabled, key, fetchData) {
  const [result, set] = useState({})
  const [version, refresh] = useState(0)
  useEffect(() => {
    if (!enabled) {
      set({})
      return
    }
    let request
    async function load() {
      if (document.hidden || !navigator.onLine || request) return
      const current = new AbortController()
      request = current
      set(old => ({...(old.key === key ? old : {}), key, loading:true}))
      try {
        const data = await fetchData(key, current.signal)
        if (!current.signal.aborted) set({key,data,at:Date.now()})
      } catch {
        if (!current.signal.aborted) set(old => ({...old,loading:false,error:true}))
      } finally {
        if (request === current) request = null
      }
    }
    const pause = () => {
      request?.abort()
      request = null
      set(old => ({...(old.key === key ? old : {}),key,loading:false,error:true}))
    }
    const visible = () => { if (!document.hidden) load() }
    if (navigator.onLine) load()
    else pause()
    const timer = setInterval(load, 30000)
    document.addEventListener('visibilitychange', visible)
    window.addEventListener('online',load)
    window.addEventListener('offline',pause)
    window.addEventListener('sanjeevani-sync-completed',load)
    return () => {
      request?.abort()
      clearInterval(timer)
      document.removeEventListener('visibilitychange',visible)
      window.removeEventListener('online',load)
      window.removeEventListener('offline',pause)
      window.removeEventListener('sanjeevani-sync-completed',load)
    }
  },[enabled,key,fetchData,version])
  const value = enabled && result.key === key ? result : {}
  return {...value, reload:() => refresh(n=>n+1)}
}

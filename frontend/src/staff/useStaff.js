import { useCallback, useEffect, useRef, useState } from 'react'
import { staffGet, staffPost } from '../api/authClient'
import toast from 'react-hot-toast'

export function message(error, fallback) {
  const detail = error?.response?.data?.detail
  return typeof detail === 'string' ? detail : detail?.[0]?.msg || fallback
}

export function useFeed(path, params = {}, poll = 0, delay = 0) {
  const query = JSON.stringify(params)
  const key = path + query
  const [result, set] = useState({})
  const request = useRef(0)
  const reload = useCallback(async () => {
    if (!path) return
    const id = ++request.current
    set((old) => ({ ...old, busy: true }))
    try {
      const data = await staffGet(path, JSON.parse(query))
      if (id === request.current) set({ data, key, at: Date.now() })
    } catch (error) {
      if (id === request.current)
        set((old) => ({ ...(old.key === key ? old : {}), key, error, busy: false }))
    }
  }, [path, key, query])
  useEffect(() => {
    if (!path) return
    const sequence = request
    const timer = setTimeout(reload, delay)
    const tick =
      poll &&
      setInterval(() => {
        if (!document.hidden && navigator.onLine) reload()
      }, poll)
    window.addEventListener('online', reload)
    return () => {
      sequence.current++
      clearTimeout(timer)
      clearInterval(tick)
      window.removeEventListener('online', reload)
    }
  }, [path, delay, poll, reload])
  return { ...(result.key === key ? result : { busy: !!path }), reload }
}

export function useInbox(role) {
  const [page, setPage] = useState(1)
  const feed = useFeed('/' + role + '/alerts', { only_unacknowledged: false, open_only: true, queue_page:page }, 30000)
  const summary = Array.isArray(feed.data) ? null : feed.data
  const alerts = { ...feed, data:summary?.items || feed.data, summary, setPage }
  useEffect(() => {
    if (summary?.page && summary.page !== page) setPage(summary.page)
  },[page,summary?.page])
  const requests = useFeed('/asha/requests', {}, 30000)
  const [busy, setBusy] = useState(false)
  async function act(path, feed, data) {
    if (busy) return
    setBusy(true)
    try {
      const res = await staffPost(path, data)
      if (!res?.success) throw Error()
      toast.success('Updated')
    } catch (e) {
      toast.error(message(e, 'Could not update. Check the list and try again.'))
    } finally {
      await feed.reload()
      setBusy(false)
    }
  }
  return { alerts, requests, busy, act, role }
}

export const list = (feed) => (Array.isArray(feed.data) ? feed.data : [])
export function when(value) {
  if (!value) return '—'
  const date = new Date(
    typeof value === 'string' && /^\d{4}-\d\d-\d\d[T ]\d\d:\d\d:\d\d(\.\d+)?$/.test(value)
      ? value + 'Z'
      : value,
  )
  return isNaN(date)
    ? '—'
    : date.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
}
export function csv(name, rows) {
  const quote = (value) => {
    const text = String(value ?? '')
    return '"' + (/^\s*[=+@-]/.test(text) ? "'" : '') + text.replaceAll('"', '""') + '"'
  }
  const blob = new Blob(['\uFEFF' + rows.map((row) => row.map(quote).join(',')).join('\r\n')], {
    type: 'text/csv;charset=utf-8',
  })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name + '.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

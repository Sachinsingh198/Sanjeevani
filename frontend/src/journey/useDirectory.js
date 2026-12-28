import { useEffect, useState } from 'react'
import { api } from '../api/client'
import { get } from 'idb-keyval'

export function useClock() {
  const [now, tick] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 30000)
    return () => clearInterval(timer)
  }, [])
  return now
}

export const directoryURL = 'https://chamoli.gov.in/public-utility-category/hospitals/'
const districtListings = [
  ['CHC Gairsain', 'Gairsain', 'chc', '246428'],
  ['CHC Karanprayag', 'Karanprayag', 'chc', '246444'],
  ['CHC Pokhari Nagnath', 'Pokhari Nagnath', 'chc', '246473'],
  ['CHC Tharali', 'Tharali', 'chc', '246481'],
  ['District Hospital Gopeshwar', 'Gopeshwar', 'hospital', '', '01372252245'],
  ['Jila Ayurvedic Ayush Wing Gopeshwar', 'Gopeshwar', 'other'],
].map(([title, place, facility_type, pin, phone]) => ({
  id: 'chamoli-' + title,
  title,
  place,
  facility_type,
  phone,
  kind: 'facility',
  districtListing: true,
  source: 'Chamoli district directory',
  detail: 'Chamoli, Uttarakhand' + (pin ? ' · ' + pin : ''),
}))
export function useDirectory() {
  const now = useClock()
  const [rows, setRows] = useState([])
  const [source, setSource] = useState('loading')
  useEffect(() => {
    let live = true
    async function load() {
      try {
        const res = await api.get('/community/directory', { timeout: 6000 })
        if (!Array.isArray(res.data)) throw new Error()
        if (live) {
          setRows(res.data)
          setSource('online')
        }
      } catch {
        const pack = await get('sj-public-pack').catch(() => null)
        if (live) {
          setRows(pack?.rows || [])
          setSource('cached')
        }
      }
    }
    load()
    const timer = setInterval(load, 60000)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [])
  const live = rows.filter((r) => Date.parse(r.expires) > now)
  const normalize = (title) => title.toLowerCase().replace(/[^a-z0-9]/g, '')
  const names = new Set(live.filter((r) => r.kind === 'facility').map((r) => normalize(r.title)))
  return [[...live, ...districtListings.filter((r) => !names.has(normalize(r.title)))], source]
}

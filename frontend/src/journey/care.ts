export const careRoutes = {
  voice: '/mitra/chat?voice=true', chat: '/mitra/chat', screening: '/mitra/screen',
  wellness: '/mitra/wellness', recovery: '/care/recovery', cabinet: '/care/cabinet',
  family: '/care/family', nearby: '/care/nearby', community: '/care/community',
  voiceMenu: '/care/voice', reports: '/care/reports', visit: '/care/visit',
  women: '/care/women', schemes: '/care/schemes', camps: '/care/camps',
} as const

interface Reminder {
  status: string
  next_due_at?: string
  meta?: {memberId?: string}
}

export function forMember<T extends Reminder>(schedules:T[], member:string) {
  return schedules.filter(s => s.status === 'active' && s.next_due_at &&
    (s.meta?.memberId ?? 'self') === member)
    .sort((a,b) => Date.parse(a.next_due_at!) - Date.parse(b.next_due_at!))
}

type Movement = {action:'taken'|'skip'|'refill', amount:number, at:string}
interface Stock {initial:number, movements:Movement[]}
export function remaining(item:Stock) {
  return item.movements.reduce((n,m) => n + (m.action === 'skip' ? 0 :
    m.action === 'refill' ? m.amount : -m.amount), item.initial)
}

export function moveStock<T extends Stock>(item:T, entry:Movement):T {
  if (!Number.isSafeInteger(entry.amount) || entry.amount <= 0 ||
    (entry.action === 'taken' && remaining(item) < entry.amount)) return item
  return {...item,movements:[entry,...item.movements]}
}

type Event = {id:string,kind:string,followUpOf?:string,outcome?:string}
export function activeCases<T extends Event>(events:T[]) {
  return events.filter(e => e.kind === 'consult' &&
    events.find(x => x.followUpOf === e.id)?.outcome !== 'resolved')
}

export function matchCommand(text:string) {
  if (/^(?:doctor workspace|डॉक्टर कक्ष)$/i.test(text.trim())) return '/doctor'
  if (/^(?:field diary|आशा डायरी)$/i.test(text.trim())) return '/asha'
  if (/^(?:district|ज़िला)$/i.test(text.trim())) return '/admin?tab=district'
  if (/^(?:my visits|मेरी मुलाकातें|meri mulakat)$/i.test(text.trim())) return '/journey?tab=queue'
  if (/^(?:doctor ka samay|doctor ki appointment|डॉक्टर की अपॉइंटमेंट)$/i.test(text.trim())) return '/journey?tab=book'
  if (/^(?:book (?:a |an )?(?:doctor )?(?:appointment|visit)|appointment|doctor booking|डॉक्टर का समय|मुलाकात बुक करें|अपॉइंटमेंट)[.!।]?$/i.test(text.trim())) return '/journey?tab=book'
  if (/^(?:care journey|देखभाल यात्रा)$/i.test(text.trim())) return '/journey'
  if (/^(?:saathi|sathi|diary|साथी|डायरी)$/i.test(text.trim())) return '/mitra/saathi'
  if (/^(?:alerts|reminders|सूचनाएँ|रिमाइंडर)$/i.test(text.trim())) return '/care/alerts'
  const commands = [
    [/wellness|yoga|योग|ध्यान/i,careRoutes.wellness],
    [/screening|camera|कैमरा|जाँच/i,careRoutes.screening],
    [/history|इतिहास/i,'/care/history'],
    [/passport|पासपोर्ट/i,'/care/passport'],
    [/dashboard|डैशबोर्ड/i,'/mitra'],
    [/medicine|tablet|दवा|दवाई|dawai/i,careRoutes.cabinet],
    [/hospital|nearby|clinic|अस्पताल|पास की/i,careRoutes.nearby],
    [/asha|आशा|doctor|डॉक्टर/i,careRoutes.community],
    [/recovery|follow.?up|फ़ॉलो|तबीयत/i,careRoutes.recovery],
    [/report|रिपोर्ट/i,careRoutes.reports],
    [/family|परिवार/i,careRoutes.family],
    [/consult|बात|परामर्श/i,careRoutes.voice],
  ] as const
  const matches = commands.filter(([pattern]) => pattern.test(text))
  return matches.length === 1 ? matches[0][1] : null
}


// Commit only server-confirmed IDs before starting the next chunk. A retry
// after a connection loss starts from the journal's remaining pending rows.
export async function uploadEncounters<T extends {id:string,synced:boolean}>(
  rows: T[],
  send: (batch:T[]) => Promise<{ids:string[]}>,
  commit: (ids:Set<string>) => Promise<boolean>,
  size=10
) {
  if (!Number.isInteger(size) || size <= 0) throw new Error('Invalid batch size')
  const pending = rows.filter(row => !row.synced)
  let count = 0
  for (let i=0; i<pending.length; i+=size) {
    const batch = pending.slice(i,i+size)
    const response = await send(batch)
    const ids = new Set(batch.map(r => r.id).filter(id => response.ids.includes(id)))
    if (ids.size && !await commit(ids)) throw new Error('Journal unavailable')
    if (ids.size !== batch.length) throw new Error('Incomplete acknowledgement')
    count += ids.size
  }
  return count
}

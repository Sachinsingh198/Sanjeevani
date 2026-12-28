// Estimate stock from logged use only. Omitted days are unknown, never inferred doses.
export function supplyDays(item, count, today) {
  const end = Date.parse(today)
  const taken = item.movements
    .filter((m) => m.action === 'taken' && m.amount > 0)
    .map((m) => {
      const time = new Date(m.at)
      return { day: Date.UTC(time.getFullYear(), time.getMonth(), time.getDate()), amount: m.amount }
    })
    .filter((m) => m.day <= end && m.day > end - 14 * 86400000)
  if (new Set(taken.map((m) => m.day)).size < 3 || count <= 0) return null
  const span = 1 + (end - Math.min(...taken.map((m) => m.day))) / 86400000
  return Math.ceil((count * span) / taken.reduce((n, m) => n + m.amount, 0))
}

export function alertTime(date, lead, now) {
  if (!date) return null
  const due = new Date(date + 'T09:00:00')
  due.setDate(due.getDate() - lead)
  if (due <= now) {
    due.setTime(now.getTime())
    due.setDate(due.getDate() + 1)
    due.setHours(9, 0, 0, 0)
  }
  return due < new Date(date + 'T00:00:00') ? due.toISOString() : null
}

export const myVisits = (items, id) =>
  (items || []).filter(
    (r) =>
      r.mine &&
      (r.member || 'self') === id &&
      ['appointment', 'review', 'visit', 'callback'].includes(r.kind),
  )

export function newOpenings(watch, slots, clock) {
  if (!watch || watch.until <= clock) return []
  return slots.filter(
    (s) =>
      !s.mine &&
      s.doctor === watch.doctor &&
      Date.parse(s.when) > clock &&
      Date.parse(s.reviewed || s.created) > watch.since,
  )
}

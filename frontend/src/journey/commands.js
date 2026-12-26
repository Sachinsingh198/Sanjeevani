const digits = (text) =>
  text
    .trim()
    .toLowerCase()
    .replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 2406))
    .replace(/[.!।]$/, '')
export function slotNumber(text) {
  const value = digits(text).replace(/^(?:option|slot|number|समय|विकल्प)\s+/, '')
  const names = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
  const hindi = ['एक', 'दो', 'तीन', 'चार', 'पाँच', 'छह', 'सात', 'आठ', 'नौ', 'दस']
  if (/^[1-9]\d?$/.test(value)) return Number(value)
  return Math.max(names.indexOf(value), hindi.indexOf(value)) + 1
}
export function reminderTime(text, base) {
  const match = digits(text).match(
    /^(?:(today|tomorrow|आज|कल)\s+)?(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*([ap]\.?\s?m\.?)?$/,
  )
  if (!match) return ''
  const [, day, h, m, period] = match
  let hour = Number(h)
  if (hour > 23 || Number(m) > 59 || (period && (hour < 1 || hour > 12)) || (!period && !m)) return ''
  if (period) hour = (hour % 12) + (period[0] === 'p' ? 12 : 0)
  const date = new Date(base)
  if (day === 'tomorrow' || day === 'कल') date.setDate(date.getDate() + 1)
  date.setHours(hour, Number(m || 0), 0, 0)
  if (date <= base || date.getHours() !== hour) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return (
    date.getFullYear() +
    '-' +
    pad(date.getMonth() + 1) +
    '-' +
    pad(date.getDate()) +
    'T' +
    pad(hour) +
    ':' +
    pad(date.getMinutes())
  )
}

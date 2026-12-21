// A journal belongs to a single account and family member on this device.
import { get, update } from 'idb-keyval'

export const blank = () => ({ facts: [], events: [], journeys: {} })
const bytes = new TextEncoder()
const random = size => crypto.getRandomValues(new Uint8Array(size))
const keyName = scope => 'sj-journal-v1/' + scope

export async function credentials(password, salt = random(16)) {
  const material = await crypto.subtle.importKey('raw', bytes.encode(password), 'PBKDF2', false, ['deriveKey'])
  const key = await crypto.subtle.deriveKey({ name:'PBKDF2', hash:'SHA-256', salt, iterations:600000 },
    material, { name:'AES-GCM', length:256 }, false, ['encrypt','decrypt'])
  return { key, salt }
}

export async function readJournal(scope, password) {
  const record = await get(keyName(scope))
  const version = record?.version || 0
  if (!record?.salt) return { data: record?.data || blank(), version }
  if (!password) return { locked:true }
  const auth = await credentials(password, record.salt)
  const content = await crypto.subtle.decrypt({ name:'AES-GCM', iv:record.iv, additionalData:bytes.encode(scope) },
    auth.key, record.content)
  return { auth, version, data:JSON.parse(new TextDecoder().decode(content)) }
}

export async function writeJournal(scope, data, auth, version) {
  let record = { data }
  if (auth) {
    const iv = random(12)
    const content = await crypto.subtle.encrypt({ name:'AES-GCM', iv, additionalData:bytes.encode(scope) },
      auth.key, bytes.encode(JSON.stringify(data)))
    record = { salt:auth.salt, iv, content }
  }
  // An older open tab must never overwrite newer edits or undo a lock.
  await update(keyName(scope), old => {
    if ((old?.version || 0) !== version) throw new Error('journal-changed')
    return { ...record, version:version+1 }
  })
}

function numeric(value) {
  return /^-?\d+(\.\d+)?$/.test(value.trim()) && Number.isFinite(Number(value))
}

export function validReading(item) {
  return !!(item.date && item.label.trim() && item.unit.trim() && numeric(item.value))
}

export function compareValues(earlier, later) {
  const norm = name => name.trim().toLowerCase().replace(/\s+/g, ' ')
  if (!norm(earlier.label) || norm(earlier.label) !== norm(later.label)) return 'test'
  if (!earlier.unit.trim() || earlier.unit.trim() !== later.unit.trim()) return 'unit'
  if (!earlier.date || !later.date || earlier.date >= later.date) return 'date'
  if (![earlier, later].every(validReading)) return 'value'
  return Number((Number(later.value) - Number(earlier.value)).toPrecision(10))
}

export function speak(text, lang) {
  if (!window.speechSynthesis) return false
  speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = lang === 'en' ? 'en-IN' : 'hi-IN'
  speechSynthesis.speak(utterance)
  return true
}
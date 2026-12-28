import { credentials } from './journal.js'

const bytes = new TextEncoder()
const header = bytes.encode('SJ5J')
const binding = (scope) => bytes.encode('Sanjeevani journal backup v1/' + scope)

export async function archive(data, scope, password) {
  if (!scope || password.length < 10) throw Error('Backup password required')
  const { key, salt } = await credentials(password)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: binding(scope) },
    key,
    bytes.encode(JSON.stringify(data)),
  )
  return new Blob([header, salt, iv, encrypted], { type: 'application/octet-stream' })
}

export async function unpack(file, scope, password) {
  if (!scope || file.size < 48 || file.size > 64 * 1024 ** 2) throw Error('Invalid archive')
  const buffer = new Uint8Array(await file.arrayBuffer())
  if (!header.every((b, i) => buffer[i] === b)) throw Error('Unknown archive')
  const { key } = await credentials(password, buffer.slice(4, 20))
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: buffer.slice(20, 32), additionalData: binding(scope) },
    key,
    buffer.slice(32),
  )
  const data = JSON.parse(new TextDecoder().decode(plain))
  if (
    !Array.isArray(data.facts) ||
    !Array.isArray(data.events) ||
    !data.journeys ||
    (data.documents || []).some((d) => !/^data:(image\/(png|jpeg)|application\/pdf);base64,/.test(d.content))
  )
    throw Error('Invalid data')
  return data
}

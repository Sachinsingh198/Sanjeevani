const radians = Math.PI / 180
function distance(a, b) {
  return Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos(((a.lat + b.lat) * radians) / 2))
}
export function suggestedOrder(stops, points) {
  const homes = new Map(
    points.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng)).map((p) => [p.code, p]),
  )
  const pending = stops.filter((s) => !s.done)
  if (pending.length < 3 || pending.some((s) => !homes.has(s.code))) return null
  const cost = (a, b) => distance(homes.get(a.code), homes.get(b.code))
  const rest = pending.slice(1)
  const ordered = [pending[0]]
  while (rest.length) {
    const last = ordered.at(-1)
    rest.sort((a, b) => cost(last, a) - cost(last, b))
    ordered.push(rest.shift())
  }
  const length = (list) => list.slice(1).reduce((n, s, i) => n + cost(list[i], s), 0)
  if (length(ordered) >= length(pending)) return pending
  return ordered
}

export function applyOrder(all, stops, ordered) {
  const indices = stops.filter((s) => !s.done).map((s) => s.order)
  const changes = new Map(ordered.map((s, i) => [s.id, indices[i]]))
  return all.map((s) => (changes.has(s.id) ? { ...s, order: changes.get(s.id) } : s))
}

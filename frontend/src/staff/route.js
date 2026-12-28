const radians = Math.PI / 180
function distance(a, b) {
  return Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos(((a.lat + b.lat) * radians) / 2))
}
export function planAccess(stops, points, encounters, directory) {
  const norm = (text) => text?.trim().toLowerCase()
  return stops
    .filter((s) => !s.done)
    .map((s) => {
      const point = points.find((p) => p.code === s.code)
      const warnings = directory.filter(
        (r) => r.kind === 'road' && s.village && norm(r.place) === norm(s.village),
      )
      const priority = encounters.some(
        (e) => e.household === s.code && !e.followedUp && e.reviewOn && e.reviewOn <= s.date,
      )
      return {
        code: s.code,
        warnings,
        priority,
        steep: point?.terrain === 'steep',
        blocked: point?.terrain === 'blocked' || warnings.some((r) => r.access === 'Closed'),
      }
    })
}

export function suggestedOrder(stops, points, access = []) {
  const homes = new Map(
    points.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng)).map((p) => [p.code, p]),
  )
  const pending = stops.filter((s) => !s.done)
  if (pending.length < 3 || pending.some((s) => !homes.has(s.code))) return null
  const constraints = new Map(access.map((a) => [a.code, a]))
  if (access.some((a) => a.blocked)) return null
  const priority = (s) => Number(!!constraints.get(s.code)?.priority)
  const cost = (a, b) => {
    const target = constraints.get(b.code)
    return (
      distance(homes.get(a.code), homes.get(b.code)) *
      (target?.steep ? 2 : 1) *
      (target?.warnings.length ? 2 : 1)
    )
  }
  const rest = pending.slice(1)
  const ordered = [pending[0]]
  while (rest.length) {
    const last = ordered.at(-1)
    rest.sort((a, b) => priority(b) - priority(a) || cost(last, a) - cost(last, b))
    ordered.push(rest.shift())
  }
  const length = (list) => list.slice(1).reduce((n, s, i) => n + cost(list[i], s), 0)
  if (!access.some((a) => a.priority || a.steep || a.warnings.length) && length(ordered) >= length(pending))
    return pending
  return ordered
}

export function applyOrder(all, stops, ordered) {
  const indices = stops.filter((s) => !s.done).map((s) => s.order)
  const changes = new Map(ordered.map((s, i) => [s.id, indices[i]]))
  return all.map((s) => (changes.has(s.id) ? { ...s, order: changes.get(s.id) } : s))
}

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { archive, unpack } from '../src/journey/journalArchive.js'
import { myVisits, newOpenings, alertTime, supplyDays } from '../src/journey/planning.js'
import { planAccess, suggestedOrder } from '../src/staff/route.js'

test('journal backup round trip is scoped, password protected and integrity checked', async () => {
  const data = {
    events: [{ kind: 'diary', title: 'private note' }],
    journeys: {},
    facts: [],
    documents: [{ content: 'data:image/png;base64,AA==' }],
  }
  const pass = 'fixture-password'
  const file = await archive(data, '8/self', pass)
  assert.ok(!(await file.text()).includes('private note'))
  assert.deepEqual(await unpack(file, '8/self', pass), data)
  await assert.rejects(unpack(file, '8/other', pass))
  await assert.rejects(unpack(file, '9/self', pass))
  await assert.rejects(unpack(file, '8/self', 'different password'))
  await assert.rejects(unpack(file.slice(0, -1), '8/self', pass))
})

test('stock estimates require recent distinct logged days and exclude skipped doses and refills', () => {
  const movements = ['02', '03', '04'].map((day) => ({
    at: '2026-12-' + day + 'T10:00:00',
    amount: 2,
    action: 'taken',
  }))
  assert.equal(supplyDays({ movements: movements.slice(1) }, 10, '2026-12-04'), null)
  for (const action of ['skip', 'refill']) movements.push({ ...movements[0], action, amount: 100 })
  assert.equal(supplyDays({ movements }, 10, '2026-12-04'), 5)
  assert.equal(supplyDays({ movements }, 10, '2026-12-28'), null)
  const now = new Date(2026, 11, 1, 18)
  assert.equal(new Date(alertTime('2026-12-10', 3, now)).getDate(), 7)
  assert.equal(alertTime('2026-12-02', 30, now), null)
})

test('a waiting list sees newly published and reopened times for that doctor only', () => {
  const now = Date.now(),
    watch = { doctor: 9, since: now - 5000, until: now + 20000 }
  const row = {
    doctor: 9,
    when: new Date(now + 50000).toISOString(),
    created: new Date(now - 6000).toISOString(),
  }
  const reopened = { ...row, reviewed: new Date(now - 1000).toISOString() }
  assert.deepEqual(
    newOpenings(watch, [row, reopened, { ...reopened, doctor: 5 }, { ...reopened, mine: true }], now),
    [reopened],
  )
  assert.deepEqual(newOpenings(watch, [reopened], watch.until), [])
  assert.deepEqual(
    myVisits(
      [
        { mine: true, kind: 'appointment' },
        { mine: false, member: 'a', kind: 'visit' },
        { mine: true, kind: 'share', member: 'a' },
      ],
      'a',
    ),
    [],
  )
})

test('route honors closures, terrain and explicit follow-up links', () => {
  const stops = ['A', 'B', 'C'].map((code) => ({ code, village: code, date: '2026-12-02' }))
  const pins = [0, 1, 1.5].map((lng, i) => ({
    code: stops[i].code,
    lat: 30,
    lng,
    terrain: i === 1 ? 'steep' : 'normal',
  }))
  const check = [{ household: 'B', reviewOn: '2026-12-01' }]
  const order = (visits, dir = []) => suggestedOrder(stops, pins, planAccess(stops, pins, visits, dir))
  assert.equal(order([])[1].code, 'C')
  assert.equal(order(check)[1].code, 'B')
  assert.equal(order(check, [{ kind: 'road', place: ' b ', access: 'Closed' }]), null)
})

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { slotNumber, reminderTime } from '../src/journey/commands.js'
import { applyOrder, suggestedOrder } from '../src/staff/route.js'
import { evaluatePosture, trackHold } from '../src/lib/poseDetection.js'

test('voice commands only prefill unambiguous options and future times', () => {
  assert.equal(slotNumber('Option three.'), 3)
  assert.equal(slotNumber('विकल्प २'), 2)
  assert.equal(slotNumber('one or two'), 0)
  const base = new Date(2026, 11, 31, 16)
  assert.equal(reminderTime('Tomorrow 6 PM', base), '2027-01-01T18:00')
  assert.equal(reminderTime('कल १८:३०', base), '2027-01-01T18:30')
  for (const input of ['6', '09:45', '13 pm', 'tomorrow 19:60', '25:30', '5 pm or 6 pm']) {
    assert.equal(reminderTime(input, base), '')
  }
})

test('route suggestions keep visited and unrelated stops intact', () => {
  const stops = ['A', 'B', 'C', 'D'].map((code, order) => ({ id: code, code, order, done: order === 1 }))
  const all = [...stops, { id: 'other', order: 4 }]
  const pins = [0, 1, 3, 2].map((lng, i) => ({ code: stops[i].code, lat: 30, lng }))
  assert.equal(suggestedOrder(stops, pins.slice(0, 3)), null)
  const ordered = suggestedOrder(stops, pins)
  assert.deepEqual(
    ordered.map((s) => s.code),
    ['A', 'D', 'C'],
  )
  assert.deepEqual(
    applyOrder(all, stops, ordered).map((s) => s.order),
    [0, 1, 3, 2, 4],
  )
  assert.deepEqual(
    all.map((s) => s.order),
    [0, 1, 2, 3, 4],
  )
})

test('uncertain joints and abrupt movement never earn hold time', () => {
  const points = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.69 }))
  const pose = evaluatePosture(points, 'tadasana')
  assert.equal(pose.reason, 'signal')
  assert.equal(pose.isReady, false)
  const frame = { isReady: true, anchors: [[0.3, 0.2]] }
  let state
  for (let i = 0; i <= 1000; i += 100) state = trackHold(state, frame, i)
  assert.equal(state.elapsed, 100)
  const moved = trackHold(state, { ...frame, anchors: [[0.47, 0.21]] }, 1100)
  assert.equal(moved.elapsed, 0)
  assert.equal(moved.steady, false)
})

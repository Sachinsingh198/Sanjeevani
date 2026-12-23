import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mergeVisits, needsReview, classifyEncounterTier } from '../src/staff/visits.js'

test('restoring server visits preserves local changes and adds each saved visit once', () => {
  const current = [
    { id: 'a', synced: false, followedUp: true },
    { id: 'b', synced: true },
  ]
  const saved = [
    { id: 'a', followedUp: false },
    { id: 'b', followedUp: true },
    { id: 'c', synced_at: '2026-01-01' },
  ]
  const result = mergeVisits(current, saved)
  assert.equal(result[0].synced, false)
  assert.equal(result[0].followedUp, true)
  assert.equal(result[1].followedUp, true)
  assert.equal(result[2].synced, true)
  assert.deepEqual(mergeVisits(result, saved), result)
})

test('manual priority is a floor and dated green visits are included in follow-ups', () => {
  assert.equal(classifyEncounterTier('Review', 98, 98, 'Red'), 'Red')
  assert.equal(classifyEncounterTier('Review', 98, 98, 'Yellow'), 'Yellow')
  assert.equal(classifyEncounterTier('vomiting', 98, 98, 'Red'), 'Red')
  assert.equal(needsReview({ tier: 'Green', reviewOn: '2027-01-12' }), true)
  assert.equal(needsReview({ tier: 'Red', followedUp: true }), false)
})

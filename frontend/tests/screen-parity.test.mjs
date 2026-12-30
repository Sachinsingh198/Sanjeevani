import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {evaluateLocalRedFlags} from '../src/lib/localTriageFallback.js'

const rows = JSON.parse(readFileSync(new URL('../../backend/evals/screen_cases.json',import.meta.url),'utf8'))
for (const row of rows) {
  test('Offline routing · '+row.id, () => {
    const result = evaluateLocalRedFlags(row.text, row.age)
    assert.equal(result.kind,row.expected)
    assert.equal(result.isRed,row.expected === 'emergency')
  })
}

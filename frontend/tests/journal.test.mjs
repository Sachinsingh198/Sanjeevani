import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compareValues } from '../src/journey/journal.js'

const a = {label:'Example',value:'3.4',unit:'mg',date:'2025-01-05'}
const b = {...a,label:' example ',value:'3.1',date:'2025-01-06'}
test('compare two confirmed readings in the same units', () => {
  assert.equal(compareValues(a,b),-.3)
  assert.equal(compareValues(a,{...b,value:'3.4'}),0)
})
test('do not infer units, chronology or ambiguous measurements', () => {
  for (const unit of ['','Mg','mg/dL']) assert.equal(compareValues(a,{...b,unit}),'unit')
  assert.equal(compareValues(a,{...b,label:'Other'}),'test')
  assert.equal(compareValues(a,a),'date')
  assert.equal(compareValues(b,a),'date')
  for (const value of ['<2','3,4','3?','', 'NaN']) assert.equal(compareValues(a,{...b,value}),'value')
})

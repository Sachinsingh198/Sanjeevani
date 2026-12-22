import test from 'node:test'
import assert from 'node:assert/strict'
import { activeCases, forMember, matchCommand, uploadEncounters, moveStock, remaining } from '../src/journey/care.ts'

test('inventory movements never subtract a skipped dose or exceed stock', () => {
  const initial = {initial:3,movements:[]}
  const step = (item,action,amount) => moveStock(item,{action,amount,at:'2026-01-01'})
  const after = step(step(initial,'skip',2),'taken',2)
  assert.equal(remaining(initial),3)
  assert.equal(remaining(after),1)
  assert.equal(step(after,'taken',2),after)
  assert.equal(step(after,'refill',-1),after)
  assert.equal(remaining(step(after,'refill',3)),4)
})
test('legacy reminders stay with self and child reminders are independent', () => {
  const old = {status:'active',next_due_at:'2026-02-01'}
  const child = {...old,meta:{memberId:'child'}}
  const rows = [old,child,{...child,status:'completed'}]
  assert.deepEqual(forMember(rows,'self'),[old])
  assert.deepEqual(forMember(rows,'child'),[child])
})
test('active recovery continues until explicitly closed', () => {
  const plan = {id:'case',kind:'consult'}
  const event = {kind:'followup',followUpOf:'case',outcome:'better'}
  assert.deepEqual(activeCases([event,plan]),[plan])
  assert.deepEqual(activeCases([{...event,outcome:'resolved'},event,plan]),[])
})
test('voice navigation rejects ambiguous requests', () => {
  assert.equal(matchCommand('दवाई'),'/care/cabinet')
  assert.equal(matchCommand('find a hospital'),'/care/nearby')
  assert.equal(matchCommand('family and medicine'),null)
  assert.equal(matchCommand('hello'),null)
})

test('interrupted field uploads resume from acknowledged batches only', async () => {
  const rows = ['a','b','c'].map(id => ({id,synced:false}))
  const commit = ids => {
    for (const row of rows) if (ids.has(row.id)) row.synced = true
    return true
  }
  await assert.rejects(uploadEncounters(rows,async batch => {
    if (batch[0].id === 'c') throw Error('offline')
    return {ids:['a','b','c']}
  },commit,2))
  assert.deepEqual(rows.map(x => x.synced),[true,true,false])
  assert.equal(await uploadEncounters(rows,async batch => {
    assert.deepEqual(batch.map(r => r.id),['c'])
    return {ids:['c']}
  },commit),1)
})

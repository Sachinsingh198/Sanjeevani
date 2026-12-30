import test from 'node:test'
import assert from 'node:assert/strict'
import axios from 'axios'
import { getActiveFamilyMember, saveFamilyMember } from '../src/lib/familyStore.js'
import { processOfflineConsultation } from '../src/lib/offlineTriageEngine.js'
import { queueOfflineChat, getPendingSyncCounts, syncAllPendingData } from '../src/lib/offlineSyncManager.js'
import { deliverBrowserReminder, canFireBrowserNotification } from '../src/lib/notificationEngine.js'

const store = new Map()
globalThis.localStorage = {
  getItem: key => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: key => store.delete(key),
}
globalThis.window = new EventTarget()

test('a saved child aged zero triggers the infant rule, a blank age stays unknown', () => {
  store.clear()
  const user = { id: 42 }
  for (const age of [0, '0', '', undefined]) {
    saveFamilyMember({ id: 'baby', name: 'Test', age, relationship: 'child' }, user, null, {setActive:true})
    const saved = getActiveFamilyMember(user)
    const infant = age === 0 || age === '0'
    assert.equal(saved.age, infant ? 0 : undefined)
    assert.equal(saved.isPediatric, infant)
    assert.equal(processOfflineConsultation('I have fever', [], null, [], saved.age).tier,
      infant ? 'Red' : 'NOT_ASSESSED')
  }
})

test('offline sync acknowledges individual turns and retains new turns during upload', async t => {
  store.clear()
  localStorage.setItem('sanjeevani_user_profile', JSON.stringify({id:42}))
  localStorage.setItem('sanjeevani_token', 'fixture')
  Object.defineProperty(navigator, 'onLine', {value:true, configurable:true})
  const queue = id => queueOfflineChat({conversation_id:'one', turn_id:id, tier:'Red',
    reply_text:'Emergency guidance', raw_user_message:'I cannot breathe'}, {member_id:'fam-7',member_name:'Example',village:'Ward'})
  queue('a')
  queue('b')
  queue('b')
  assert.equal(getPendingSyncCounts().chat, 2)
  t.mock.method(axios, 'get', async () => ({}))
  const post = t.mock.method(axios, 'post', async () => {
    queue('c')
    return {data:{synced_count:1, synced_ids:['one'], synced_turn_ids:['a']}}
  })
  assert.equal((await syncAllPendingData()).syncedCount, 1)
  const sent = post.mock.calls[0].arguments[1].consultations
  assert.deepEqual(sent.map(c => c.turn_id), ['a','b'])
  assert.deepEqual([sent[0].member_id,sent[0].member_name,sent[0].village], ['fam-7','Example','Ward'])
  assert.equal(sent[0].reply_text, 'Emergency guidance')
  assert.deepEqual(JSON.parse(store.get('sj-chat-v2/42')).map(c=>c.turn_id), ['b','c'])
})

test('denied or failed browser delivery leaves an occurrence eligible for retry', async () => {
  store.clear()
  const due = {id:77, status:'active', category:'medicine', schedule_kind:'once',
    next_due_at:new Date(Date.now()-60000).toISOString()}
  class Notice {
    static permission = 'denied'
    static fail = true
    constructor() { if (Notice.fail) throw Error('delivery failed') }
  }
  window.Notification = globalThis.Notification = Notice
  assert.equal(await deliverBrowserReminder(due), false)
  assert.equal(canFireBrowserNotification(due), true)
  Notice.permission = 'granted'
  assert.equal(await deliverBrowserReminder(due), false)
  assert.equal(canFireBrowserNotification(due), true)
  Notice.fail = false
  assert.equal(await deliverBrowserReminder(due), true)
  assert.equal(canFireBrowserNotification(due), false)
})

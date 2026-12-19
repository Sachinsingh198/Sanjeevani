import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const [, , base = 'http://127.0.0.1:5192', channel] = process.argv
const browser = await chromium.launch({channel})
const user = {id: 87, name: 'Fixture', role: 'patient'}
try {
  for (const width of [375, 1280]) {
    const page = await browser.newPage({serviceWorkers: 'block', viewport: {width, height: 840}})
    const errors = []
    page.on('pageerror', err => errors.push(err.message))
    await page.addInitScript(user => {
      localStorage.sanjeevani_token = 'fixture.' + btoa(JSON.stringify({sub:'fixture',exp:Date.now()/1000+3600})) + '.fixture'
      localStorage.sanjeevani_user_profile = JSON.stringify(user)
      localStorage.sanjeevani_ui_lang = 'en'
    }, user)
    const replies = [
      ['GENERAL', 'NOT_STARTED', 'Hello there', ['What can you do?']],
      ['CLINICAL', 'ACTIVE', 'How long has it lasted?', ['One day']],
      ['GENERAL', 'PAUSED', 'Happy to explain.', ['Resume consultation']],
      ['CLINICAL', 'ACTIVE', 'How long has it lasted?', ['One day']],
    ]
    await page.route('**/*', route => {
      const req = route.request(), url = new URL(req.url()), path = url.pathname
      if (url.origin === new URL(base).origin && !['xhr','fetch'].includes(req.resourceType())) return route.continue()
      if (path.endsWith('/auth/me')) return route.fulfill({json: user})
      if (path.endsWith('/health')) return route.fulfill({json: {status:'ok'}})
      if (path.endsWith('/chat/message/stream')) {
        const [conversation_mode, consultation_status, reply_text, quick_replies] = replies.shift()
        const clinical = conversation_mode === 'CLINICAL'
        const response = {conversation_id:req.postDataJSON().conversation_id, conversation_mode,
          consultation_status, reply_text, quick_replies, detected_language:'english',
          tier: clinical ? 'Green' : 'NOT_ASSESSED', phase: clinical ? 'CONSULTATION' : 'GREETING'}
        return route.fulfill({contentType:'text/event-stream', body: 'data: ' + JSON.stringify({type:'complete',response}) + '\n\n'})
      }
      return route.fulfill({json: []})
    })
    await page.goto(base + '/mitra/chat')
    const send = async text => {
      await page.locator('.chat-input').fill(text)
      await page.locator('.consult-composer button[type=submit]').click()
    }
    const chips = page.getByTestId('contextual-quick-replies')
    const controls = page.getByLabel('Consultation controls')
    await send('Hello')
    await chips.getByText('What can you do?').waitFor()
    assert.equal(await controls.count(), 0)
    assert.equal(await page.getByText(/tier green|green tier/i).count(), 0)
    await send('I have a headache')
    await controls.waitFor()
    await send('Who are you?')
    await chips.getByText('Resume consultation').click()
    await controls.waitFor()
    assert.equal(replies.length, 0)
    assert.deepEqual(errors, [])
    await page.close()
  }
  console.log('Mobile and desktop mode switching passed')
} finally {
  await browser.close()
}

// Usage: node tests/navigation.mjs http://127.0.0.1:5296 msedge [screenshot-directory]
import assert from 'node:assert/strict'
import process from 'node:process'
import { Buffer } from 'node:buffer'
import { chromium } from 'playwright'
import { AxeBuilder } from '@axe-core/playwright'

const [, , base = 'http://127.0.0.1:5173', channel, output] = process.argv
const browser = await chromium.launch({ channel })
const widths = [320, 375, 390, 768, 1024, 1440, 1920]
const token = 'fixture.' + Buffer.from(JSON.stringify({ sub:'fixture', exp:Date.now()/1000 + 3600 })).toString('base64') + '.fixture'
const user = { id:1, name:'Ananya', role:'patient' }
const errors = []
const dispatches = []
try {
  const context = await browser.newContext({ serviceWorkers:'block', reducedMotion:'no-preference' })
  const page = await context.newPage()
  page.setDefaultTimeout(9000)
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(() => {
    sessionStorage.sanjeevani_splash_seen = '1'
    localStorage.sanjeevani_ui_lang ||= 'en'
    localStorage.sanjeevani_reduced_motion ||= 'false'
    localStorage.theme ||= 'light'
  })
  await page.route('**/*', route => {
    const req = route.request()
    const url = new URL(req.url())
    if (url.origin === base && !['xhr','fetch'].includes(req.resourceType())) return route.continue()
    if (url.hostname.startsWith('fonts.')) return route.continue()
    const path = url.pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json:user })
    if (path.endsWith('/auth/captcha')) return route.fulfill({ json:{ captcha_id:'fixture', svg_data_uri:'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>' } })
    if (path.endsWith('/auth/login')) return route.fulfill({ json:{ access_token:token, user } })
    if (path.endsWith('/health')) return route.fulfill({ json:{ status:'ok' } })
    if (path.endsWith('/activity/emergency-dispatch')) {
      dispatches.push(req.postDataJSON().source)
      return route.fulfill({ json:{ success:true } })
    }
    return route.fulfill({ status:503, json:{ detail:'Offline test' } })
  })
  const visit = async (path, expected = path) => {
    await page.goto(base + path, {waitUntil:'domcontentloaded'})
    await page.locator('[data-route="' + expected + '"]').waitFor({state:'attached'})
    await page.locator('main [role=status][aria-label="Loading page content"]').waitFor({state:'hidden'})
  }
  const size = async width => {
    await page.setViewportSize({width,height:width < 500 ? 844 : 900})
    await page.waitForFunction(() => {
      const compact = !matchMedia('(min-width: ' + 62 * Math.max(1, Number(localStorage.sanjeevani_text_scale)) + 'em)').matches
      return Boolean(document.querySelector(compact ? '.nav-bottom' : '.nav-primary'))
    })
  }
  const shot = async name => {
    if (!output) return
    await page.waitForTimeout(320)
    await page.screenshot({path:output+'/'+name+'.png'})
  }
  const audit = async selector => {
    const result = await new AxeBuilder({page}).include(selector).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze()
    for (const v of result.violations) errors.push([selector, v.id, v.nodes.map(n => n.target)])
  }
  const dismiss = async () => {
    await page.keyboard.press('Escape')
    await page.locator('.nav-panel').waitFor({state:'hidden'})
  }
  const sos = async () => {
    await page.locator('.nav-sos').click()
    const modal = page.getByRole('dialog')
    await modal.getByText(/Safe Demo Routing/).waitFor()
    assert.equal(await modal.locator('a[href="tel:108"]').count(),0)
    await page.keyboard.press('Escape')
    await modal.waitFor({state:'hidden'})
  }
  await visit('/')
  await page.locator('.hero-actions').waitFor()
  await page.evaluate(() => document.fonts.ready)
  await size(1440)
  await shot('desktop')
  await audit('.care-header')
  await sos()
  const explore = page.locator('.nav-primary button').last()
  await explore.focus()
  await page.keyboard.press('ArrowDown')
  await page.locator('[role=menuitem]:focus').waitFor()
  await shot('explore')
  await audit('.nav-panel')
  await page.keyboard.press('ArrowDown')
  await page.locator('[role=menuitem]:focus').filter({hasText:'Wellness'}).waitFor()
  await dismiss()
  await page.locator('.nav-primary button:focus').waitFor()
  await page.locator('.nav-language').click()
  await page.locator('[role=menuitemradio][lang=hi]').click()
  await page.locator('html[lang=hi]').waitFor()
  await page.locator('.nav-tools button[aria-haspopup=dialog]').click()
  for (let i=0; i<4; i++) await page.locator('.nav-scale button').last().click()
  await page.waitForFunction(() => localStorage.sanjeevani_text_scale === '1.4')
  await page.locator('.nav-sheet [role=switch]').first().click()
  await page.locator('html.dark').waitFor()
  await dismiss()
  for (const lang of ['hi','en']) {
    for (const scale of [1.4,1]) {
      await page.evaluate(([lang,scale]) => {
        localStorage.sanjeevani_ui_lang = lang
        localStorage.sanjeevani_text_scale = scale
      }, [lang,scale])
      await visit('/')
      await page.locator('.hero-actions').waitFor()
      await page.evaluate(() => document.fonts.ready)
      for (const width of widths) {
        await size(width)
        const issues = await page.evaluate(() => [...document.querySelectorAll('.care-header,.nav-inner,.nav-tab,.nav-tools,.nav-bottom,.nav-brand')]
          .filter(el => el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > innerWidth + 1 || el.clientHeight < 48)
          .map(el => [el.className,el.clientWidth,el.scrollWidth,el.clientHeight]))
        if (issues.length) errors.push({lang,scale,width,issues})
        if (width===390 && lang==='hi' && scale===1) await shot('mobile-hi')
        if (width===1440 && lang==='hi' && scale===1.4) await shot('large-hi')
      }
    }
  }
  console.log('Layout matrix complete', errors)
  await size(320)
  await audit('.nav-bottom')
  await sos()
  const menu = page.locator('.nav-tools button[aria-haspopup=dialog]')
  await menu.click()
  await page.locator('.nav-sheet [role=switch]').nth(1).click()
  await page.locator('html.high-contrast').waitFor()
  await page.locator('.nav-sheet [role=switch]').nth(2).click()
  await page.locator('html.reduce-motion').waitFor()
  await audit('.nav-sheet')
  await page.locator('.nav-languages button').first().click()
  await page.locator('html[lang=hi]').waitFor()
  await page.locator('.nav-languages button').nth(1).click()
  await page.locator('.nav-sheet [role=switch]').nth(1).click()
  await page.getByTestId('navbar-notification-bell').click()
  await page.getByRole('dialog',{name:'Live Health Reminders'}).waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('dialog').waitFor({state:'hidden'})
  await size(390)
  await page.locator('.nav-bottom .nav-tab').nth(1).click()
  await shot('ai-sheet')
  await page.locator('.nav-sheet a[href="/mitra/saathi"]').click()
  await page.waitForURL('**/login')
  await page.locator('#login-identifier').fill('fixture')
  await page.locator('#login-password').fill('fixture')
  await page.locator('#login-captcha-input').fill('3')
  await page.locator('form button[type=submit]').first().click()
  await page.waitForURL('**/mitra/saathi')
  await page.locator('.nav-bottom button[aria-current]').waitFor()
  await page.locator('.nav-bottom a[href="/mitra/chat"]').click()
  await page.locator('.consult-composer').waitFor()
  // Chat reserves the bottom edge for its composer instead of the mobile tab bar.
  assert.equal(await page.locator('.nav-bottom').count(), 0)
  const composer = await page.locator('.consult-composer').boundingBox()
  assert(composer.y >= 0 && composer.y + composer.height <= page.viewportSize().height + 1)
  await shot('consult')
  await size(1440)
  await page.locator('.nav-primary a[href="/mitra"]').click()
  await page.locator('.care-panel, .flow-panel').first().waitFor()
  await shot('dashboard')
  await page.locator('.nav-avatar').click()
  await page.getByRole('menuitem',{name:'Sign out'}).click()
  await page.waitForURL(base+'/')
  assert.equal(await page.evaluate(() => localStorage.getItem('sanjeevani_token')),null)
  await visit('/profile','/login')
  for (const role of ['patient','asha','admin']) {
    user.role = role
    await page.evaluate(({token,user}) => {
      localStorage.sanjeevani_token = token
      localStorage.sanjeevani_user_profile = JSON.stringify(user)
    }, { token,user })
    await visit('/admin')
    if (role!=='admin') await page.getByText('Access Restricted').waitFor()
    await visit('/asha')
    if (role==='patient') await page.getByText('Access Restricted').waitFor()
    assert.equal(await page.locator('.nav-brand').getAttribute('href'),'/')
    await page.locator('.nav-brand').click()
    await page.waitForURL(base+'/')
    await page.locator('.horizon').waitFor()
  }
  const aliases = {
    '/patient':'/mitra', '/patient/chat':'/mitra/chat', '/patient/screen':'/mitra/screen',
    '/patient/wellness':'/mitra/wellness','/patient/wellness/yoga':'/mitra/wellness',
    '/patient/meditation':'/mitra/meditation','/patient/yoga':'/mitra/yoga',
    '/patient/saathi':'/mitra/saathi','/patient/saathi/chat':'/mitra/saathi',
    '/patient/companion':'/mitra/saathi','/patient/companion/chat':'/mitra/saathi',
    '/mitra/companion':'/mitra/saathi','/mitra/companion/chat':'/mitra/saathi','/missing-route':'/',
  }
  for (const [from,to] of Object.entries(aliases)) await visit(from,to)
  for (const path of ['/design-system','/care-agent','/mitra/care-agent','/mitra/wellness/yoga','/mitra/saathi/stories']) await visit(path)
  assert.deepEqual(dispatches,['navbar_sos','navbar_sos'])
  assert.deepEqual(errors,[])
  console.log('Navigation checks passed')
} finally {
  await browser.close()
}

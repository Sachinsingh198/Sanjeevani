import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import process from 'node:process'

const [, , base, channel, folder] = process.argv
const browser = await chromium.launch({ channel })
const errors = []
let application = { status: 'new' }
async function setup(admin = false) {
  const page = await browser.newPage({ viewport: { width: 375, height: 812 }, serviceWorkers: 'block' })
  const user = admin
    ? { name: 'Reviewer', id: 75, role: 'admin' }
    : { name: 'Tara Shah', id: 74, role: 'patient' }
  const token =
    'fixture.' + btoa(JSON.stringify({ sub: String(user.id), exp: Date.now() / 1000 + 3600 })) + '.fixture'
  await page.addInitScript(
    ({ user, token, admin }) => {
      sessionStorage.sanjeevani_splash_seen = '1'
      localStorage.sanjeevani_ui_lang = 'en'
      if (admin) {
        localStorage.sanjeevani_token = token
        localStorage.sanjeevani_user_profile = JSON.stringify(user)
      }
    },
    { user, token, admin },
  )
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/*', (route) => {
    const req = route.request()
    const url = new URL(req.url())
    if (url.origin === base && !['xhr', 'fetch'].includes(req.resourceType())) return route.continue()
    const path = url.pathname
    const reply = (json) => route.fulfill({ json })
    if (path === '/auth/me') return reply(user)
    if (path === '/auth/captcha')
      return reply({
        captcha_id: 'fixture',
        svg_data_uri: 'data:image/svg+xml,%3Csvg%20xmlns%3D%22http://www.w3.org/2000/svg%22/%3E',
      })
    if (path === '/auth/login') return reply({ access_token: token, user })
    if (path === '/community/inbox') return reply({ clinician: application.status === 'approved', items: [] })
    if (path === '/clinic/application') {
      if (req.method() === 'POST')
        application = {
          ...req.postDataJSON(),
          uid: user.id,
          account_name: user.name,
          status: 'pending',
          revision: '1',
          submitted: new Date().toISOString(),
        }
      return reply(application)
    }
    if (path === '/clinic/applications') return reply([application])
    if (path === '/clinic/applications/74') {
      const body = req.postDataJSON()
      if (body.action === 'approve') {
        assert.ok(body.identity_checked && body.registration_checked && body.reference)
        application = { ...application, status: 'approved', revision: '2' }
      } else {
        assert.ok(body.feedback)
        application = { ...application, status: 'revoked', revision: '3', feedback: body.feedback }
      }
      return reply(application)
    }
    return reply([])
  })
  const visit = (path) => page.goto(base + path, { waitUntil: 'domcontentloaded' })
  const see = (text) => page.getByText(text, { exact: true }).first().waitFor()
  const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
  const shot = async (label) => {
    await page.waitForTimeout(250)
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2),
      label + ' overflow',
    )
    if (folder) {
      await page.getByText('Welcome back, Tara Shah!', { exact: true }).waitFor({ state: 'hidden' })
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: folder + '/' + label + '.png', fullPage: true })
    }
  }
  return { page, visit, see, click, shot }
}
try {
  const dr = await setup()
  await dr.visit('/doctor')
  await dr.page.waitForURL('**/doctor/login')
  await dr.see('Doctor login')
  await dr.page.getByRole('link', { name: /Register as a doctor/ }).click()
  await dr.see('Doctor registration')
  await dr.shot('doctor-registration')
  await dr.page.getByRole('link', { name: 'Already have an account? Sign in' }).click()
  await dr.page.locator('#login-identifier').fill('example')
  await dr.page.locator('#login-password').fill('fictional')
  await dr.page.locator('#login-captcha-input').fill('4')
  await dr.click('Sign In')
  await dr.see('Verification required')
  await dr.page.getByLabel('Issuing medical council').fill('Example medical council')
  await dr.page.getByLabel('Registration number').fill('EX-123')
  await dr.page.getByLabel('Medical qualification').fill('MBBS')
  await dr.page.getByLabel('Clinic or hospital').fill('Valley Clinic')
  await dr.page.locator('.dr-check input').check()
  await dr.shot('doctor-application')
  await dr.click('Submit for review')
  await dr.see('Awaiting review')
  const admin = await setup(true)
  await admin.visit('/admin?tab=doctors')
  await admin.click('Verify credentials')
  await admin.shot('doctor-review')
  await admin.click('Approve')
  assert.equal(application.status, 'pending')
  await admin.page.locator('input[name=identity]').check()
  await admin.page.locator('input[name=registration]').check()
  await admin.page.locator('input[name=reference]').fill('Example verification')
  await admin.click('Approve')
  await admin.click('Approved · 1')
  await dr.visit('/doctor')
  await dr.see('Set availability')
  await admin.click('Revoke access')
  await admin.page.locator('textarea[name=feedback]').fill('Confirm current details')
  await admin.click('Revoke access')
  await admin.see('Revoked · 1')
  await dr.visit('/doctor')
  await dr.see('Confirm current details')
  await dr.see('Resubmit application')
  assert.deepEqual(errors, [])
  console.log('Doctor login, credentials, mandatory checks, approval and revocation passed')
} catch (e) {
  for (const ctx of browser.contexts())
    for (const p of ctx.pages()) console.error(p.url(), (await p.locator('body').innerText()).slice(0, 650))
  throw e
} finally {
  await browser.close()
}

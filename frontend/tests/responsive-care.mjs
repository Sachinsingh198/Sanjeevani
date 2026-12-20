// Run with Vite running. Pass a local URL and optionally a Playwright browser channel.
import assert from 'node:assert/strict'
import process from 'node:process'
import { chromium } from 'playwright'

const [, , base = 'http://127.0.0.1:5173', channel] = process.argv
const browser = await chromium.launch({ channel })
try {
  const page = await browser.newPage({ reducedMotion: 'no-preference' })
  await page.addInitScript(() => {
    localStorage.sanjeevani_ui_lang = 'en'
    localStorage.sanjeevani_reduced_motion = 'false'
  })
  await page.goto(base)
  await page.waitForSelector('.hero-actions')
  const hasBirds = () => document.querySelector('.valley canvas')
    .getContext('2d').getImageData(0, 0, 1350, 870).data.some(value => value)
  await page.waitForFunction(hasBirds, null, { polling: 250 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForSelector('html.reduce-motion')
  assert.equal(await page.evaluate(hasBirds), false)
  await page.locator('.hero-actions a').first().click()
  await page.waitForURL('**/login')
  assert.equal(await page.evaluate(() => history.state.usr.careTool), '/mitra/chat?voice=true')
  await page.locator('.auth-switch button').last().click()
  await page.locator('.auth-switch button[aria-selected=true] .lucide-mail-check').waitFor()
  await page.getByText('Watch guides without signing in').click()
  await page.locator('#video-walkthroughs button[aria-pressed]').nth(2).click()
  assert.equal(await page.locator('.stage a').first().getAttribute('href'), '/mitra/screen')

  for (const scale of [1, 1.4]) {
    await page.evaluate(value => { localStorage.sanjeevani_text_scale = value }, scale)
    await page.goto(base)
    await page.waitForSelector('.hero-actions')
    await page.evaluate(() => document.fonts.ready)
    for (const width of [320, 390, 640, 768, 900, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 800 })
      // React swaps the navigation after the media query change event.
      await page.waitForFunction(scale => {
        const desktop = matchMedia('(min-width: ' + 62 * scale + 'em)').matches
        return document.querySelector(desktop ? '.nav-primary' : '.nav-bottom')
      }, scale)
      const sizes = await page.evaluate(() => [
        document.documentElement.scrollWidth, document.querySelector('header').scrollWidth,
      ])
      assert.deepEqual(sizes, [width, width], `Overflow at ${width}px, scale ${scale}`)
    }
  }
} finally {
  await browser.close()
}

// node marketing/instagram/render.cjs  → slides.html to 01.jpg …, coaching.html to coaching-01.jpg …, at 2160x2700
const path = require('path')
const { pathToFileURL } = require('url')
const { chromium } = require('playwright')

;(async () => {
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 2 })
  for (const [file, prefix] of [['slides.html', ''], ['coaching.html', 'coaching-']]) {
    await page.goto(pathToFileURL(path.join(__dirname, file)).href, { waitUntil: 'networkidle' })
    await page.evaluate(() => document.fonts.ready)
    const slides = await page.locator('.slide').all()
    for (const [i, s] of slides.entries()) {
      await s.screenshot({ path: path.join(__dirname, `${prefix}${String(i + 1).padStart(2, '0')}.jpg`), type: 'jpeg', quality: 92 })
    }
  }
  await browser.close()
})()

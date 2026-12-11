// node marketing/instagram/render.cjs  → 01.jpg … 06.jpg at 2160x2700
const path = require('path')
const { pathToFileURL } = require('url')
const { chromium } = require('playwright')

;(async () => {
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 2 })
  await page.goto(pathToFileURL(path.join(__dirname, 'slides.html')).href, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  const slides = await page.locator('.slide').all()
  for (const [i, s] of slides.entries()) {
    await s.screenshot({ path: path.join(__dirname, `${String(i + 1).padStart(2, '0')}.jpg`), type: 'jpeg', quality: 92 })
  }
  await browser.close()
})()

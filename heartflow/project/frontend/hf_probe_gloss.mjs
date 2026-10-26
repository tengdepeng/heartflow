import { chromium } from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs'

const BASE = process.env.HF_PORT ? `http://localhost:${process.env.HF_PORT}` : 'http://localhost:1010'
const errors = []
const browser = await chromium.launch({
  executablePath: 'C:/Users/tengxiaosu/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe',
})
const page = await browser.newPage({ viewport: { width: 430, height: 900 } })
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message))

await page.goto(`${BASE}/#/seasonal`, { waitUntil: 'networkidle' })
await page.waitForSelector('.agp', { timeout: 20000 })
await page.waitForTimeout(1200)

const res = await page.evaluate(() => {
  const root = document.querySelector('.agp')
  if (!root) return { exists: false }
  return {
    exists: true,
    total: (root.querySelector('.agp-total') || {}).textContent?.trim(),
    chips: [...root.querySelectorAll('.agp-chip')].map((c) => c.textContent.trim()),
    defaultItems: root.querySelectorAll('.agp-item').length,
  }
})

// 展开首个术语
await page.click('.agp-term')
await page.waitForTimeout(250)
const opened = await page.evaluate(() => {
  const t = document.querySelector('.agp-text')
  const btn = document.querySelector('.agp-term')
  return {
    hasText: !!t,
    len: t ? t.textContent.trim().length : 0,
    head: t ? t.textContent.trim().slice(0, 24) : '',
    aria: btn ? btn.getAttribute('aria-expanded') : null,
  }
})

// 切到「全部」（356）
await page.click('[data-test="agp-cat-all"]')
await page.waitForTimeout(400)
const allItems = await page.evaluate(() => document.querySelectorAll('.agp-item').length)

// 切到「神煞」（192）
await page.click('[data-test="agp-cat-shensha"]')
await page.waitForTimeout(400)
const shenshaItems = await page.evaluate(() => document.querySelectorAll('.agp-item').length)

// 搜索命中
await page.fill('.agp-search', '青龙')
await page.waitForTimeout(350)
const search = await page.evaluate(() => ({
  n: document.querySelectorAll('.agp-item').length,
  first: (document.querySelector('.agp-name') || {}).textContent?.trim(),
}))

// 空结果
await page.fill('.agp-search', 'zzz不存在')
await page.waitForTimeout(350)
const empty = await page.evaluate(() => !!document.querySelector('.agp-empty'))

// 关开关 → 收起
await page.fill('.agp-search', '')
await page.waitForTimeout(250)
await page.uncheck('[data-test="agp-toggle"]')
await page.waitForTimeout(350)
const off = await page.evaluate(() => ({
  hasBody: !!document.querySelector('.agp-body'),
  hasOff: !!document.querySelector('.agp-off'),
}))

console.log('GLOSS ' + JSON.stringify({ res, opened, allItems, shenshaItems, search, empty, off }))
console.log('CONSOLE_ERRORS ' + errors.length)
errors.slice(0, 5).forEach((e) => console.log('  ERR: ' + e))

await browser.close()

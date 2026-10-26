import { createRequire } from 'module'
import path from 'path'
const require2 = createRequire(import.meta.url)
const WS = 'C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules'
const { chromium } = require2(path.join(WS, 'playwright-core'))

const browser = await chromium.launch({
  executablePath: 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe',
  headless: true,
})
const page = await browser.newPage({ viewport: { width: 1440, height: 1200 } })
const errs = []
page.on('pageerror', (e) => errs.push('PAGEERROR: ' + String(e).slice(0, 250)))
page.on('console', (m) => { if (m.type() === 'error') errs.push('ERR: ' + m.text().slice(0, 200)) })

// 组件层令牌已在房间页生效：验证「改令牌 → 组件层也跟随」
await page.goto('http://localhost:1001/#/constitution/editor', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForTimeout(4000)

const before = await page.evaluate(() => {
  const cs = getComputedStyle(document.documentElement)
  return {
    rsm: cs.getPropertyValue('--hf-r-sm').trim(),
    sSm: cs.getPropertyValue('--hf-s-sm').trim(),
    fBase: cs.getPropertyValue('--hf-f-base').trim(),
    ctrlMini: cs.getPropertyValue('--hf-ctrl-mini').trim(),
    iconMicro: cs.getPropertyValue('--hf-icon-micro').trim(),
  }
})
console.log('=== :root 令牌 ===')
console.log(JSON.stringify(before, null, 0))

// 改「圆角·小」→ 18px，看房间内组件是否跟随
const row = page.locator('.dt-token', { has: page.locator('.dt-token-label', { hasText: '圆角 · 小' }) }).first()
await row.locator('.dt-number').fill('21')
await row.locator('.dt-number').press('Enter')
await page.waitForTimeout(900)
const after = await page.evaluate(() =>
  getComputedStyle(document.documentElement).getPropertyValue('--hf-r-sm').trim())
console.log(`\n改 --hf-r-sm: ${before.rsm} → ${after}`)

// 进房间，验证组件层元素（按钮/卡片）圆角跟随
await page.goto('http://localhost:1001/#/emotion-garden', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForTimeout(3000)
const room = await page.evaluate(() => {
  let n21 = 0, n8 = 0, nOther = 0
  for (const el of document.querySelectorAll('.main-content *')) {
    const br = getComputedStyle(el).borderRadius
    if (!br || br === '0px') continue
    const first = br.split(' ')[0]
    if (first === '21px') n21++
    else if (first === '8px') n8++
    else nOther++
  }
  return { radius21: n21, radius8: n8, other: nOther }
})
console.log('房间内圆角分布:', JSON.stringify(room))

// 还原
await page.goto('http://localhost:1001/#/constitution/editor', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForTimeout(3000)
await page.locator('.dt-scope-tab').filter({ has: page.locator('.dt-scope-label', { hasText: /^全局$/ }) }).click()
await page.waitForTimeout(500)
await page.locator('.dt-btn-ghost').first().click()
await page.waitForTimeout(800)
const restored = await page.evaluate(() =>
  getComputedStyle(document.documentElement).getPropertyValue('--hf-r-sm').trim())
console.log('还原后 --hf-r-sm =', restored)

console.log('\n控制台错误:', errs.length ? errs.slice(0, 6) : '无')
await browser.close()
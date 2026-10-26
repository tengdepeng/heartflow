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
page.on('pageerror', (e) => console.log('PAGEERROR:', String(e).slice(0, 300)))
page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE-ERR:', m.text().slice(0, 250)) })

await page.goto('http://localhost:1001/#/constitution/editor', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForTimeout(4000)

// 用 Playwright 原生交互（真实点击+输入），而非派发合成事件
// ⚠️ 必须按「令牌标签」精确定位输入框：面板按 TOKEN_DEFS 顺序排列，
//    第一行是「圆角·发丝」(2px)，不是 --hf-r-sm。
const row = page.locator('.dt-token', { has: page.locator('.dt-token-label', { hasText: '圆角 · 小' }) }).first()
const input = row.locator('.dt-number')
const before = await page.evaluate(() =>
  getComputedStyle(document.documentElement).getPropertyValue('--hf-r-sm').trim())

console.log('目标行标签:', await row.locator('.dt-token-label').innerText())
console.log('目标行原值:', await input.inputValue())
console.log('改前 :root --hf-r-sm =', before)

await input.fill('18')
await input.press('Enter')
await page.waitForTimeout(1000)

const after = await page.evaluate(() =>
  getComputedStyle(document.documentElement).getPropertyValue('--hf-r-sm').trim())
console.log('改后 :root --hf-r-sm =', after)

// 持久化验证
const persisted = await page.evaluate(() => {
  const raw = localStorage.getItem('heartflow:storage') || ''
  return { storageLen: raw.length, hasToken: raw.includes('--hf-r-sm') }
})
console.log('本地持久化:', JSON.stringify(persisted))

// 进房间验证：房间内消费该令牌的元素是否跟随
await page.goto('http://localhost:1001/#/emotion-garden', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForTimeout(3000)
const room = await page.evaluate(() => {
  const root = getComputedStyle(document.documentElement).getPropertyValue('--hf-r-sm').trim()
  // 统计房间内圆角为 18px 的元素（说明房间消费了改后的令牌）
  let n18 = 0, n8 = 0
  for (const el of document.querySelectorAll('*')) {
    const br = getComputedStyle(el).borderRadius
    if (br === '18px') n18++
    if (br === '8px') n8++
  }
  return { rootRsm: root, elements18px: n18, elements8px: n8 }
})
console.log('房间内验证:', JSON.stringify(room))

// 还原
await page.goto('http://localhost:1001/#/constitution/editor', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForTimeout(2500)
const resetBtn = page.locator('.dt-btn-ghost').first()
if (await resetBtn.count()) {
  await resetBtn.click()
  await page.waitForTimeout(800)
  const restored = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--hf-r-sm').trim())
  console.log('点「恢复推荐刻度」后 --hf-r-sm =', restored)
}

await browser.close()

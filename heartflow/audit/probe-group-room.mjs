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

const BASE = 'http://localhost:1001/#'
await page.goto(BASE + '/constitution/editor', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForTimeout(4000)

// ---- A) 建分组并加入房间 ----
console.log('=== A) 建分组 ===')
await page.locator('.dt-scope-tab').filter({ has: page.locator('.dt-scope-label', { hasText: /^分组$/ }) }).click()
await page.waitForTimeout(600)

await page.locator('.dt-group-create .dt-input').fill('测试分组A')
await page.locator('.dt-group-create .dt-btn').click()
await page.waitForTimeout(800)
console.log('分组数:', await page.locator('.dt-group-item').count())
console.log('分组名:', await page.locator('.dt-group-name').first().innerText())

// 勾选第一个房间
const chips = page.locator('.dt-room-chip')
console.log('可选房间数:', await chips.count())
await chips.first().click()
await page.waitForTimeout(600)
console.log('已选成员数:', await page.locator('.dt-members-count').innerText())

// ---- B) 给该分组设一个 distinctive 的圆角值 ----
console.log('\n=== B) 组级覆盖：圆角·小 → 30px ===')
const row = page.locator('.dt-token', { has: page.locator('.dt-token-label', { hasText: '圆角 · 小' }) }).first()
await row.locator('.dt-number').fill('30')
await row.locator('.dt-number').press('Enter')
await page.waitForTimeout(900)
const origin = await row.locator('.dt-token-origin').innerText()
console.log('该行来源标记:', origin)

// ---- C) 切到房间层，验证房间继承了分组 ----
console.log('\n=== C) 房间层继承分组 ===')
await page.locator('.dt-scope-tab').filter({ has: page.locator('.dt-scope-label', { hasText: /^房间$/ }) }).click()
await page.waitForTimeout(600)
const roomSelect = page.locator('.dt-select')
const opts = await roomSelect.locator('option').count()
console.log('房间下拉项数:', opts)
// 选第一个真实房间
const firstRoomVal = await roomSelect.locator('option').nth(1).getAttribute('value')
await roomSelect.selectOption(firstRoomVal)
await page.waitForTimeout(800)
const hint = await page.locator('.dt-hint').count()
if (hint) console.log('继承提示:', await page.locator('.dt-hint').innerText())
const roomRow = page.locator('.dt-token', { has: page.locator('.dt-token-label', { hasText: '圆角 · 小' }) }).first()
console.log('房间层该行原值:', await roomRow.locator('.dt-number').inputValue())
console.log('房间层该行来源:', await roomRow.locator('.dt-token-origin').innerText())

// ---- D) 进该房间，验证 .main-content 上有覆盖变量 ----
console.log('\n=== D) 进房间验证覆盖生效 ===')
await page.goto(BASE + '/emotion-garden', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForTimeout(3000)
const probe = await page.evaluate(() => {
  const main = document.querySelector('.main-content')
  const mainVars = main ? getComputedStyle(main).getPropertyValue('--hf-r-sm').trim() : null
  const rootVars = getComputedStyle(document.documentElement).getPropertyValue('--hf-r-sm').trim()
  let n30 = 0, n8 = 0
  for (const el of document.querySelectorAll('.main-content *')) {
    const br = getComputedStyle(el).borderRadius
    if (br === '30px') n30++
    if (br === '8px') n8++
  }
  return { rootRsm: rootVars, mainRsm: mainVars, elements30px: n30, elements8px: n8 }
})
console.log(JSON.stringify(probe, null, 2))

// ---- E) 清理：删分组、恢复全局 ----
await page.goto(BASE + '/constitution/editor', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForTimeout(3000)
await page.locator('.dt-scope-tab').filter({ has: page.locator('.dt-scope-label', { hasText: /^分组$/ }) }).click()
await page.waitForTimeout(600)
const delBtn = page.locator('.dt-icon-btn-danger').first()
if (await delBtn.count()) {
  await delBtn.click()
  await page.waitForTimeout(600)
  console.log('\n清理后分组数:', await page.locator('.dt-group-item').count())
}
await page.locator('.dt-scope-tab').filter({ has: page.locator('.dt-scope-label', { hasText: /^全局$/ }) }).click()
await page.waitForTimeout(500)
await page.locator('.dt-btn-ghost').first().click()
await page.waitForTimeout(800)
console.log('恢复后 :root --hf-r-sm =', await page.evaluate(() =>
  getComputedStyle(document.documentElement).getPropertyValue('--hf-r-sm').trim()))

await browser.close()

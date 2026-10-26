import { createRequire } from 'module'
import path from 'path'
const require2 = createRequire(import.meta.url)
const WS = 'C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules'
const { chromium } = require2(path.join(WS, 'playwright-core'))

const browser = await chromium.launch({
  executablePath: 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe',
  headless: true,
})
const page = await browser.newPage({ viewport: { width: 1440, height: 1400 } })
const errs = []
page.on('pageerror', (e) => errs.push('PAGEERROR: ' + String(e).slice(0, 200)))
page.on('console', (m) => { if (m.type() === 'error') errs.push('ERR: ' + m.text().slice(0, 200)) })

await page.goto('http://localhost:1001/#/constitution/editor', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForTimeout(4000)

// 面板令牌总数与分组
const info = await page.evaluate(() => {
  const families = Array.from(document.querySelectorAll('.dt-family')).map((f) => ({
    title: f.querySelector('.dt-family-title')?.textContent?.trim(),
    count: f.querySelectorAll('.dt-token').length,
  }))
  return { total: document.querySelectorAll('.dt-token').length, families }
})
console.log('面板令牌总数:', info.total)
console.log('分组:', JSON.stringify(info.families, null, 0))

// 图标令牌是否出现在面板且可改
const iconRow = page.locator('.dt-token', { has: page.locator('.dt-token-label', { hasText: '图标 · 行内微标' }) }).first()
if (await iconRow.count()) {
  console.log('\n图标·行内微标 输入框存在:', true)
  const before = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--hf-icon-micro').trim())
  await iconRow.locator('.dt-number').fill('18')
  await iconRow.locator('.dt-number').press('Enter')
  await page.waitForTimeout(800)
  const after = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--hf-icon-micro').trim())
  console.log(`改 --hf-icon-micro: ${before} → ${after}`)
  // 还原
  await iconRow.locator('.dt-number').fill('14')
  await iconRow.locator('.dt-number').press('Enter')
  await page.waitForTimeout(600)
} else {
  console.log('\n❌ 面板中未找到「图标 · 行内微标」')
}

// 房间内图标是否消费图标令牌
await page.goto('http://localhost:1001/#/emotion-garden', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForTimeout(3000)
const room = await page.evaluate(() => {
  const icons = Array.from(document.querySelectorAll('[class*="icon"], [class*="glyph"]'))
  let viaToken = 0, total = 0
  for (const el of icons) {
    const fs = parseFloat(getComputedStyle(el).fontSize)
    if (!fs) continue
    total++
    if ([14, 16, 20, 24, 28, 32].includes(Math.round(fs))) viaToken++
  }
  return { total, viaToken, rootIconMicro: getComputedStyle(document.documentElement).getPropertyValue('--hf-icon-micro').trim() }
})
console.log('\n房间内图标尺寸落在图标刻度的:', room.viaToken, '/', room.total)
console.log(':root --hf-icon-micro =', room.rootIconMicro)

console.log('\n控制台错误:', errs.length ? errs.slice(0, 5) : '无')
await browser.close()
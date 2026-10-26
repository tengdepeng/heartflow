import { createRequire } from 'module'
import path from 'path'
const require2 = createRequire(import.meta.url)
const WS = 'C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules'
const { chromium } = require2(path.join(WS, 'playwright-core'))

const browser = await chromium.launch({
  executablePath: 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe',
  headless: true,
})
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
const errs = []
page.on('pageerror', (e) => errs.push('PAGEERROR: ' + String(e).slice(0, 200)))
page.on('console', (m) => { if (m.type() === 'error') errs.push('ERR: ' + m.text().slice(0, 180)) })

await page.goto('http://localhost:1001/', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForTimeout(3500)

// ---- ① 层级令牌是否注入且值正确 ----
const tokens = await page.evaluate(() => {
  const cs = getComputedStyle(document.documentElement)
  const names = ['--hf-z-base', '--hf-z-raised', '--hf-z-local', '--hf-z-panel',
    '--hf-z-dialog', '--hf-z-overlay', '--hf-z-toast']
  const o = {}
  for (const n of names) o[n] = cs.getPropertyValue(n).trim()
  return o
})
console.log('=== ① 层级令牌（应为无单位数字）===')
console.log(JSON.stringify(tokens, null, 0))
const badUnit = Object.entries(tokens).filter(([, v]) => v.includes('px'))
console.log(badUnit.length === 0 ? '  ✅ 全部无单位（无 "px" 后缀）' : '  ❌ 带 px: ' + JSON.stringify(badUnit))

// ---- ② 实际元素的 computed z-index 分布（验证 calc 偏移生效） ----
const dist = await page.evaluate(() => {
  const m = {}
  for (const el of document.querySelectorAll('*')) {
    const z = getComputedStyle(el).zIndex
    if (!z || z === 'auto') continue
    m[z] = (m[z] || 0) + 1
  }
  return m
})
console.log('\n=== ② 页面实际 computed z-index 分布 ===')
Object.entries(dist).sort((a, b) => parseInt(a[0]) - parseInt(b[0]))
  .forEach(([k, v]) => console.log(`  z:${k.padStart(6)}  ×${v}`))

// ---- ③ 关键层级关系抽查（这些是已知的高危对） ----
await page.goto('http://localhost:1001/#/emotion-garden', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForTimeout(3000)
const rel = await page.evaluate(() => {
  // 检查典型层级对：遮罩应高于其内容、导航应高于内容
  const pick = (sel) => document.querySelector(sel)
  const g = (sel) => { const e = pick(sel); return e ? getComputedStyle(e).zIndex : null }
  return {
    navBar: g('.nav-bar'),
    posBtn: g('.pos-btn'),
    mainContent: g('.main-content'),
    appShell: g('.app-shell'),
    hasOverlay: g('.modal-overlay, .modal-mask, [class*="mask"]'),
  }
})
console.log('\n=== ③ 关键层级抽查 ===')
console.log(JSON.stringify(rel, null, 0))

// ---- ④ 令牌面板：层级档位应为只读（fixed） ----
await page.goto('http://localhost:1001/#/constitution/editor', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForTimeout(3500)
const panel = await page.evaluate(() => {
  const families = Array.from(document.querySelectorAll('.dt-family')).map((f) => ({
    title: f.querySelector('.dt-family-title')?.textContent?.trim(),
    count: f.querySelectorAll('.dt-token').length,
    fixed: f.querySelectorAll('.dt-number.is-fixed').length,
    inputs: f.querySelectorAll('input.dt-number').length,
  }))
  return { total: document.querySelectorAll('.dt-token').length, families }
})
console.log('\n=== ④ 面板分组（含层级只读档）===')
panel.families.forEach((f) => console.log(`  ${(f.title || '').padEnd(10)} 令牌 ${String(f.count).padStart(3)}  可编辑 ${String(f.inputs).padStart(3)}  只读 ${f.fixed}`))

console.log('\n控制台错误:', errs.length ? errs.slice(0, 5) : '无')
await browser.close()
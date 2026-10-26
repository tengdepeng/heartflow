// 真机探针：验证设计令牌三层作用域在真实浏览器中生效
// - 进入房间，读取关键元素的 computed style，确认 var(--hf-*) 解析为预期像素
// - 修改 :root 的 --hf-r-md，验证计算样式随之变化
// - 检查「宪法编辑器」页是否挂载了外观定制面板
import { createRequire } from 'module'
import path from 'path'

const require2 = createRequire(import.meta.url)
const WS = 'C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules'
const { chromium } = require2(path.join(WS, 'playwright-core'))

const BASE = 'http://localhost:1001'

async function main() {
  const browser = await chromium.launch({
    executablePath: 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe',
    headless: true,
  })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)) })
  page.on('pageerror', (e) => errors.push('PAGEERROR: ' + String(e).slice(0, 200)))

  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(3000)

  // ---- 1) 根令牌是否注入 :root ----
  const rootVars = await page.evaluate(() => {
    const cs = getComputedStyle(document.documentElement)
    const names = ['--hf-r-sm', '--hf-r-md', '--hf-r-lg', '--hf-r-badge', '--hf-r-pill',
      '--hf-s-xs', '--hf-s-md', '--hf-s-lg', '--hf-f-xs', '--hf-f-base', '--hf-f-md',
      '--hf-ctrl-btn', '--hf-icon-md']
    const out = {}
    for (const n of names) out[n] = cs.getPropertyValue(n).trim()
    return out
  })
  console.log('=== 1) :root 令牌注入 ===')
  console.log(JSON.stringify(rootVars, null, 2))

  // ---- 2) 进房间，验证 var(--hf-*) 实际解析 ----
  await page.goto(BASE + '/#/emotion-garden', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(2500)
  const roomProbe = await page.evaluate(() => {
    // 找任意使用 var(--hf-*) 的元素，读取其 computed 的 border-radius / font-size
    const all = Array.from(document.querySelectorAll('*'))
    const hits = []
    for (const el of all) {
      const cs = getComputedStyle(el)
      const br = cs.borderRadius
      const fs = cs.fontSize
      if (br && br !== '0px') {
        hits.push({
          tag: el.tagName.toLowerCase(),
          cls: (el.className && String(el.className).slice(0, 40)) || '',
          borderRadius: br,
          fontSize: fs,
        })
      }
      if (hits.length >= 6) break
    }
    // 统计本页有多少元素实际消费了 --hf-*（通过检查 computed 值是否落在刻度上）
    const scale = new Set(['2px', '4px', '8px', '10px', '16px', '20px', '32px', '999px'])
    let onScale = 0, total = 0
    for (const el of all) {
      const cs = getComputedStyle(el)
      const br = cs.borderRadius
      if (!br || br === '0px') continue
      total++
      if (scale.has(br)) onScale++
    }
    return { samples: hits, onScale, total }
  })
  console.log('\n=== 2) 房间内 var(--hf-*) 解析 ===')
  console.log('圆角落在刻度上的元素: ' + roomProbe.onScale + ' / ' + roomProbe.total)
  roomProbe.samples.forEach((s) => {
    console.log(`  ${s.tag}.${s.cls}  radius=${s.borderRadius}  font=${s.fontSize}`)
  })

  // ---- 3) 改令牌即时生效验证 ----
  const pickTarget = () => {
    const all = Array.from(document.querySelectorAll('*'))
    for (const el of all) {
      const br = getComputedStyle(el).borderRadius
      if (br && br !== '0px' && br !== '1px' && el.getBoundingClientRect().width > 20) {
        return { radius: br, cls: String(el.className).slice(0, 50) }
      }
    }
    return null
  }
  const before = await page.evaluate(pickTarget)
  const after = await page.evaluate((fn) => {
    // eslint-disable-next-line no-eval
    document.documentElement.style.setProperty('--hf-r-lg', '30px')
    return eval('(' + fn + ')')()
  }, pickTarget.toString())
  console.log('\n=== 3) 改令牌即时生效 ===')
  console.log('改 --hf-r-lg 前:', JSON.stringify(before))
  console.log('改 --hf-r-lg 后:', JSON.stringify(after))

  // ---- 4) 宪法编辑器页：外观定制面板是否挂载 ----
  await page.goto(BASE + '/#/constitution/editor', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(3000)
  const panel = await page.evaluate(() => {
    const tabs = Array.from(document.querySelectorAll('.dt-scope-tab')).map((e) => e.textContent.trim().replace(/\s+/g, ' '))
    const tokens = document.querySelectorAll('.dt-token').length
    const title = document.querySelector('.ce-design-tokens .section-title')?.textContent?.trim() || null
    const firstInput = document.querySelector('.dt-token .dt-number')
    return { hasPanel: tabs.length > 0, tabs, tokens, title, hasInput: !!firstInput }
  })
  console.log('\n=== 4) 宪法编辑器 · 外观定制面板 ===')
  console.log(JSON.stringify(panel, null, 2))

  // ---- 5) 在面板改全局令牌 → :root 同步 ----
  const edited = await page.evaluate(async () => {
    const input = document.querySelector('.dt-token .dt-number')
    if (!input) return null
    const before = getComputedStyle(document.documentElement).getPropertyValue('--hf-r-sm').trim()
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(input, '18')
    input.dispatchEvent(new Event('change', { bubbles: true }))
    await new Promise((r) => setTimeout(r, 800))
    const after = getComputedStyle(document.documentElement).getPropertyValue('--hf-r-sm').trim()
    return { before, after }
  })
  console.log('\n=== 5) 面板改全局令牌 → :root 同步 ===')
  console.log(JSON.stringify(edited, null, 2))

  console.log('\n=== 控制台错误（前 8 条）===')
  errors.slice(0, 8).forEach((e) => console.log('  ' + e))

  await browser.close()
}

main().catch((e) => { console.error('PROBE FAILED:', e); process.exit(1) })

// 深验并发意境层：在 711 文件叠加态（运行时）确认 SeasonMoodBackdrop 未破。
// 验收：意境层渲染 + 主色染色解析 + 零重叠穿透(pointer-events:none) + 零 console + reduced-motion 尊重。
import { chromium } from 'file:///c/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js'

const CHROME = 'C:/Users/tengxiaosu/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe'
const URL = 'http://localhost:1010/seasonal'

const errors = []
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
page.on('console', (m) => { if (m.type() === 'error') errors.push('console.error: ' + m.text()) })
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))

await page.goto(URL, { waitUntil: 'load' })
await page.waitForSelector('.sm-backdrop', { timeout: 20000 })

const normal = await page.evaluate(() => {
  const bd = document.querySelector('.sm-backdrop')
  const near = document.querySelector('.sm-hill--near')
  const glow = document.querySelector('.sm-glow')
  const term = document.querySelector('.sm-term-motif')
  const cs = getComputedStyle(bd)
  const nearCs = near ? getComputedStyle(near) : null
  const glowCs = glow ? getComputedStyle(glow) : null
  const cx = Math.floor(window.innerWidth / 2)
  const cy = Math.floor(window.innerHeight / 2)
  const hit = document.elementFromPoint(cx, cy)
  const hitCls = hit ? (typeof hit.className === 'string' ? hit.className : (hit.className && hit.className.baseVal) || '') : ''
  return {
    backdropExists: !!bd,
    position: cs.position,
    pointerEvents: cs.pointerEvents,
    smAccentRgb: cs.getPropertyValue('--sm-accent-rgb').trim(),
    smTermAccentRgb: cs.getPropertyValue('--sm-term-accent-rgb').trim(),
    nearFill: nearCs ? nearCs.fill : null,
    glowAnim: glowCs ? glowCs.animationName : null,
    termExists: !!term,
    hitIsBackdrop: hit ? hit.classList.contains('sm-backdrop') : null,
    hitTag: hit ? hit.tagName : null,
    hitCls: String(hitCls).slice(0, 60),
  }
})

// reduced-motion 复测：scoped @media + !important 必须关闭全部意境动效
await page.emulateMedia({ reducedMotion: 'reduce' })
await page.reload({ waitUntil: 'load' })
await page.waitForSelector('.sm-backdrop', { timeout: 20000 })
const rm = await page.evaluate(() => {
  const glow = document.querySelector('.sm-glow')
  const motif = document.querySelector('.sm-motif')
  const ink = document.querySelector('.sm-ink')
  const term = document.querySelector('.sm-term-motif')
  return {
    glowAnim: glow ? getComputedStyle(glow).animationName : null,
    motifAnim: motif ? getComputedStyle(motif).animationName : null,
    inkAnim: ink ? getComputedStyle(ink).animationName : null,
    termAnim: term ? getComputedStyle(term).animationName : null,
  }
})

await browser.close()
console.log(JSON.stringify({ normal, reducedMotion: rm, errors }, null, 2))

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
await page.waitForTimeout(3500)
const dbg = await page.evaluate(() => ({
  hasSr: !!document.querySelector('.sr'),
  hasAmbient: !!document.querySelector('.sr-ambient'),
  hash: location.hash,
  bodyHasSm: document.body.innerHTML.includes('sm-backdrop'),
  bodyLen: document.body.innerHTML.length,
}))
console.log('DBG ' + JSON.stringify(dbg))

const res = await page.evaluate(() => {
  const bd = document.querySelector('.sm-backdrop')
  if (!bd) return { exists: false }
  const cs = getComputedStyle(bd)
  const svg = bd.querySelector('.sm-svg')
  const hill = bd.querySelector('.sm-hill--near')
  const motif = bd.querySelector('.sm-motif')
  // 内容层文字相交检测（防回归）
  const root = document.querySelector('.sr') || document.body
  const nodes = [...root.querySelectorAll('*')].filter((el) => {
    const t = el.textContent || ''
    return t.trim().length > 0 && el.children.length === 0 && getComputedStyle(el).display !== 'none'
  })
  const boxes = nodes.map((el) => ({ el, b: el.getBoundingClientRect() })).filter((x) => x.b.width > 0 && x.b.height > 0)
  let overlaps = 0
  const samples = []
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i].b, b = boxes[j].b
      const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left))
      const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
      // 显著重叠阈值：相交 > 4px（过滤盒模型 1-2px 边界接触噪声）
      if (ix > 4 && iy > 4) {
        overlaps++
        if (samples.length < 8) samples.push([boxes[i].el.textContent.trim().slice(0, 16), boxes[j].el.textContent.trim().slice(0, 16), Math.round(ix), Math.round(iy)])
      }
    }
  }
  return {
    exists: true,
    accentRgb: cs.getPropertyValue('--sm-accent-rgb').trim(),
    pointerEvents: cs.pointerEvents,
    hasSvg: !!svg,
    hasHill: !!hill,
    hasMotif: !!motif,
    contentTextOverlaps: overlaps,
    overlapSamples: samples,
  }
})

const cal = await page.evaluate(() => {
  const cells = [...document.querySelectorAll('.ac-cell')]
  let bad = 0
  const samps = []
  for (const cell of cells) {
    const leaves = [...cell.querySelectorAll('*')].filter((el) => el.children.length === 0 && (el.textContent || '').trim() && getComputedStyle(el).display !== 'none')
    const bs = leaves.map((el) => el.getBoundingClientRect()).filter((b) => b.width > 0 && b.height > 0)
    for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
      const a = bs[i], b = bs[j]
      const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left))
      const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
      if (ix > 2 && iy > 2) { bad++; if (samps.length < 6) samps.push([leaves[i].textContent.trim().slice(0, 10), leaves[j].textContent.trim().slice(0, 10)]) }
    }
  }
  return { bad, samps }
})
console.log('CAL_OVERLAP ' + JSON.stringify(cal))
await page.screenshot({ path: 'E:/Heartflow/heartflow/project/frontend/hf_mood_shot.png' })
console.log('PROBE_RESULT ' + JSON.stringify(res))
console.log('CONSOLE_ERRORS ' + errors.length)
errors.slice(0, 5).forEach((e) => console.log('  ERR: ' + e))

await browser.close()

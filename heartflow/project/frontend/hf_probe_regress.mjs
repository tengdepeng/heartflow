import { chromium } from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs'

const BASE = 'http://localhost:1010'
const EXE = 'C:/Users/tengxiaosu/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe'

function countOverlaps(boxes, minOv) {
  let c = 0
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j]
      const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left))
      const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
      if (ix > minOv && iy > minOv) c++
    }
  }
  return c
}

const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
const consoleErrors = []
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()) })
page.on('pageerror', (e) => consoleErrors.push('PAGEERROR: ' + e.message))

await page.goto(`${BASE}/#/seasonal`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1800)

const res = await page.evaluate(() => {
  function countOverlaps(boxes, minOv) {
    let c = 0
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j]
        const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left))
        const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
        if (ix > minOv && iy > minOv) c++
      }
    }
    return c
  }
  const out = {}
  // 1. 意境层
  const bd = document.querySelector('.sm-backdrop')
  out.moodExists = !!bd
  if (bd) {
    const cs = getComputedStyle(bd)
    out.moodPointer = cs.pointerEvents
    out.moodZ = cs.zIndex
    // 染色注入
    const hills = bd.querySelectorAll('.sm-hill')
    out.moodHills = hills.length
    const firstHill = hills[0]
    if (firstHill) {
      const fill = getComputedStyle(firstHill).fill
      out.moodFirstFill = fill
    }
    out.moodMotif = !!bd.querySelector('.sm-motif')
  }
  // 2. 词典面板
  const glossRoot = document.querySelector('.agp')
  out.glossExists = !!glossRoot
  if (glossRoot) {
    out.glossCount = glossRoot.querySelectorAll('.agp-term').length
    const chips = [...glossRoot.querySelectorAll('.agp-chip')].map((c) => ({
      label: c.textContent.trim().replace(/\s*\d+$/, ''),
      count: parseInt((c.textContent.match(/(\d+)\s*$/) || [0, 0])[1], 10),
    }))
    out.glossChips = chips
  }
  // 3. 节气面板
  const termRoot = document.querySelector('.stp')
  out.termExists = !!termRoot
  if (termRoot) {
    out.termCount = termRoot.querySelectorAll('.stp-item').length
    const chips = [...termRoot.querySelectorAll('.stp-chip')].map((c) => ({
      label: c.textContent.trim().replace(/\s*\d+$/, ''),
      count: parseInt((c.textContent.match(/(\d+)\s*$/) || [0, 0])[1], 10),
    }))
    out.termChips = chips
  }
  // 4. 日历格子内部文本重叠（窄范围，rerverify 风格）
  const cells = [...document.querySelectorAll('.ac-cell')]
  let cellOv = 0
  for (const cell of cells) {
    const txts = [...cell.querySelectorAll('*')].filter((e) => e.children.length === 0 && e.textContent.trim())
    const boxes = txts.map((e) => e.getBoundingClientRect()).filter((b) => b.width > 0 && b.height > 0)
    cellOv += countOverlaps(boxes, 2)
  }
  out.calendarCellOverlaps = cellOv
  out.calendarCellSamples = cells.length
  return out
})

// 面板内部重叠（词典 + 节气）
const panelOv = await page.evaluate(() => {
  function innerOverlaps(rootSel) {
    const root = document.querySelector(rootSel)
    if (!root) return { n: -1 }
    const txts = [...root.querySelectorAll('*')].filter((e) => e.children.length === 0 && e.textContent.trim())
    const boxes = txts.map((e) => e.getBoundingClientRect()).filter((b) => b.width > 0 && b.height > 0)
    let c = 0
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j]
        const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left))
        const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
        if (ix > 2 && iy > 2) c++
      }
    return { n: c }
  }
  return {
    glossInner: innerOverlaps('.agp'),
    termInner: innerOverlaps('.stp'),
  }
})

res.glossInnerOverlaps = panelOv.glossInner.n
res.termInnerOverlaps = panelOv.termInner.n

// 词典切「全部」验证 356 + 0 重叠（消除默认只显首分类的疑问）
await page.evaluate(() => {
  const chips = [...document.querySelectorAll('.agp-chip')]
  const all = chips.find((c) => c.textContent.includes('全部'))
  if (all) all.click()
})
await page.waitForTimeout(300)
const allGloss = await page.evaluate(() => {
  const terms = [...document.querySelectorAll('.agp-term')]
  const boxes = terms.map((e) => e.getBoundingClientRect()).filter((b) => b.width > 0 && b.height > 0)
  let c = 0
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j]
      const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left))
      const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
      if (ix > 2 && iy > 2) c++
    }
  return { n: terms.length, ov: c }
})
res.glossAllCount = allGloss.n
res.glossAllInnerOverlaps = allGloss.ov

res.consoleErrors = consoleErrors

console.log('PROBE_RESULT ' + JSON.stringify(res, null, 2))
await browser.close()

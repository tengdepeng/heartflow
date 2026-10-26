import pkg from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js'
const { chromium } = pkg
import { readdirSync } from 'node:fs'
const base = 'C:/Users/tengxiaosu/AppData/Local/ms-playwright'
const dir = readdirSync(base).filter((d) => d.startsWith('chromium-')).sort().pop()
const exe = `${base}/${dir}/chrome-win64/chrome.exe`
const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1288, height: 800 } })
const seed = { version: 10, notes: [], advisors: [], kvStore: {} }
await page.addInitScript((s) => { localStorage.setItem('heartflow:storage', JSON.stringify(s)) }, seed)
for (const route of ['timeline', 'advisors', 'math-hall', 'time-corridor']) {
  await page.goto(`http://localhost:1001/#/${route}`, { waitUntil: 'networkidle', timeout: 45000 })
  await page.waitForSelector('.rh-title', { timeout: 20000 })
  await page.waitForTimeout(1200)
  const r = await page.evaluate(() => {
    const q = (s) => document.querySelector(s)
    const x = (s) => { const e = q(s); return e ? Math.round(e.getBoundingClientRect().left) : null }
    const first = document.querySelector('.room-layout__body')
    const firstChild = first?.firstElementChild
    return { titleX: x('.rh-title'), bodyChildX: firstChild ? Math.round(firstChild.getBoundingClientRect().left) : null, bodyPad: first ? getComputedStyle(first).paddingLeft : null }
  })
  console.log(route, JSON.stringify(r))
}
await browser.close()

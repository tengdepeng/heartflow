import pkg from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js'
const { chromium } = pkg
import { readdirSync, existsSync } from 'node:fs'
const base = 'C:/Users/tengxiaosu/AppData/Local/ms-playwright'
const dir = readdirSync(base).filter((d) => d.startsWith('chromium-')).sort().pop()
const exe = `${base}/${dir}/chrome-win64/chrome.exe`
const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1288, height: 800 } })
await page.goto('http://localhost:1001/#/garden', { waitUntil: 'networkidle', timeout: 45000 })
await page.waitForSelector('.garden-room-header', { timeout: 20000 })
await page.waitForTimeout(2500)
const info = await page.evaluate(() => {
  const q = (s) => document.querySelector(s)
  const w = (s) => { const e = q(s); return e ? Math.round(e.getBoundingClientRect().width) : null }
  return {
    header: w('.garden-room-header'),
    overview: w('.garden-overview'),
    stats: w('.stats-section'),
    ghp: w('.ghp-panel'),
    gnp: w('.gnp'),
    gsp: w('.gsp'),
    floor: w('.garden-floor'),
    docW: document.documentElement.clientWidth,
  }
})
await page.screenshot({ path: 'E:/Heartflow/heartflow/.workbuddy/shots/eg-baseline-top.png' })
await page.evaluate(() => { const e = document.querySelector('.ghp-panel'); e&&e.scrollIntoView() })
await page.waitForTimeout(600)
await page.screenshot({ path: 'E:/Heartflow/heartflow/.workbuddy/shots/eg-baseline-panels.png' })
await browser.close()
console.log(JSON.stringify(info, null, 2))

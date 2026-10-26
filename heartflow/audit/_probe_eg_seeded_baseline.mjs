// 同种子 HEAD 对照：EmotionGarden 迁移前（git stash 态）面板宽度/floor 填充测量
import pkg from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js'
const { chromium } = pkg
import { readdirSync } from 'node:fs'
const base = 'C:/Users/tengxiaosu/AppData/Local/ms-playwright'
const dir = readdirSync(base).filter((d) => d.startsWith('chromium-')).sort().pop()
const exe = `${base}/${dir}/chrome-win64/chrome.exe`
const types = ['happy', 'calm', 'sad', 'anxious', 'angry']
const emotions = Array.from({ length: 12 }, (_, i) => ({
  id: `emotion_test_${i}`, type: types[i % types.length], note: '',
  createdAt: new Date(Date.now() - i * 86400000).toISOString(),
}))
const seed = { version: 10, notes: [], advisors: [], emotions, kvStore: {} }
const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1288, height: 800 } })
await page.addInitScript((s) => { localStorage.setItem('heartflow:storage', JSON.stringify(s)) }, seed)
await page.goto('http://localhost:1001/#/garden', { waitUntil: 'networkidle', timeout: 45000 })
await page.waitForSelector('.garden-title', { timeout: 20000 })
await page.waitForTimeout(3000)
const r = await page.evaluate(() => {
  const q = (s) => document.querySelector(s)
  const w = (s) => { const e = q(s); return e ? Math.round(e.getBoundingClientRect().width) : null }
  const h = (s) => { const e = q(s); return e ? Math.round(e.getBoundingClientRect().height) : null }
  const floor = q('.garden-floor')
  const root = q('.emotion-garden')
  return {
    overviewW: w('.garden-overview'), statsW: w('.stats-section'),
    ghp: w('.ghp-panel'), gnp: w('.gnp'), gsp: w('.gsp'),
    floorW: w('.garden-floor'), floorH: h('.garden-floor'),
    rootH: h('.emotion-garden'), floorBottomGap: root && floor ? Math.round(root.getBoundingClientRect().bottom - floor.getBoundingClientRect().bottom) : null,
    pageScrollable: document.documentElement.scrollHeight > document.documentElement.clientHeight,
    headerH: h('.garden-room-header'),
  }
})
await browser.close()
console.log(JSON.stringify(r, null, 2))

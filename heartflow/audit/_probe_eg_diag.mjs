import pkg from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js'
const { chromium } = pkg
import { readdirSync } from 'node:fs'
const base = 'C:/Users/tengxiaosu/AppData/Local/ms-playwright'
const dir = readdirSync(base).filter((d) => d.startsWith('chromium-')).sort().pop()
const exe = `${base}/${dir}/chrome-win64/chrome.exe`
const types = ['happy','calm','sad','anxious','angry']
const emotions = Array.from({length:12},(_,i)=>({id:`emotion_test_${i}`,type:types[i%5],note:'',createdAt:new Date(Date.now()-i*86400000).toISOString()}))
const seed = { version: 10, notes: [], advisors: [], emotions, kvStore: {} }
const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1288, height: 800 } })
await page.addInitScript((s) => { localStorage.setItem('heartflow:storage', JSON.stringify(s)) }, seed)
await page.goto('http://localhost:1001/#/garden', { waitUntil: 'networkidle', timeout: 45000 })
await page.waitForSelector('.garden-title', { timeout: 20000 })
await page.waitForTimeout(3000)
const r = await page.evaluate(() => {
  const q = (s) => document.querySelector(s)
  const info = (s) => {
    const e = q(s); if (!e) return null
    const p = e.parentElement
    const cs = getComputedStyle(e), pcs = p ? getComputedStyle(p) : null
    return {
      w: Math.round(e.getBoundingClientRect().width),
      display: cs.display, alignSelf: cs.alignSelf,
      parent: p ? (p.className || p.tagName) : null,
      parentDisplay: pcs ? pcs.display : null,
      parentAlign: pcs ? pcs.alignItems : null,
      parentW: p ? Math.round(p.getBoundingClientRect().width) : null,
      directlyUnderBody: !!(p && p.classList.contains('room-layout__body')),
    }
  }
  return { gnp: info('.gnp'), gsp: info('.gsp'), ghp: info('.ghp-panel') }
})
await browser.close()
console.log(JSON.stringify(r, null, 2))

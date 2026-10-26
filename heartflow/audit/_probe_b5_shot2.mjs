import pkg from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js'
const { chromium } = pkg
import { readdirSync, existsSync } from 'node:fs'
const base = 'C:/Users/tengxiaosu/AppData/Local/ms-playwright'
const dir = readdirSync(base).filter((d) => d.startsWith('chromium-')).sort().pop()
const exe = `${base}/${dir}/chrome-win64/chrome.exe`
if (!existsSync(exe)) throw new Error('chrome not found')
const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1288, height: 800 } })
await page.goto('http://localhost:1001/#/time-corridor', { waitUntil: 'networkidle', timeout: 45000 })
await page.waitForSelector('.rh-title', { timeout: 20000 })
await page.waitForTimeout(2500)
await page.evaluate(() => { const c = document.querySelector('.tcv-corridor-container'); c?.scrollIntoView() })
await page.waitForTimeout(800)
await page.screenshot({ path: 'E:/Heartflow/heartflow/.workbuddy/shots/thread2-batch5-timecorridor-lower.png' })
await browser.close()
console.log('done')

import puppeteer from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js'
import fs from 'fs'

const CHROME = 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe'
const BASE = 'http://localhost:1001/#'
const OUT = 'audit/shots'
fs.mkdirSync(OUT, { recursive: true })

const ROUTES = [
  ['home', '/'],
  ['home-space', '/home-space'],
  ['garden', '/garden'],
  ['anchor', '/anchor'],
  ['sanctuary', '/sanctuary'],
  ['time-corridor', '/time-corridor'],
  ['plugin-market', '/plugin-market'],
  ['settings', '/settings'],
  ['relations', '/relations'],
  ['seasonal', '/seasonal'],
  ['career', '/career'],
  ['rest', '/rest'],
]

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function shot(page, name, w, h) {
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 })
  const f = `${OUT}/${name}-${w}.png`
  await page.screenshot({ path: f, fullPage: true })
  return f
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--force-color-profile=srgb'],
})

for (const [name, route] of ROUTES) {
  const page = await browser.newPage()
  const errs = []
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
  page.on('pageerror', (e) => errs.push('PAGEERR ' + (e.message || e)))
  try {
    await page.goto(BASE + route, { waitUntil: 'networkidle0', timeout: 45000 })
    await sleep(1500)
    const d = await shot(page, name, 1440, 1000)
    const m = await shot(page, name, 390, 844)
    console.log(`OK  ${name.padEnd(14)} desk=${d}  mob=${m}  errs=${errs.length}`)
  } catch (e) {
    console.log(`ERR ${name}: ${e.message}`)
  }
  await page.close()
}
await browser.close()
console.log('DONE')

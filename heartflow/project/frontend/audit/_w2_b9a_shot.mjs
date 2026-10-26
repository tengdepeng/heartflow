// 第九批-A：浅底真实观感截图（用于人工核验容器底色是否随主题翻转）。
// 用法：node audit/_w2_b9a_shot.mjs [light|deep]
const puppeteer = await import('file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')
const p = puppeteer.default || puppeteer
const fs = await import('node:fs')

const CHROME = 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe'
const BASE = 'http://localhost:1025/#'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const theme = process.argv[2] || 'light'
const OUT = 'audit/_w2_b9a_shots'
fs.mkdirSync(OUT, { recursive: true })

const TO_LIGHT = async () => {
  const app = document.querySelector('#app')?.__vue_app__
  const pinia = app?.config?.globalProperties?.$pinia
  if (!pinia) return 'no-pinia'
  const mod = await import('/src/stores/style.ts')
  mod.useStyleStore(pinia).applyEnvironmentConfig({ background: 'light', accentColor: '#7c6cf0' })
  return 'ok'
}

const browser = await p.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--force-color-profile=srgb'],
})
const newCtx = browser.createBrowserContext
  ? () => browser.createBrowserContext()
  : () => browser.createIncognitoBrowserContext()

for (const [name, route, sel] of [
  ['advisors', '/advisors', '.dw-panel'],
  ['worklog', '/worklog', '.wbp'],
  ['study', '/study', '.lt-panel'],
  ['output', '/output', '.stats-panel'],
  ['body', '/body', '.recovery-panel'],
]) {
  const ctx = await newCtx()
  const page = await ctx.newPage()
  await page.setViewport({ width: 1200, height: 900, deviceScaleFactor: 1 })
  await page.goto(BASE + route, { waitUntil: 'networkidle0', timeout: 45000 })
  await sleep(1400)
  if (theme === 'light') { await page.evaluate(TO_LIGHT); await sleep(1200) }
  const el = await page.$(sel)
  if (el) await el.screenshot({ path: `${OUT}/${theme}-${name}.png` })
  else console.log('no element', name, sel)
  console.log(`${theme}-${name}.png`)
  await ctx.close()
}
await browser.close()
console.log('done ->', OUT)

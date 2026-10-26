// 第九批-A：切浅底后背景随时间的收敛测试（判断探针是否采到「过渡中」状态）。
const puppeteer = await import('file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')
const p = puppeteer.default || puppeteer
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const CHROME = 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe'
const BASE = 'http://localhost:1025/#'

const TO_LIGHT = async () => {
  const app = document.querySelector('#app')?.__vue_app__
  const pinia = app?.config?.globalProperties?.$pinia
  if (!pinia) return 'no-pinia'
  const mod = await import('/src/stores/style.ts')
  mod.useStyleStore(pinia).applyEnvironmentConfig({ background: 'light', accentColor: '#7c6cf0' })
  return 'ok'
}

const MEASURE = () => {
  const px = (el) => {
    const r = el.getBoundingClientRect()
    return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }
  }
  const out = {}
  const grab = (sel) => {
    const el = document.querySelector(sel)
    if (!el) return null
    return { ...px(el), color: getComputedStyle(el).color }
  }
  out.dwTitle = grab('.dw-title')
  out.ltStatNum = grab('.lt-stat-num')
  out.wbpSub = grab('.wbp-sub')
  out.statPct = grab('.stat-pct')
  out.bodyBg = getComputedStyle(document.body).backgroundColor
  out.dataBg = document.documentElement.getAttribute('data-bg')
  return out
}

const browser = await p.launch({
  executablePath: CHROME, headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--force-color-profile=srgb'],
})
const ctx = await (browser.createBrowserContext ? browser.createBrowserContext() : browser.createIncognitoBrowserContext())
const page = await ctx.newPage()
await page.setViewport({ width: 1200, height: 900, deviceScaleFactor: 1 })
await page.goto(BASE + '/advisors', { waitUntil: 'networkidle0', timeout: 45000 })
await sleep(1500)
await page.evaluate(TO_LIGHT)
for (const s of [0.5, 1, 2, 4, 8, 16, 32]) {
  await sleep(s * 1000)
  const m = await page.evaluate(MEASURE)
  // 用 CDP 截一小块再采样太重；这里直接记录计算样式与 data-bg，背景像素用页面内 canvas 不行——
  // 故同时截整屏并在 Node 侧比对颜色不可行；改为输出 html 背景链的计算值。
  console.log(`t=+${String(s).padStart(2)}s  data-bg=${m.dataBg}  body=${m.bodyBg}  dwTitle.color=${m.dwTitle && m.dwTitle.color}  dwTitle.at=${m.dwTitle && m.dwTitle.x},${m.dwTitle && m.dwTitle.y}`)
}
await browser.close()
console.log('done')

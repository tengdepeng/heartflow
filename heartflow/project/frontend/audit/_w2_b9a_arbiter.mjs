// 第九批-A：仲裁实验——页面底到底是浅色还是被压暗？
// 取「页面裸背景」像素 vs 计算样式 --bg-primary；若两者差一个大暗系数 ⇒ 存在全页压暗层。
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

const INFO = () => {
  const cs = getComputedStyle(document.documentElement)
  const shell = document.querySelector('.app-shell')
  return {
    dataBg: document.documentElement.getAttribute('data-bg'),
    bgPrimary: cs.getPropertyValue('--bg-primary').trim(),
    shellBg: shell ? getComputedStyle(shell).backgroundColor : null,
    shellBgImg: shell ? getComputedStyle(shell).backgroundImage : null,
    bodyBg: getComputedStyle(document.body).backgroundColor,
    bodyBgImg: getComputedStyle(document.body).backgroundImage,
    htmlBg: getComputedStyle(document.documentElement).backgroundColor,
    // 找出视口中央上方一个「无元素覆盖」的点
    probe: (() => {
      const el = document.elementFromPoint(700, 120)
      return el ? el.className.toString().slice(0, 40) || el.tagName : null
    })(),
  }
}

const browser = await p.launch({
  executablePath: CHROME, headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--force-color-profile=srgb'],
})
const ctx = await (browser.createBrowserContext ? browser.createBrowserContext() : browser.createIncognitoBrowserContext())
const page = await ctx.newPage()
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 })
await page.goto(BASE + '/body', { waitUntil: 'networkidle0', timeout: 45000 })
await sleep(1500)
await page.evaluate(TO_LIGHT)
await sleep(1500)
console.log(JSON.stringify(await page.evaluate(INFO), null, 2))

// 截「当前视口」（非 fullPage），采样若干裸背景点
const shot = await page.screenshot({ encoding: 'base64' })
const sampled = await page.evaluateHandle(async (b64) => {
  const img = new Image()
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = 'data:image/png;base64,' + b64 })
  const cv = document.createElement('canvas')
  cv.width = img.width; cv.height = img.height
  const c = cv.getContext('2d')
  c.drawImage(img, 0, 0)
  const pts = [[40, 40], [700, 60], [1400, 100], [700, 860], [200, 300], [1000, 500]]
  return pts.map(([x, y]) => {
    const d = c.getImageData(x, y, 1, 1).data
    const el = document.elementFromPoint(x, y)
    return { x, y, px: [d[0], d[1], d[2]], el: el ? (el.className.toString().slice(0, 36) || el.tagName) : null }
  })
}, shot)
console.log(JSON.stringify(await sampled.jsonValue(), null, 2))
await browser.close()

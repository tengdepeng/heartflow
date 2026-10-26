// 第九批：验证 /study 在浅底主题下，抑制 night-dim 后渲染像素是否回到主题真色。
// 同时给出「同一元素在 dim ON/OFF 两种状态下的真实对比度」，供口径决策。
const puppeteer = await import('file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')
const p = puppeteer.default || puppeteer
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const CHROME = 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe'
const BASE = 'http://localhost:1025/#'
const ROUTES = JSON.parse(process.env.ROUTES || '["/study","/advisors","/output"]')

const TO_LIGHT = async () => {
  const app = document.querySelector('#app')?.__vue_app__
  const pinia = app?.config?.globalProperties?.$pinia
  if (!pinia) return 'no-pinia'
  const mod = await import('/src/stores/style.ts')
  mod.useStyleStore(pinia).applyEnvironmentConfig({ background: 'light', accentColor: '#7c6cf0' })
  return 'ok'
}

// 找到页面上「大面积、非文本」的背景采样点：取 .main-content 内若干候选坐标
const SAMPLE = async () => {
  // 抑制/恢复工具（内联 important，避免被 Vue 内联 style 覆盖）
  const setDim = (on) => {
    document.documentElement.classList.toggle('night-dim', on)
    const ov = document.querySelector('.night-dim-overlay')
    if (ov) ov.style.setProperty('display', on ? '' : 'none', 'important')
    const sb = document.querySelector('.sabbath-overlay')
    if (sb) sb.style.setProperty('display', 'none', 'important') // 安息日叠层同样干扰
  }
  window.__setDim = setDim
  return true
}

const browser = await p.launch({
  executablePath: CHROME, headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--force-color-profile=srgb'],
})
const ctx = await (browser.createBrowserContext ? browser.createBrowserContext() : browser.createIncognitoBrowserContext())

for (const route of ROUTES) {
  const page = await ctx.newPage()
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 })
  await page.goto(BASE + route, { waitUntil: 'networkidle0', timeout: 45000 })
  await sleep(1400)
  const how = await page.evaluate(TO_LIGHT)
  await sleep(1500)
  await page.evaluate(SAMPLE)

  const results = {}
  for (const on of [true, false]) {
    await page.evaluate((v) => window.__setDim(v), on)
    await sleep(900)
    const shot = await page.screenshot({ encoding: 'base64' })
    const px = await page.evaluateHandle(async (b64) => {
      const img = new Image()
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = 'data:image/png;base64,' + b64 })
      const cv = document.createElement('canvas')
      cv.width = img.width; cv.height = img.height
      const c = cv.getContext('2d'); c.drawImage(img, 0, 0)
      // 顶部导航条上方留白区 / 内容区空白处
      return [[60, 200], [720, 300], [720, 520], [1380, 200]].map(([x, y]) => {
        const d = c.getImageData(x, y, 1, 1).data
        return { pt: [x, y], px: [d[0], d[1], d[2]] }
      })
    }, shot)
    results[on ? 'dimON' : 'dimOFF'] = await px.jsonValue()
  }
  const cs = await page.evaluate(() => {
    const shell = document.querySelector('.app-shell')
    return {
      dataBg: document.documentElement.getAttribute('data-bg'),
      htmlClass: document.documentElement.className,
      shellBg: shell ? getComputedStyle(shell).backgroundColor : null,
    }
  })
  console.log('\n===== ' + route + ' 切换=' + how + ' =====')
  console.log('  计算样式:', JSON.stringify(cs))
  console.log('  night-dim ON :', JSON.stringify(results.dimON))
  console.log('  night-dim OFF:', JSON.stringify(results.dimOFF))
  await page.close()
}
await browser.close()

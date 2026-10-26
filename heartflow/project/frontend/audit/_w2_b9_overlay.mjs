// 第九批：绘制栈仲裁 —— 浅底主题下「渲染像素」被谁压暗？
// 输出：命中点的完整元素栈 + 每个可能参与绘制的属性 + 渲染像素 vs 计算样式底。
const puppeteer = await import('file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')
const p = puppeteer.default || puppeteer
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const CHROME = 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe'
const BASE = 'http://localhost:1025/#'
const ROUTE = process.env.ROUTE || '/study'
const PTS = JSON.parse(process.env.PTS || '[[720,300],[720,500]]')

const TO_LIGHT = async () => {
  const app = document.querySelector('#app')?.__vue_app__
  const pinia = app?.config?.globalProperties?.$pinia
  if (!pinia) return 'no-pinia'
  const mod = await import('/src/stores/style.ts')
  mod.useStyleStore(pinia).applyEnvironmentConfig({ background: 'light', accentColor: '#7c6cf0' })
  return 'ok'
}

// 收集某点「可视」的完整绘制参与栈
const STACK = (pt) => {
  const [x, y] = pt
  const out = []
  for (const el of document.elementsFromPoint(x, y)) {
    const s = getComputedStyle(el)
    const r = el.getBoundingClientRect()
    out.push({
      tag: el.tagName,
      cls: (el.className.toString() || '').slice(0, 40),
      zIndex: s.zIndex,
      position: s.position,
      opacity: s.opacity,
      mixBlend: s.mixBlendMode,
      filter: s.filter,
      backdrop: s.backdropFilter,
      bgColor: s.backgroundColor,
      bgImage: s.backgroundImage === 'none' ? null : s.backgroundImage.slice(0, 90),
      boxShadow: s.boxShadow === 'none' ? null : s.boxShadow.slice(0, 70),
      rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
    })
  }
  // 另外揪出「全屏覆盖但未参与 elementFromPoint（pointer-events:none）」的家伙
  const ghosts = []
  for (const el of document.querySelectorAll('body *')) {
    const s = getComputedStyle(el)
    if (s.pointerEvents === 'none' && (s.position === 'fixed' || s.position === 'absolute')) {
      const r = el.getBoundingClientRect()
      if (r.width > 800 && r.height > 400) {
        ghosts.push({
          tag: el.tagName, cls: (el.className.toString() || '').slice(0, 40),
          position: s.position, zIndex: s.zIndex, opacity: s.opacity,
          mixBlend: s.mixBlendMode, filter: s.filter, bgColor: s.backgroundColor,
          bgImage: s.backgroundImage === 'none' ? null : s.backgroundImage.slice(0, 110),
          rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
        })
      }
    }
  }
  return { stack: out, ghosts }
}

const browser = await p.launch({
  executablePath: CHROME, headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--force-color-profile=srgb'],
})
const ctx = await (browser.createBrowserContext ? browser.createBrowserContext() : browser.createIncognitoBrowserContext())
const page = await ctx.newPage()
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 })
await page.goto(BASE + ROUTE, { waitUntil: 'networkidle0', timeout: 45000 })
await sleep(1500)
const how = await page.evaluate(TO_LIGHT)
await sleep(1600)

console.log('ROUTE=' + ROUTE, '切换=' + how)
for (const pt of PTS) {
  const info = await page.evaluate(STACK, pt)
  console.log('\n===== POINT ' + JSON.stringify(pt) + ' =====')
  console.log('绘制栈（由顶至底）:')
  for (const s of info.stack) {
    console.log('  ', (s.tag + '.' + s.cls).padEnd(46), 'z=' + s.zIndex, s.position.padEnd(8),
      'op=' + s.opacity, s.mixBlend !== 'normal' ? 'blend=' + s.mixBlend : '',
      'bg=' + s.bgColor, s.bgImage ? 'img=' + s.bgImage : '')
  }
  if (info.ghosts.length) {
    console.log('  [pointer-events:none 全屏候选]')
    for (const g of info.ghosts) {
      console.log('  !', (g.tag + '.' + g.cls).padEnd(46), 'z=' + g.zIndex, g.position.padEnd(8),
        'op=' + g.opacity, g.mixBlend !== 'normal' ? 'blend=' + g.mixBlend : '',
        'bg=' + g.bgColor, g.bgImage ? 'img=' + g.bgImage : '', 'rect=' + JSON.stringify(g.rect))
    }
  }
}

// 渲染像素采样
const shot = await page.screenshot({ encoding: 'base64' })
const px = await page.evaluateHandle(async (b64, pts) => {
  const img = new Image()
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = 'data:image/png;base64,' + b64 })
  const cv = document.createElement('canvas')
  cv.width = img.width; cv.height = img.height
  const c = cv.getContext('2d')
  c.drawImage(img, 0, 0)
  return pts.map(([x, y]) => {
    const d = c.getImageData(x, y, 1, 1).data
    return { x, y, px: [d[0], d[1], d[2]] }
  })
}, shot, PTS)
console.log('\n渲染像素:', JSON.stringify(await px.jsonValue()))
await browser.close()

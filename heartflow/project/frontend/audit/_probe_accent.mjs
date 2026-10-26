import puppeteer from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js'

const b = await puppeteer.launch({
  executablePath: 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe',
  headless: true, args: ['--no-sandbox', '--disable-gpu'],
})
const pg = await b.newPage()
await pg.setViewport({ width: 1440, height: 1000 })
await pg.goto('http://localhost:1020/#/career', { waitUntil: 'networkidle0', timeout: 45000 })
await new Promise((r) => setTimeout(r, 1800))

const read = () => pg.evaluate(() => {
  const cs = getComputedStyle(document.documentElement)
  return {
    accent: cs.getPropertyValue('--accent').trim(),
    accentRgb: cs.getPropertyValue('--accent-rgb').trim(),
    bg: document.documentElement.getAttribute('data-bg'),
    bodyBg: getComputedStyle(document.body).backgroundColor,
  }
})

console.log('初始:', JSON.stringify(await read()))

// 走真实路径：切浅底（应用会调 store.applyEnvironmentConfig）
await pg.evaluate(() => {
  // 触发设置面板的浅底切换（与 UI 同一 store 路径）
  const ev = new CustomEvent('hf-apply-light', { detail: true })
  window.dispatchEvent(ev)
})
// 若上面的自定义事件不生效，直接调 store（Pinia 实例挂在 app 上）
const applied = await pg.evaluate(async () => {
  const app = document.querySelector('#app')?.__vue_app__
  const pinia = app?.config?.globalProperties?.$pinia
  if (!pinia) return 'no-pinia'
  const mod = await import('/src/stores/style.ts')
  const store = mod.useStyleStore(pinia)
  store.applyEnvironmentConfig({ background: 'light', accentColor: '#7c6cf0' })
  return 'ok'
})
console.log('store 调用:', applied)
await new Promise((r) => setTimeout(r, 600))
console.log('切浅底后:', JSON.stringify(await read()))

// 对比度实测
const cr = await pg.evaluate(() => {
  const parse = (c) => { const m = c.match(/[\d.]+/g); return m ? [+m[0], +m[1], +m[2]] : null }
  const lum = (rgb) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4) }; return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]) }
  const bg = parse(getComputedStyle(document.body).backgroundColor)
  const acc = parse(getComputedStyle(document.documentElement).getPropertyValue('--accent'))
  const la = lum(acc), lb = lum(bg)
  return { accent: acc, ratio: +((Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)).toFixed(2) }
})
console.log('强调色对比度:', JSON.stringify(cr))
await b.close()

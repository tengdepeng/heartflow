const puppeteer = await import('file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')
const p = puppeteer.default || puppeteer
const browser = await p.launch({ executablePath: 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe', headless: true, args: ['--no-sandbox','--disable-gpu','--force-color-profile=srgb'] })
const page = await browser.newPage()
await page.setViewport({ width: 1440, height: 1000 })
await page.goto('http://localhost:1025/#/discipline-workshop', { waitUntil: 'networkidle0', timeout: 45000 })
await new Promise(r => setTimeout(r, 1500))
await page.evaluate(async () => {
  const app = document.querySelector('#app')?.__vue_app__
  const pinia = app?.config?.globalProperties?.$pinia
  const mod = await import('/src/stores/style.ts')
  mod.useStyleStore(pinia).applyEnvironmentConfig({ background: 'light', accentColor: '#7c6cf0' })
})
await new Promise(r => setTimeout(r, 1200))
const info = await page.evaluate(() => {
  const gsp = document.querySelector('.gsp')
  const out = {
    localHfSurface: getComputedStyle(gsp).getPropertyValue('--hf-surface').trim(),
    localBgSurface: getComputedStyle(gsp).getPropertyValue('--bg-surface').trim(),
    cls: gsp.className,
    bg: getComputedStyle(gsp).backgroundColor,
    parentCls: gsp.parentElement.className,
    parentBg: getComputedStyle(gsp.parentElement).backgroundColor,
    grandCls: gsp.parentElement.parentElement?.className,
    grandBg: getComputedStyle(gsp.parentElement.parentElement).backgroundColor,
  }
  return out
})
console.log(JSON.stringify(info, null, 2))
await browser.close()

// 零 console 验收：深/浅两模式加载，收集 console.error / pageerror。
// 用法：CONSOLE_ROUTE=/math-hall node audit/_probe_console.mjs（默认 /body-wisdom）
const puppeteer = await import('file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')
const p = puppeteer.default || puppeteer
const CHROME = 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe'
const BASE = 'http://127.0.0.1:1025/#'
const sleep = (ms) => new Promise(r => setTimeout(r, ms))
const browser = await p.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox','--disable-gpu','--force-color-profile=srgb'] })
const newCtx = browser.createBrowserContext ? () => browser.createBrowserContext() : () => browser.createIncognitoBrowserContext()
for (const mode of ['deep','light']) {
  const ctx = await newCtx(); const page = await ctx.newPage()
  const errs = []
  page.on('console', m => { if (m.type() === 'error') errs.push('console.error: ' + m.text()) })
  page.on('pageerror', e => errs.push('pageerror: ' + e.message))
  await page.goto(BASE + (process.env.CONSOLE_ROUTE || '/body-wisdom'), { waitUntil: 'networkidle0', timeout: 45000 })
  await sleep(1400)
  if (mode === 'light') { await page.evaluate(async () => { const a=document.querySelector('#app')?.__vue_app__; const pinia=a?.config?.globalProperties?.$pinia; const m=await import('/src/stores/style.ts'); m.useStyleStore(pinia).applyEnvironmentConfig({background:'light',accentColor:'#7c6cf0'}) }); await sleep(1200) }
  console.log(`[${mode}] console errors = ${errs.length}`)
  for (const e of errs.slice(0,10)) console.log('   ' + e)
  await ctx.close()
}
await browser.close()

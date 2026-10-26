// 烟测：Timeline 十个子签逐一切换，验证子视图链不断、无 console 错误
import pkg from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js'
const { chromium } = pkg
const exe = 'C:/Users/tengxiaosu/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe'

const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1288, height: 800 } })
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERR ' + e.message))

await page.addInitScript(() => {
  const notes = []
  const d0 = new Date(); d0.setHours(9, 0, 0, 0)
  for (let i = 0; i < 30; i++) {
    const ts = new Date(d0.getTime() + i * 60000).toISOString()
    notes.push({ id: 'probe-' + i, title: '笔记 ' + i, content: 'x'.repeat(80), tags: ['探针'], createdAt: ts, updatedAt: ts })
  }
  localStorage.setItem('heartflow:storage', JSON.stringify({ version: 10, notes }))
})

await page.goto('http://localhost:1001/#/timeline', { waitUntil: 'networkidle', timeout: 45000 })
await page.waitForSelector('.rh-title, .header-title', { timeout: 20000 })
await page.waitForTimeout(1200)

const tabs = await page.evaluate(() =>
  [...document.querySelectorAll('.tab-bar .sub-tab')].map((b, i) => ({ i, label: b.textContent?.trim() }))
)

const out = []
for (const t of tabs) {
  await page.evaluate((i) => {
    document.querySelectorAll('.tab-bar .sub-tab')[i].click()
  }, t.i)
  await page.waitForTimeout(700)
  const m = await page.evaluate(() => {
    const svc = document.querySelector('.sub-view-container')
    const child = svc?.firstElementChild
    const tl = document.querySelector('.timeline-view')
    return {
      svcH: svc?.clientHeight ?? -1,
      svcSH: svc?.scrollHeight ?? -1,
      tlH: tl?.clientHeight ?? -1,
      childTag: child?.tagName?.toLowerCase() ?? null,
      childClass: (child?.className && typeof child.className === 'string') ? child.className.slice(0, 40) : '',
      activeLabel: document.querySelector('.sub-tab.active')?.textContent?.trim() ?? null,
    }
  })
  out.push({ label: t.label, ...m })
}

await browser.close()
console.log(JSON.stringify({ out, errors }, null, 2))

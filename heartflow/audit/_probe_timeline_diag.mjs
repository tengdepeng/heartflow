// 诊断：Timeline 路由为何没渲染 .rh-title
import pkg from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js'
const { chromium } = pkg
const exe = 'C:/Users/tengxiaosu/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe'

const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1288, height: 800 } })
page.on('console', (m) => console.log('[' + m.type() + ']', m.text().slice(0, 300)))
page.on('pageerror', (e) => console.log('[PAGEERR]', e.message.slice(0, 500)))

await page.addInitScript(() => {
  const notes = []
  const d0 = new Date(); d0.setHours(9, 0, 0, 0)
  for (let i = 0; i < 30; i++) {
    const ts = new Date(d0.getTime() + i * 60000).toISOString()
    notes.push({ id: 'probe-' + i, title: '笔记 ' + i, content: 'x'.repeat(80), tags: ['探针'], createdAt: ts, updatedAt: ts })
  }
  localStorage.setItem('heartflow:storage', JSON.stringify({ version: 10, notes }))
})

await page.goto('http://localhost:1001/timeline', { waitUntil: 'networkidle', timeout: 45000 })
await page.waitForTimeout(6000)
console.log('URL:', page.url())
const info = await page.evaluate(() => ({
  url: location.href,
  hash: location.hash,
  bodyStart: document.body.innerHTML.slice(0, 600),
  hasApp: !!document.querySelector('#app'),
  appChildren: document.querySelector('#app')?.children.length ?? -1,
  hasRhTitle: !!document.querySelector('.rh-title'),
  hasTimelineView: !!document.querySelector('.timeline-view'),
  anyHeader: [...document.querySelectorAll('h1')].map((h) => h.className + '|' + h.textContent?.trim().slice(0, 20)),
  lsKeys: Object.keys(localStorage),
}))
console.log(JSON.stringify(info, null, 2))
await page.screenshot({ path: 'E:/Heartflow/heartflow/.workbuddy/shots/_diag_timeline.png' })
await browser.close()

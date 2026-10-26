import { createRequire } from 'module'
import path from 'path'
const require2 = createRequire(import.meta.url)
const WS = 'C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules'
const { chromium } = require2(path.join(WS, 'playwright-core'))

const browser = await chromium.launch({
  executablePath: 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe',
  headless: true,
})
const page = await browser.newPage({ viewport: { width: 1440, height: 1200 } })
page.on('pageerror', (e) => console.log('PAGEERROR:', String(e).slice(0, 300)))
page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE-ERR:', m.text().slice(0, 200)) })

await page.goto('http://localhost:1001/#/constitution/editor', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForTimeout(4000)

const info = await page.evaluate(() => {
  const body = document.body
  return {
    url: location.href,
    title: document.title,
    hasMain: !!document.querySelector('.main-content'),
    mainTextLen: (document.querySelector('.main-content')?.innerText || '').length,
    firstText: (document.querySelector('.main-content')?.innerText || '').slice(0, 300),
    dtPanel: !!document.querySelector('.dt-panel'),
    dtTokens: document.querySelectorAll('.dt-token').length,
    ceDesignTokens: !!document.querySelector('.ce-design-tokens'),
    sectionTitles: Array.from(document.querySelectorAll('.section-title')).map((e) => e.textContent.trim()).slice(0, 12),
    clauseEditor: !!document.querySelector('.cep-clause-list, .cep-panel, [class*="cep-"]'),
  }
})
console.log(JSON.stringify(info, null, 2))

// 截图存档
await page.screenshot({ path: 'E:/Heartflow/heartflow/audit/probe-constitution-editor.png', fullPage: false })
console.log('截图已存')
await browser.close()

import { chromium } from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs'

const BASE = 'http://localhost:1010'
const EXE = 'C:/Users/tengxiaosu/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe'

const res = { steps: [] }
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] })
const page = await browser.newPage({ viewport: { width: 900, height: 1400 } })
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))

await page.goto(`${BASE}/#/seasonal`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1500)

res.panelPresent = await page.locator('.stp').count()
res.total = await page.locator('.stp-total').first().innerText().catch(() => '0')

// season chips counts
const chipCounts = await page.$$eval('.stp-chip-num', (ns) => ns.map((n) => n.textContent.trim()))
res.chipCounts = chipCounts

// click 春 chip -> 6 items
await page.locator('[data-test="stp-season-spring"]').click()
await page.waitForTimeout(300)
res.springItems = await page.locator('.stp-item').count()
res.springFirst = await page.locator('.stp-name').first().innerText().catch(() => '')

// back to all
await page.locator('[data-test="stp-season-all"]').click()
await page.waitForTimeout(300)
res.allItems = await page.locator('.stp-item').count()

// search 春分
await page.locator('[data-test="stp-search"]').fill('春分')
await page.waitForTimeout(300)
res.searchItems = await page.locator('.stp-item').count()
res.searchFirst = await page.locator('.stp-name').first().innerText().catch(() => '')

// clear search
await page.locator('[data-test="stp-search"]').fill('')
await page.waitForTimeout(200)

// expand 民俗要点 on first item
await page.locator('.stp-more').first().click()
await page.waitForTimeout(200)
res.customShown = await page.locator('.stp-custom').first().isVisible().catch(() => false)
res.customLen = (await page.locator('.stp-custom').first().innerText().catch(() => '')).length

// toggle off
await page.locator('[data-test="stp-toggle"]').click()
await page.waitForTimeout(200)
res.bodyHiddenAfterToggle = (await page.locator('.stp-body').count()) === 0

res.consoleErrors = errors.length
res.consoleSample = errors.slice(0, 3)

await page.screenshot({ path: 'hf_term_shot.png', fullPage: true })
await browser.close()
console.log('PROBE_RESULT ' + JSON.stringify(res))

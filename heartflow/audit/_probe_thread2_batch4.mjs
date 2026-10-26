// 真机探针：线程2 第4批 AdvisorHub（幕僚大厅）
import pkg from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js'
const { chromium } = pkg
const exe = 'C:/Users/tengxiaosu/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe'

const seed = {
  version: 10,
  notes: [],
  advisors: [
    { id: 'a1', name: '青衡', role: 'hermit', personality: 'calm', state: 'active', affinity: 45, level: 2, totalInteractions: 30, createdAt: '2026-01-01T00:00:00Z', lastActiveAt: null, unlocked: true },
    { id: 'a2', name: '退役者', role: 'scholar', personality: 'warm', state: 'retired', affinity: 80, level: 4, totalInteractions: 120, createdAt: '2026-01-01T00:00:00Z', lastActiveAt: null, unlocked: true, retired: true, retiredAt: '2026-06-15T00:00:00Z' },
  ],
}

const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1288, height: 800 } })
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERR ' + e.message))
await page.addInitScript((s) => { localStorage.setItem('heartflow:storage', JSON.stringify(s)) }, seed)
await page.goto('http://localhost:1001/#/advisors', { waitUntil: 'networkidle', timeout: 45000 })
await page.waitForSelector('.rh-title', { timeout: 20000 })
await page.waitForTimeout(2500)

const result = await page.evaluate(() => {
  const q = (s) => document.querySelector(s)
  const qa = (s) => [...document.querySelectorAll(s)]
  const txt = (s) => q(s)?.textContent?.trim() ?? null
  const inHeader = (s) => { const el = q(s); return !!el && !!el.closest('.room-header') }
  return {
    title: txt('.rh-title'),
    kicker: txt('.rh-kicker'),
    subtitle: txt('.rh-subtitle'),
    diamond: !!q('.rh-orn-diamond'),
    bespokeGone: !q('.ah-header') && !q('.ah-title') && !q('.header-ornament'),
    overviewInHeader: inHeader('.ah-overview'),
    overviewVals: qa('.ah-overview .ah-overview-value').map((e) => e.textContent?.trim()),
    overviewLabels: qa('.ah-overview .ah-overview-label').map((e) => e.textContent?.trim()),
    commandSection: !!q('.ah-command-section'),
    commandInput: !!q('.ah-command-input'),
    decomposePanel: !!q('[data-test="command-decompose"]'),
    dispatchPanel: !!q('.dsp-panel'),
    featureSearch: !!q('.ah-scheduler-section'),
    decisionWheel: qa('.ah-command-section').length,
    advisorCards: qa('.ah-advisor-card').length,
    dormantCards: qa('.ah-advisor-card.dormant').length,
    scheduler: !!q('.ah-scheduler'),
  }
})
await page.screenshot({ path: 'E:/Heartflow/heartflow/.workbuddy/shots/thread2-batch4-advisorhub.png' })
await browser.close()
console.log(JSON.stringify({ ...result, errors }, null, 2))

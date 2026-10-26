// 真机探针：线程2 第3批两视图（MathHall / AdvisorAffinity）
import pkg from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js'
const { chromium } = pkg
const exe = 'C:/Users/tengxiaosu/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe'

const seed = {
  version: 10,
  notes: [],
  advisors: [
    { id: 'a1', name: '青衡', role: 'hermit', personality: 'calm', state: 'active', affinity: 45, level: 2, totalInteractions: 30, createdAt: '2026-01-01T00:00:00Z', lastActiveAt: null, unlocked: true, witnessLog: [{ at: new Date().toISOString(), eventType: 'focus_complete', advisorId: 'a1' }] },
    { id: 'a2', name: '退役者', role: 'scholar', personality: 'warm', state: 'retired', affinity: 80, level: 4, totalInteractions: 120, createdAt: '2026-01-01T00:00:00Z', lastActiveAt: null, unlocked: true, retired: true, retiredAt: '2026-06-15T00:00:00Z' },
  ],
}

const browser = await chromium.launch({ executablePath: exe })
const errors = []

async function visit(hash, shot) {
  const page = await browser.newPage({ viewport: { width: 1288, height: 800 } })
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${hash}] ` + m.text()) })
  page.on('pageerror', (e) => errors.push(`[${hash}] PAGEERR ` + e.message))
  await page.addInitScript((s) => { localStorage.setItem('heartflow:storage', JSON.stringify(s)) }, seed)
  await page.goto('http://localhost:1001/#' + hash, { waitUntil: 'networkidle', timeout: 45000 })
  await page.waitForTimeout(2200)
  const result = await page.evaluate(() => {
    const q = (s) => document.querySelector(s)
    const qa = (s) => [...document.querySelectorAll(s)]
    const txt = (s) => q(s)?.textContent?.trim() ?? null
    const inHeader = (s) => { const el = q(s); return !!el && !!el.closest('.room-header') }
    return {
      title: txt('.rh-title'), kicker: txt('.rh-kicker'), subtitle: txt('.rh-subtitle'),
      diamond: !!q('.rh-orn-diamond'),
      metaInHeader: inHeader('.mh-intro--clause, .af-overview'),
      breadcrumbInHeader: inHeader('.af-btn-back'),
      mhClause: txt('.mh-intro--clause'),
      mhGroups: qa('.mh-catalog .mh-group').length,
      mhCards: qa('.mh-catalog .mh-card').length,
      mhChips: qa('.mh-catalog .mh-chip').length,
      mhInvHeads: qa('.mh-inv-head').length,
      mhAnalyze: !!q('.mh-analyze'),
      afOverviewVals: qa('.af-overview .af-stat-value').map((e) => e.textContent?.trim()),
      afCards: qa('.af-grid .af-card').length,
      afDist: qa('.af-dist-seg').length,
      afBackBtn: !!q('.af-btn-back'),
      afWitness: qa('.af-witness-item').length,
    }
  })
  await page.screenshot({ path: 'E:/Heartflow/heartflow/.workbuddy/shots/thread2-batch3-' + shot + '.png' })
  await page.close()
  return result
}

const out = {}
out.mathHall = await visit('/math-hall', 'mathhall')
out.advisorAffinity = await visit('/advisors/affinity', 'affinity')
await browser.close()
console.log(JSON.stringify({ ...out, errors }, null, 2))

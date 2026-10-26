// 真机探针：线程2 第6批 EmotionGarden（情绪花房 /garden）
import pkg from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js'
const { chromium } = pkg
import { readdirSync, existsSync } from 'node:fs'
const base = 'C:/Users/tengxiaosu/AppData/Local/ms-playwright'
const dir = readdirSync(base).filter((d) => d.startsWith('chromium-')).sort().pop()
const exe = `${base}/${dir}/chrome-win64/chrome.exe`
if (!existsSync(exe)) throw new Error('chrome not found: ' + exe)

const types = ['happy', 'calm', 'sad', 'anxious', 'angry']
const emotions = Array.from({ length: 12 }, (_, i) => ({
  id: `emotion_test_${i}`,
  type: types[i % types.length],
  note: '',
  createdAt: new Date(Date.now() - i * 86400000).toISOString(),
}))
const seed = { version: 10, notes: [], advisors: [], emotions, kvStore: {} }

const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1288, height: 800 } })
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERR ' + e.message))
await page.addInitScript((s) => { localStorage.setItem('heartflow:storage', JSON.stringify(s)) }, seed)
await page.goto('http://localhost:1001/#/garden', { waitUntil: 'networkidle', timeout: 45000 })
await page.waitForSelector('.garden-title', { timeout: 20000 })
await page.waitForTimeout(3000)

const result = await page.evaluate(() => {
  const q = (s) => document.querySelector(s)
  const qa = (s) => [...document.querySelectorAll(s)]
  const txt = (s) => q(s)?.textContent?.trim() ?? null
  const w = (s) => { const e = q(s); return e ? Math.round(e.getBoundingClientRect().width) : null }
  const left = (s) => { const e = q(s); return e ? Math.round(e.getBoundingClientRect().left) : null }
  const shell = q('.room-layout')
  const header = q('.room-header')
  const amb = q('.garden-ambient')
  const inHeader = (s) => { const el = q(s); return !!el && !!el.closest('.room-header') }
  return {
    // 头衔（本房 bespoke 槽位保留）
    title: txt('.garden-title'),
    kicker: txt('.garden-kicker'),
    subtitle: txt('.rh-subtitle'),
    ornamentDiamond: !!q('.room-header .orn-diamond'),
    // 壳层挂载形态：类名应在 .room-layout 上，而非直接贴在 .room-header
    shellHasClass: !!shell?.classList.contains('garden-room-header'),
    headerHasClass: !!header?.classList.contains('garden-room-header'),
    // #meta 位：概览 + 统计
    overviewInHeader: inHeader('.garden-overview'),
    statsInHeader: inHeader('.stats-section'),
    overviewW: w('.garden-overview'),
    overviewLeft: left('.garden-overview'),
    statsW: w('.stats-section'),
    statBoxes: qa('.stats-section .stat-box').length,
    overviewCards: qa('.garden-overview .overview-card').length,
    // 默认槽内容
    panels: { ghp: !!q('.ghp-panel'), gnp: !!q('.gnp'), gsp: !!q('.gsp') },
    panelWidths: { ghp: w('.ghp-panel'), gnp: w('.gnp'), gsp: w('.gsp') },
    filterSection: !!q('.filter-section'),
    emotionPicker: !!q('.emotion-picker'),
    inputRow: !!q('.input-row'),
    envControls: !!q('.env-controls'),
    envStatus: !!q('.env-status'),
    emoBtns: qa('.emotion-picker .emo-btn').length,
    // floor 留壳外：全宽 + 位于壳层之后
    floorW: w('.garden-floor'),
    floorOutsideShell: !!q('.garden-floor') && !q('.garden-floor')?.closest('.room-layout'),
    // 壳层抬升
    shellZ: shell ? getComputedStyle(shell).zIndex : null,
    shellPos: shell ? getComputedStyle(shell).position : null,
    ambientZ: amb ? getComputedStyle(amb).zIndex : null,
    raised: shell && amb ? Number(getComputedStyle(shell).zIndex) > Number(getComputedStyle(amb).zIndex) : false,
    // body 居中（面板内容宽保留）
    bodyAlign: q('.room-layout__body') ? getComputedStyle(q('.room-layout__body')).alignItems : null,
    bodyGap: q('.room-layout__body') ? getComputedStyle(q('.room-layout__body')).rowGap : null,
    // 页面可滚动性（内容高于视口）
    pageScrollable: document.documentElement.scrollHeight > document.documentElement.clientHeight,
  }
})
await page.screenshot({ path: 'E:/Heartflow/heartflow/.workbuddy/shots/thread2-batch6-emotiongarden-top.png' })
await page.evaluate(() => { const e = document.querySelector('.ghp-panel'); e && e.scrollIntoView() })
await page.waitForTimeout(600)
await page.screenshot({ path: 'E:/Heartflow/heartflow/.workbuddy/shots/thread2-batch6-emotiongarden-panels.png' })
await page.evaluate(() => { const e = document.querySelector('.garden-floor'); e && e.scrollIntoView() })
await page.waitForTimeout(600)
await page.screenshot({ path: 'E:/Heartflow/heartflow/.workbuddy/shots/thread2-batch6-emotiongarden-floor.png' })
await browser.close()

const checks = {
  title: result.title === '情绪花房',
  kicker: result.kicker === '只记录，不裁判',
  subtitle: (result.subtitle || '').includes('每一种情绪都先有位置'),
  ornamentDiamond: result.ornamentDiamond,
  shellHasClass: result.shellHasClass,
  headerHasClass: !result.headerHasClass,
  overviewInHeader: result.overviewInHeader,
  statsInHeader: result.statsInHeader,
  overviewW: result.overviewW === 860,
  overviewCentered: result.overviewLeft === Math.round((1288 - 860) / 2),
  statsW: result.statsW === 860,
  statBoxes: result.statBoxes === 4,
  overviewCards: result.overviewCards === 3,
  panels: result.panels.ghp && result.panels.gnp && result.panels.gsp,
  panelWidthsPreserved: result.panelWidths.ghp === 265 && result.panelWidths.gnp === 1240 && result.panelWidths.gsp === 457,
  filterSection: result.filterSection,
  emotionPicker: result.emotionPicker,
  inputRow: result.inputRow,
  envControls: result.envControls,
  envStatus: result.envStatus,
  emoBtns: result.emoBtns === 5,
  floorW: result.floorW === 1288,
  floorOutsideShell: result.floorOutsideShell,
  raised: result.raised,
  bodyAlign: result.bodyAlign === 'center',
  bodyGap: result.bodyGap === '0px',
  noConsoleErrors: errors.length === 0,
}
console.log(JSON.stringify({ result, checks, errors }, null, 2))
const failed = Object.entries(checks).filter(([, v]) => !v).map(([k]) => k)
console.log(failed.length ? `FAILED: ${failed.join(', ')}` : 'VERDICT PASS')

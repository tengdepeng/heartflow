// 真机探针：线程2 第5批 TimeCorridorView（时间长廊 /time-corridor）
import pkg from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js'
const { chromium } = pkg
// 探 Chrome 实际路径（版本目录会变）
import { readdirSync, existsSync } from 'node:fs'
const base = 'C:/Users/tengxiaosu/AppData/Local/ms-playwright'
const dir = readdirSync(base).filter((d) => d.startsWith('chromium-')).sort().pop()
const exe = `${base}/${dir}/chrome-win64/chrome.exe`
if (!existsSync(exe)) throw new Error('chrome not found: ' + exe)

const now = Date.now()
const day = 86400000
const iso = (offset) => new Date(now - offset * day).toISOString()
const seed = {
  version: 10,
  notes: [],
  advisors: [],
  crystals: [
    { id: 'c1', sessionId: 's1', color: '#c9b18a', intensity: 0.8, createdAt: iso(5), shape: 'diamond' },
    { id: 'c2', sessionId: 's2', color: '#c9b18a', intensity: 0.6, createdAt: iso(5), shape: 'diamond' },
    { id: 'c3', sessionId: 's3', color: '#c9b18a', intensity: 0.5, createdAt: iso(4), shape: 'diamond' },
    { id: 'c4', sessionId: 's4', color: '#c9b18a', intensity: 0.7, createdAt: iso(2), shape: 'diamond' },
    { id: 'c5', sessionId: 's5', color: '#c9b18a', intensity: 0.4, createdAt: iso(0), shape: 'diamond' },
  ],
  sessions: [
    // 感知数据：≥2 个有效会话（startedAt 非空 + elapsed>0，不同日）
    { id: 's1', status: 'completed', mode: 'focus', plannedDuration: 1500000, elapsed: 1500000, startedAt: iso(5), pausedDuration: 0, pausedAt: null, completedAt: iso(5), tags: [], note: '', carrierId: null },
    { id: 's2', status: 'completed', mode: 'focus', plannedDuration: 3600000, elapsed: 3600000, startedAt: iso(4), pausedDuration: 0, pausedAt: null, completedAt: iso(4), tags: [], note: '', carrierId: null },
    { id: 's3', status: 'completed', mode: 'focus', plannedDuration: 1800000, elapsed: 1800000, startedAt: iso(2), pausedDuration: 0, pausedAt: null, completedAt: iso(2), tags: [], note: '', carrierId: null },
    // 专注节奏：今日 10min + 昨日 10min ⇒ 今日完成 1、连续 2 天
    { id: 's4', status: 'completed', mode: 'focus', plannedDuration: 600000, elapsed: 600000, startedAt: iso(0), pausedDuration: 0, pausedAt: null, completedAt: iso(0), tags: [], note: '', carrierId: null },
    { id: 's5', status: 'completed', mode: 'focus', plannedDuration: 600000, elapsed: 600000, startedAt: iso(1), pausedDuration: 0, pausedAt: null, completedAt: iso(1), tags: [], note: '', carrierId: null },
  ],
  kvStore: {},
}

const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1288, height: 800 } })
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERR ' + e.message))
await page.addInitScript((s) => { localStorage.setItem('heartflow:storage', JSON.stringify(s)) }, seed)
await page.goto('http://localhost:1001/#/time-corridor', { waitUntil: 'networkidle', timeout: 45000 })
await page.waitForSelector('.rh-title', { timeout: 20000 })
await page.waitForTimeout(3000)

const result = await page.evaluate(() => {
  const q = (s) => document.querySelector(s)
  const qa = (s) => [...document.querySelectorAll(s)]
  const txt = (s) => q(s)?.textContent?.trim() ?? null
  const inHeader = (s) => { const el = q(s); return !!el && !!el.closest('.room-header') }
  const rl = q('.room-layout')
  const amb = q('.tcv-ambient')
  const cs = rl ? getComputedStyle(rl) : null
  const acs = amb ? getComputedStyle(amb) : null
  return {
    // 头衔四件套
    title: txt('.rh-title'),
    kicker: txt('.rh-kicker'),
    subtitle: txt('.rh-subtitle'),
    diamond: !!q('.rh-orn-diamond'),
    // bespoke 头清除
    bespokeGone: !q('.tcv-title') && !q('.header-ornament') && !q('.header-kicker'),
    // 统计卡在 #meta 位（room-header 内）
    statsInHeader: inHeader('.tcv-stats'),
    statValues: qa('.tcv-stats .tcv-stat-value').map((e) => e.textContent?.trim()),
    statLabels: qa('.tcv-stats .tcv-stat-label').map((e) => e.textContent?.trim()),
    // 导航栏（body 首位）
    navBtnCount: qa('.tcv-nav .tcv-nav-btn').length,
    navLabels: qa('.tcv-nav .tcv-nav-btn').map((e) => e.textContent?.trim()),
    // 专注节奏
    focusCards: qa('.tcv-focus .tcv-focus-card').length,
    focusLabels: qa('.tcv-focus .tcv-focus-label').map((e) => e.textContent?.trim()),
    focusToday: qa('.tcv-focus .tcv-focus-value')[0]?.textContent?.trim(),
    // 时间感知（INCR-562）
    perception: !!q('.tcv-perception'),
    perceptionCards: qa('.tcv-perception .tp-card').length,
    // 各内容区
    astro: !!q('.tcv-astro'),
    otd: !!q('.tcv-otd'),
    skygaze: !!q('.tcv-skygaze'),
    lifeepoch: !!q('.tcv-lifeepoch'),
    capsule: !!q('.tcv-capsule'),
    corridorContainer: !!q('.tcv-corridor-container'),
    corridorComp: !!q('.tcv-corridor-container .time-corridor'),
    // 壳层抬升（过氛围层）
    shellPosition: cs?.position,
    shellZ: cs?.zIndex,
    ambientZ: acs?.zIndex,
    shellRaised: cs && acs ? Number(cs.zIndex) > Number(acs.zIndex) : false,
    // flex 伸缩链：长廊容器在 body 内且有高度
    containerInBody: !!q('.room-layout__body .tcv-corridor-container'),
    containerH: q('.tcv-corridor-container')?.clientHeight ?? 0,
    bodyH: q('.room-layout__body')?.clientHeight ?? 0,
    shellFlexGrow: cs?.flexGrow,
    // 入场动画终态
    rlOpacity: cs?.opacity,
    rlEnterTo: rl?.classList.contains('enter-to'),
  }
})
await page.screenshot({ path: 'E:/Heartflow/heartflow/.workbuddy/shots/thread2-batch5-timecorridor.png' })
await browser.close()

// 判定
// 5 结晶；活跃天 = iso(5)/iso(5)/iso(4)/iso(2)/iso(0) 去重 = 4 天；
// 总专注 = (1500000+3600000+1800000+600000+600000)ms = 2.25h → round 2；
// 日均结晶 = round(5/4*10)/10 = 1.3
const expectStats = ['5', '4', '2h', '1.3']
const checks = {
  title: result.title === '时间长廊',
  kicker: result.kicker === '时间 · 万象',
  subtitle: result.subtitle === '结晶为光点，在时间轴上铺展',
  diamond: result.diamond,
  bespokeGone: result.bespokeGone,
  statsInHeader: result.statsInHeader,
  statValues: JSON.stringify(result.statValues) === JSON.stringify(expectStats),
  statLabels: JSON.stringify(result.statLabels) === JSON.stringify(['总结晶', '活跃天数', '总专注', '日均结晶']),
  navBtnCount: result.navBtnCount === 4,
  focusCards: result.focusCards === 5,
  perception: result.perception && result.perceptionCards === 5,
  astro: result.astro, otd: result.otd, skygaze: result.skygaze,
  lifeepoch: result.lifeepoch, capsule: result.capsule,
  corridorContainer: result.corridorContainer, corridorComp: result.corridorComp,
  shellRaised: result.shellRaised,
  containerInBody: result.containerInBody,
  containerH: result.containerH > 100,
  shellFlexGrow: result.shellFlexGrow === '1',
  entranceDone: result.rlOpacity === '1' || result.rlEnterTo === true,
  noConsoleErrors: errors.length === 0,
}
console.log(JSON.stringify({ result, checks, errors }, null, 2))
const failed = Object.entries(checks).filter(([, v]) => !v).map(([k]) => k)
console.log(failed.length ? `FAILED: ${failed.join(', ')}` : 'VERDICT PASS')

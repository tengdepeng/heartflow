// 真机探针：Timeline.vue 统一房间头迁移验证（Playwright-core + 真实 Chrome）
// 验证点：
//  ① RoomHeader 渲染：.rh-title=时间长廊 / kicker / subtitle / ornament 菱形
//  ② .header-stats 位于 RoomHeader #meta 子头位（.room-header 内、.rh-main 外）
//  ③ 统计数值正确（总记录数=30 / 今日记录 / 累计天数）
//  ④ 定高链：.room-layout 填满 .timeline-view（非内容驱动）+ .river-scroll 内部滚动可用
//  ⑤ 入场动画：enter-to 挂载后 .room-layout opacity=1
//  ⑥ console 0 错误
import pkg from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js'
const { chromium } = pkg
const exe = 'C:/Users/tengxiaosu/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe'

// ---- 灌入合成数据：30 条笔记（今天 10 / 昨天 10 / 更早 5 天各 2）----
const SEED_TODAY = 10, SEED_YESTERDAY = 10, SEED_OLDER_DAYS = 5
const mkNotes = () => {
  const notes = []
  const dayStart = (offsetDays) => {
    const d = new Date()
    d.setDate(d.getDate() - offsetDays)
    d.setHours(9, 0, 0, 0)
    return d.getTime()
  }
  let n = 0
  for (let i = 0; i < SEED_TODAY; i++, n++) {
    notes.push({ id: 'probe-t' + i, title: '今日笔记 ' + i, content: 'x'.repeat(80), tags: ['探针'], createdAt: new Date(dayStart(0) + i * 60000).toISOString(), updatedAt: new Date(dayStart(0) + i * 60000).toISOString() })
  }
  for (let i = 0; i < SEED_YESTERDAY; i++, n++) {
    notes.push({ id: 'probe-y' + i, title: '昨日笔记 ' + i, content: 'y'.repeat(80), tags: ['探针'], createdAt: new Date(dayStart(1) + i * 60000).toISOString(), updatedAt: new Date(dayStart(1) + i * 60000).toISOString() })
  }
  for (let d = 2; d < 2 + SEED_OLDER_DAYS; d++) {
    for (let i = 0; i < 2; i++, n++) {
      notes.push({ id: 'probe-o' + d + '-' + i, title: '过往笔记 ' + d + '-' + i, content: 'z'.repeat(80), tags: ['探针'], createdAt: new Date(dayStart(d) + i * 60000).toISOString(), updatedAt: new Date(dayStart(d) + i * 60000).toISOString() })
    }
  }
  return notes
}
const EXPECT_TOTAL = SEED_TODAY + SEED_YESTERDAY + SEED_OLDER_DAYS * 2 // 30
const EXPECT_DAYS = 1 + 1 + SEED_OLDER_DAYS // 7
const EXPECT_TODAY = SEED_TODAY // 10

const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1288, height: 800 } })
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERR ' + e.message))

// 首屏脚本：在任何应用代码前写入 localStorage 种子
await page.addInitScript((args) => {
  const { notes, version } = args
  localStorage.setItem('heartflow:storage', JSON.stringify({ version, notes }))
}, { notes: mkNotes(), version: 10 })

await page.goto('http://localhost:1001/#/timeline', { waitUntil: 'networkidle', timeout: 45000 })
await page.waitForSelector('.rh-title', { timeout: 20000 })
// 等入场动画结束（transition ~ motion-2xl+100ms）
await page.waitForTimeout(1500)

const result = await page.evaluate((args) => {
  const { expectTotal, expectDays, expectToday } = args
  const q = (s) => document.querySelector(s)
  const txt = (s) => q(s)?.textContent?.trim() ?? null

  // ① 房间头
  const title = txt('.rh-title')
  const kicker = txt('.rh-kicker')
  const subtitle = txt('.rh-subtitle')
  const diamond = !!q('.rh-orn-diamond')
  const ornLines = document.querySelectorAll('.rh-orn-line').length
  const bespokeHeaderGone = !q('.timeline-header') && !q('.header-title') && !q('.header-subtitle') && !q('.header-ornament')

  // ② #meta 子头位：.header-stats 在 .room-header 内、.rh-main 外
  const stats = q('.header-stats')
  const inRoomHeader = !!stats && !!stats.closest('.room-header')
  const outsideRhMain = !!stats && !stats.closest('.rh-main')
  const statCards = stats ? [...stats.querySelectorAll('.stat-card')] : []
  const statValues = statCards.map((c) => ({
    label: c.querySelector('.stat-label')?.textContent?.trim(),
    value: c.querySelector('.stat-value')?.textContent?.trim(),
  }))

  // ③ tab-bar 十个子签
  const subTabs = document.querySelectorAll('.tab-bar .sub-tab').length

  // ④ 定高链测量
  const box = (s) => { const el = q(s); return el ? { h: el.clientHeight, sh: el.scrollHeight, st: el.scrollTop } : null }
  const tl = box('.timeline-view')
  const rl = box('.room-layout')
  const body = box('.room-layout__body')
  const svc = box('.sub-view-container')
  const rv = box('.river-view')
  const rs = box('.river-scroll')
  const fillsContainer = rl && tl ? rl.h === tl.h : false
  const riverScrollable = rs ? rs.sh > rs.h : false
  // 程序化滚动验证内部滚动（不是页面滚动）
  let internalScrollOk = false
  let pageScrollY = -1
  if (rs) {
    const el = q('.river-scroll')
    el.scrollTop = 300
    internalScrollOk = el.scrollTop > 0
    pageScrollY = window.scrollY
  }

  // ⑤ 入场
  const entranceClass = q('.timeline-view')?.className ?? ''
  const enterTo = entranceClass.includes('enter-to')
  const rlOpacity = rl ? getComputedStyle(q('.room-layout')).opacity : null

  // 河流条目数（date-separator + fragment）
  const fragments = document.querySelectorAll('.river-scroll .fragment').length
  const separators = document.querySelectorAll('.river-scroll .date-separator').length

  return {
    title, kicker, subtitle, diamond, ornLines, bespokeHeaderGone,
    statsInRoomHeader: inRoomHeader, statsOutsideRhMain: outsideRhMain, statValues,
    subTabs,
    chain: { tl, rl, body, svc, rv, rs },
    fillsContainer, riverScrollable, internalScrollOk, pageScrollY,
    enterTo, rlOpacity, fragments, separators,
    expect: { expectTotal, expectDays, expectToday },
  }
}, { expectTotal: EXPECT_TOTAL, expectDays: EXPECT_DAYS, expectToday: EXPECT_TODAY })

await page.screenshot({ path: 'E:/Heartflow/heartflow/.workbuddy/shots/timeline-roomlayout-wave23.png' })
await browser.close()
console.log(JSON.stringify({ ...result, errors }, null, 2))

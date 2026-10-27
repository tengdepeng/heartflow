// ============================================================
// 今日历面（跨房联动）真机验收探针
//
// 验收目标（硬标准：不重叠 + 开关可关且零残留）：
//  ① 6 处接入点在真机渲染（5 房 chip + 镜我 header 行）
//  ② 逐处几何重叠检测：chip 与邻近可见内容块不得相交
//  ③ 文本不被裁切（scrollWidth <= clientWidth）
//  ④ 不横向溢出父容器 / 视口
//  ⑤ 走真实设置面板路径关开关 → 6 处全部消失且不留空壳
//  ⑥ 再开 → 全部复现（持久化 + 可逆）
//  ⑦ 全程零 console.error / pageerror
//
// 口径说明：
//  - 端口 1025（VITE_DEV_PORT），必须用 127.0.0.1（localhost → ::1 拒连）
//  - 排除祖先/后代关系与 position:fixed 装饰层，只判「内容块之间是否压字」
// ============================================================
import pkg from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js'
const { chromium } = pkg

const CHROME = 'C:/Users/tengxiaosu/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe'
const BASE = 'http://127.0.0.1:1025'

/** 6 处接入点：路由 + 期望选择器 */
const ROOMS = [
  { key: 'seasonal', hash: '#/seasonal', sel: '[data-test="daily-luminary"]', label: '岁时阁' },
  { key: 'home-space', hash: '#/home-space', sel: '[data-test="daily-luminary"]', label: '首页' },
  { key: 'roots', hash: '#/roots', sel: '[data-test="daily-luminary"]', label: '根脉之庭' },
  { key: 'time-corridor', hash: '#/time-corridor', sel: '[data-test="daily-luminary"]', label: '时间回廊' },
  { key: 'body-wisdom', hash: '#/body-wisdom', sel: '[data-test="daily-luminary"]', label: '藏象阁' },
]

const errors = []
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
const page = await ctx.newPage()
page.on('console', (m) => { if (m.type() === 'error') errors.push('console.error: ' + m.text()) })
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))

/** 页面内几何检测：chip 与邻近内容块是否相交 + 裁切 + 溢出 */
const GEOM_FN = (sel) => {
  const el = document.querySelector(sel)
  if (!el) return { exists: false }
  const cs = getComputedStyle(el)
  if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) {
    return { exists: true, hidden: true }
  }
  const r = el.getBoundingClientRect()
  const parent = el.parentElement
  const pr = parent ? parent.getBoundingClientRect() : null

  // 收集「可见内容块」：有文本或有色背景的叶子/块级元素
  const candidates = Array.from(document.querySelectorAll('body *'))
  const overlaps = []
  for (const c of candidates) {
    if (c === el || el.contains(c) || c.contains(el)) continue
    const ccs = getComputedStyle(c)
    if (ccs.display === 'none' || ccs.visibility === 'hidden') continue
    if (ccs.position === 'fixed') continue
    const cr = c.getBoundingClientRect()
    if (cr.width <= 0 || cr.height <= 0) continue
    // ⚠️ 排除「整页背景容器」：如 .app-shell（覆盖全屏的壳）——它是背景层，
    //    与任何浮层/卡片在几何上必然相交，但并非「压字」重叠，属假阳性。
    if (cr.width >= window.innerWidth * 0.9 && cr.height >= window.innerHeight * 0.9) continue
    const isText = c.childElementCount === 0 && (c.textContent || '').trim().length > 0
    const hasBg = ccs.backgroundColor !== 'rgba(0, 0, 0, 0)' && ccs.backgroundColor !== 'transparent'
    if (!isText && !hasBg) continue
    const ix = Math.min(r.right, cr.right) - Math.max(r.left, cr.left)
    const iy = Math.min(r.bottom, cr.bottom) - Math.max(r.top, cr.top)
    if (ix > 1 && iy > 1) {
      overlaps.push({
        cls: (typeof c.className === 'string' ? c.className : '').slice(0, 60) || c.tagName,
        tag: c.tagName,
        ix: +ix.toFixed(1),
        iy: +iy.toFixed(1),
        text: (c.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40),
      })
    }
  }

  return {
    exists: true,
    hidden: false,
    rect: { x: +r.left.toFixed(1), y: +r.top.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) },
    text: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80),
    aria: el.getAttribute('aria-label'),
    overlapCount: overlaps.length,
    overlaps: overlaps.slice(0, 6),
    clipped: el.scrollWidth > el.clientWidth + 1,
    overflowX: pr ? r.right > pr.right + 1 : false,
    viewportOverflow: r.right > window.innerWidth + 1 || r.left < -1,
    // 是否残留空壳：父容器里 chip 消失后不应留下占位元素
    hasSiblingShells: false,
  }
}

async function gotoRoom(hash) {
  await page.goto(BASE + '/' + hash, { waitUntil: 'domcontentloaded' })
  // 冷编译可能较慢：等 chip 出现或超时
  try {
    await page.waitForSelector('[data-test="daily-luminary"], .md-header-almanac', { timeout: 45000, state: 'attached' })
  } catch { /* 开关关态时本就不存在 */ }
  // ⚠️ 必须等入场动画完成（data-enter 的 opacity 过渡），否则读到 opacity:0 会误判「隐藏」
  await page.waitForTimeout(3000)
}

/** 关闭镜我对话面板（设置页点击前必须做，否则浮层拦截） */
async function closeMirrorDialogue() {
  await page.evaluate(() => {
    const c = document.querySelector('.md-close-btn')
    if (c) c.click()
  })
  await page.waitForTimeout(800)
}

/**
 * 唤出镜我对话面板（真实路径）：点珠子 → 流星环展开 → 点「对话」流星。
 * 注意：点珠子开的是流星径向菜单，不是对话面板；对话走 toggleDialogue()。
 */
async function openMirrorDialogue() {
  const bead = await page.$('.mirror-self')
  if (!bead) return { ok: false, reason: 'bead not found' }
  await bead.click({ timeout: 8000 })
  // 流星环展开 + 入场动画（ms-meteor-in 0.7s + 每项 42ms 延迟）
  await page.waitForTimeout(2500)
  // ⚠️ .ms-meteor 自身是 0×0 容器（真实命中区是内部 .ms-hit 68×68），
  //    故 Playwright 判定其「不可见」——必须点 .ms-hit，并 force 绕过可见性检查。
  const meteors = await page.$$('.ms-meteor')
  let clicked = false
  for (const m of meteors) {
    const txt = (await m.innerText().catch(() => '')) || ''
    if (txt.includes('对话')) {
      const hit = await m.$('.ms-hit')
      if (hit) await hit.click({ timeout: 8000, force: true })
      else await m.click({ timeout: 8000, force: true })
      clicked = true
      break
    }
  }
  if (!clicked) return { ok: false, reason: 'dialogue meteor not found', meteorCount: meteors.length }
  await page.waitForTimeout(2000)
  return { ok: true, meteorCount: meteors.length }
}

const report = { rooms: [], mirror: null, toggle: {}, errors: [] }

// ---------- 阶段 A：默认开启态，逐房检测 ----------
for (const r of ROOMS) {
  await gotoRoom(r.hash)
  const g = await page.evaluate(GEOM_FN, r.sel)
  report.rooms.push({ ...r, ...g })
}

// ---------- 阶段 A2：镜我 header 行 ----------
await gotoRoom('#/home-space')
let opened = { ok: false, reason: 'not attempted' }
try {
  opened = await openMirrorDialogue()
} catch (e) {
  opened = { ok: false, reason: e.message }
}
try {
  const g = await page.evaluate(GEOM_FN, '.md-header-almanac')
  report.mirror = { ...g, ...opened }
} catch (e) {
  report.mirror = { error: e.message, ...opened }
}

// ---------- 阶段 B：走真实设置面板关开关 ----------
// ⚠️ 必须先关闭镜我面板：它 Teleport 到 body 且 z-index 95，会拦截设置页的点击
await closeMirrorDialogue()
await gotoRoom('#/settings')
let toggled = false
try {
  const box = await page.waitForSelector('input[data-test="almanac-day-toggle"]', { timeout: 20000, state: 'attached' })
  const before = await box.isChecked()
  await box.click({ timeout: 8000 })
  await page.waitForTimeout(1200)
  const after = await page.isChecked('input[data-test="almanac-day-toggle"]')
  report.toggle = { found: true, before, after, toggled: before && !after }
  toggled = before && !after
} catch (e) {
  report.toggle = { found: false, error: e.message }
}

// ---------- 阶段 C：关态逐房复查（应彻底消失、零残留） ----------
if (toggled) {
  for (const r of ROOMS) {
    await gotoRoom(r.hash)
    const g = await page.evaluate(() => {
      const el = document.querySelector('[data-test="daily-luminary"]')
      // 残留检测：chip 的旧 wrapper class 是否还在（迁移后应已无）
      const legacy = ['home-daily-almanac', 'rg-daily', 'tcv-almanac-day', 'bw-almanac-day', 'sr-daily']
        .filter((c) => document.querySelector('.' + c))
      // ⚠️ 空壳检测必须限定在 chip 曾经所在的父容器链上：
      //    全仓扫会把全局页脚装饰（nav-footer-light / corridor-runner / footer-amber-line）
      //    误计为「残留」——它们与本波无关，恒存在。
      const nearShell = []
      const scope = document.querySelector('.home-space, .room-content, main, .view-entrance')
      if (scope) {
        Array.from(scope.querySelectorAll('section, div')).forEach((e) => {
          const r = e.getBoundingClientRect()
          if (e.children.length === 0 && r.height > 0 && r.width > 0 && r.height < 4) {
            nearShell.push((typeof e.className === 'string' ? e.className : '').slice(0, 50) || e.tagName)
          }
        })
      }
      return {
        chipExists: !!el,
        legacyWrappers: legacy,
        nearEmptyShells: nearShell,
      }
    })
    report.rooms.push({ ...r, offState: g })
  }
  // 镜我关态
  await gotoRoom('#/home-space')
  let opened2 = { ok: false, reason: 'not attempted' }
  try {
    opened2 = await openMirrorDialogue()
  } catch (e) {
    opened2 = { ok: false, reason: e.message }
  }
  report.mirrorOff = await page.evaluate(() => ({
    headerLineExists: !!document.querySelector('.md-header-almanac'),
    panelOpen: !!document.querySelector('.md-header'),
  }))
  report.mirrorOff.opened = opened2
}

// ---------- 阶段 D：再开 → 复现 ----------
if (toggled) {
  await closeMirrorDialogue()
  await gotoRoom('#/settings')
  try {
    const box = await page.$('input[data-test="almanac-day-toggle"]')
    if (box) { await box.click({ timeout: 8000 }); await page.waitForTimeout(1000) }
    report.toggle.reopened = await page.isChecked('input[data-test="almanac-day-toggle"]')
  } catch (e) {
    report.toggle.reopenError = e.message
  }
  await gotoRoom('#/home-space')
  report.reappear = await page.evaluate(() => ({
    chipExists: !!document.querySelector('[data-test="daily-luminary"]'),
  }))
}

report.errors = errors
await browser.close()
console.log(JSON.stringify(report, null, 2))

// ============================================================
// 常驻相册 Dock 真机 DOM 探针（QA 独立验收 · 真实 Chromium）
// ------------------------------------------------------------
// 验证：
//   D1 Dock 在**非 /anchor 页面**（/#/home）也常驻渲染
//   D2 今日缩略图 + 徽章计数正确（N 张 ⇒ 徽章 N）
//   D3 点「✚ 记此刻」不报错 + 跳到 /anchor
//   D4 点「相册」跳 /anchor
//   D5 空库 ⇒ Dock 不出现
//   D6 PhotoTile 的 --hf-surface tweak 实测解析值（暗色主题下高光是否被抹平）
//   D7 console 零 error
// ⚠️ 安全岛五击陷阱：点击间隔 ≥ 650ms，检测到 overlay 先 Escape。
// ============================================================
import { writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { launchBrowser, wait } from './lib.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const SHOTS = resolve(__dirname, '../shots-walkthrough')
const ORIGIN = process.env.HF_ORIGIN || 'http://localhost:1001'
const CLICK_GAP = 650

// 真可解码的 1×1 PNG（红 / 绿 / 蓝）
const PNG_R = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAABzenr0AAAAEklEQVR42mP8z8DwHwMDAwMDAwAkBgMBu1rQnwAAAABJRU5ErkJggg=='
const PNG_G = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAABzenr0AAAAEklEQVR42mNk+M/AfwYGBgYGBgYASBoMBkFwBQkAAAAASUVORK5CYII='
const PNG_B = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAABzenr0AAAAEklEQVR42mNkYPhfAxMDAwMDAwMDABQPBgsY3hKNAAAAAElFTkSuQmCC'
const TH_R = PNG_R
const TH_G = PNG_G

/** 今日本地键（与 getLocalDateKey 同口径：本地年月日） */
function todayKey() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

const TODAY = todayKey()
const SEED = (entries) => ({
  version: 10,
  kvStore: { 'hf:anchor:photo_diary': entries },
  sessions: [],
  crystals: [],
})

const mkEntry = (date, images, thumbs) => ({
  id: `dock_${date}`,
  date,
  images,
  thumbs,
  captions: images.map((_, i) => `真机说明${i + 1}`),
  tags: images.map(() => ['真机标签']),
  edits: images.map(() => null),
  favorites: images.map((_, i) => i === 0),
  createdAt: `${date}T09:00:00.000Z`,
  caption: '真机种子',
})

const results = []
const errors = new Set()
function ok(name, cond, detail = '') {
  results.push({ name, pass: !!cond, detail })
  console.log(`${cond ? '✅' : '❌'} ${name}${detail ? ' — ' + detail : ''}`)
}

async function safeClick(page, selector, label) {
  const overlay = await page.$('.sanctuary-overlay, [data-test="sanctuary-overlay"], .hf-sanctuary')
  if (overlay) {
    console.log('   ⚠️ 检测到安全岛 overlay，按 Escape 退出后继续')
    await page.keyboard.press('Escape')
    await wait(400)
  }
  const el = await page.$(selector)
  if (!el) return false
  await el.click()
  await wait(CLICK_GAP)
  console.log(`   ↳ 点击 ${label}`)
  return true
}

async function main() {
  const browser = await launchBrowser()
  const out = { results, errors: [], TODAY }

  // ---------- 场景 A：今日 3 张图，停在 /#/home ----------
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 1440, height: 960 } })
  page.on('console', (m) => { if (m.type() === 'error') errors.add('[console] ' + m.text()) })
  page.on('pageerror', (e) => errors.add('[pageerror] ' + e.message))
  await page.addInitScript((seed) => {
    try { localStorage.setItem('heartflow:storage', JSON.stringify(seed)) } catch (_) {}
  }, SEED([mkEntry(TODAY, [PNG_R, PNG_G, PNG_B], [TH_R, TH_G, '']), mkEntry('2026-01-01', [PNG_B], [PNG_B])]))

  await page.goto(ORIGIN + '/#/home', { waitUntil: 'domcontentloaded' })
  await wait(4000)

  const route0 = await page.evaluate(() => location.hash)
  ok('D0 当前在非 /anchor 页面', !route0.startsWith('#/anchor'), `hash=${route0}`)

  const d1 = await page.evaluate(() => {
    const dock = document.querySelector('[data-test="pd-dock"]')
    if (!dock) return { exists: false }
    const r = dock.getBoundingClientRect()
    const cs = getComputedStyle(dock)
    const badge = dock.querySelector('.pd-dock-badge')
    const realImg = dock.querySelector('img')
    const sheen = dock.querySelector('.hf-photo__sheen')
    return {
      exists: true,
      rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
      position: cs.position,
      zIndex: cs.zIndex,
      badge: badge ? badge.textContent.trim() : null,
      imgSrc: realImg ? (realImg.getAttribute('src') || '').slice(0, 40) : null,
      hasCapture: !!dock.querySelector('[data-test="pd-dock-capture"]'),
      hasAlbum: !!dock.querySelector('[data-test="pd-dock-album"]'),
      hfSurface: getComputedStyle(document.documentElement).getPropertyValue('--hf-surface').trim(),
      sheenBg: sheen ? getComputedStyle(sheen).backgroundImage.slice(0, 220) : null,
    }
  })
  console.log('   ↳ Dock 快照：', JSON.stringify(d1, null, 2))

  ok('D1 Dock 在 /#/home 常驻渲染', d1.exists)
  ok('D2-1 徽章 = 今日张数 3', d1.badge === '3', `badge=${d1.badge}（今日=${TODAY}）`)
  ok('D2-2 缩略图取 thumbs[0]（非空串）', !!d1.imgSrc && d1.imgSrc.startsWith('data:image/png'), d1.imgSrc)
  ok('D3-1 「✚ 记此刻」按钮存在', d1.hasCapture)
  ok('D3-2 「相册」按钮存在', d1.hasAlbum)
  ok('D4 定位为右下角悬浮（position:fixed）', d1.position === 'fixed', `${d1.position} @ ${JSON.stringify(d1.rect)}`)
  await page.screenshot({ path: resolve(SHOTS, 'qa-dock-01-home.png') })

  // ---------- D4b 可点性（重点）：Dock 的三个交互入口是否被常驻浮层挡住 ----------
  const occlusion = await page.evaluate(() => {
    const dock = document.querySelector('[data-test="pd-dock"]')
    const nav = document.querySelector('.floating-nav')
    const out = { dockZ: dock ? getComputedStyle(dock).zIndex : null, navZ: nav ? getComputedStyle(nav).zIndex : null, items: [] }
    for (const sel of ['[data-test="pd-dock-capture"]', '[data-test="pd-dock-album"]', '.pd-dock-thumb']) {
      const el = dock && dock.querySelector(sel)
      if (!el) continue
      const b = el.getBoundingClientRect()
      const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)
      out.items.push({
        sel,
        center: [Math.round(b.x + b.width / 2), Math.round(b.y + b.height / 2)],
        reachable: !!(top && top.closest('[data-test="pd-dock"]')),
        blockedBy: top ? (top.closest('.floating-nav') ? 'floating-nav' : top.closest('[data-test="pd-dock"]') ? 'dock' : 'other') : 'none',
        topClass: top ? String(top.className || '').slice(0, 48) : null,
      })
    }
    return out
  })
  console.log('   ↳ 可点性检测：', JSON.stringify(occlusion, null, 2))
  const blocked = occlusion.items.filter(i => !i.reachable)
  ok('D4b Dock 三个入口全部可点（不被常驻浮层拦截）', blocked.length === 0,
    blocked.length ? `被挡 ${blocked.length}/${occlusion.items.length}：${blocked.map(i => `${i.sel}←${i.blockedBy}(${i.topClass})`).join(' ; ')}` : `dockZ=${occlusion.dockZ} navZ=${occlusion.navZ}`)

  // ---------- D5 点「✚ 记此刻」 ----------
  // ⚠️ D4b 若失败（被浮层拦截），Playwright 的可点性检查会超时 ⇒ 这里改走 in-page
  //    dispatchEvent（绕过命中测试），单独验证「handler 逻辑本身正确」；
  //    至于「用户点得到点不到」由 D4b 独立给出结论。
  await page.evaluate(() => {
    document.querySelector('[data-test="pd-dock-capture"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })
  await wait(1500)
  const afterCapture = await page.evaluate(() => ({ hash: location.hash, dock: !!document.querySelector('[data-test="pd-dock"]') }))
  ok('D5 点「记此刻」跳到 /anchor（handler 逻辑）', afterCapture.hash.startsWith('#/anchor'), `hash=${afterCapture.hash}`)
  ok('D5b 跳转后 Dock 仍常驻', afterCapture.dock === true)
  await page.screenshot({ path: resolve(SHOTS, 'qa-dock-02-after-capture.png') })

  // ---------- D6 点「相册」 ----------
  await page.goto(ORIGIN + '/#/home', { waitUntil: 'domcontentloaded' })
  await wait(2500)
  await page.evaluate(() => {
    document.querySelector('[data-test="pd-dock-album"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })
  await wait(1200)
  const afterAlbum = await page.evaluate(() => location.hash)
  ok('D6 点「相册」跳 /anchor', afterAlbum.startsWith('#/anchor'), `hash=${afterAlbum}`)

  // ---------- D7 PhotoTile sheen 实测（B2 暗斑回归验证）----------
  // B2 缺陷：PhotoTile.vue:82 曾把 sheen 第一高光色写成 var(--hf-surface)（= #141218 不透明深底），
  // 致全站照片左上角出现不透明暗斑。修复后第一高光色回退为 rgba(255,255,255,0.6) 半透明白。
  // 注意：--hf-surface 令牌本身是面板深色底（本就 #141218），与缺陷无关；
  //   D7-1（旧）误测该令牌 ⇒ 必然失败，此处改为直接校验【sheen 渐变起点色】，精准命中回归。
  const firstStop = /radial-gradient\(.*?,\s*(rgba?\([^)]*\)|#[0-9a-fA-F]{3,8})\s*,/.exec(d1.sheenBg || '')?.[1] ?? null
  // 回归签名：第一高光色退化成 --hf-surface 解析值 rgb(20, 18, 24)（不透明深底）
  const darkSpot = /radial-gradient\([^,]*,\s*rgb\(\s*20,\s*18,\s*24/.exec(d1.sheenBg || '')
  ok('D7-1 sheen 第一高光未退化成 --hf-surface 暗底（B2 回归消除）', !darkSpot, `firstStop=${firstStop}`)
  ok('D7-2 sheen 第一条渐变起点仍是白高光（未被换成暗色）', !!firstStop && /^rgba?\(\s*255,\s*255,\s*255/.test(firstStop), `起点色=${firstStop}`)
  // 留证：把实测值原样写进结果，供报告引用
  results.push({ name: 'INFO --hf-surface 令牌值', pass: true, detail: d1.hfSurface })
  results.push({ name: 'INFO sheen 实测', pass: true, detail: d1.sheenBg })
  await page.close()

  // ---------- 场景 B：空库 ⇒ Dock 不应出现 ----------
  const p2 = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 1440, height: 960 } })
  p2.on('console', (m) => { if (m.type() === 'error') errors.add('[empty console] ' + m.text()) })
  p2.on('pageerror', (e) => errors.add('[empty pageerror] ' + e.message))
  await p2.addInitScript(() => { try { localStorage.setItem('heartflow:storage', JSON.stringify({ version: 10, kvStore: {}, sessions: [], crystals: [] })) } catch (_) {} })
  await p2.goto(ORIGIN + '/#/home', { waitUntil: 'domcontentloaded' })
  await wait(3500)
  const emptyState = await p2.evaluate(() => ({
    dock: !!document.querySelector('[data-test="pd-dock"]'),
    anyDockClass: document.querySelectorAll('.pd-dock').length,
  }))
  ok('D8 空库 ⇒ Dock 完全不渲染', emptyState.dock === false && emptyState.anyDockClass === 0, JSON.stringify(emptyState))
  await p2.screenshot({ path: resolve(SHOTS, 'qa-dock-03-empty.png') })
  await p2.close()

  // ---------- D9 console 零 error ----------
  ok('D9 console 零 error', errors.size === 0, errors.size ? [...errors].join(' | ') : '0 errors')

  out.errors = [...errors]
  writeFileSync(resolve(__dirname, '../../artifacts/qa-dock-probe.json'), JSON.stringify(out, null, 2))

  console.log('\n===== Dock 真机探针汇总 =====')
  const pass = results.filter(r => r.pass).length
  console.log(`通过 ${pass} / ${results.length}`)
  for (const r of results.filter(x => !x.pass)) console.log(`  ❌ ${r.name} — ${r.detail}`)
  await browser.close()
  process.exit(results.every(r => r.pass) ? 0 : 1)
}

main().catch((e) => { console.error('探针异常：', e); process.exit(2) })

// ============================================================
// T06-3 / T06-4 真机 DOM 探针（QA 严过关 · 真实 Chromium）
// ------------------------------------------------------------
// 目的：这两个特性是新 UI，从未上过真机。用 Playwright + 真实 Chromium
//       seed localStorage 后走真实交互路径，验证：
//   P1 相册面板「存储」视图真的渲染出来（进度条 fill 有 width / 分档文案 /
//      三段分项条 / 预算输入框可改且保存后百分比变化 / 导出 zip 触发下载）
//   P2 详情抽屉真的渲染出来（归属日期 / 格式 PNG / 体积 / 相册名 / 尺寸真解码）
//      点 ✕ 只关抽屉、查看器仍在；再关查看器抽屉一并消失
//   P3 console 零 error
// ⚠️ 安全岛五击陷阱：useSanctuaryTrigger 监听 document pointerdown，
//    2 秒内 5 次会激活全屏 overlay 拦截点击 ⇒ 本探针所有点击间隔 ≥ 600ms，
//    并在每次点击前检测 overlay 存在则按 Escape 退出（产品设计，非 bug）。
// ============================================================
import zlib from 'node:zlib'
import { writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { launchBrowser, wait, ORIGIN as DEFAULT_ORIGIN } from './lib.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const SHOTS = resolve(__dirname, '../shots-walkthrough')
const ORIGIN = process.env.HF_ORIGIN || 'http://localhost:1001'
const CLICK_GAP = 650 // 安全岛阈值 2s/5击 ⇒ 单间隔 650ms 足够安全

// ---------- 最小 PNG 编码器（生成真可解码的图，用于验证 naturalWidth 真解码）----------
const CRC_TABLE = (() => {
  const t = new Int32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c
  }
  return t
})()
function crc32(buf) {
  let c = -1
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ -1) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
  const t = Buffer.from(type, 'ascii')
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])))
  return Buffer.concat([len, t, data, crc])
}
function makePng(w, h, color) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8; ihdr[9] = 2
  const raw = Buffer.alloc(h * (1 + w * 3))
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 3)] = 0
    for (let x = 0; x < w; x++) {
      const o = y * (1 + w * 3) + 1 + x * 3
      raw[o] = color[0]; raw[o + 1] = color[1]; raw[o + 2] = color[2]
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]).toString('base64')
}

// 三张尺寸各异的真 PNG（8×8 / 16×16 / 32×32）⇒ 尺寸行可验证真解码结果不同
const P1 = 'data:image/png;base64,' + makePng(8, 8, [220, 80, 80])
const P2 = 'data:image/png;base64,' + makePng(16, 16, [80, 180, 120])
const P3 = 'data:image/png;base64,' + makePng(32, 32, [90, 120, 220])
const T1 = 'data:image/png;base64,' + makePng(4, 4, [220, 80, 80])
const T2 = 'data:image/png;base64,' + makePng(4, 4, [80, 180, 120])
const T3 = 'data:image/png;base64,' + makePng(4, 4, [90, 120, 220])

const NOW = new Date().toISOString()
const SEED = {
  version: 10,
  kvStore: {
    'hf:anchor:photo_diary': [
      {
        id: 'qa_d1', date: '2026-06-01',
        images: [P1, P2, P1],            // P1 同日重复（#0 / #2）
        thumbs: [T1, T2, T1],
        captions: ['QA第一张', 'QA第二张', 'QA第三张与首张重复'],
        tags: [['海边'], ['山'], []],
        edits: [null, { rotateTurns: 1, flipped: false, filter: 'none' }, null],
        favorites: [true, false, false],
        createdAt: '2026-06-01T09:00:00.000Z',
        caption: 'QA 第一天',
        albumId: 'qa_album_1',
      },
      {
        id: 'qa_d2', date: '2026-06-02',
        images: [P3, P2],                 // P2 跨天重复（06-01#1 / 06-02#1）
        thumbs: [T3, T2],
        captions: ['QA蓝', 'QA绿跨天重复'],
        tags: [['城市'], []],
        edits: [null, null],
        favorites: [false, true],
        createdAt: '2026-06-02T09:00:00.000Z',
        caption: '',
      },
    ],
    'hf:anchor:photo_trash': [
      {
        id: 'qa_t1', date: '2026-06-01', originalIndex: 1,
        images: [P2], thumbs: [T2], captions: ['被删的第二张'],
        tags: [['山']], edits: [null], favorites: [false],
        deletedAt: NOW,
      },
    ],
    'hf:anchor:photo_albums': [
      { id: 'qa_album_1', name: 'QA旅行册', createdAt: '2026-06-01T00:00:00.000Z' },
    ],
  },
  sessions: [],
  crystals: [],
}

const results = []
const errors = new Set()
function ok(name, cond, detail = '') {
  results.push({ name, pass: !!cond, detail })
  console.log(`${cond ? '✅' : '❌'} ${name}${detail ? ' — ' + detail : ''}`)
}

async function safeClick(page, selector, label) {
  // 安全岛防御：overlay 存在先 Escape；点击间隔 ≥ CLICK_GAP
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
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 1440, height: 960 } })
  page.on('console', (m) => { if (m.type() === 'error') errors.add('[console] ' + m.text()) })
  page.on('pageerror', (e) => errors.add('[pageerror] ' + e.message))

  // ---- 播种：必须在 app 脚本之前写 localStorage ----
  await page.addInitScript((seed) => {
    try {
      localStorage.setItem('heartflow:storage', JSON.stringify(seed))
      localStorage.removeItem('hf:anchor:photo_budget')
    } catch (_) {}
  }, SEED)

  await page.goto(ORIGIN + '/#/anchor', { waitUntil: 'domcontentloaded' })
  await wait(3500)

  // ---------- P0 面板真的挂载 ----------
  const panelVisible = await page.$('.pd-panel, [class*="pd-"]')
  ok('P0 相册面板在真机挂载', !!panelVisible)
  await page.screenshot({ path: resolve(SHOTS, 'qa-t0634-01-panel.png') })

  // ---------- P1 存储视图 ----------
  const modeBtn = await page.$('[data-test="pd-mode-storage"]')
  ok('P1-0 「存储」模式按钮存在', !!modeBtn)
  if (modeBtn) {
    await modeBtn.click()
    await wait(900)
  }
  const storageExists = await page.$('[data-test="pd-storage"]')
  ok('P1-1 存储视图渲染（pd-storage）', !!storageExists)
  if (!storageExists) {
    await page.screenshot({ path: resolve(SHOTS, 'qa-t0634-01-storage-missing.png') })
    await browser.close()
    writeFileSync(resolve(__dirname, '../../artifacts/qa-t0634-probe.json'), JSON.stringify({ results, errors: [...errors] }, null, 2))
    process.exit(1)
  }

  const s1 = await page.evaluate(() => {
    const g = (s) => document.querySelector(s)
    const fill = g('[data-test="pd-storage-fill"]')
    const segs = Array.from(document.querySelectorAll('.pd-storage-seg'))
    const cs = fill ? getComputedStyle(fill) : null
    return {
      used: g('[data-test="pd-storage-used"]')?.textContent?.trim(),
      budget: g('[data-test="pd-storage-budget"]')?.textContent?.trim(),
      pct: g('[data-test="pd-storage-pct"]')?.textContent?.trim(),
      level: g('[data-test="pd-storage-level"]')?.textContent?.trim(),
      backend: g('[data-test="pd-storage-backend"]')?.textContent?.trim(),
      fillStyleWidth: fill?.getAttribute('style'),
      fillComputedWidth: cs?.width,
      fillBg: cs?.backgroundColor,
      barWidth: g('[data-test="pd-storage-bar"]')?.getBoundingClientRect().width,
      segCount: segs.length,
      segWidths: segs.map(s => s.getAttribute('style')),
      segRects: segs.map(s => Math.round(s.getBoundingClientRect().width)),
      foot: g('[data-test="pd-storage-foot"]')?.textContent?.replace(/\s+/g, ' ').trim(),
      legend: g('.pd-storage-legend')?.textContent?.replace(/\s+/g, ' ').trim(),
      budgetInput: g('[data-test="pd-storage-budget-input"]')?.value,
    }
  })
  console.log('   ↳ 存储视图快照：', JSON.stringify(s1, null, 2))

  ok('P1-2 进度条 fill 有真实 width 样式', !!s1.fillStyleWidth && /width:\s*[\d.]+%/.test(s1.fillStyleWidth), s1.fillStyleWidth)
  // ---- ROUND 2 · D4 验收：默认预算输入框圆整为 4.0054，展示「4.0 MB」 ----
  ok('P1-2a 默认预算输入框 = 4.0054（不是 4.00543212890625）', s1.budgetInput === '4.0054', `input=${s1.budgetInput}`)
  ok('P1-2b 预算展示为「4.0 MB」（1024 进制，与输入可对账）', /4\.0 MB/.test(s1.budget || ''), s1.budget)
  ok('P1-3 进度条 fill 实际渲染出像素宽度', s1.fillComputedWidth && parseFloat(s1.fillComputedWidth) > 0, `computed=${s1.fillComputedWidth} bar=${s1.barWidth}`)
  ok('P1-4 分档文案非空（安全/接近上限/即将写满/已超预算）', !!s1.level && ['安全', '接近上限', '即将写满', '已超预算'].includes(s1.level), s1.level)
  ok('P1-5 三段分项条渲染', s1.segCount === 3, `segCount=${s1.segCount} widths=${JSON.stringify(s1.segRects)}`)
  ok('P1-6 后端徽章为浏览器存储', s1.backend === '浏览器存储', s1.backend)
  ok('P1-7 底部显示回收站占用与 1 项', /1 项/.test(s1.foot || ''), s1.foot)
  await page.screenshot({ path: resolve(SHOTS, 'qa-t0634-02-storage.png') })

  // ---- 预算：改成 0.001 MB（=1000 字符）保存，百分比应冲破 100% ⇒ critical ----
  const before = parseInt((s1.pct || '0').replace('%', ''), 10)
  await page.fill('[data-test="pd-storage-budget-input"]', '0.001')
  await wait(300)
  await safeClick(page, '[data-test="pd-storage-budget-save"]', '保存预算')
  await wait(700)
  const s2 = await page.evaluate(() => ({
    pct: document.querySelector('[data-test="pd-storage-pct"]')?.textContent?.trim(),
    level: document.querySelector('[data-test="pd-storage-level"]')?.textContent?.trim(),
    budget: document.querySelector('[data-test="pd-storage-budget"]')?.textContent?.trim(),
    savedFlag: !!document.querySelector('[data-test="pd-storage-budget-ok"]'),
    lsBudget: localStorage.getItem('hf:anchor:photo_budget'),
  }))
  console.log('   ↳ 保存预算后：', JSON.stringify(s2))
  const after = parseInt((s2.pct || '0').replace('%', ''), 10)
  ok('P1-8 预算落 localStorage', s2.lsBudget === '0.001', `ls=${s2.lsBudget}`)
  ok('P1-9 预算改小后百分比上升', after > before, `${before}% → ${after}%`)
  ok('P1-10 分档随预算升级为「已超预算」', s2.level === '已超预算', `${s1.level} → ${s2.level}`)
  ok('P1-10b 进度条封顶 100%（不溢出容器）', await page.evaluate(() => {
    const f = document.querySelector('[data-test="pd-storage-fill"]')
    const b = document.querySelector('[data-test="pd-storage-bar"]')
    if (!f || !b) return false
    return f.getBoundingClientRect().width <= b.getBoundingClientRect().width + 1
  }))
  await page.screenshot({ path: resolve(SHOTS, 'qa-t0634-03-storage-budget.png') })

  // ---- 导出 zip 备份：监听 download ----
  let downloaded = null
  page.on('download', async (d) => { downloaded = d.suggestedFilename() })
  await safeClick(page, '[data-test="pd-storage-backup"]', '导出 zip 备份')
  await wait(2500)
  ok('P1-11 点「导出 zip 备份」触发下载', !!downloaded, `filename=${downloaded}`)
  await page.screenshot({ path: resolve(SHOTS, 'qa-t0634-04-storage-backup.png') })

  // ---------- P2 详情抽屉 ----------
  await safeClick(page, '[data-test="pd-mode-month"]', '切回按月')
  await wait(700)
  const imgTiles = await page.$$('.pd-img')
  ok('P2-0 按月视图有照片缩略图', imgTiles.length > 0, `tiles=${imgTiles.length}`)
  // ⚠️ 按月视图按日期倒序 ⇒ 首张是 06-02 的蓝图。要验「相册名 / 已收藏 / 8×8」
  //    必须精确定位到 06-01#0（P1：8×8 红图、已收藏、归入 QA旅行册）
  // ⚠️ .pd-img 是 PhotoTile 的根 <figure>，真正的 <img> 在里层；
  //    且按月视图渲染的是 thumbs ⇒ 用 T1 定位 06-01#0，同时兼容 img 直出。
  const p1Idx = await page.evaluate(([p1, t1]) => {
    const tiles = Array.from(document.querySelectorAll('.pd-img'))
    const hit = (el) => {
      const im = el.tagName === 'IMG' ? el : el.querySelector('img')
      const s = im ? (im.getAttribute('src') || '') : (el.getAttribute('src') || '')
      return s === p1 || s === t1
    }
    return tiles.findIndex(hit)
  }, [P1, T1])
  ok('P2-0b 能定位到 06-01 首图（P1 8×8 红）', p1Idx >= 0, `index=${p1Idx}`)
  if (p1Idx >= 0) {
    await imgTiles[p1Idx].click()
    await wait(900)
  } else if (imgTiles.length) {
    await imgTiles[0].click()
    await wait(900)
  }
  const viewerOpen = await page.$('.pd-viewer')
  ok('P2-1 全屏查看器打开', !!viewerOpen)
  await page.screenshot({ path: resolve(SHOTS, 'qa-t0634-05-viewer.png') })

  const detailBtn = await page.$('[data-test="pd-detail-open"]')
  ok('P2-2 查看器工具条有「ⓘ 详情」按钮', !!detailBtn)
  if (detailBtn) {
    await detailBtn.click()
    await wait(900)
  }
  const d1 = await page.evaluate(() => {
    const g = (s) => document.querySelector(s)
    const dd = g('[data-test="pd-detail"]')
    if (!dd) return { exists: false }
    const r = dd.getBoundingClientRect()
    const cs = getComputedStyle(dd)
    return {
      exists: true,
      rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
      position: cs.position,
      zIndex: cs.zIndex,
      date: g('[data-test="pd-detail-date"]')?.textContent?.trim(),
      created: g('[data-test="pd-detail-created"]')?.textContent?.trim(),
      format: g('[data-test="pd-detail-format"]')?.textContent?.trim(),
      bytes: g('[data-test="pd-detail-bytes"]')?.textContent?.trim(),
      dims: g('[data-test="pd-detail-dims"]')?.textContent?.trim(),
      edits: g('[data-test="pd-detail-edits"]')?.textContent?.trim(),
      fav: g('[data-test="pd-detail-fav"]')?.textContent?.trim(),
      album: g('[data-test="pd-detail-album"]')?.textContent?.trim(),
      caption: g('[data-test="pd-detail-caption"]')?.textContent?.trim(),
      tags: g('[data-test="pd-detail-tags"]')?.textContent?.trim(),
      previewImgSrcLen: g('.pd-detail-img')?.getAttribute('src')?.length ?? 0,
    }
  })
  console.log('   ↳ 详情抽屉快照：', JSON.stringify(d1, null, 2))

  ok('P2-3 详情抽屉渲染', !!d1.exists)
  ok('P2-4 抽屉贴右侧且有实际宽高', d1.exists && d1.rect.w > 200 && d1.rect.h > 200, JSON.stringify(d1.rect))
  ok('P2-5 归属日期正确', /2026-06-01/.test(d1.date || ''), d1.date)
  ok('P2-6 格式为 PNG', /PNG/.test(d1.format || ''), d1.format)
  ok('P2-7 体积为真实字节数', /\d+\s?(B|KB|MB)/.test(d1.bytes || ''), d1.bytes)
  ok('P2-8 真机真解码出尺寸（8 × 8 px）', /8 × 8 px/.test(d1.dims || ''), d1.dims)

  // ---- 抽屉遮挡检测：抽屉打开时查看器工具条右侧按钮是否被挡住 ----
  const occluded = await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('.pd-viewer-bar .pd-btn'))
    const out = []
    for (const b of btns) {
      const r = b.getBoundingClientRect()
      const cx = r.x + r.width / 2, cy = r.y + r.height / 2
      const top = document.elementFromPoint(cx, cy)
      const covered = !!(top && (top.closest('[data-test="pd-detail"]') || b.closest('[data-test="pd-detail"]')))
      out.push({ text: (b.textContent || '').trim(), covered, x: Math.round(r.x) })
    }
    return out
  })
  const coveredList = occluded.filter(o => o.covered).map(o => o.text)
  console.log('   ↳ 工具条遮挡检测：', JSON.stringify(occluded))
  ok('P2-8b 抽屉打开时查看器工具条全部按钮仍可点', coveredList.length === 0, coveredList.length ? `被遮：${coveredList.join(' / ')}` : '无遮挡')
  ok('P2-9 收藏态显示已收藏', /★/.test(d1.fav || ''), d1.fav)
  ok('P2-10 相册名显示 QA旅行册', /QA旅行册/.test(d1.album || ''), d1.album)
  ok('P2-11 说明与标签齐全', /QA第一张/.test(d1.caption || '') && /海边/.test(d1.tags || ''), `${d1.caption} | ${d1.tags}`)
  await page.screenshot({ path: resolve(SHOTS, 'qa-t0634-06-detail.png') })

  // ---- 点 ✕ 只关抽屉 ----
  await safeClick(page, '[data-test="pd-detail-close"]', '关闭详情抽屉')
  await wait(600)
  const afterClose = await page.evaluate(() => ({
    detail: !!document.querySelector('[data-test="pd-detail"]'),
    viewer: !!document.querySelector('.pd-viewer'),
    stage: !!document.querySelector('[data-test="pd-viewer-stage"]'),
  }))
  ok('P2-12 点 ✕ 抽屉关闭', afterClose.detail === false)
  ok('P2-13 ⭐ 冒泡防御：查看器仍在（未被连带关掉）', afterClose.viewer && afterClose.stage, JSON.stringify(afterClose))
  await page.screenshot({ path: resolve(SHOTS, 'qa-t0634-07-detail-closed.png') })

  // ---- 重开抽屉 → 关查看器 ⇒ 抽屉一并消失 ----
  await safeClick(page, '[data-test="pd-detail-open"]', '再次打开详情')
  await wait(600)
  const reopened = await page.$('[data-test="pd-detail"]')
  ok('P2-14 抽屉可再次打开', !!reopened)
  // 走真实用户路径关闭查看器：点画面空白处（.pd-viewer-stage 的 @click 会 closeViewer）。
  // ⚠️ 不用「关闭」按钮：抽屉遮住工具条右段时它点不到（这正是 P2-8b 要测的）。
  const stageBox = await page.evaluate(() => {
    const s = document.querySelector('[data-test="pd-viewer-stage"]')
    if (!s) return null
    const r = s.getBoundingClientRect()
    return { x: r.x, y: r.y, w: r.width, h: r.height }
  })
  if (stageBox) {
    await page.mouse.click(stageBox.x + 80, stageBox.y + stageBox.h / 2)
    console.log('   ↳ 点击画面空白处关闭查看器')
  }
  await wait(900)
  const afterViewerClose = await page.evaluate(() => ({
    detail: !!document.querySelector('[data-test="pd-detail"]'),
    viewer: !!document.querySelector('.pd-viewer'),
  }))
  ok('P2-15 关闭查看器', afterViewerClose.viewer === false, JSON.stringify(afterViewerClose))
  ok('P2-16 抽屉随查看器一并收起', afterViewerClose.detail === false)

  // ---------- P4 · 抽屉让位方案的窄屏副作用（390×844 移动视口）----------
  // D5 用 .pd-viewer.has-detail { padding-right: min(380px, 92vw) } 让位。
  // 窄屏下 92vw padding-right 会把内容区压到 8vw，需实测工具条是否还能点。
  {
    const m = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
    m.on('console', (msg) => { if (msg.type() === 'error') errors.add('[mobile console] ' + msg.text()) })
    m.on('pageerror', (e) => errors.add('[mobile pageerror] ' + e.message))
    await m.addInitScript((seed) => {
      try { localStorage.setItem('heartflow:storage', JSON.stringify(seed)); localStorage.removeItem('hf:anchor:photo_budget') } catch (_) {}
    }, SEED)
    await m.goto(ORIGIN + '/#/anchor', { waitUntil: 'domcontentloaded' })
    await wait(3500)
    const tiles = await m.$$('.pd-img')
    if (tiles.length) { await tiles[0].click(); await wait(900) }
    const dBtn = await m.$('[data-test="pd-detail-open"]')
    if (dBtn) { await dBtn.click(); await wait(900) }
    const mob = await m.evaluate(() => {
      const bar = document.querySelector('.pd-viewer-bar')
      const btns = Array.from(document.querySelectorAll('.pd-viewer-bar .pd-btn'))
      const v = document.querySelector('.pd-viewer')
      const dd = document.querySelector('[data-test="pd-detail"]')
      let covered = []
      for (const b of btns) {
        const r = b.getBoundingClientRect()
        const cx = r.x + r.width / 2, cy = r.y + r.height / 2
        const top = document.elementFromPoint(cx, cy)
        if (top && top.closest('[data-test="pd-detail"]')) covered.push((b.textContent || '').trim())
      }
      return {
        hasDetailClass: !!v && v.classList.contains('has-detail'),
        paddingRight: v ? getComputedStyle(v).paddingRight : null,
        barWidth: bar ? Math.round(bar.getBoundingClientRect().width) : null,
        drawerWidth: dd ? Math.round(dd.getBoundingClientRect().width) : null,
        covered,
      }
    })
    console.log('   ↳ 窄屏抽屉让位快照：', JSON.stringify(mob))
    ok('P4-1 窄屏抽屉打开时 has-detail 让位生效', mob.hasDetailClass === true, `paddingRight=${mob.paddingRight}`)
    ok('P4-2 窄屏工具条按钮不被抽屉遮挡', mob.covered.length === 0, mob.covered.length ? `被遮：${mob.covered.join(' / ')}` : '无遮挡')
    await m.screenshot({ path: resolve(SHOTS, 'qa-t0634-09-mobile-detail.png') })
    await m.close()
  }

  // ---------- P3 console 零 error ----------
  const inPageErrs = await page.evaluate(() => (window.__errs || []).map(e => `${e.type}: ${e.message}`))
  for (const e of inPageErrs) errors.add('[inpage] ' + e)
  ok('P3 console 零 error', errors.size === 0, errors.size ? [...errors].join(' | ') : '0 errors')

  await page.screenshot({ path: resolve(SHOTS, 'qa-t0634-08-final.png') })
  writeFileSync(resolve(__dirname, '../../artifacts/qa-t0634-probe.json'), JSON.stringify({ results, errors: [...errors] }, null, 2))

  console.log('\n===== 真机探针汇总 =====')
  const pass = results.filter(r => r.pass).length
  console.log(`通过 ${pass} / ${results.length}`)
  for (const r of results.filter(x => !x.pass)) console.log(`  ❌ ${r.name} — ${r.detail}`)
  await browser.close()
  process.exit(results.every(r => r.pass) ? 0 : 1)
}

main().catch((e) => { console.error('探针异常：', e); process.exit(2) })

// ============================================================
// 窄屏（≤640px）详情抽屉 / 查看器残条 —— 真机 DOM 几何探针（QA 严过关）
// ------------------------------------------------------------
// 靶心：抽屉打开时 .pd-viewer.has-detail 让出右侧 min(380px,92vw)，
//       在 390px 窄屏上把画面/工具条压成 ~40px 残条。
//       修复：@media (max-width: 640px) 取消让位 + 抽屉全屏接管。
//
// 方法：**同页 A/B** —— 先注入"改前 CSS"量一次，再撤掉量一次，
//       同一 DOM、同一时刻 ⇒ 差值完全归因于本次修复，不含页面抖动。
// 输出：全部断言带**数值**（不是"看起来没问题"）。
// ============================================================
import zlib from 'node:zlib'
import { writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { launchBrowser, wait } from './lib.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const SHOTS = resolve(__dirname, '../shots-walkthrough')
const ORIGIN = process.env.HF_ORIGIN || 'http://localhost:1001'
const CLICK_GAP = 650

// ---------- 最小 PNG 编码器 ----------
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

// 三张尺寸各异 ⇒ 可观测「上一张 / 下一张」真的换了图（.pd-viewer-idx + dims 同步变）
const P1 = 'data:image/png;base64,' + makePng(160, 120, [220, 80, 80])
const P2 = 'data:image/png;base64,' + makePng(200, 150, [80, 180, 120])
const P3 = 'data:image/png;base64,' + makePng(240, 180, [90, 120, 220])
const T1 = 'data:image/png;base64,' + makePng(40, 30, [220, 80, 80])
const T2 = 'data:image/png;base64,' + makePng(40, 30, [80, 180, 120])
const T3 = 'data:image/png;base64,' + makePng(40, 30, [90, 120, 220])
const NOW = new Date().toISOString()
const SEED = {
  version: 10,
  kvStore: {
    'hf:anchor:photo_diary': [
      {
        id: 'qa_n1', date: '2026-06-01',
        images: [P1, P2, P3], thumbs: [T1, T2, T3],
        captions: ['窄屏图一', '窄屏图二', '窄屏图三'],
        tags: [['海边'], [], []],
        edits: [null, null, null],
        favorites: [false, false, false], // 全未收藏 ⇒ 可观测「收藏」翻转
        createdAt: '2026-06-01T09:00:00.000Z', caption: 'QA 窄屏',
      },
    ],
    'hf:anchor:photo_trash': [],
    'hf:anchor:photo_albums': [],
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
const R = (n) => Math.round(n * 100) / 100

/** 注入"改前"CSS（覆盖 media query），用于同页 A/B */
const OLD_CSS_ID = 'qa-old-css'
async function injectOldCss(page) {
  await page.evaluate((id) => {
    const old = document.getElementById(id)
    if (old) old.remove()
    const s = document.createElement('style')
    s.id = id
    // 还原为修复前：抽屉固定 min(380px,92vw) + 查看器让出同样宽度（无视屏宽）
    // ⚠️ 同时抵消本轮新增的「工具条提层 + 底衬」规则，否则 A 会被本轮修复污染
    s.textContent = `
      .pd-viewer.has-detail { padding-right: min(380px, 92vw) !important; }
      [data-test="pd-detail"] { width: min(380px, 92vw) !important; }
      .pd-viewer.has-detail .pd-viewer-bar {
        position: static !important;
        z-index: auto !important;
        padding: 0 !important;
        border-radius: 0 !important;
        background: transparent !important;
      }
    `
    document.documentElement.appendChild(s)
  }, OLD_CSS_ID)
  await wait(250)
}
async function removeOldCss(page) {
  await page.evaluate((id) => {
    const old = document.getElementById(id)
    if (old) old.remove()
  }, OLD_CSS_ID)
  await wait(250)
}

async function measure(page) {
  return page.evaluate(() => {
    const g = (s) => document.querySelector(s)
    const rect = (el) => {
      if (!el) return null
      const r = el.getBoundingClientRect()
      return { x: R(r.x), y: R(r.y), w: R(r.width), h: R(r.height) }
      function R(v) { return Math.round(v * 100) / 100 }
    }
    const viewer = g('.pd-viewer')
    const stage = g('.pd-viewer-stage')
    const detail = g('[data-test="pd-detail"]')
    const bar = g('.pd-viewer-bar')
    const stageImg = g('.pd-viewer-stage img')
    const btns = Array.from(document.querySelectorAll('.pd-viewer-bar .pd-btn'))
    const btnInfo = btns.map((b) => {
      const r = b.getBoundingClientRect()
      const cx = r.x + r.width / 2, cy = r.y + r.height / 2
      const top = document.elementFromPoint(cx, cy)
      const covered = !!(top && top.closest('[data-test="pd-detail"]'))
      return {
        text: (b.textContent || '').trim().slice(0, 8),
        x: Math.round(r.x), y: Math.round(r.y),
        w: Math.round(r.width), h: Math.round(r.height),
        covered,
      }
    })
    const barCs = bar ? getComputedStyle(bar) : null
    return {
      vw: window.innerWidth,
      vh: window.innerHeight,
      // 工具条自身的层叠/底衬（验证本轮新增规则的作用域）
      barPosition: barCs?.position,
      barZIndex: barCs?.zIndex,
      barBg: barCs?.backgroundColor,
      barPadding: barCs?.padding,
      barRadius: barCs?.borderRadius,
      detailZIndex: detail ? getComputedStyle(detail).zIndex : null,
      // 可观测状态：图序 / 收藏 / 尺寸
      viewerIdx: g('.pd-viewer-idx')?.textContent?.trim(),
      favBtnText: g('[data-test="pd-fav-toggle"]')?.textContent?.trim(),
      detailFav: g('[data-test="pd-detail-fav"]')?.textContent?.trim(),
      detailDims: g('[data-test="pd-detail-dims"]')?.textContent?.trim(),
      viewerPaddingRight: viewer ? getComputedStyle(viewer).paddingRight : null,
      viewerPaddingLeft: viewer ? getComputedStyle(viewer).paddingLeft : null,
      viewer: rect(viewer),
      stage: rect(stage),
      detail: rect(detail),
      detailWidthCss: detail ? getComputedStyle(detail).width : null,
      detailBorderLeft: detail ? getComputedStyle(detail).borderLeftWidth : null,
      detailBg: detail ? getComputedStyle(detail).backgroundColor : null,
      bar: rect(bar),
      stageImg: rect(stageImg),
      btnCount: btns.length,
      btnCovered: btnInfo.filter((b) => b.covered).map((b) => b.text),
      btns: btnInfo,
    }
  })
}

async function openViewer(page) {
  const monthBtn = await page.$('[data-test="pd-mode-month"]')
  if (monthBtn) { await monthBtn.click(); await wait(700) }
  const tiles = await page.$$('.pd-img')
  if (!tiles.length) return false
  await tiles[0].click()
  await wait(900)
  return !!(await page.$('.pd-viewer'))
}

async function openDetail(page) {
  const detailBtn = await page.$('[data-test="pd-detail-open"]')
  if (!detailBtn) return false
  await detailBtn.click()
  await wait(900)
  return !!(await page.$('[data-test="pd-detail"]'))
}

/**
 * 真实点击闭环（不是命中测试就完事）：窄屏 + 详情打开状态下
 * 用 Playwright 真实 click（自带 hit-target 检查，被拦会超时抛错），
 * 并断言**状态真的变了**。
 */
async function clickLoop(page, label) {
  const out = []
  const click = async (name, sel, hasText) => {
    const loc = hasText
      ? page.locator(sel, { hasText }).first()
      : page.locator(sel).first()
    let clickOk = true
    let err = ''
    try { await loc.click({ timeout: 4000 }) } catch (e) { clickOk = false; err = String(e.message || e).slice(0, 120) }
    await wait(CLICK_GAP)
    const st = await page.evaluate(() => ({
      viewer: !!document.querySelector('.pd-viewer'),
      detail: !!document.querySelector('[data-test="pd-detail"]'),
      idx: document.querySelector('.pd-viewer-idx')?.textContent?.trim() || null,
      favBtn: document.querySelector('[data-test="pd-fav-toggle"]')?.textContent?.trim() || null,
      detailFav: document.querySelector('[data-test="pd-detail-fav"]')?.textContent?.trim() || null,
      dims: document.querySelector('[data-test="pd-detail-dims"]')?.textContent?.trim() || null,
    }))
    out.push({ name, clickOk, err, ...st })
    console.log(`   ↳ 点击「${name}」clickOk=${clickOk}${err ? ' err=' + err : ''} ⇒ idx=${st.idx} 抽屉=${st.detail} 查看器=${st.viewer} 收藏=${st.favBtn}/${st.detailFav} dims=${st.dims}`)
    return st
  }

  const s0 = await click('收藏', '.pd-viewer-bar .pd-btn', '收藏')
  out[out.length - 1].expect = '收藏翻转且抽屉不关'
  out[out.length - 1].pass = s0.detail && s0.detailFav?.includes('已收藏')
  const s1 = await click('下一张', '.pd-viewer-bar .pd-btn', '下一张')
  out[out.length - 1].expect = '图序 1/3 → 2/3 且抽屉不关'
  out[out.length - 1].pass = s1.detail && /^2\s*\/\s*3/.test(s1.idx || '')
  const s2 = await click('上一张', '.pd-viewer-bar .pd-btn', '上一张')
  out[out.length - 1].expect = '图序回到 1/3 且抽屉不关'
  out[out.length - 1].pass = s2.detail && /^1\s*\/\s*3/.test(s2.idx || '')
  const s3 = await click('关闭', '.pd-viewer-bar .pd-btn', '关闭')
  out[out.length - 1].expect = '查看器真的关闭'
  out[out.length - 1].pass = s3.viewer === false
  return { steps: out, startIdx: null, s0, s1, s2, s3 }
}

async function runViewport(browser, vp) {
  console.log(`\n──────── 视口 ${vp.width}×${vp.height} ────────`)
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: vp })
  page.on('console', (m) => { if (m.type() === 'error') errors.add(`[${vp.width}] [console] ` + m.text()) })
  page.on('pageerror', (e) => errors.add(`[${vp.width}] [pageerror] ` + e.message))
  await page.addInitScript((seed) => {
    try {
      localStorage.setItem('heartflow:storage', JSON.stringify(seed))
      localStorage.removeItem('hf:anchor:photo_budget')
    } catch (_) {}
  }, SEED)
  await page.goto(ORIGIN + '/#/anchor', { waitUntil: 'domcontentloaded' })
  await wait(3500)

  const viewerUp = await openViewer(page)
  if (!viewerUp) {
    ok(`${vp.width}px 打开查看器`, false, '未能打开')
    await page.screenshot({ path: resolve(SHOTS, `qa-narrow-${vp.width}-open-fail.png`) })
    await page.close()
    return null
  }
  // ---------- ND：未开详情时的工具条基线（验证新规则限定 .has-detail）----------
  const ND = await measure(page)
  console.log(`   ND(未开详情) bar: position=${ND.barPosition} z=${ND.barZIndex} bg=${ND.barBg} padding=${ND.barPadding} radius=${ND.barRadius} 被遮挡=${JSON.stringify(ND.btnCovered)}`)

  const opened = await openDetail(page)
  if (!opened) {
    ok(`${vp.width}px 打开详情抽屉`, false, '未能打开')
    await page.screenshot({ path: resolve(SHOTS, `qa-narrow-${vp.width}-open-fail.png`) })
    await page.close()
    return null
  }

  // ---------- A：注入"改前 CSS" ----------
  await injectOldCss(page)
  const A = await measure(page)
  await page.screenshot({ path: resolve(SHOTS, `qa-narrow-${vp.width}-A-old.png`) })
  // ---------- B：撤掉注入 ⇒ 现网（含修复） ----------
  await removeOldCss(page)
  const B = await measure(page)
  await page.screenshot({ path: resolve(SHOTS, `qa-narrow-${vp.width}-B-fixed.png`) })

  console.log(`   A(改前) viewer.paddingRight=${A.viewerPaddingRight} stage.w=${A.stage?.w} detail.w=${A.detail?.w} bar.w=${A.bar?.w} 被遮挡按钮=${JSON.stringify(A.btnCovered)}`)
  console.log(`   B(改后) viewer.paddingRight=${B.viewerPaddingRight} stage.w=${B.stage?.w} detail.w=${B.detail?.w} bar.w=${B.bar?.w} 被遮挡按钮=${JSON.stringify(B.btnCovered)}`)
  console.log(`   工具条按钮 B：`, JSON.stringify(B.btns.map((b) => `${b.text}(${b.w}×${b.h}@${b.x})`)))

  // ---------- C：390px 下点抽屉自带 ✕ —— 能否回到查看器 ----------
  let C = null
  let CL = null
  if (vp.width === 390) {
    const hit = await page.evaluate(() => {
      const b = document.querySelector('[data-test="pd-detail-close"]')
      if (!b) return { exists: false }
      const r = b.getBoundingClientRect()
      const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
      return {
        exists: true,
        rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
        hitSelf: !!(top && (top === b || b.contains(top))),
        topTag: top ? (top.tagName + '.' + (top.className || '')).slice(0, 40) : null,
      }
    })
    console.log('   抽屉 ✕ 命中测试：', JSON.stringify(hit))
    results.push({ name: 'N9raw 抽屉自带 ✕ 存在且可命中', pass: !!hit.exists && hit.hitSelf, detail: JSON.stringify(hit) })
    if (hit.exists) {
      await page.click('[data-test="pd-detail-close"]')
      await wait(900)
      const stillViewer = !!(await page.$('.pd-viewer'))
      const noDetail = !(await page.$('[data-test="pd-detail"]'))
      C = { stillViewer, noDetail, ...(await measure(page)) }
      console.log(`   点 ✕ 后：查看器仍在=${stillViewer} 抽屉已关=${noDetail} 工具条被遮挡=${JSON.stringify(C.btnCovered)} stage.w=${C.stage?.w}`)
      await page.screenshot({ path: resolve(SHOTS, `qa-narrow-390-C-after-close.png`) })
    }

    // ---------- CL：真实点击闭环（详情重新打开状态下点工具条）----------
    await openDetail(page)
    await wait(600)
    CL = await clickLoop(page, '390')
    await page.screenshot({ path: resolve(SHOTS, `qa-narrow-390-CL-after-clicks.png`) })
  }

  await page.close()
  return { A, B, C, ND, CL }
}

async function measureWall(browser, origin) {
  console.log(`\n──────── localStorage 真实墙（独立 context，不污染探针数据）────────`)
  const ctx = await browser.newContext()
  const p = await ctx.newPage()
  await p.goto(origin + '/#/anchor', { waitUntil: 'domcontentloaded' })
  await wait(1200)
  const wall = await p.evaluate(() => {
    localStorage.clear()
    const key = 'hf_qa_wall'
    const trySet = (n) => {
      try { localStorage.setItem(key, 'x'.repeat(n)); return true } catch (_) { return false }
    }
    let hi = 1_000_000
    while (trySet(hi) && hi < 64_000_000) hi *= 2
    if (!trySet(hi)) {
      let lo = 0
      while (hi - lo > 1) {
        const mid = Math.floor((lo + hi) / 2)
        if (trySet(mid)) lo = mid; else hi = mid
      }
      try { localStorage.removeItem(key) } catch (_) {}
      // 口径探测：非 ASCII（中文）是否按 2 字节/码元计费
      const key2 = 'hf_qa_wall_cn'
      const trySet2 = (n) => {
        try { localStorage.setItem(key2, '照'.repeat(n)); return true } catch (_) { return false }
      }
      let hi2 = 1_000_000
      while (trySet2(hi2) && hi2 < 64_000_000) hi2 *= 2
      let maxCnChars = null
      if (!trySet2(hi2)) {
        let lo2 = 0
        while (hi2 - lo2 > 1) {
          const mid = Math.floor((lo2 + hi2) / 2)
          if (trySet2(mid)) lo2 = mid; else hi2 = mid
        }
        maxCnChars = lo2
      }
      try { localStorage.removeItem(key2) } catch (_) {}
      return { maxChars: lo, failAt: hi, maxCnChars, cnPerCharBytes: maxCnChars ? lo / maxCnChars : null }
    }
    return { maxChars: null, note: '未触发配额（上限 > 64M 字符）' }
  })
  await ctx.close()
  console.log('   ↳', JSON.stringify(wall))
  return wall
}

async function main() {
  const browser = await launchBrowser()

  const NARROW = await runViewport(browser, { width: 390, height: 844 })
  const EDGE = await runViewport(browser, { width: 641, height: 900 })
  const WIDE = await runViewport(browser, { width: 1280, height: 900 })

  // ================= 断言（全部带数值）=================
  console.log('\n════════ 断言汇总 ════════')

  if (NARROW) {
    const { A, B } = NARROW
    ok('N1 390px：修复后 .pd-viewer.has-detail 的 padding-right == 0px',
      B.viewerPaddingRight === '0px', `改前=${A.viewerPaddingRight} → 改后=${B.viewerPaddingRight}`)
    ok('N2 390px：修复后抽屉全屏接管（width == 视口宽 390）',
      Math.abs(B.detail.w - 390) <= 1, `改前=${A.detail.w} → 改后=${B.detail.w}（视口 ${B.vw}）`)
    ok('N3 390px：画面区 stage 宽度**显著变宽**（残条消失）',
      B.stage.w >= A.stage.w * 3 && B.stage.w > 250,
      `stage.w 改前=${A.stage.w} → 改后=${B.stage.w}（×${R(B.stage.w / A.stage.w)}）`)
    ok('N4 390px：工具条宽度恢复（不再被压成残条）',
      B.bar.w >= A.bar.w * 3 && B.bar.w > 250,
      `bar.w 改前=${A.bar.w} → 改后=${B.bar.w}（×${R(B.bar.w / A.bar.w)}）`)
    ok('N5 390px：修复后工具条按钮**零遮挡**（elementFromPoint）',
      B.btnCovered.length === 0,
      `按钮数=${B.btnCount} 改前被遮挡=${JSON.stringify(A.btnCovered)} 改后=${JSON.stringify(B.btnCovered)}`)
    ok('N6 390px：修复后抽屉去掉左边框（全屏接管，无接缝）',
      B.detailBorderLeft === '0px', `改前=${A.detailBorderLeft} → 改后=${B.detailBorderLeft}`)
    ok('N7 390px：抽屉仍可点关闭（抽屉 close 按钮在视口内且未被裁切）',
      B.detail.w <= B.vw + 1 && B.detail.x >= -1, `detail rect=${JSON.stringify(B.detail)}`)
    ok('N8 390px：抽屉高度铺满（全屏接管）',
      Math.abs(B.detail.h - 844) <= 2, `detail.h=${B.detail.h}`)
    const C = NARROW.C
    if (C) {
      ok('N9 390px：抽屉自带 ✕ 点击后回到查看器（唯一逃生通道可用）',
        C.stillViewer && C.noDetail, `查看器仍在=${C.stillViewer} 抽屉已关=${C.noDetail}`)
      ok('N10 390px：关抽屉后 11 个工具条按钮全部恢复可点（不再被遮挡）',
        C.btnCovered.length === 0 && C.btnCount === 11,
        `按钮数=${C.btnCount} 被遮挡=${JSON.stringify(C.btnCovered)} stage.w=${C.stage?.w}`)
    }
    // ---- 本轮新增：工具条提层的作用域 + 真实点击闭环 ----
    const ND = NARROW.ND
    if (ND) {
      ok('N11 390px 未开详情：工具条**无**新增底衬/层级（规则限定 .has-detail）',
        ND.barPosition === 'static' && ND.barZIndex === 'auto' && ND.barBg === 'rgba(0, 0, 0, 0)' && ND.barPadding === '0px',
        `position=${ND.barPosition} z=${ND.barZIndex} bg=${ND.barBg} padding=${ND.barPadding} radius=${ND.barRadius}`)
      ok('N12 390px 开详情：工具条提到抽屉之上 + 补底衬',
        B.barPosition === 'relative' && B.barZIndex === '10' && B.barBg === 'rgba(8, 10, 14, 0.92)',
        `bar position=${B.barPosition} z=${B.barZIndex} bg=${B.barBg} padding=${B.barPadding} radius=${B.barRadius} / 抽屉 z=${B.detailZIndex}`)
    }
    const CL = NARROW.CL
    if (CL) {
      for (const s of CL.steps) {
        ok(`N13·${s.name} 真实点击 ⇒ ${s.expect}`, s.clickOk && s.pass,
          `clickOk=${s.clickOk}${s.err ? ' err=' + s.err : ''} idx=${s.idx} 抽屉=${s.detail} 查看器=${s.viewer} 收藏=${s.favBtn}/${s.detailFav} dims=${s.dims}`)
      }
    }
  }

  if (EDGE) {
    const { A, B } = EDGE
    ok('E1 641px（>640 断点）：修复**不生效**，与改前完全一致（无回归）',
      A.viewerPaddingRight === B.viewerPaddingRight && A.detail.w === B.detail.w && A.stage.w === B.stage.w,
      `paddingRight ${A.viewerPaddingRight}/${B.viewerPaddingRight}；detail.w ${A.detail.w}/${B.detail.w}；stage.w ${A.stage.w}/${B.stage.w}`)
    ok('E2 641px：抽屉仍是侧栏（width == 380 = min(380, 92vw)）',
      Math.abs(B.detail.w - 380) <= 1, `detail.w=${B.detail.w}`)
    ok('E3 641px：工具条零遮挡',
      B.btnCovered.length === 0, `被遮挡=${JSON.stringify(B.btnCovered)}`)
  }

  if (WIDE) {
    const { A, B } = WIDE
    ok('W1 1280px：修复**不生效**，与改前完全一致（宽屏零回归）',
      A.viewerPaddingRight === B.viewerPaddingRight && A.detail.w === B.detail.w && A.stage.w === B.stage.w,
      `paddingRight ${A.viewerPaddingRight}/${B.viewerPaddingRight}；detail.w ${A.detail.w}/${B.detail.w}；stage.w ${A.stage.w}/${B.stage.w}`)
    ok('W2 1280px：抽屉 width == 380，查看器让出 380',
      Math.abs(B.detail.w - 380) <= 1 && B.viewerPaddingRight === '380px',
      `detail.w=${B.detail.w} paddingRight=${B.viewerPaddingRight}`)
    ok('W3 1280px：内容区 = 1280 - 左内边距 - 380（不再被压）',
      B.stage.w > 600, `stage.w=${B.stage.w}`)
    ok('W4 1280px：工具条零遮挡（D5 回归检查）',
      B.btnCovered.length === 0, `被遮挡=${JSON.stringify(B.btnCovered)}`)
  }

  const wall = await measureWall(browser, ORIGIN)
  ok('X1 localStorage 真实墙可测', wall.maxChars != null, JSON.stringify(wall))

  await browser.close()
  console.log(`\n════════ console 错误：${errors.size} 条 ════════`)
  for (const e of errors) console.log('  ❗ ' + e)

  const failed = results.filter((r) => !r.pass)
  console.log(`\n断言：${results.length - failed.length}/${results.length} 通过`)
  writeFileSync(
    resolve(__dirname, '../../artifacts/qa-narrow-screen-probe.json'),
    JSON.stringify({ results, narrow: NARROW, edge: EDGE, wide: WIDE, wall, errors: [...errors] }, null, 2),
  )
  process.exit(failed.length ? 1 : 0)
}

main().catch((e) => {
  console.error('PROBE FAILED', e)
  process.exit(2)
})

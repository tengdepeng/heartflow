#!/usr/bin/env node
// ============================================================
// 星盘搜索 · 真机 UI 几何门禁（可选，2026-11-28 入库）
// ------------------------------------------------------------
// 用途：用真实 Chrome 打开星盘 → Ctrl+K 命令面板 → 搜索输入 → 量化
//       getBoundingClientRect，验证「视口内 / 不重叠 / 字号可读 / B2 分组」。
//       这是 `npm run check:search` 的补充：那个跑逻辑，这个跑真实渲染。
//
// 为什么单独放：依赖本机 Chrome + puppeteer-core + 已在运行的 dev server，
// 不适合作为每次提交的必跑门禁；改了搜索 UI/CSS 时手动跑一次即可。
//
// 前置：
//   npm run dev -- --port 1001        # 另一个终端保持运行
//   npm run check:search:ui           # 本脚本
// 可选环境变量：
//   HF_BASE_URL      默认 http://127.0.0.1:1001/#/home
//   HF_CHROME        Chrome 可执行文件绝对路径
//   HF_PUPPETEER     puppeteer-core 的模块路径或 file:// URL
//   HF_UI_JSON=1     输出完整几何报告 JSON
//
// 边界：web 无 Tauri，仅对 tauri-bridge 的 invoke 获取点打桩返回 B2 命中；
//       组件 / 模板 / CSS / 事件链全部是真机真实代码。
// ============================================================

import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const ROOT = process.cwd()
const BASE = process.env.HF_BASE_URL || 'http://127.0.0.1:1001/#/home'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ---------- 依赖探测 ----------
async function loadPuppeteer() {
  const candidates = [
    process.env.HF_PUPPETEER,
    path.join(ROOT, 'node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js'),
    'file:///C:/Users/' + (process.env.USERNAME || 'tengxiaosu') +
      '/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js',
  ].filter(Boolean)
  for (const c of candidates) {
    try {
      const mod = await import(c.startsWith('file:') || c.startsWith('/') ? c : pathToFileURL(c).href)
      return mod.default || mod
    } catch {
      // 试下一个候选
    }
  }
  throw new Error('未找到 puppeteer-core：请 npm i -D puppeteer-core 或设置 HF_PUPPETEER')
}

function findChrome() {
  const candidates = [
    process.env.HF_CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Users/' + (process.env.USERNAME || 'tengxiaosu') + '/AppData/Local/Google/Chrome/Application/chrome.exe',
    '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean)
  return candidates.find((p) => fs.existsSync(p)) || null
}

try {
  const probe = new URL(BASE)
  const res = await fetch(probe.origin, { signal: AbortSignal.timeout(3000) })
  if (!res.ok) throw new Error('HTTP ' + res.status)
} catch (e) {
  console.error(`dev server 不可达：${BASE}（${e.message}）`)
  console.error('请先在另一个终端运行：npm run dev -- --port 1001')
  process.exit(1)
}

const chrome = findChrome()
if (!chrome) {
  console.error('未找到 Chrome：请设置 HF_CHROME 为 chrome.exe 绝对路径')
  process.exit(1)
}
const puppeteer = await loadPuppeteer()
const browser = await puppeteer.launch({
  executablePath: chrome,
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--force-color-profile=srgb'],
})

const page = await browser.newPage()
await page.setViewport({ width: 1280, height: 820, deviceScaleFactor: 1 })
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push('console.error: ' + m.text()) })
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))

// 只替换 invoke 获取点；组件 / 模板 / CSS / 事件链为真机真实代码。
await page.evaluateOnNewDocument(() => {
  window.__probeInvoke = async (cmd) => {
    if (cmd === 'cmd_encrypted_index_search') {
      return JSON.stringify([
        { doc_key: 'schema:anchors', score: 0.92, snippet: '呼吸心锚 · 四拍吸气六拍呼气' },
        { doc_key: 'schema:notes', score: 0.81, snippet: '关于星盘搜索的一页笔记' },
        { doc_key: 'schema:not_a_domain', score: 0.5, snippet: '未知域应被丢弃' },
      ])
    }
    throw new Error('probe: no tauri command ' + cmd)
  }
})
await page.setRequestInterception(true)
page.on('request', async (req) => {
  const url = req.url()
  if (url.includes('/src/engine/tauri-bridge.ts')) {
    try {
      const original = await (await fetch(url)).text()
      const patched = original.replace(
        /_invokePromise = import\([^)]*\)\.then\(\(mod\) => mod\.invoke\)\.catch\(\(\) => null\)/,
        '_invokePromise = Promise.resolve(globalThis.__probeInvoke ?? null)',
      )
      if (patched === original) errors.push('probe: tauri-bridge patch anchor not found')
      await req.respond({ status: 200, contentType: 'application/javascript', body: patched })
    } catch (e) {
      errors.push('probe: intercept failed: ' + String(e))
      await req.abort()
    }
    return
  }
  await req.continue()
})

await page.goto(BASE, { waitUntil: 'networkidle0', timeout: 60000 })
await sleep(1200)

const assertions = []
const assert = (ok, label, detail = '') => assertions.push({ ok, label, detail })

// Ctrl+K → 命令面板 → 星盘导航
await page.keyboard.down('Control')
await page.keyboard.press('k')
await page.keyboard.up('Control')
await page.waitForSelector('.cp-input', { timeout: 8000 }).catch(() => {})
if ((await page.$$eval('.cp-input', (els) => els.length)) > 0) {
  await page.type('.cp-input', '星盘导航')
  await sleep(300)
  await page.evaluate(() => {
    const item = Array.from(document.querySelectorAll('.cp-item')).find((e) => e.textContent.includes('星盘导航'))
    if (item) item.click()
  })
}
await page.waitForSelector('.astrolabe-overlay', { timeout: 10000 }).catch(() => {})
assert((await page.$$eval('.astrolabe-overlay', (els) => els.length)) > 0, '星盘 overlay 打开')

// 搜索框默认收起，点搜索按钮展开
await page.evaluate(() => document.querySelector('.search-launch-btn')?.click())
await sleep(300)
if ((await page.$$eval('.search-input', (els) => els.length)) === 0) {
  await page.keyboard.press('/')
  await sleep(300)
}
await page.waitForSelector('.search-input', { timeout: 6000 }).catch(() => {})
assert((await page.$$eval('.search-input', (els) => els.length)) > 0, '搜索框展开')

if (assertions.every((a) => a.ok)) {
  await page.type('.search-input', 'anchor')
  await sleep(900) // 250ms 防抖 + 异步查询

  const g = await page.evaluate(() => {
    const rect = (el) => {
      if (!el) return null
      const r = el.getBoundingClientRect()
      return { x: +r.x.toFixed(2), y: +r.y.toFixed(2), w: +r.width.toFixed(2),
        h: +r.height.toFixed(2), right: +r.right.toFixed(2), bottom: +r.bottom.toFixed(2) }
    }
    const one = (s) => document.querySelector(s)
    const all = (s) => Array.from(document.querySelectorAll(s))
    const fs = (el) => (el ? parseFloat(getComputedStyle(el).fontSize) : 0)
    return {
      viewport: { w: innerWidth, h: innerHeight },
      overlay: rect(one('.astrolabe-overlay')),
      stage: rect(one('.astrolabe-stage')),
      searchWrap: rect(one('.astrolabe-search')),
      searchInput: rect(one('.search-input')),
      inputFont: fs(one('.search-input')),
      collapseBtn: rect(one('.search-collapse-btn')),
      closeBtn: rect(one('.astrolabe-close')),
      results: rect(one('.search-results')),
      groupTitleText: one('.search-group-title')?.textContent ?? null,
      roomItems: all('.search-result-item:not(.search-hit-item)').map((el) => ({
        rect: rect(el), name: el.querySelector('.search-result-name')?.textContent ?? '',
      })),
      hitItems: all('.search-hit-item').map((el) => ({
        rect: rect(el),
        label: el.querySelector('.search-hit-label')?.textContent ?? '',
        snippet: el.querySelector('.search-hit-snippet')?.textContent ?? '',
        snippetFont: fs(el.querySelector('.search-hit-snippet') || el),
      })),
      noResults: !!one('.search-no-results'),
    }
  })

  const overlap = (a, b) => {
    if (!a || !b) return false
    const w = Math.min(a.right, b.right) - Math.max(a.x, b.x)
    const h = Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y)
    return w > 0.5 && h > 0.5
  }
  const inViewport = (r) => r && r.x >= -0.5 && r.y >= -0.5 &&
    r.right <= g.viewport.w + 0.5 && r.bottom <= g.viewport.h + 0.5

  assert(g.overlay && g.overlay.w > 0 && g.overlay.h > 0, 'overlay 真实渲染')
  assert(g.stage && g.stage.w > 0 && inViewport(g.stage), 'stage 视口内')
  assert(g.searchInput && g.searchInput.w > 100 && g.searchInput.h > 20 && inViewport(g.searchInput),
    '搜索框视口内且尺寸可用', JSON.stringify(g.searchInput))
  assert(g.inputFont >= 12, '搜索框字号 >= 12px', String(g.inputFont))
  assert(g.results && g.results.w > 100 && g.results.h > 0, '结果下拉真实渲染')
  assert(g.roomItems.length > 0, '房间结果项 > 0')
  assert(g.groupTitleText === '记忆中的内容命中', 'B2 分组标题渲染', String(g.groupTitleText))
  assert(g.hitItems.length === 2, 'B2 命中项 = 2（未知域已丢弃）',
    g.hitItems.map((h) => h.label + ':' + h.snippet).join(' | '))
  assert(!g.noResults, '有命中时不显示空结果提示')
  assert(!overlap(g.searchInput, g.collapseBtn), '搜索框与收起按钮不重叠')
  assert(!overlap(g.searchWrap, g.closeBtn), '搜索区与关闭按钮不重叠')
  assert(g.results.y >= g.searchInput.bottom - 0.5, '结果下拉在搜索框下方')
  for (let i = 0; i < g.hitItems.length; i++) {
    assert(inViewport(g.hitItems[i].rect), `B2 命中项 ${i + 1} 视口内`)
    assert(g.hitItems[i].snippetFont >= 11, `B2 命中项 ${i + 1} 摘要字号 >= 11px`)
  }
  const siblings = [...g.roomItems.map((i) => i.rect), ...g.hitItems.map((i) => i.rect)]
  let pairs = 0
  for (let i = 0; i < siblings.length; i++) {
    for (let j = i + 1; j < siblings.length; j++) if (overlap(siblings[i], siblings[j])) pairs++
  }
  assert(pairs === 0, '结果项两两无重叠', `pairs=${pairs}, n=${siblings.length}`)

  if (process.env.HF_UI_JSON === '1') {
    fs.writeFileSync(path.join(ROOT, 'audit/_astrolabe_geom_report.json'), JSON.stringify(g, null, 2))
  }
}

await browser.close()

const failed = assertions.filter((a) => !a.ok)
for (const a of assertions) {
  console.log(`${a.ok ? 'PASS' : 'FAIL'}  ${a.label}${a.detail ? ' — ' + a.detail : ''}`)
}
if (errors.length) {
  for (const e of errors) console.log('FAIL  ' + e)
}
console.log(`\n真机 UI 几何：${assertions.length - failed.length}/${assertions.length} 通过`)
if (failed.length || errors.length) process.exit(1)
console.log('真机 UI 几何通过。')

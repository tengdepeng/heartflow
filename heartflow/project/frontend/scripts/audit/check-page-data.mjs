#!/usr/bin/env node
// ============================================================
// 逐页数据业务闭环 · 真机探针（2026-11-28 入库）
// ------------------------------------------------------------
// 用途：对每个路由用真实 Chrome 打开，走页面自身「新增 → 填入 → 保存」路径，
//       验证标记数据落到 heartflow:storage 且刷新后仍被 UI 渲染。
//       这是「零错挂载」之外的增强验收：证明数据真的能从用户操作流到存储再流回 UI。
//
// 为什么单独放、不进 guard：依赖本机 Chrome + playwright-core + 运行中的 dev server，
// 且逐页交互有页面差异（纯展示页无新增入口会记 SKIP，不算失败）。
// 改了某页的数据写入/表单/存储逻辑时，针对性跑一次即可。
//
// 前置：
//   npm run dev -- --port 1001        # 另一终端保持运行
//   node scripts/audit/check-page-data.mjs [batchIndex] [batchSize]
// 可选环境变量：
//   HF_BASE_URL   默认 http://127.0.0.1:1001
//   HF_CHROME     Chrome/Chromium 可执行文件绝对路径
//   HF_PLAYWRIGHT playwright-core 模块 URL（默认读用户级 binaries）
//   HF_BATCH_JSON 1 = 写出逐页证据 JSON 到 audit/
// 判据：token 落到 heartflow:storage（或等价业务键）且刷新后 DOM 仍渲染 = PASS；
//       无新增入口 = SKIP（展示/配置页）；填了但未落盘 = FAIL（需人工看是不是真缺陷）。
// ============================================================
import { chromium } from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs'
import fs from 'node:fs'

const ORIGIN = process.env.HF_BASE_URL || 'http://127.0.0.1:1001'
const CHROME = process.env.HF_CHROME || 'C:/Users/tengxiaosu/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe'
const routerText = fs.readFileSync('src/router/index.ts', 'utf8')
const routes = [...new Set([...routerText.matchAll(/path: '([^']+)'/g)].map((m) => m[1]))].filter((p) => !p.includes(':'))

const ADD_WORDS = ['新增', '添加', '新建', '创建', '记一笔', '写下', '录入', '写日记', '写笔记', '种下', '刻下', '许下', '写点', '留一句', '开始记录', '记录一笔', '培育', '立嘱', '添加一条', '＋', '+']
const SAVE_WORDS = ['保存', '确定', '提交', '添加', '创建', '确认', '完成', '记下', '写入', '发布', '保存记录', '立嘱', '领养', '录入', '生效', '应用', '更新']
const BAD_BTN = /nav|link|tab|route|breadcrumb|back|返回|上一|下一|切换|展开|收起|更多|房间|导航/i
const BAD_INPUT = /搜索|查找|筛选|search|filter|关键词|keyword/i

async function findControls(page, kind, words, tag) {
  return page.evaluate(({ kind, words, tag, BAD_BTN, BAD_INPUT }) => {
    document.querySelectorAll('[data-hfqa-' + tag + ']').forEach((el) => el.removeAttribute('data-hfqa-' + tag))
    const main = document.querySelector('main.main-content') || document.body
    const vis = (el) => {
      const s = getComputedStyle(el)
      if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0') return false
      if (el.disabled || el.getAttribute('aria-disabled') === 'true') return false
      return el.getBoundingClientRect().width > 0
    }
    const sels = kind === 'button' ? 'button,[role="button"]' : 'textarea,input:not([type]),input[type="text"],input[type="search"],[contenteditable="true"]'
    let els = [...document.querySelectorAll(sels)].filter(vis).filter((el) => main.contains(el))
    if (!els.length) els = [...document.querySelectorAll(sels)].filter(vis)
    const label = (el) => ((el.textContent || '') + ' ' + (el.getAttribute('title') || '') + ' ' + (el.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('placeholder') || '')).trim()
    if (kind === 'input') {
      els = els.filter((el) => !new RegExp(BAD_INPUT).test(label(el)))
      els.forEach((el, i) => el.setAttribute('data-hfqa-' + tag, String(i)))
      return { found: els.length > 0, count: els.length, texts: els.slice(0, 8).map(label) }
    }
    let best = -1, bestRank = 999
    els.forEach((el, i) => {
      const cls = typeof el.className === 'string' ? el.className : ''
      if (new RegExp(BAD_BTN).test(cls) || new RegExp(BAD_BTN).test(label(el))) return
      let rank = 999
      words.forEach((w, wi) => { if (label(el).includes(w) && wi < rank) rank = wi })
      if (rank < bestRank) { bestRank = rank; best = i }
    })
    if (best >= 0) els[best].setAttribute('data-hfqa-' + tag, '1')
    return { found: best >= 0, count: els.length, texts: els.slice(0, 10).map(label) }
  }, { kind, words, tag, BAD_BTN: BAD_BTN.source, BAD_INPUT: BAD_INPUT.source })
}

const batch = Number(process.argv[2] ?? 0)
const size = Number(process.argv[3] ?? 12)
const slice = routes.slice(batch * size, (batch + 1) * size)
const browser = await chromium.launch({
  executablePath: CHROME, headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
const out = []
for (const route of slice) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } })
  const page = await ctx.newPage()
  const errs = []
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)) })
  page.on('pageerror', (e) => errs.push(e.message.slice(0, 160)))
  const token = 'HFQA' + Math.random().toString(36).slice(2, 8)
  const rec = { route, token, verdict: 'SKIP', reason: '' }
  const storageKeys = () => page.evaluate((t) => {
    const hits = []
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if ((localStorage.getItem(k) || '').includes(t)) hits.push(k)
    }
    return hits
  }, token)
  const inDom = () => page.evaluate((t) => (document.body.innerText + document.body.innerHTML).includes(t), token)
  try {
    await page.goto(ORIGIN + '/#' + route, { waitUntil: 'load', timeout: 30000 })
    await page.waitForTimeout(route === '/' ? 1800 : 1100)
    const add = await findControls(page, 'button', ADD_WORDS, 'add')
    if (!add.found) { rec.reason = '无新增入口（展示/配置页）' }
    else {
      await page.evaluate(() => document.querySelector('[data-hfqa-add]')?.click())
      await page.waitForTimeout(600)
      const ed = await findControls(page, 'input', [], 'ed')
      if (!ed.count) rec.reason = '点击新增后无输入框'
      else {
        for (let i = 0; i < ed.count; i++) {
          await page.evaluate(({ i, token }) => {
            const el = document.querySelector('[data-hfqa-ed="' + i + '"]')
            if (!el) return
            if (el.isContentEditable) { el.textContent = token; el.dispatchEvent(new InputEvent('input', { bubbles: true })) }
            else {
              const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
              Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, token)
              el.dispatchEvent(new Event('input', { bubbles: true }))
              el.dispatchEvent(new Event('change', { bubbles: true }))
            }
          }, { i, token })
        }
        const save = await findControls(page, 'button', SAVE_WORDS, 'save')
        if (save.found) await page.evaluate(() => document.querySelector('[data-hfqa-save]')?.click())
        else await page.evaluate(() => {
          const el = document.querySelector('[data-hfqa-ed="0"]')
          if (!el) return
          el.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }))
          el.dispatchEvent(new Event('blur', { bubbles: true }))
        })
        await page.waitForTimeout(2000)
        const k1 = await storageKeys(), d1 = await inDom()
        await page.reload({ waitUntil: 'load' })
        await page.waitForTimeout(1200)
        const k2 = await storageKeys(), d2 = await inDom()
        const business = k2.includes('heartflow:storage')
        rec.evidence = { k1, d1, k2, d2 }
        rec.verdict = business && d2 ? 'PASS' : 'FAIL'
        rec.reason = rec.verdict === 'PASS' ? '写入→落盘→刷新渲染全链路通过'
          : k2.length ? '数据落到非业务键，页面未渲染' : d1 ? '仅内存态，未落盘' : '写入后无数据痕迹'
      }
    }
  } catch (e) { rec.verdict = 'FAIL'; rec.reason = e.message.slice(0, 140) }
  rec.errs = errs.slice(0, 2)
  out.push(rec)
  const tag = rec.verdict === 'PASS' ? 'PASS' : rec.verdict === 'SKIP' ? 'SKIP' : 'FAIL'
  console.log(`${tag} ${route.padEnd(24)} ${rec.reason}`)
  await ctx.close()
}
await browser.close()
if (process.env.HF_BATCH_JSON === '1') fs.writeFileSync(`audit/_page_data_batch${batch}.json`, JSON.stringify(out, null, 2))
const pass = out.filter((r) => r.verdict === 'PASS').length
const skip = out.filter((r) => r.verdict === 'SKIP').length
const fail = out.filter((r) => r.verdict === 'FAIL').length
console.log(`\n批次 ${batch}: PASS ${pass} / SKIP ${skip} / FAIL ${fail}（共 ${out.length}）`)

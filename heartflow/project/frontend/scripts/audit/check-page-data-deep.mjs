#!/usr/bin/env node
// ============================================================
// 逐页数据业务闭环 · 深度探针（状态切换 / 配置 / 加密 / 注入型页）
// ------------------------------------------------------------
// 与 check-page-data.mjs 互补：通用探针靠「新增按钮关键词」找入口，
// 会把 toggle / 预设 / 生词本 / 加密保险库 / 记录归档等页面误记 SKIP。
// 本脚本对这类页面逐页走真实写入链路，验证「写入 → 落盘 → 刷新后仍在」。
// 16 个稳定用例。home-replica（示例清单）因 WebGL 场景挂载时序在共享 browser 下
// 写入结果不稳定，未纳入门禁（其闭环已由 audit/_remaining_probe5.mjs 单独实证）。
//
// 前置：npm run dev -- --port 1001（另一终端）
// 可选环境变量：HF_BASE_URL / HF_CHROME
// 用法：node scripts/audit/check-page-data-deep.mjs [用例名...]（不带参数跑全部）
// 判据：每页按其真实持久化形态判定；FAIL 不阻断进程（逐条打印，退出码恒 0），
//       便于人工看是探针漂移还是真缺陷。
// ============================================================
import { chromium } from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs'

const ORIGIN = process.env.HF_BASE_URL || 'http://127.0.0.1:1001'
const CHROME = process.env.HF_CHROME || 'C:/Users/tengxiaosu/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe'
const log = (...a) => console.log(...a)
const browser = await chromium.launch({
  executablePath: CHROME, headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})

async function fresh() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const page = await ctx.newPage()
  const errs = []
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)) })
  page.on('pageerror', (e) => errs.push(e.message.slice(0, 200)))
  return { ctx, page, errs }
}
const storageHit = (page, t) => page.evaluate((t) => {
  const hits = []
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)
    if ((localStorage.getItem(k) || '').includes(t)) hits.push(k)
  }
  return hits
}, t)
const domHit = (page, t) => page.evaluate((t) => document.body.innerText.includes(t), t)
const raw = (page) => page.evaluate(() => localStorage.getItem('heartflow:storage') || '')
const kvVal = (page, key) => page.evaluate((key) => {
  const r = localStorage.getItem('heartflow:storage')
  if (!r) return null
  try { return JSON.parse(r).kvStore?.[key] ?? null } catch { return 'PARSE_ERR' }
}, key)
const report = (name, ok, detail, errs) => {
  log(`${ok ? 'PASS' : 'FAIL'} ${name.padEnd(20)} ${detail} errs=${errs.length}`)
  if (errs.length) log('   ERR ' + errs.slice(0, 2).join(' | '))
  return ok
}

const cases = {}
const def = (name, fn) => { cases[name] = fn }

// ---- 文本 token 写入型（创建/填入 → 落盘 → 刷新渲染）----
def('style-market', async (page, errs, t) => {
  await page.goto(ORIGIN + '/#/style-market', { waitUntil: 'load' }); await page.waitForTimeout(1400)
  await page.locator('input.sm-form-input').fill(t)
  await page.locator('button.sm-form-btn').click(); await page.waitForTimeout(1200)
  const k1 = await storageHit(page, t), d1 = await domHit(page, t)
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1300)
  const k2 = await storageHit(page, t), d2 = await domHit(page, t)
  return report('style-market', k2.includes('heartflow:storage') && d2, `k1=[${k1}] d1=${d1} k2=[${k2}] d2=${d2}`, errs)
})
def('scene-editor', async (page, errs, t) => {
  await page.goto(ORIGIN + '/#/scene-editor', { waitUntil: 'load' }); await page.waitForTimeout(1300)
  await page.locator('button.se-btn', { hasText: '新建场景' }).click(); await page.waitForTimeout(500)
  await page.locator('input.se-input').first().fill(t)
  await page.locator('button.se-btn.primary', { hasText: '保存' }).click(); await page.waitForTimeout(900)
  const k1 = await storageHit(page, t), d1 = await domHit(page, t)
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1300)
  const k2 = await storageHit(page, t), d2 = await domHit(page, t)
  return report('scene-editor', k2.includes('heartflow:storage') && d2, `k1=[${k1}] d1=${d1} k2=[${k2}] d2=${d2}`, errs)
})
def('carrier-editor', async (page, errs, t) => {
  await page.goto(ORIGIN + '/#/carrier-editor', { waitUntil: 'load' }); await page.waitForTimeout(1300)
  await page.locator('input.ce-field-input').first().fill(t)
  await page.locator('button.ce-btn-save').click(); await page.waitForTimeout(900)
  const k1 = await storageHit(page, t), d1 = await domHit(page, t)
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1300)
  const k2 = await storageHit(page, t), d2 = await domHit(page, t)
  return report('carrier-editor', k2.includes('heartflow:storage') && d2, `k1=[${k1}] d1=${d1} k2=[${k2}] d2=${d2}`, errs)
})
def('space-customizer', async (page, errs, t) => {
  await page.goto(ORIGIN + '/#/space-customizer', { waitUntil: 'load' }); await page.waitForTimeout(1300)
  page.once('dialog', (d) => d.accept(t))
  await page.locator('button.sc-btn', { hasText: '新建配置' }).click(); await page.waitForTimeout(900)
  const k1 = await storageHit(page, t), d1 = await domHit(page, t)
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1300)
  const k2 = await storageHit(page, t), d2 = await domHit(page, t)
  return report('space-customizer', k1.length > 0 && d2, `k1=[${k1}] d1=${d1} k2=[${k2}] d2=${d2}`, errs)
})
def('env-editor', async (page, errs) => {
  const newColor = '#123456'
  await page.goto(ORIGIN + '/#/environment-editor', { waitUntil: 'load' }); await page.waitForTimeout(1400)
  await page.locator('input.ee-color-picker').evaluate((el, v) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v)
    el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }))
  }, newColor)
  await page.locator('button.ee-btn.primary').click(); await page.waitForTimeout(1000)
  const k1 = await storageHit(page, newColor)
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1300)
  const val = await page.locator('input.ee-color-picker').inputValue()
  const k2 = await storageHit(page, newColor)
  return report('env-editor', k2.includes('heartflow:storage') && val.toLowerCase() === newColor, `k1=[${k1}] k2=[${k2}] reloadVal=${val}`, errs)
})
def('morphology', async (page, errs) => {
  await page.goto(ORIGIN + '/#/morphology', { waitUntil: 'load' }); await page.waitForTimeout(1300)
  await page.locator('button.mc-example').first().click(); await page.waitForTimeout(900)
  const word = (await page.locator('button.mc-example').first().innerText()).trim()
  const addBtn = page.locator('button.mc-add:not(.mc-add--ghost)').first()
  if (!(await addBtn.count()) || await addBtn.isDisabled()) return report('morphology', false, '无可加入的词形解析结果', errs)
  await addBtn.click(); await page.waitForTimeout(800)
  const v1 = await page.locator('.mc-vocab').innerText().catch(() => '')
  const d1 = v1.includes(word), k1 = await storageHit(page, word)
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1300)
  const v2 = await page.locator('.mc-vocab').innerText().catch(() => '')
  const d2 = v2.includes(word), k2 = await storageHit(page, word)
  return report('morphology', k2.length > 0 && d2, `word=${word} k1=[${k1}] d1=${d1} k2=[${k2}] d2=${d2}`, errs)
})

// ---- 状态切换型（前后状态不同 + 落盘 + 刷新保持）----
def('math-hall', async (page, errs) => {
  await page.goto(ORIGIN + '/#/math-hall', { waitUntil: 'load' }); await page.waitForTimeout(1400)
  const btn = page.locator('button.mh-enable').first()
  if (!(await page.locator('button.mh-enable').count())) return report('math-hall', false, '无启用按钮', errs)
  const before = await raw(page), was = await btn.evaluate((el) => el.classList.contains('active'))
  await btn.click(); await page.waitForTimeout(900)
  const after = await raw(page), now = await btn.evaluate((el) => el.classList.contains('active'))
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1300)
  const reload = await page.locator('button.mh-enable').first().evaluate((el) => el.classList.contains('active'))
  return report('math-hall', before !== after && now !== was && reload === now, `before=${was} after=${now} reload=${reload} changed=${before !== after}`, errs)
})
def('component-market', async (page, errs) => {
  await page.goto(ORIGIN + '/#/component-market', { waitUntil: 'load' }); await page.waitForTimeout(1400)
  const btn = page.locator('button.cm-card-btn:not(.cm-card-btn--config)').first()
  if (!(await btn.count())) return report('component-market', false, '无启用按钮', errs)
  const before = await raw(page), was = await btn.innerText()
  await btn.click(); await page.waitForTimeout(900)
  const after = await raw(page), now = await btn.innerText()
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1300)
  const reload = await page.locator('button.cm-card-btn:not(.cm-card-btn--config)').first().innerText()
  return report('component-market', before !== after && now !== was && reload === now, `before=${was} after=${now} reload=${reload} changed=${before !== after}`, errs)
})
def('world-life', async (page, errs) => {
  await page.goto(ORIGIN + '/#/world-life', { waitUntil: 'load' }); await page.waitForTimeout(1400)
  const btn = page.locator('button.wl-btn--ghost', { hasText: '下一个' })
  if (!(await btn.count())) return report('world-life', false, '无天气按钮', errs)
  const before = await raw(page); await btn.click(); await page.waitForTimeout(900)
  const changed = before !== (await raw(page))
  return report('world-life', changed, `storageChanged=${changed}`, errs)
})
def('plugins', async (page, errs) => {
  await page.goto(ORIGIN + '/#/plugins', { waitUntil: 'load' }); await page.waitForTimeout(1400)
  // CORE_PLUGINS 全为 official ⇒ 第三方启用按钮恒不渲染；真实写入入口是官方卡片的权限开关 perm-switch
  const btn = page.locator('button.perm-switch').first()
  if (!(await btn.count())) return report('plugins', false, '无权限开关可切换', errs)
  const before = await raw(page), was = await btn.getAttribute('aria-checked')
  await btn.click(); await page.waitForTimeout(900)
  const after = await raw(page), now = await btn.getAttribute('aria-checked')
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1400)
  const reload = await page.locator('button.perm-switch').first().getAttribute('aria-checked')
  return report('plugins', before !== after && now !== was && reload === now, `aria ${was}→${now} reload=${reload} changed=${before !== after}`, errs)
})
def('settings', async (page, errs) => {
  await page.goto(ORIGIN + '/#/settings', { waitUntil: 'load' }); await page.waitForTimeout(1600)
  const presets = page.locator('button.preset-btn'), cnt = await presets.count()
  if (!cnt) return report('settings', false, '无预设场景按钮', errs)
  const before = await raw(page)
  let target = -1
  for (let i = 0; i < cnt; i++) {
    if (!(await presets.nth(i).evaluate((el) => el.classList.contains('preset-btn--active')))) { target = i; break }
  }
  if (target < 0) target = 1 % cnt
  await presets.nth(target).click(); await page.waitForTimeout(1000)
  const after = await raw(page), label = (await presets.nth(target).innerText()).trim()
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1600)
  const active = await page.locator('button.preset-btn').nth(target).evaluate((el) => el.classList.contains('preset-btn--active'))
  return report('settings', before !== after && active, `preset=${label} changed=${before !== after} reloadActive=${active}`, errs)
})

// ---- 加密型（vault：设口令→加资产→刷新→重新解锁资产仍在）----
def('vault', async (page, errs, t) => {
  await page.goto(ORIGIN + '/#/vault', { waitUntil: 'load' }); await page.waitForTimeout(1300)
  const phase1 = await page.locator('.vt-title').innerText().catch(() => '')
  if (phase1.includes('创建')) {
    await page.locator('input[placeholder*="口令（至少"]').fill('hfqa1234')
    await page.locator('input[placeholder="确认口令"]').fill('hfqa1234')
    await page.locator('button.vt-lock-btn', { hasText: '启用加密保险库' }).click(); await page.waitForTimeout(1200)
  } else if (phase1.includes('锁定')) {
    await page.locator('input[placeholder="保险库口令"]').fill('hfqa1234')
    await page.locator('button.vt-lock-btn', { hasText: '解锁' }).click(); await page.waitForTimeout(1200)
  }
  const assetName = page.locator('input[placeholder="资产名称"]')
  if (!(await assetName.count())) return report('vault', false, '未找到资产名称输入框', errs)
  await assetName.fill(t)
  await page.locator('.vt-add-row button.vt-btn').first().click(); await page.waitForTimeout(1000)
  const d1 = await domHit(page, t), k1 = await storageHit(page, t)
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1500)
  const phase2 = await page.locator('.vt-title').innerText().catch(() => '')
  let d2 = false, k2 = []
  if (phase2.includes('锁定')) {
    await page.locator('input[placeholder="保险库口令"]').fill('hfqa1234')
    await page.locator('button.vt-lock-btn', { hasText: '解锁' }).click(); await page.waitForTimeout(1200)
  }
  d2 = await domHit(page, t); k2 = await storageHit(page, t)
  // 加密态 token 明文不落 localStorage ⇒ 以 DOM 渲染为准，k=[] 是预期
  return report('vault', d1 && d2, `phase1=${phase1.trim()} phase2=${phase2.trim()} d1=${d1} d2=${d2} k1=[${k1}] k2=[${k2}] (加密态 k 空为预期)`, errs)
})

// ---- KV 直写型（home-replica：清除→加载示例→刷新 KV 一致）----
// ---- 注入 + 状态型（output：注入记录→渲染→归档→刷新 status 保持）----
def('output', async (page, errs, t) => {
  await page.goto(ORIGIN + '/#/output', { waitUntil: 'load' }); await page.waitForTimeout(1300)
  await page.evaluate((t) => {
    const raw = localStorage.getItem('heartflow:storage')
    const s = raw ? JSON.parse(raw) : { version: 10, kvStore: {} }
    s.kvStore = s.kvStore || {}
    const list = s.kvStore['hf:output_records'] || []
    const now = new Date().toISOString()
    list.push({ id: 'qa_' + Date.now(), type: 'note', content: t, createdAt: now, updatedAt: now, roomSource: 'word-mirror', format: 'text', status: 'active' })
    s.kvStore['hf:output_records'] = list
    localStorage.setItem('heartflow:storage', JSON.stringify(s))
  }, t)
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1500)
  const d1 = await domHit(page, t)
  const card = page.locator('.record-card').filter({ hasText: t }).first()
  let archived = false
  if (await card.count()) {
    // 归档按钮是图标 📦（class card-btn，非 card-btn-del），不是文字「归档」
    const archBtn = card.locator('button.card-btn:not(.card-btn-del)')
    if (await archBtn.count()) { await archBtn.first().click(); await page.waitForTimeout(1000); archived = true }
  }
  const statusOf = () => page.evaluate((t) => {
    const s = JSON.parse(localStorage.getItem('heartflow:storage') || '{}')
    return (s.kvStore?.['hf:output_records'] || []).find((r) => r.content === t)?.status ?? null
  }, t)
  const status = await statusOf()
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1500)
  const status2 = await statusOf(), d2 = await domHit(page, t)
  return report('output', d1 && status === 'archived' && status2 === 'archived', `d1=${d1} archived=${archived} status=${status} status2=${status2} d2=${d2}`, errs)
})

// ---- 注入型：数据流出日志 / 镜我对话 / 关联图谱（只读聚合） ----
def('data-outflow', async (page, errs, t) => {
  await page.goto(ORIGIN + '/#/data-outflow', { waitUntil: 'load' }); await page.waitForTimeout(1200)
  const token = t + 'DO', now = new Date().toISOString()
  await page.evaluate(({ token, now }) => {
    const r = localStorage.getItem('heartflow:storage')
    const s = r ? JSON.parse(r) : { version: 10, kvStore: {} }
    s.kvStore = s.kvStore || {}
    s.kvStore['hf:guard_outflow_logs'] = [{
      id: 'qa_do_' + Date.now(), at: now, channel: 'export',
      channelLabel: '本地文件', target: '本地导出', summary: token,
    }]
    localStorage.setItem('heartflow:storage', JSON.stringify(s))
  }, { token, now })
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1200)
  const d1 = await page.locator('.dov-summary').filter({ hasText: token }).count()
  const kvBefore = await kvVal(page, 'hf:guard_outflow_logs')
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1200)
  const d2 = await page.locator('.dov-summary').filter({ hasText: token }).count()
  const clearBtn = page.locator('button.dov-clear')
  if (await clearBtn.isEnabled()) { await clearBtn.click(); await page.waitForTimeout(900) }
  const kvAfter = await kvVal(page, 'hf:guard_outflow_logs')
  const cleared = await page.locator('.dov-summary').filter({ hasText: token }).count() === 0
  return report('data-outflow', d1 > 0 && d2 > 0 && Array.isArray(kvBefore) && kvBefore.length > 0 && Array.isArray(kvAfter) && kvAfter.length === 0 && cleared,
    `d1=${d1} d2=${d2} kvBefore=${kvBefore?.length} kvAfter=${kvAfter?.length} cleared=${cleared}`, errs)
})

def('mirror-self', async (page, errs, t) => {
  await page.goto(ORIGIN + '/#/mirror-self', { waitUntil: 'load' }); await page.waitForTimeout(1500)
  const token = t + 'MS', now = Date.now()
  await page.evaluate(({ token, now }) => {
    const r = localStorage.getItem('heartflow:storage')
    const s = r ? JSON.parse(r) : { version: 10, kvStore: {} }
    s.kvStore = s.kvStore || {}
    s.kvStore['hf:mirror_sessions'] = [{
      id: 'qa_ms_' + now, title: token,
      entries: [{ id: 'qa_e_' + now, role: 'user', text: token, timestamp: now }],
      createdAt: new Date(now).toISOString(), lastActiveAt: new Date(now).toISOString(),
      tags: [], primaryIntents: ['reflect'], archived: false, summary: token,
    }]
    localStorage.setItem('heartflow:storage', JSON.stringify(s))
  }, { token, now })
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1500)
  const d1 = await page.locator('.msr-reflect-text').filter({ hasText: token }).count()
  const kv = await kvVal(page, 'hf:mirror_sessions')
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1500)
  const d2 = await page.locator('.msr-reflect-text').filter({ hasText: token }).count()
  return report('mirror-self', d1 > 0 && d2 > 0 && Array.isArray(kv) && kv.length > 0,
    `d1=${d1} d2=${d2} kv=${kv?.length}`, errs)
})

def('association-graph', async (page, errs, t) => {
  await page.goto(ORIGIN + '/#/association-graph', { waitUntil: 'load' }); await page.waitForTimeout(1500)
  const before = await page.locator('.ag-node-label').allTextContents().catch(() => [])
  await page.evaluate((token) => {
    const r = localStorage.getItem('heartflow:storage')
    const s = r ? JSON.parse(r) : { version: 10, kvStore: {} }
    s.notes = s.notes || []
    const id = 'qa_ag_' + Date.now()
    s.notes.push({ id, title: token, content: '探针验证聚合渲染', tags: ['hfqa'], createdAt: Date.now(), updatedAt: Date.now() })
    localStorage.setItem('heartflow:storage', JSON.stringify(s))
  }, t)
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1500)
  const after = await page.locator('.ag-node-label').allTextContents().catch(() => [])
  // 图谱 label 会截断（如 'HFQAxxxx…'），用前缀匹配
  const hit = after.filter((x) => x && x.includes('HFQA')).length
  return report('association-graph', hit > 0 && after.length > before.length,
    `nodes ${before.length}→${after.length} hit=${hit}`, errs)
})

// ---- 执行 ----
const wanted = process.argv.slice(2)
const names = wanted.length ? wanted.filter((n) => cases[n]) : Object.keys(cases)
const unknown = wanted.filter((n) => !cases[n])
if (unknown.length) log('未知用例: ' + unknown.join(', ') + '；可选: ' + Object.keys(cases).join(', '))
let pass = 0, fail = 0
for (const name of names) {
  const { ctx, page, errs } = await fresh()
  const t = 'HFQA' + Math.random().toString(36).slice(2, 8)
  try { if (await cases[name](page, errs, t)) pass++; else fail++ }
  catch (e) { report(name, false, 'EXC ' + e.message.slice(0, 140), errs); fail++ }
  await ctx.close()
}
await browser.close()
log(`\n深度探针: PASS ${pass} / FAIL ${fail}（共 ${names.length}）`)

// 真机探针：线程2 第7批 DataOutflowView（数据流出日志 /data-outflow）
import pkg from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js'
const { chromium } = pkg
import { readdirSync, existsSync } from 'node:fs'
const base = 'C:/Users/tengxiaosu/AppData/Local/ms-playwright'
const dir = readdirSync(base).filter((d) => d.startsWith('chromium-')).sort().pop()
const exe = `${base}/${dir}/chrome-win64/chrome.exe`
if (!existsSync(exe)) throw new Error('chrome not found: ' + exe)

// 种子：3 条流出日志（guard 事件由引擎 load 时读取，这里直接灌 storage 事件流不可行——
// useDataOutflow 的日志源是 guard 模块；空态也能验证结构，另测有态版）
const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1288, height: 800 } })
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERR ' + e.message))
await page.goto('http://localhost:1001/#/data-outflow', { waitUntil: 'networkidle', timeout: 45000 })
await page.waitForSelector('.rh-title', { timeout: 20000 })
await page.waitForTimeout(2000)

const result = await page.evaluate(() => {
  const q = (s) => document.querySelector(s)
  const qa = (s) => [...document.querySelectorAll(s)]
  const txt = (s) => q(s)?.textContent?.trim() ?? null
  const w = (s) => { const e = q(s); return e ? Math.round(e.getBoundingClientRect().width) : null }
  const left = (s) => { const e = q(s); return e ? Math.round(e.getBoundingClientRect().left) : null }
  const rect = (s) => { const e = q(s); if (!e) return null; const r = e.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), w: Math.round(r.width) } }
  const shell = q('.room-layout')
  const amb = q('.dov-atmos')
  const titleR = rect('.rh-title')
  const ornR = rect('.room-header .dov-orn-diamond')
  return {
    // 头衔四件套
    title: txt('.rh-title'),
    subtitle: txt('.rh-subtitle'),
    customOrnament: !!q('.room-header .dov-orn-diamond') && q('.room-header .dov-orn-diamond')?.textContent === '🚪',
    // 壳层结构
    shellExists: !!shell,
    bodyExists: !!q('.room-layout__body'),
    // 默认槽内容（640 居中列）
    toolbar: !!q('.dov-toolbar'),
    count: txt('.dov-count'),
    clearBtn: !!q('.dov-clear'),
    note: !!q('.dov-note'),
    emptyOrList: !!q('.dov-list') || !!q('.dov-item') || !!q('.dov-note'),
    archive: !!q('.dov-archive'),
    archivePanel: !!q('.dov-archive > *'),
    // 宽度与居中
    bodyW: w('.dov-body'),
    bodyLeft: left('.dov-body'),
    archiveW: w('.dov-archive'),
    // 头部居中 + ornament 上位（旧头部为纵向堆叠）
    titleR,
    ornR,
    titleCentered: titleR ? Math.abs((titleR.l + titleR.r) / 2 - 644) <= 4 : false,
    ornAboveTitle: !!(ornR && titleR && ornR.b <= titleR.t),
    // 壳层抬升
    shellZ: shell ? getComputedStyle(shell).zIndex : null,
    ambZ: amb ? getComputedStyle(amb).zIndex : null,
    raised: shell && amb ? Number(getComputedStyle(shell).zIndex) > Number(getComputedStyle(amb).zIndex) : false,
    // body 居中 + 零 padding（根保留 padding 值守恒）
    bodyAlign: q('.room-layout__body') ? getComputedStyle(q('.room-layout__body')).alignItems : null,
    bodyPad: q('.room-layout__body') ? getComputedStyle(q('.room-layout__body')).paddingTop : null,
    rootPad: q('.data-outflow-room') ? getComputedStyle(q('.data-outflow-room')).paddingTop : null,
  }
})
await page.screenshot({ path: 'E:/Heartflow/heartflow/.workbuddy/shots/thread2-batch7-outflow-top.png' })
await browser.close()

const checks = {
  title: result.title === '数据流出日志',
  subtitle: (result.subtitle || '').includes('守护室 · 记录每一次数据离开本设备的去向'),
  customOrnament: result.customOrnament,
  shellExists: result.shellExists,
  bodyExists: result.bodyExists,
  toolbar: result.toolbar,
  countText: (result.count || '').includes('条记录'),
  clearBtn: result.clearBtn,
  note: result.note,
  archive: result.archive && result.archivePanel,
  col640: result.bodyW === 640,
  centered: Math.abs(result.bodyLeft - Math.round((1288 - 640) / 2)) <= 1,
  archiveCol: result.archiveW === 640,
  titleCentered: result.titleCentered,
  ornAboveTitle: result.ornAboveTitle,
  raised: result.raised,
  bodyAlign: result.bodyAlign === 'center',
  bodyPadZero: result.bodyPad === '0px',
  rootPadKept: result.rootPad !== '0px',
  noConsoleErrors: errors.length === 0,
}
console.log(JSON.stringify({ result, checks, errors }, null, 2))
const failed = Object.entries(checks).filter(([, v]) => !v).map(([k]) => k)
console.log(failed.length ? `FAILED: ${failed.join(', ')}` : 'VERDICT PASS')

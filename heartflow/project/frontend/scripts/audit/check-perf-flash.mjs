// 卡顿/闪频真机探针：检测 animation-duration:0s+infinite（频闪根因）、无限动画密度、长任务。
// 用法：node scripts/audit/check-perf-flash.mjs --all（全路由）
//       node scripts/audit/check-perf-flash.mjs（默认一组代表路由）
// 注意：路由必须 --all 从 router 文件读；Git-Bash 会把命令行/环境变量里的 /xxx 改写成 Windows 路径。
import { chromium } from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs'
import fs from 'node:fs'

const ORIGIN = 'http://127.0.0.1:1001'
const CHROME = 'C:/Users/tengxiaosu/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe'
// 支持 --all 从 router 提取全路由（避免 Git-Bash 把 /xxx 参数改写成 Windows 路径）
let routes
if (process.argv.includes('--all')) {
  const s = fs.readFileSync('src/router/index.ts', 'utf8')
  routes = [...new Set([...s.matchAll(/path: '(\/[^']+)'/g)].map((m) => m[1]))].filter((p) => !p.includes(':'))
} else if (process.env.HF_ROUTES) {
  routes = process.env.HF_ROUTES.split(',').map((s) => s.trim()).filter(Boolean)
} else {
  routes = process.argv.slice(2).length ? process.argv.slice(2) : ['/', '/home-space', '/mirror-self', '/seasonal', '/anchor', '/garden', '/timeline', '/star-map']
}

const browser = await chromium.launch({
  executablePath: CHROME, headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})

const out = []
for (const route of routes) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()
  // 采集长任务
  await page.addInitScript(() => {
    window.__longTasks = []
    try {
      const po = new PerformanceObserver((list) => {
        for (const e of list.getEntries()) window.__longTasks.push(Math.round(e.duration))
      })
      po.observe({ type: 'longtask', buffered: true })
    } catch {}
  })
  const errs = []
  page.on('pageerror', (e) => errs.push(e.message.slice(0, 160)))
  try {
    await page.goto(ORIGIN + '/#' + route, { waitUntil: 'load', timeout: 30000 })
    await page.waitForTimeout(2200)
    const r = await page.evaluate(() => {
      const all = Array.from(document.querySelectorAll('*'))
      let infinite = 0, zeroInfinite = 0, running = 0
      const bad = []
      for (const el of all) {
        const cs = getComputedStyle(el)
        const dur = cs.animationDuration || ''
        const cnt = cs.animationIterationCount || ''
        const isInf = cnt === 'infinite'
        if (isInf) infinite++
        if (cs.animationPlayState === 'running') running++
        // 频闪根因：duration 为 0s（或仅逗号分隔全 0）且 infinite
        if (isInf && dur && dur.split(',').every((d) => d.trim() === '0s')) {
          zeroInfinite++
          if (bad.length < 8) bad.push((el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : el.tagName) + ':' + dur)
        }
      }
      const lt = window.__longTasks || []
      return {
        domNodes: all.length, infiniteAnimations: infinite, runningAnimations: running,
        zeroInfinite, bad, longTasks: lt.length, maxLongTask: lt.length ? Math.max(...lt) : 0,
        longTaskSum: lt.reduce((a, b) => a + b, 0),
      }
    })
    out.push({ route, ...r, errs })
    const flag = r.zeroInfinite > 0 ? 'FAIL' : 'OK  '
    console.log(`${flag} ${route.padEnd(18)} dom=${String(r.domNodes).padStart(5)} inf=${String(r.infiniteAnimations).padStart(3)} zeroInf=${r.zeroInfinite} longTask=${r.longTasks}/${r.maxLongTask}ms sum=${r.longTaskSum}ms errs=${errs.length}${r.bad.length ? ' bad=' + r.bad.join(',') : ''}`)
  } catch (e) {
    out.push({ route, navFail: e.message.slice(0, 120), errs })
    console.log(`FAIL ${route.padEnd(18)} NAV_FAIL ${e.message.slice(0, 80)}`)
  }
  await ctx.close()
}
await browser.close()
fs.writeFileSync('audit/_perf_probe.json', JSON.stringify(out, null, 2))
const fails = out.filter((r) => r.zeroInfinite > 0 || r.navFail)
console.log(`\n频闪探测: ${out.length - fails.length}/${out.length} 通过（zeroInfinite=0 且导航成功）`)

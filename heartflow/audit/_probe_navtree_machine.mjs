// 真机探针：navTree 4 层还原验证（Playwright-core + 真实 Chrome）
import pkg from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js'
const { chromium } = pkg
const exe = 'C:/Users/tengxiaosu/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe'

const browser = await chromium.launch({ executablePath: exe })
const page = await browser.newPage({ viewport: { width: 1288, height: 800 } })
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERR ' + e.message))

await page.goto('http://localhost:1001/', { waitUntil: 'networkidle', timeout: 45000 })
await page.waitForSelector('.nav-tree .nav-tree-node', { timeout: 20000 })
await page.waitForTimeout(1200)

// 展开全部 caret（嵌套揭示需循环）
for (let round = 0; round < 12; round++) {
  const opened = await page.evaluate(() => {
    const carets = [...document.querySelectorAll('.nav-caret:not(.open)')]
    carets.forEach((c) => c.click())
    return carets.length
  })
  if (opened === 0) break
  await page.waitForTimeout(250)
}
await page.waitForTimeout(600)

const result = await page.evaluate(() => {
  const tree = document.querySelector('.nav-tree')
  const topNodes = [...tree.children].filter((c) => c.classList.contains('nav-tree-node'))
  const walk = (el, depth) => {
    const item = el.querySelector(':scope > .nav-item')
    const id = item?.getAttribute('data-node-id') ?? '?'
    const label = item?.querySelector('.nav-label')?.textContent ?? ''
    const kidsBox = el.querySelector(':scope > .nav-children')
    const kids = kidsBox ? [...kidsBox.children].filter((c) => c.classList.contains('nav-tree-node')) : []
    return [{ id, label, depth, childCount: kids.length, children: kids.flatMap((k) => walk(k, depth + 1)) }]
  }
  const nodes = topNodes.flatMap((n) => walk(n, 1))
  const all = []
  const collect = (ns) => ns.forEach((n) => { all.push(n); collect(n.children) })
  collect(nodes)
  const ids = all.map((n) => n.id)
  const dupes = ids.filter((v, i) => ids.indexOf(v) !== i)
  return {
    topLevel: nodes.map((n) => `${n.label}[${n.id}]×${n.childCount}`),
    total: all.length,
    maxDepth: Math.max(...all.map((n) => n.depth)),
    dupes: [...new Set(dupes)],
    homeKids: nodes.find((n) => n.id === 'home-space')?.childCount ?? -1,
    hasAdvisorArchive: ids.includes('advisor-archive'),
    advisorArchiveDepth: all.find((n) => n.id === 'advisor-archive')?.depth ?? -1,
    hasMathHall: ids.includes('math-hall'),
    mathHallDepth: all.find((n) => n.id === 'math-hall')?.depth ?? -1,
    hasSelfReward: ids.includes('self-reward'),
    selfRewardDepth: all.find((n) => n.id === 'self-reward')?.depth ?? -1,
    dedupedLeak: ['style-market', 'component-market', 'advisor-affinity', 'automation', 'transform-gallery', 'body-wisdom', 'mirror-self', 'star-map', 'home-replica', 'time-corridor', 'plugins', 'app-space'].filter((id) => ids.includes(id)),
    scarCount: ids.filter((i) => i === 'scar').length,
    craftCount: ids.filter((i) => i === 'craft').length,
    worklogChildCount: all.find((n) => n.id === 'worklog')?.childCount ?? -1,
  }
})

// 截屏存档
await page.screenshot({ path: 'E:/Heartflow/heartflow/.workbuddy/shots/navtree-wave23.png' })
await browser.close()
console.log(JSON.stringify({ ...result, errors }, null, 2))

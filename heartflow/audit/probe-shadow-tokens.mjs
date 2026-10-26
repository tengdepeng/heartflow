import { createRequire } from 'module'
import path from 'path'
const require2 = createRequire(import.meta.url)
const WS = 'C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules'
const { chromium } = require2(path.join(WS, 'playwright-core'))

const browser = await chromium.launch({
  executablePath: 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe',
  headless: true,
})
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
const errs = []
page.on('pageerror', (e) => errs.push('PAGEERROR: ' + String(e).slice(0, 200)))
page.on('console', (m) => { if (m.type() === 'error') errs.push('ERR: ' + m.text().slice(0, 180)) })

async function gotoHash(hash, wait = 5000) {
  await page.goto('http://localhost:1001/#' + hash, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(wait)
}

// ---- ④ SyncCenterPanel：Settings 页 ----
await gotoHash('/settings')
const diag = await page.evaluate(() => ({
  hash: location.hash,
  title: document.title,
  hasPanel: !!document.querySelector('.syc-panel'),
  sycCount: document.querySelectorAll('[class*="syc"]').length,
  bodyStart: document.body.innerText.slice(0, 80).replace(/\n/g, ' | '),
}))
console.log('=== Settings 页诊断 ===')
console.log(`  hash=${diag.hash} title=${diag.title}`)
console.log(`  .syc-panel 存在: ${diag.hasPanel} | syc* 元素数: ${diag.sycCount}`)
console.log(`  页面文本头: ${diag.bodyStart}`)

if (diag.hasPanel) {
  const panel = await page.evaluate(() => {
    const el = document.querySelector('.syc-panel')
    const cs = getComputedStyle(el)
    return {
      borderRadius: cs.borderRadius,
      background: cs.backgroundColor,
      borderWidth: cs.borderTopWidth,
      borderColor: cs.borderTopColor,
      boxShadow: cs.boxShadow,
      color: cs.color,
    }
  })
  console.log('  border-radius:', panel.borderRadius, '（期望 10px）')
  console.log('  background:', panel.background)
  console.log('  border:', panel.borderWidth, panel.borderColor)
  console.log('  box-shadow:', panel.boxShadow)
  console.log('  color:', panel.color)
  const ok = panel.borderRadius === '10px' && panel.boxShadow !== 'none' && panel.borderWidth === '1px'
  console.log(ok ? '  ✅ 面板契约令牌生效（修复验证通过）' : '  ❌ 仍有失效项')
} else {
  // 展开所有分区再找
  const clicked = await page.evaluate(() => {
    const heads = [...document.querySelectorAll('[role="button"], .sub-group__head, .settings-section')]
    heads.slice(0, 30).forEach((h) => h.click())
    return heads.length
  })
  await page.waitForTimeout(1500)
  const has2 = await page.evaluate(() => !!document.querySelector('.syc-panel'))
  console.log(`  点击 ${clicked} 个可展开头后 .syc-panel: ${has2}`)
}

// ---- ② Bag 页投影元素 ----
await gotoHash('/bag')
const bag = await page.evaluate(() => {
  const found = []
  for (const el of document.querySelectorAll('*')) {
    const bs = getComputedStyle(el).boxShadow
    if (bs && bs !== 'none' && bs.includes('60px')) {
      found.push({ cls: (el.className || el.tagName).toString().slice(0, 40), bs: bs.slice(0, 90) })
    }
  }
  return { count: found.length, samples: found.slice(0, 5) }
})
console.log('\n=== Bag 页含 60px 模糊的投影元素 ===')
console.log(`  命中 ${bag.count} 个`)
bag.samples.forEach((s) => console.log(`   ${s.cls} => ${s.bs}`))

// ---- ⑥ 焦点环令牌消费元素（EmptyState 等）----
await gotoHash('/')
const ring = await page.evaluate(() => {
  const found = []
  for (const el of document.querySelectorAll('*')) {
    const bs = getComputedStyle(el).boxShadow
    if (bs && bs !== 'none' && bs.startsWith('rgb')) {
      // 焦点环特征：两层 0 0 0 spread
      if (/0px 0px 0px 2px/.test(bs) && /0px 0px 0px 4px/.test(bs)) {
        found.push({ cls: (el.className || el.tagName).toString().slice(0, 40), bs: bs.slice(0, 100) })
      }
    }
  }
  return { count: found.length, samples: found.slice(0, 4) }
})
console.log('\n=== 焦点环（双环）元素 ===')
console.log(`  命中 ${ring.count} 个`)
ring.samples.forEach((s) => console.log(`   ${s.cls} => ${s.bs}`))

console.log('\n=== 控制台错误 ===')
console.log(errs.length ? errs.slice(0, 8).join('\n') : '  （无）')

await browser.close()

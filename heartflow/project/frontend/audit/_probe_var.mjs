import puppeteer from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js'

const b = await puppeteer.launch({
  executablePath: 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe',
  headless: true, args: ['--no-sandbox', '--disable-gpu'],
})
const pg = await b.newPage()
await pg.goto('http://localhost:1020/#/career', { waitUntil: 'networkidle0', timeout: 45000 })
await new Promise((r) => setTimeout(r, 1500))

const read = () => pg.evaluate(() => {
  const cs = getComputedStyle(document.documentElement)
  return {
    white4: cs.getPropertyValue('--hf-overlay-white-4').trim(),
    white1: cs.getPropertyValue('--hf-overlay-white-1').trim(),
    ink: cs.getPropertyValue('--hf-ink-warm-232-221-208-rgb').trim(),
    bg: document.documentElement.getAttribute('data-bg'),
  }
})

console.log('深底:', JSON.stringify(await read()))
await pg.evaluate(() => document.documentElement.setAttribute('data-bg', 'light'))
await new Promise((r) => setTimeout(r, 500))
console.log('浅底:', JSON.stringify(await read()))

// 检查样式表里该规则是否真的存在且能匹配
const ruleInfo = await pg.evaluate(() => {
  const out = []
  for (const sheet of Array.from(document.styleSheets)) {
    let rules
    try { rules = sheet.cssRules } catch (e) { continue }
    for (const r of Array.from(rules || [])) {
      if (r.selectorText && r.selectorText.includes('data-bg')) {
        const txt = r.cssText || ''
        if (txt.includes('hf-overlay-white-4')) {
          out.push({ sel: r.selectorText, matched: document.documentElement.matches(r.selectorText), snippet: txt.slice(0, 200) })
        }
      }
    }
  }
  return out
})
console.log('\n浅底段规则含 white-4 的条目:', JSON.stringify(ruleInfo, null, 1))
await b.close()

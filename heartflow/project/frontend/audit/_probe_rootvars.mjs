import puppeteer from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js'

const b = await puppeteer.launch({
  executablePath: 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe',
  headless: true, args: ['--no-sandbox', '--disable-gpu'],
})

for (const [name, route, sel] of [
  ['reward', '/reward', '.rw-stat-value'],
  ['scar', '/scar', '.sc-title'],
  ['anchor', '/anchor', '.anchor-title'],
]) {
  const pg = await b.newPage()
  await pg.setViewport({ width: 1440, height: 1000 })
  await pg.goto('http://localhost:1024/#' + route, { waitUntil: 'networkidle0', timeout: 45000 })
  await new Promise((r) => setTimeout(r, 1500))
  const r = await pg.evaluate((s) => {
    const cs = getComputedStyle(document.documentElement)
    const el = document.querySelector(s)
    return {
      rootVars: {
        rwAccent: cs.getPropertyValue('--rw-accent').trim(),
        scAccent: cs.getPropertyValue('--sc-accent').trim(),
        anchorTextWarm: cs.getPropertyValue('--anchor-text-warm').trim(),
        careerAccent: cs.getPropertyValue('--career-accent').trim(),
        cogText: cs.getPropertyValue('--cog-text').trim(),
      },
      elFound: !!el,
      elColor: el ? getComputedStyle(el).color : null,
      elText: el ? (el.textContent || '').trim().slice(0, 14) : null,
    }
  }, sel)
  console.log(`--- ${name} (${route}) ---`)
  console.log('  :root 变量:', JSON.stringify(r.rootVars))
  console.log(`  元素 ${sel}: found=${r.elFound} color=${r.elColor} 「${r.elText}」`)
  await pg.close()
}
await b.close()
console.log('DONE')

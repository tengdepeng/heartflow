import puppeteer from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js'

const b = await puppeteer.launch({
  executablePath: 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe',
  headless: true, args: ['--no-sandbox', '--disable-gpu'],
})

const LIGHT_FLIP = {
  '--text-primary': '#1f1b16', '--text-secondary': 'rgba(31,27,22,0.6)',
  '--text-muted': 'rgba(31,27,22,0.6)', '--text-high': 'rgba(31,27,22,0.92)',
  '--text-medium': 'rgba(31,27,22,0.75)', '--text-medium-rgb': '31, 27, 22',
  '--bg-input': 'rgba(31,27,22,0.04)', '--text-dim': 'rgba(31,27,22,0.7)',
  '--text-bright': 'rgba(31,27,22,0.82)', '--text-faint': 'rgba(31,27,22,0.55)',
  '--text-low': 'rgba(31,27,22,0.7)', '--bg-secondary': 'rgba(0,0,0,0.03)',
  '--bg-card': 'rgba(255,255,255,0.65)', '--bg-card-hover': 'rgba(255,255,255,0.9)',
  '--bg-surface': 'rgba(255,255,255,0.5)', '--border-color': 'rgba(31,27,22,0.12)',
  '--border': 'rgba(31,27,22,0.12)',
}

for (const [name, route, rootSel, varName] of [
  ['career', '/career', '.career', '--career-surface'],
  ['cognition', '/cognition', '.cog', '--cog-text'],
  ['settings', '/settings', '.settings', '--st-bg'],
]) {
  const pg = await b.newPage()
  await pg.setViewport({ width: 1440, height: 1000 })
  await pg.goto('http://localhost:1025/#' + route, { waitUntil: 'networkidle0', timeout: 45000 })
  await new Promise((r) => setTimeout(r, 1500))
  const deep = await pg.evaluate((s, v) => {
    const el = document.querySelector(s)
    return el ? getComputedStyle(el).getPropertyValue(v).trim() : 'NO-ELEM'
  }, rootSel, varName)
  await pg.evaluate((LF) => {
    const root = document.documentElement
    root.style.setProperty('--bg-primary', '#f5f3ee')
    document.body.style.background = '#f5f3ee'
    for (const [k, v] of Object.entries(LF)) root.style.setProperty(k, v)
    root.setAttribute('data-bg', 'light')
  }, LIGHT_FLIP)
  await new Promise((r) => setTimeout(r, 600))
  const light = await pg.evaluate((s, v) => {
    const el = document.querySelector(s)
    return el ? getComputedStyle(el).getPropertyValue(v).trim() : 'NO-ELEM'
  }, rootSel, varName)
  console.log(`${name.padEnd(11)} ${rootSel} ${varName}`)
  console.log(`   深底 = ${deep}`)
  console.log(`   浅底 = ${light}   ${deep !== light ? '✓ 浅底覆写生效' : '✗ 未生效'}`)
  await pg.close()
}
await b.close()
console.log('DONE')

import puppeteer from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js'

const b = await puppeteer.launch({
  executablePath: 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe',
  headless: true, args: ['--no-sandbox', '--disable-gpu'],
})
const pg = await b.newPage()
await pg.setViewport({ width: 1440, height: 1000 })
await pg.goto('http://localhost:1020/#/career', { waitUntil: 'networkidle0', timeout: 45000 })
await new Promise((r) => setTimeout(r, 1500))

await pg.evaluate(() => {
  const LF = {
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
  const root = document.documentElement
  root.style.setProperty('--bg-primary', '#f5f3ee')
  document.body.style.background = '#f5f3ee'
  for (const [k, v] of Object.entries(LF)) root.style.setProperty(k, v)
  root.setAttribute('data-bg', 'light')
})
await new Promise((r) => setTimeout(r, 600))

const info = await pg.evaluate(() => {
  const parse = (c) => {
    const m = (c || '').match(/[\d.]+/g)
    if (!m) return null
    return { r: +m[0], g: +m[1], b: +m[2], a: m.length > 3 ? +m[3] : 1 }
  }
  const lum = (p) => 0.2126 * p.r + 0.7152 * p.g + 0.0722 * p.b
  const ratio = (a, c) => { const la = lum(a), lb = lum(c); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05) }
  const out = []
  // 取几个具体元素
  for (const sel of ['.rh-title', '.rh-subtitle', '.cap-row-label', '.iap-rank-score', '.breadcrumb-link']) {
    const els = Array.from(document.querySelectorAll(sel)).slice(0, 2)
    for (const el of els) {
      const st = getComputedStyle(el)
      const cp = parse(st.color)
      // 找有效底
      let n = el, bgp = null, bgFrom = ''
      while (n && n !== document.documentElement) {
        const s2 = getComputedStyle(n)
        const p = parse(s2.backgroundColor)
        if (p && p.a > 0.5) { bgp = p; bgFrom = (n.className || '').toString().split(' ')[0] || n.tagName; break }
        n = n.parentElement
      }
      const bodyBg = parse(getComputedStyle(document.body).backgroundColor)
      if (!bgp) { bgp = bodyBg; bgFrom = 'body' }
      out.push({
        sel, text: (el.textContent || '').trim().slice(0, 12),
        color: st.color, colorA: cp?.a,
        bg: `rgba(${bgp.r},${bgp.g},${bgp.b},${bgp.a})`, bgFrom,
        ratio: +ratio(cp, bgp).toFixed(2),
        fontSize: st.fontSize,
      })
    }
  }
  return out
})
for (const it of info) {
  console.log(`${it.sel.padEnd(20)} 「${it.text}」`)
  console.log(`   字=${it.color} (alpha=${it.colorA})  底=${it.bg} from .${it.bgFrom}  ratio=${it.ratio}  fs=${it.fontSize}`)
}
await b.close()

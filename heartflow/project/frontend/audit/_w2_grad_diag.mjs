const puppeteer = await import('file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')
const p = puppeteer.default || puppeteer
const browser = await p.launch({ executablePath: 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe', args: ['--no-sandbox'] })
const page = await browser.newPage()
await page.goto('http://localhost:1025/#/', { waitUntil: 'networkidle0' })
await new Promise(r => setTimeout(r, 2500))
const res = await page.evaluate(() => {
  const de = document.documentElement
  const out = []
  const seen = new Set()
  const els = document.querySelectorAll('p,span,div,li,td,h1,h2,h3,label,a,button')
  for (const el of els) {
    if (el.children.length > 0) continue
    const t = (el.textContent || '').trim()
    if (!t || t.length > 60) continue
    let n = el
    while (n && n !== de) {
      const st = getComputedStyle(n)
      const img = st.backgroundImage
      if (img && img !== 'none' && /gradient/i.test(img)) {
        // 全不透明判定：所有色标 alpha=1
        const stops = []
        let m
        const hexRe = /#([0-9a-fA-F]{3,8})\b/g
        while ((m = hexRe.exec(img))) stops.push(m[1])
        const rgbRe = /rgba?\(([^)]+)\)/g
        while ((m = rgbRe.exec(img))) stops.push(m[1])
        const allOpaque = stops.length > 0 && stops.every(s => {
          if (s.startsWith('#')) return true
          const q = s.split(/[,\s/]+/).filter(Boolean)
          return q.length <= 3 || Number(q[3]) >= 1
        })
        const key = (n.className || n.tagName) + '|' + img.slice(0, 70) + '|' + allOpaque
        if (!seen.has(key)) { seen.add(key); out.push({ cls: (n.className || '').toString().split(' ')[0] || n.tagName, img: img.slice(0, 110), allOpaque }) }
      }
      n = n.parentElement
    }
  }
  return out
})
console.log(JSON.stringify(res, null, 1))
await browser.close()

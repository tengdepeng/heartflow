import puppeteer from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js'
const b = await puppeteer.launch({ executablePath: 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe', headless: true, args: ['--no-sandbox','--disable-gpu'] })
const ctx = b.createBrowserContext ? await b.createBrowserContext() : await b.createIncognitoBrowserContext()
const pg = await ctx.newPage()
await pg.setViewport({ width: 1440, height: 1000 })
await pg.goto('http://localhost:1025/#/', { waitUntil: 'networkidle0', timeout: 45000 })
await new Promise(r=>setTimeout(r,1500))
const r = await pg.evaluate(() => {
  const q = (s) => Array.from(document.querySelectorAll(s))
  const info = (el) => { const st=getComputedStyle(el); const rc=el.getBoundingClientRect(); return {
    cls: el.className, txt: (el.textContent||'').trim().slice(0,6),
    color: st.color, op: st.opacity, disp: st.display, vis: st.visibility,
    w: Math.round(rc.width), h: Math.round(rc.height), fs: st.fontSize } }
  return {
    navBar: q('.nav-bar').map(info).slice(0,2),
    caret: q('.nav-caret').map(info).slice(0,3),
    grip: q('.nav-grip').map(info).slice(0,3),
    icon: q('.nav-icon').map(info).slice(0,3),
    seal: q('.constitution-foundation-seal').map(info).slice(0,2),
    counts: { caret: q('.nav-caret').length, grip: q('.nav-grip').length, icon: q('.nav-icon').length, seal: q('.constitution-foundation-seal').length },
    emojiRe: { caret: /\p{Emoji_Presentation}/u.test('▾'), grip: /\p{Emoji_Presentation}/u.test('⠿'), extCaret: /\p{Extended_Pictographic}/u.test('▾') },
  }
})
console.log(JSON.stringify(r, null, 2))
await b.close()

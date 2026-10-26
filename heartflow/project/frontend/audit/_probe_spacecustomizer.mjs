import puppeteer from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js'

const CHROME = 'C:/Users/tengxiaosu/AppData/Local/Google/Chrome/Application/chrome.exe'
const URL = 'http://localhost:1010/#/space-customizer'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const consoleErrors = []
const pageErrors = []

async function main() {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-gpu'] })
  const page = await browser.newPage()
  await page.setViewport({ width: 1440, height: 1000 })
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()) })
  page.on('pageerror', (e) => pageErrors.push(String(e && e.message ? e.message : e)))

  await page.goto(URL, { waitUntil: 'networkidle0', timeout: 60000 })
  await page.waitForSelector('.view-entrance.sc', { timeout: 30000 }).catch(() => {})
  await sleep(1200)

  const res = await page.evaluate(() => {
    const out = {}
    const layout = document.querySelector('.view-entrance.sc .room-layout')
    out.hasRoomLayout = !!layout
    const header = document.querySelector('.view-entrance.sc .room-header')
    out.hasRoomHeader = !!header
    const main = document.querySelector('.view-entrance.sc .rh-main')
    out.rhMainExists = !!main
    const titles = document.querySelector('.view-entrance.sc .rh-titles')
    out.rhTitlesExists = !!titles
    // 旧头部类应已消失
    out.oldScTitleGone = !document.querySelector('.view-entrance.sc .sc-title')
    out.oldHeaderKickerGone = !document.querySelector('.view-entrance.sc .header-kicker:not(.header-ornament)') && !document.querySelector('.view-entrance.sc p.header-kicker')
    // 标题
    const title = document.querySelector('.view-entrance.sc .rh-title')
    out.titleText = title ? title.textContent.trim() : null
    if (title) {
      const cs = getComputedStyle(title)
      out.titleFontSize = cs.fontSize
      out.titleLetterSpacing = cs.letterSpacing
      out.titleColor = cs.color
      out.titleFontFamily = cs.fontFamily
      out.titleTextAlign = cs.textAlign
      out.titleMargin = cs.margin
    }
    // 眉标
    const kicker = document.querySelector('.view-entrance.sc .rh-kicker')
    out.kickerText = kicker ? kicker.textContent.trim() : null
    if (kicker) {
      const cs = getComputedStyle(kicker)
      out.kickerFontSize = cs.fontSize
      out.kickerLetterSpacing = cs.letterSpacing
      out.kickerColor = cs.color
      out.kickerTextTransform = cs.textTransform
    }
    // 装饰
    const orn = document.querySelector('.view-entrance.sc .header-ornament')
    out.ornamentExists = !!orn
    out.ornamentDiamond = !!document.querySelector('.view-entrance.sc .orn-diamond')
    // 布局：rh-main 列向居中
    if (main) {
      const cs = getComputedStyle(main)
      out.rhMainFlexDirection = cs.flexDirection
      out.rhMainAlignItems = cs.alignItems
      out.rhMainGap = cs.gap
    }
    if (titles) {
      const cs = getComputedStyle(titles)
      out.rhTitlesGap = cs.gap
    }
    // 正文块守恒
    const body = document.querySelector('.view-entrance.sc .room-layout__body')
    out.hasBody = !!body
    out.sectionCount = document.querySelectorAll('.view-entrance.sc .sc-section').length
    out.hasPresetGrid = !!document.querySelector('.view-entrance.sc .sc-preset-grid')
    out.hasActive = !!document.querySelector('.view-entrance.sc .sc-active')
    out.hasDimEditor = !!document.querySelector('.view-entrance.sc .sc-dim-editor')
    // 容器宽度（值守恒：max-width 680 居中列）
    const sc = document.querySelector('.view-entrance.sc')
    if (sc) {
      const cs = getComputedStyle(sc)
      out.scMaxWidth = cs.maxWidth
      out.scMargin = cs.margin
      const r = sc.getBoundingClientRect()
      out.scCentered = Math.abs((r.left + r.width / 2) - (window.innerWidth / 2)) < 2
      out.scWidth = Math.round(r.width)
    }
    // 标题→正文间距（body margin-top 应 = xl = 24px）
    if (body) {
      const cs = getComputedStyle(body)
      out.bodyMarginTop = cs.marginTop
      out.bodyPadding = cs.padding
    }
    return out
  })

  await page.screenshot({ path: 'audit/_probe_spacecustomizer.png', fullPage: false })
  await browser.close()

  console.log('===== SpaceCustomizer RoomLayout 迁移探针 =====')
  console.log(JSON.stringify(res, null, 2))
  console.log('===== console/pageerror =====')
  console.log('console.error=' + consoleErrors.length + ' pageerror=' + pageErrors.length)
  if (consoleErrors.length) console.log(consoleErrors.slice(0, 8).join('\n'))
  if (pageErrors.length) console.log(pageErrors.slice(0, 8).join('\n'))

  const ok = res.hasRoomLayout && res.hasRoomHeader && res.oldScTitleGone &&
    res.titleText === '空间自定义' && res.kickerText && res.kickerText.includes('自定义你的空间') &&
    res.ornamentExists && res.ornamentDiamond &&
    res.rhMainFlexDirection === 'column' && res.rhMainAlignItems === 'center' &&
    res.sectionCount >= 5 && res.hasPresetGrid &&
    res.scMaxWidth === '680px' && res.scCentered === true &&
    consoleErrors.length === 0 && pageErrors.length === 0
  console.log(ok ? 'VERDICT PASS' : 'VERDICT FAIL')
  process.exit(ok ? 0 : 1)
}
main().catch((e) => { console.error('PROBE_CRASH', e); process.exit(1) })

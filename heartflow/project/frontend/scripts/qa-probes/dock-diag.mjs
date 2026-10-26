// Dock 遮挡诊断：量出 Dock 与 FloatingNavBar / 其它常驻浮层的几何与层级关系
import { launchBrowser, wait } from './lib.mjs'
import { writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const SHOTS = resolve(__dirname, '../shots-walkthrough')
const ORIGIN = process.env.HF_ORIGIN || 'http://localhost:1001'

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAABzenr0AAAAEklEQVR42mP8z8DwHwMDAwMDAwAkBgMBu1rQnwAAAABJRU5ErkJggg=='
function todayKey() {
  const d = new Date(); const p = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
const TODAY = todayKey()
const SEED = {
  version: 10,
  kvStore: {
    'hf:anchor:photo_diary': [{
      id: 'd1', date: TODAY, images: [PNG, PNG, PNG], thumbs: [PNG, PNG, PNG],
      captions: ['a', 'b', 'c'], tags: [[], [], []], edits: [null, null, null],
      favorites: [true, false, false], createdAt: `${TODAY}T09:00:00.000Z`,
    }],
  },
  sessions: [], crystals: [],
}

const routes = ['/#/home', '/#/anchor', '/#/garden']

async function main() {
  const browser = await launchBrowser()
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 1440, height: 960 } })
  await page.addInitScript((s) => { try { localStorage.setItem('heartflow:storage', JSON.stringify(s)) } catch (_) {} }, SEED)
  const out = []
  for (const r of routes) {
    await page.goto(ORIGIN + r, { waitUntil: 'domcontentloaded' })
    await wait(3500)
    const info = await page.evaluate(() => {
      const dock = document.querySelector('[data-test="pd-dock"]')
      if (!dock) return { route: location.hash, dock: false }
      const rect = el => { const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), right: Math.round(b.right), bottom: Math.round(b.bottom) } }
      const nav = document.querySelector('.floating-nav')
      const zOf = el => getComputedStyle(el).zIndex
      // 每个 Dock 交互元素的中心点被谁占着
      const probes = []
      for (const sel of ['[data-test="pd-dock-capture"]', '[data-test="pd-dock-album"]', '.pd-dock-thumb']) {
        const el = dock.querySelector(sel)
        if (!el) continue
        const b = el.getBoundingClientRect()
        const cx = b.x + b.width / 2, cy = b.y + b.height / 2
        const top = document.elementFromPoint(cx, cy)
        probes.push({
          sel,
          center: [Math.round(cx), Math.round(cy)],
          topTag: top ? top.tagName.toLowerCase() : null,
          topClass: top ? (top.className || '').toString().slice(0, 60) : null,
          topInDock: !!(top && top.closest('[data-test="pd-dock"]')),
          topIn: top ? (
            top.closest('.floating-nav') ? 'floating-nav'
              : top.closest('[data-test="pd-dock"]') ? 'dock'
                : top.closest('.pd-') ? 'pd-*' : 'other'
          ) : null,
        })
      }
      return {
        route: location.hash,
        dock: true,
        dockRect: rect(dock),
        dockZ: zOf(dock),
        navRect: nav ? rect(nav) : null,
        navZ: nav ? zOf(nav) : null,
        navExists: !!nav,
        probes,
      }
    })
    out.push(info)
    console.log(JSON.stringify(info, null, 2))
    const tag = r.replace(/[^a-z]/gi, '') || 'root'
    await page.screenshot({ path: resolve(SHOTS, `qa-dock-diag-${tag}.png`) })
  }
  writeFileSync(resolve(__dirname, '../../artifacts/qa-dock-diag.json'), JSON.stringify(out, null, 2))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(2) })

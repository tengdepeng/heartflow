#!/usr/bin/env node
// 瓦片减负（实验开关）静态接线门禁。
// 只校验「开关默认关 + CSS 只在 .tile-lite 下生效 + 设置页可调 + 壳层接线」，
// 不代替真机 tile 计数（真机用 scripts/android/check_tile_overflow.py）。

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8')

const checks = []
const check = (name, ok, detail = '') => checks.push({ name, ok, detail })

const appearance = read('src/modules/customization/useAppearance.ts')
const css = read('src/assets/tile-lite.css')
const app = read('src/App.vue')
const main = read('src/main.ts')
const settings = read('src/views/Settings.vue')

check('三档枚举默认 off（零行为变化）',
  /TILE_LITE_MODES:\s*TileLiteMode\[\]\s*=\s*\['off',\s*'balanced',\s*'performance'\]/.test(appearance)
    && /storage\.getKV<TileLiteMode \| null>\('ui:tile-lite-mode',\s*null\)/.test(appearance))
check('旧布尔键迁移到三档（旧开→performance）',
  /'ui:tile-lite'/.test(appearance) && /'performance'/.test(appearance))
check('透明度可自定义且持久化（默认 85%）',
  /createAlphaControl\('ui:tile-lite-bg-alpha',\s*'--tile-lite-bg-alpha',\s*85\)/.test(appearance))
check('透明度在 initAppearance 幂等重放', /tileLiteBgAlphaCtrl\.set\(tileLiteBgAlphaCtrl\.state\.value\)/.test(appearance))
check('CSS 作用域受控（未改全局 :root）',
  css.includes('.app-shell.tile-lite-deep *') && !css.includes(':root'))
check('减负模式隐藏装饰画布而非铺全屏黑幕（防整屏发黑）',
  /\.app-shell\.tile-lite \.canvas-room\s*\{[^}]*display:\s*none/.test(css)
    && !/\.tile-lite-veil\s*\{[^}]*display:\s*block/.test(css))
check('全屏透传容器 .floating-nav 不刷实底（防使用中整屏压暗）',
  /\.app-shell\.tile-lite-deep \.floating-nav\s*\{[^}]*background:\s*transparent\s*!important/.test(css)
    && !/\.app-shell\.tile-lite-deep \.floating-nav\s*,\s*[\s\S]*?background:\s*var\(--tile-lite-bg\)/.test(css))
check('全量档摘除 backdrop-filter / blur / 无限动画 / will-change',
  ['backdrop-filter: none', 'filter: none', 'animation-iteration-count: 1', 'will-change: auto']
    .every((token) => css.includes(token)))
check('分层档只停装饰动画、保留信息层毛玻璃（不命中全量摘层块）',
  css.includes('.app-shell.tile-lite .ambient-glow')
    && !/\.app-shell\.tile-lite \*,\s*\n\.app-shell\.tile-lite \*::before/.test(css))
check('减负模式隐藏玉珠涟漪（防动画砍成 1 轮后大圆常驻）',
  /\.app-shell\.tile-lite \.bead-ripple\s*\{[^}]*display:\s*none/.test(css))
check('CSS 已注入全局样式入口', main.includes("import './assets/tile-lite.css'"))
check('壳层按档位挂 class 且不渲染全屏遮罩节点',
  /'tile-lite':\s*tileLiteMode\s*!==\s*'off'/.test(app)
    && /'tile-lite-deep':\s*tileLiteMode\s*===\s*'performance'/.test(app)
    && !app.includes('class="tile-lite-veil"'))
check('设置页有三档分段控件与透明度滑块',
  settings.includes('减负档位') && settings.includes('背景不透明度')
    && settings.includes('tileLiteModeOptions') && settings.includes('setTileLiteMode(opt.value)'))
check('侧栏玻璃子开关已并入档位语义（不再单列）',
  !settings.includes(':aria-checked="tileLiteSidebarGlass"')
    && !appearance.includes("'ui:tile-lite-sidebar-glass', false")
    && !app.includes('tile-lite-sidebar-glass'))

let failed = 0
for (const c of checks) {
  console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.detail ? ' — ' + c.detail : ''}`)
  if (!c.ok) failed++
}
console.log(`\ntile-lite wiring: ${checks.length - failed}/${checks.length} passed`)
process.exit(failed ? 1 : 0)

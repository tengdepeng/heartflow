// ============================================================
// 首页样图横竖屏修复回归（2026-12-16，滕标注图1/图2）
// 真机证据（844×390）：main-content clientH=1285=scrollH 无法滚、幕僚 y=-69 出屏、
// 计时珠 190px 露半颗、胶囊压中间株、浮岛点手柄居中不变两边。
// 静态断言锁定契约；行为由真机探针复验。
// ============================================================
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(__dirname, '../../..')
const home = readFileSync(resolve(root, 'src/views/Home.vue'), 'utf-8')
const app = readFileSync(resolve(root, 'src/App.vue'), 'utf-8')
const nav = readFileSync(resolve(root, 'src/components/FloatingNavBar.vue'), 'utf-8')

const LANDSCAPE_MQ = '@media (orientation: landscape) and (max-height: 500px)'

describe('首页样图横竖屏', () => {
  it('样图模式不渲染深色决策台与右上统计卡（滕「黑色部分/统计卡不要」）', () => {
    expect(home).toMatch(/<TodayDashboard v-if="!gardenPoster"/)
    expect(home).not.toMatch(/<PosterStatsCard[\s>]/)
  })

  it('大开始专注胶囊已从样图画面移除（收进今日小笺计时 Tab，点珠子仍可启动）', () => {
    // 模板里不再有胶囊渲染节点；onBeadClick 点击珠子仍走 toggle()
    expect(home).not.toMatch(/class="orb-start-pill"/)
    expect(home).toMatch(/<TodayPocketCard[\s>]/)
  })

  it('横屏矮屏：main-content 恢复受限高度，重新可滚', () => {
    const block = app.slice(app.indexOf(LANDSCAPE_MQ))
    expect(block).toMatch(/html\.hf-garden-poster \.main-content\s*\{[^}]*max-height:\s*100dvh/)
  })

  it('横屏矮屏：幕僚重锚定到左侧（!important 覆盖 inline left:50%），不出屏', () => {
    const block = app.slice(app.indexOf(LANDSCAPE_MQ))
    expect(block).toMatch(/html\.hf-garden-poster \.mirror-self-wrapper\s*\{[^}]*left:\s*10% !important/)
    expect(block).toMatch(/--column-offset:\s*110px/)
  })

  it('横屏矮屏：计时珠缩到 96px 完整进视口', () => {
    const block = home.slice(home.indexOf(LANDSCAPE_MQ))
    expect(block).toMatch(/\.bead-svg\)\s*\{[^}]*width:\s*96px/)
  })

  it('浮岛手柄单击在 docked 居中 ↔ 贴两边切换（edge-split）', () => {
    expect(nav).toMatch(/const edgesMode = ref\(false\)/)
    expect(nav).toMatch(/edgesMode\.value = !edgesMode\.value/)
    expect(nav).toMatch(/'edge-split':\s*edgesMode && !navFloating/)
    expect(nav).toMatch(/\.floating-nav__drag\.edge-split \.bar-cluster--left\s*\{[^}]*left:/)
    expect(nav).toMatch(/\.floating-nav__drag\.edge-split \.bar-cluster--right\s*\{[^}]*right:/)
  })
})

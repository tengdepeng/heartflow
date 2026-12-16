// ============================================================
// 手机首屏可达性回归（2026-12-16）：P0-1 正文优先 / P0-2 邻接导航换行
// 真机证据：QuickStart 曾占 y363→761 约 400px 把搜索栏挤出首屏；
// 邻接导航 8 按钮 414px > 390px 视口，末位「成长庭院」出屏不可点。
// 用静态源码断言锁定契约，避免组件挂载依赖。
// ============================================================
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(__dirname, '../../..')
const light = readFileSync(resolve(root, 'src/views/LightPavilion.vue'), 'utf-8')
const header = readFileSync(resolve(root, 'src/components/RoomHeader.vue'), 'utf-8')

describe('手机首屏可达性', () => {
  it('P0-1：留光阁 RoomLayout 声明 content-first，让正文先于引导卡', () => {
    // 取 RoomLayout 开标签片段，确认 content-first 落在留光阁本身而非别处
    const open = light.slice(light.indexOf('<RoomLayout'), light.indexOf('<RoomLayout') + 400)
    expect(open).toMatch(/\bcontent-first\b/)
  })

  it('P0-2：手机端邻接导航启用 flex-wrap，末位按钮不再出屏', () => {
    // 真源在 RoomHeader ≤720px 的 .rh-actions .adj-nav（更高特异性）
    expect(header).toMatch(/\.rh-actions \.adj-nav\s*\{[^}]*flex-wrap:\s*wrap/)
  })
})

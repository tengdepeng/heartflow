// 房间手机首屏 IA 接线守卫：根脉之庭 / 工作中心复用已验证的 contentFirst + 0 值降档。
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

const roots = readFileSync('src/views/RootGarden.vue', 'utf8')
const workhub = readFileSync('src/views/WorkHub.vue', 'utf8')

describe.each([
  ['根脉之庭', roots, 'roots.value.length'],
  ['工作中心', workhub, 'marks.value.length'],
])('%s 手机首屏 IA', (roomName, src, dataExpr) => {
  void roomName
  it('显式开启 contentFirst（默认关开关，仅目标房间生效）', () => {
    expect(src).toMatch(/<RoomLayout[\s\S]{0,200}content-first/)
  })

  it('0 值统计降为一行引导，数据口径取自真实数组', () => {
    expect(src).toMatch(/:class="\{ 'overview-cards--empty': !hasAnyStats \}"/)
    expect(src).toMatch(/const hasAnyStats = computed/)
    expect(src).toContain(dataExpr)
    expect(src).toMatch(/<span v-if="!hasAnyStats" class="overview-empty">/)
  })

  it('空态文案只在手机端显示，桌面默认隐藏', () => {
    expect(src).toMatch(/\.overview-empty \{ display: none; \}/)
    const media = src.slice(src.indexOf('@media (max-width: 639px)'))
    expect(media).toMatch(/\.overview-cards--empty \.overview-card \{ display: none; \}/)
    expect(media).toMatch(/\.overview-empty \{[\s\S]{0,160}display: block/)
  })

  it('0 值时重复统计行手机端一并隐藏（不误导）', () => {
    const cls = roomName === '根脉之庭' ? 'stats-row--empty' : 'stats-bar--empty'
    expect(src).toContain(cls)
    const media = src.slice(src.indexOf('@media (max-width: 639px)'))
    expect(media).toMatch(new RegExp(`\\.${cls} \\{ display: none; \\}`))
  })
})

describe('工作中心 手机主行动前置', () => {
  it('SlackingPanel 在手机端 order:-1 提到统计卡之前，桌面零变化', () => {
    expect(workhub).toMatch(/<SlackingPanel class="wh-slack" \/>/)
    const media = workhub.slice(workhub.indexOf('@media (max-width: 639px)'))
    expect(media).toMatch(/\.wh :deep\(\.wh-slack\) \{ order: -1; \}/)
  })
})

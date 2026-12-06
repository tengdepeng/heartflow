// 手机端阅览殿首屏 IA 接线守卫：正文优先 + 0 值统计降权，桌面零行为变化。
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

const reading = readFileSync('src/views/ReadingHall.vue', 'utf8')
const shell = readFileSync('src/components/RoomLayout.vue', 'utf8')

describe('阅览殿手机首屏信息架构', () => {
  it('RoomLayout 显式开启 content-first（默认关闭，其他房间零影响）', () => {
    expect(reading).toMatch(/<RoomLayout[^>]*content-first[^>]*>/)
    expect(shell).toMatch(/contentFirst\?: boolean/)
    expect(shell).toMatch(/contentFirst: false/)
    expect(shell).toMatch(/room-layout--content-first \.quickstart-card/)
  })

  it('零统计时手机端用一行引导替代三个 0 值卡，桌面仍保留原卡', () => {
    expect(reading).toMatch(/overview-cards--empty/)
    expect(reading).toContain('尚无阅读记录')
    expect(reading).toMatch(/\.overview-empty\s*\{\s*display: none/)
    expect(reading).toMatch(/\.overview-cards--empty \.overview-card\s*\{\s*display: none/)
  })

  it('手机端文本框限高，载入按钮不被底部浮动栏遮住', () => {
    expect(reading).toMatch(/\.rh-textarea\s*\{[^}]*height: 200px/)
  })

  it('hasAnyStats 走会话/时长/结晶三项真实数据，不写死 0', () => {
    expect(reading).toMatch(/const hasAnyStats = computed/)
    expect(reading).toMatch(/sessions\.value\?\.length/)
    expect(reading).toMatch(/totalFocusMinutes\.value/)
    expect(reading).toMatch(/crystalCount\.value/)
  })
})

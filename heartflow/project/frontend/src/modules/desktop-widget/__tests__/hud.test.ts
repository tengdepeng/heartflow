// ============================================================
// 常驻状态条 HUD（超级自定义 · 默认关）
// 覆盖：composeHud 三行文案口径（专注/心锚/情绪）+ 空值兜底 + 快照透传 + 今日态第四行可选下发
// ============================================================

import { describe, it, expect } from 'vitest'
import { composeHud, composeWidgetSnapshot } from '../snapshot'

describe('composeHud 常驻状态条三行', () => {
  it('专注进行中显示倒计时，心锚取第一条，情绪带最近心情', () => {
    const hud = composeHud({
      timer: { status: '⏳ 专注进行中', clock: '24:35', running: true },
      anchors: [
        { title: '读完《心流》第三章', daysLeft: 2 },
        { title: '回复邮件', daysLeft: 5 },
      ],
      emotion: { todayCount: 3, lastMood: '平静' },
    })
    expect(hud.focus).toBe('⏳ 专注 24:35')
    expect(hud.anchor).toBe('✦ 读完《心流》第三章')
    expect(hud.emotion).toBe('😊 平静 · 今日 3 条')
  })

  it('未开始沿用 status，无心锚/无心情给静态兜底（永不空白）', () => {
    const hud = composeHud({
      timer: { status: '🔒 等待开始', clock: '00:00', running: false },
      anchors: [],
      emotion: { todayCount: 0, lastMood: '' },
    })
    expect(hud.focus).toBe('🔒 等待开始')
    expect(hud.anchor).toBe('✦ 今日暂无心锚')
    expect(hud.emotion).toBe('😊 今日 0 条心情')
  })

  it('空白标题/心情与负数条数不污染文案', () => {
    const hud = composeHud({
      timer: { status: '', clock: '00:00', running: false },
      anchors: [{ title: '   ', daysLeft: 1 }],
      emotion: { todayCount: -3, lastMood: '  ' },
    })
    expect(hud.focus).toBe('🔒 等待开始')
    expect(hud.anchor).toBe('✦ 今日暂无心锚')
    expect(hud.emotion).toBe('😊 今日 0 条心情')
  })

  it('build 缺省 hud 时快照不带 hud 字段（默认关零行为变化）', () => {
    const snap = composeWidgetSnapshot.build({
      anchors: [],
      timer: { status: '🔒 等待开始', clock: '00:00', progress: 0, running: false },
    })
    expect(snap.hud).toBeUndefined()
  })

  it('build 透传 hud 三行供原生读取', () => {
    const hud = { focus: '⏳ 专注 10:00', anchor: '✦ 冥想', emotion: '😊 今日 1 条心情' }
    const snap = composeWidgetSnapshot.build({
      anchors: [],
      timer: { status: 'x', clock: '10:00', progress: 0, running: true },
      hud,
    })
    expect(snap.hud).toEqual(hud)
  })

  it('缺省 verdict 时不下发第四行，老包体保持三行行为', () => {
    const hud = composeHud({
      timer: { status: '🔒 等待开始', clock: '00:00', running: false },
      anchors: [],
      emotion: { todayCount: 0, lastMood: '' },
    })
    expect(hud).not.toHaveProperty('verdict')
  })

  it('有 verdict 时第四行透传，空白 verdict 视为未提供', () => {
    const base = {
      timer: { status: '🔒 等待开始', clock: '00:00', running: false },
      anchors: [],
      emotion: { todayCount: 0, lastMood: '' },
    }
    expect(composeHud({ ...base, verdict: '○ 今日：按平常节奏就好' }).verdict)
      .toBe('○ 今日：按平常节奏就好')
    expect(composeHud({ ...base, verdict: '   ' })).not.toHaveProperty('verdict')
  })

  it('build 透传带 verdict 的 hud 给原生快照', () => {
    const hud = {
      focus: '⏳ 专注 10:00',
      anchor: '✦ 冥想',
      emotion: '😊 今日 1 条心情',
      verdict: '◐ 今日：今天更适合收一收',
    }
    const snap = composeWidgetSnapshot.build({
      anchors: [],
      timer: { status: 'x', clock: '10:00', progress: 0, running: true },
      hud,
    })
    expect(snap.hud).toEqual(hud)
  })
})

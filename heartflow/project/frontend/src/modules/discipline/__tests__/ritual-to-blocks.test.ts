// ============================================================
// 每日仪式 → 时间块桥接单测（INCR-536）
// 覆盖 ritualToBlockTemplate：时长均分 / 起始时刻映射 / 顺次排布 /
// 单步封顶 / 分类默认 / 空步骤兜底。
// ============================================================

import { describe, it, expect } from 'vitest'
import { ritualToBlockTemplate, RITUAL_TRIGGER_START } from '../ritual-to-blocks'
import type { DailyRitual } from '../types'

function ritual(partial: Partial<DailyRitual> & { id: string }): DailyRitual {
  return {
    title: '晨间启动仪式',
    description: '',
    icon: '🌅',
    steps: ['喝一杯温水', '做 5 分钟拉伸', '写下今日最重要的 3 件事'],
    estimatedDuration: 15,
    triggerTime: 'morning',
    enabled: true,
    completionCount: 0,
    ...partial,
  } as DailyRitual
}

describe('ritualToBlockTemplate · 时长与时刻', () => {
  it('按步骤均分总时长', () => {
    const tpl = ritualToBlockTemplate(ritual({ id: 'r1' }), 'r1')
    expect(tpl.blocks.length).toBe(3)
    // 15/3 = 5 分钟每步
    expect(tpl.blocks.every(b => b.durationMin === 5)).toBe(true)
  })

  it('按 triggerTime 定位默认起始时刻（morning=07:00）', () => {
    const tpl = ritualToBlockTemplate(ritual({ id: 'r2' }), 'r2')
    expect(tpl.blocks[0].startMin).toBe(RITUAL_TRIGGER_START.morning)
    expect(tpl.blocks[0].startMin).toBe(7 * 60)
  })

  it('各步顺次相接排入时间轴', () => {
    const tpl = ritualToBlockTemplate(ritual({ id: 'r3' }), 'r3')
    expect(tpl.blocks[0].startMin).toBe(420)
    expect(tpl.blocks[1].startMin).toBe(425)
    expect(tpl.blocks[2].startMin).toBe(430)
  })

  it('steps 保留步骤文本作块标题', () => {
    const tpl = ritualToBlockTemplate(ritual({ id: 'r4' }), 'r4')
    expect(tpl.blocks[0].title).toBe('喝一杯温水')
    expect(tpl.blocks[2].title).toBe('写下今日最重要的 3 件事')
  })

  it('分类默认 daily（仪式属日常惯例）', () => {
    const tpl = ritualToBlockTemplate(ritual({ id: 'r5' }), 'r5')
    expect(tpl.blocks.every(b => b.category === 'daily')).toBe(true)
  })

  it('maxStepMin 封顶单步时长，余下不臆造', () => {
    // 15/3=5，设 maxStepMin=3 → 每步封顶 3
    const tpl = ritualToBlockTemplate(ritual({ id: 'r6' }), 'r6', { maxStepMin: 3 })
    expect(tpl.blocks.every(b => b.durationMin === 3)).toBe(true)
  })

  it('自定义 startMin 覆盖触发时段默认值', () => {
    const tpl = ritualToBlockTemplate(ritual({ id: 'r7' }), 'r7', { startMin: 600 })
    expect(tpl.blocks[0].startMin).toBe(600)
  })

  it('evening/anytime 时段映射正确', () => {
    const eve = ritualToBlockTemplate(ritual({ id: 'r8', triggerTime: 'evening' }), 'r8')
    expect(eve.blocks[0].startMin).toBe(19 * 60)
    const any = ritualToBlockTemplate(ritual({ id: 'r9', triggerTime: 'anytime' }), 'r9')
    expect(any.blocks[0].startMin).toBe(9 * 60)
  })

  it('空步骤 → 不产生块（不抛错）', () => {
    const tpl = ritualToBlockTemplate(ritual({ id: 'r10', steps: [] }), 'r10')
    expect(tpl.blocks.length).toBe(0)
  })

  it('estimatedDuration=0 时按最小 1 分钟兜底', () => {
    const tpl = ritualToBlockTemplate(ritual({ id: 'r11', estimatedDuration: 0, steps: ['a', 'b'] }), 'r11')
    expect(tpl.blocks.every(b => b.durationMin === 1)).toBe(true)
  })

  it('模板名=仪式名、不生成待办', () => {
    const tpl = ritualToBlockTemplate(ritual({ id: 'r12' }), 'r12')
    expect(tpl.name).toBe('晨间启动仪式')
    expect(tpl.tasks.length).toBe(0)
  })
})
// ============================================================
// FastingPanel 禁食追踪面板测试（INCR-589）
// ============================================================
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import FastingPanel from '../FastingPanel.vue'
import type { FastingSession } from '../../modules/body'
import { getLocalDateKey } from '../../utils/time'

const HOUR = 3600000

function isoAt(y: number, m: number, d: number, hh = 0, mm = 0): string {
  return new Date(y, m - 1, d, hh, mm, 0, 0).toISOString()
}

const START = isoAt(2026, 1, 5, 20, 0)

function runningSession(): FastingSession {
  return {
    id: 'fast_running',
    presetKey: '16:8',
    plannedHours: 16,
    startedAt: START,
    date: getLocalDateKey(new Date(START)),
  }
}

function endedSession(): FastingSession {
  return {
    id: 'fast_done',
    presetKey: '16:8',
    plannedHours: 16,
    startedAt: START,
    endedAt: isoAt(2026, 1, 6, 12, 0),
    reflection: '状态平稳',
    date: getLocalDateKey(new Date(START)),
  }
}

describe('FastingPanel', () => {
  it('渲染标题、非医疗提示与「不弹窗不推送」声明', () => {
    const w = mount(FastingPanel)
    expect(w.text()).toContain('禁食追踪')
    expect(w.text()).toContain('进食窗口计时 · 非医疗')
    expect(w.text()).toContain('不构成任何医疗')
    expect(w.text()).toContain('不会弹窗或推送提醒')
    expect(w.text()).toContain('记录仅存本机')
  })

  it('无记录时显示预设选择与开始按钮、空态提示', () => {
    const w = mount(FastingPanel)
    expect(w.findAll('.fast-preset')).toHaveLength(6)
    expect(w.find('.fast-start-btn').exists()).toBe(true)
    expect(w.find('.fast-active').exists()).toBe(false)
    expect(w.text()).toContain('还没有禁食记录')
  })

  it('点击开始按所选预设发出 start（默认 16:8 → 16 小时）', async () => {
    const w = mount(FastingPanel)
    await w.find('.fast-start-btn').trigger('click')
    const events = w.emitted('start')
    expect(events).toBeTruthy()
    expect(events![0][0]).toEqual({ presetKey: '16:8', plannedHours: 16 })
  })

  it('选择自定义预设时按输入小时数发出 start', async () => {
    const w = mount(FastingPanel)
    await w.findAll('.fast-preset')[5].trigger('click')
    const input = w.find('.fast-custom input')
    expect(input.exists()).toBe(true)
    await input.setValue('14')
    await w.find('.fast-start-btn').trigger('click')
    expect(w.emitted('start')![0][0]).toEqual({ presetKey: 'custom', plannedHours: 14 })
  })

  it('进行中显示计时、分区与进度，结束发出 end', async () => {
    const w = mount(FastingPanel, {
      props: { sessions: [runningSession()], now: new Date(START).getTime() + 8 * HOUR },
    })
    expect(w.find('.fast-active').exists()).toBe(true)
    expect(w.find('.fast-clock').text()).toBe('8 小时 0 分')
    expect(w.text()).toContain('吸收后阶段')
    expect(w.find('.fast-progress-fill').attributes('style')).toContain('50%')

    await w.find('.fast-reflect').setValue('感觉良好')
    await w.find('.fast-end').trigger('click')
    expect(w.emitted('end')![0][0]).toEqual({ id: 'fast_running', reflection: '感觉良好' })
  })

  it('已结束会话进入 Journal，可补充反思与删除', async () => {
    const w = mount(FastingPanel, { props: { sessions: [endedSession()] } })
    const entry = w.find('.fast-entry')
    expect(entry.exists()).toBe(true)
    expect(entry.text()).toContain('16:8')
    expect(entry.text()).toContain('16h / 计划 16h')
    expect(entry.text()).toContain('状态平稳')

    await w.find('.fast-entry-add').trigger('click')
    await w.find('.fast-entry .fast-reflect').setValue('补充一句')
    await w.find('.fast-save').trigger('click')
    expect(w.emitted('update-reflection')![0][0]).toEqual({ id: 'fast_done', reflection: '补充一句' })

    await w.find('.fast-entry-del').trigger('click')
    expect(w.emitted('remove')![0][0]).toBe('fast_done')
  })
})

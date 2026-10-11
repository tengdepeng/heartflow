// ============================================================
// SleepStagesPanel 睡眠分期与债务面板测试（INCR-586）
// ============================================================
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import SleepStagesPanel from '../SleepStagesPanel.vue'

interface LogLike { id: string; type: string; value: Record<string, any>; at: string }

function sleepLog(value: Record<string, any>, at: string, id = 'l1'): LogLike {
  return { id, type: 'sleep', value, at }
}

const STAGED = { hours: 8, stages: { light: 300, deep: 100, rem: 80, awake: 0 }, bedtime: '23:00', wakeTime: '07:00' }

function mountPanel(logs: LogLike[], goalMinutes = 480) {
  return mount(SleepStagesPanel, { props: { logs, goalMinutes } })
}

describe('SleepStagesPanel', () => {
  it('渲染标题与分期说明', () => {
    const w = mountPanel([])
    expect(w.text()).toContain('睡眠分期与债务')
    expect(w.text()).toContain('仅作参考')
  })

  it('无分期记录时提示先记录', () => {
    const w = mountPanel([sleepLog({ hours: 7 }, new Date().toISOString())])
    expect(w.text()).toContain('还没有带分期的睡眠记录')
    expect(w.find('.sp-stack').exists()).toBe(false)
  })

  it('有分期记录时渲染堆叠条与四段图例', () => {
    const w = mountPanel([sleepLog(STAGED, new Date().toISOString())])
    expect(w.find('.sp-stack').exists()).toBe(true)
    expect(w.findAll('.sp-stack-seg').length).toBe(4)
    const text = w.text()
    expect(text).toContain('深睡')
    expect(text).toContain('浅睡')
    expect(text).toContain('REM')
    expect(text).toContain('清醒')
    // 浅睡 300/480 = 62.5%
    expect(text).toContain('62.5%')
  })

  it('睡眠债务展示净欠与日均', () => {
    const now = new Date()
    const yest = new Date(now); yest.setDate(now.getDate() - 1)
    const w = mountPanel([
      sleepLog({ hours: 7 }, now.toISOString(), 'a'),      // 420 → 欠 60
      sleepLog({ hours: 8 }, yest.toISOString(), 'b'),     // 480 → 欠 0
    ])
    expect(w.text()).toContain('净欠')
    expect(w.text()).toContain('有记录 2 天')
    expect(w.text()).toContain('7小时30分')
  })

  it('超额睡眠展示净余', () => {
    const w = mountPanel([sleepLog({ hours: 9 }, new Date().toISOString())])
    expect(w.text()).toContain('净余')
  })

  it('窗口切换 7/14 日改变日格数量', async () => {
    const w = mountPanel([sleepLog({ hours: 7 }, new Date().toISOString())])
    expect(w.findAll('.sp-debt-col').length).toBe(7)
    const btn = w.findAll('.sp-win-btn').find(b => b.text().includes('14'))!
    await btn.trigger('click')
    expect(w.findAll('.sp-debt-col').length).toBe(14)
  })

  it('含入睡/起床时点时渲染规律性档位', () => {
    const now = new Date()
    const yest = new Date(now); yest.setDate(now.getDate() - 1)
    const w = mountPanel([
      sleepLog(STAGED, now.toISOString(), 'a'),
      sleepLog(STAGED, yest.toISOString(), 'b'),
    ])
    expect(w.text()).toContain('作息规律性')
    expect(w.text()).toContain('规律')
    expect(w.text()).toContain('23:00')
    expect(w.text()).toContain('07:00')
  })

  it('修改目标睡眠小时触发 update:goalMinutes', async () => {
    const w = mountPanel([])
    const input = w.find('.sp-goal-input')
    await input.setValue(7)
    await input.trigger('change')
    expect(w.emitted('update:goalMinutes')?.[0]).toEqual([420])
  })
})
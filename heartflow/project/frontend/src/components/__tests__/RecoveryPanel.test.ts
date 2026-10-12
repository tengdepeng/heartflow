// ============================================================
// RecoveryPanel 恢复分面板测试（INCR-587）
// ============================================================
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import RecoveryPanel from '../RecoveryPanel.vue'
import type { RestingHrRecord } from '../../modules/body/types'
import type { SleepSample } from '../../modules/body'
import { getLocalDateKey } from '../../utils/time'

function dayKeyBefore(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return getLocalDateKey(d)
}

function mkResting(date: string, bpm: number, hrv?: number): RestingHrRecord {
  return { id: `r_${date}_${bpm}`, bpm, hrv, date, at: `${date}T07:00:00.000Z` }
}

function mountPanel(
  restingRecords: RestingHrRecord[] = [],
  sleepSamples: SleepSample[] = [],
  sleepGoalMinutes = 480,
) {
  return mount(RecoveryPanel, { props: { restingRecords, sleepSamples, sleepGoalMinutes } })
}

describe('RecoveryPanel', () => {
  it('渲染标题、非医疗提示与免责声明', () => {
    const w = mountPanel()
    expect(w.text()).toContain('恢复分')
    expect(w.text()).toContain('非医疗')
    expect(w.text()).toContain('不构成任何医疗建议或诊断')
    expect(w.text()).toContain('记录仅存本机')
  })

  it('无记录时显示暂无对照与空态', () => {
    const w = mountPanel()
    expect(w.text()).toContain('暂无对照')
    expect(w.text()).toContain('今天还没有可对照的记录')
    expect(w.text()).toContain('还没有静息心率记录')
    expect(w.find('.rp-ring-fill').exists()).toBe(false)
    expect(w.find('.rp-bars').exists()).toBe(false)
  })

  it('有前序基线时渲染分数环与档位', () => {
    const w = mountPanel([mkResting(dayKeyBefore(1), 60, 60), mkResting(dayKeyBefore(0), 60, 60)])
    expect(w.find('.rp-ring-score').text()).toBe('100')
    expect(w.text()).toContain('充沛')
    expect(w.text()).toContain('参与对照 2 项')
  })

  it('当天已记录时给出更新提示', () => {
    const w = mountPanel([mkResting(dayKeyBefore(1), 60), mkResting(dayKeyBefore(0), 62)])
    expect(w.text()).toContain('今天已记录 62 bpm')
    expect(w.text()).toContain('再次记录会更新今天的数据')
  })

  it('逐日柱为 14 列并统计有对照天数', () => {
    const w = mountPanel([mkResting(dayKeyBefore(1), 60), mkResting(dayKeyBefore(0), 60)])
    expect(w.findAll('.rp-bar-col').length).toBe(14)
    expect(w.text()).toContain('有对照 1 天')
  })

  it('表单提交静息心率与可选 HRV', async () => {
    const w = mountPanel()
    await w.find('.rp-input-bpm').setValue(62)
    await w.find('.rp-input-hrv').setValue(55)
    await w.find('.rp-submit').trigger('click')
    expect(w.emitted('log-resting-hr')?.[0]).toEqual([{ bpm: 62, hrv: 55 }])
  })

  it('HRV 留空时只提交心率', async () => {
    const w = mountPanel()
    await w.find('.rp-input-bpm').setValue(58)
    await w.find('.rp-submit').trigger('click')
    expect(w.emitted('log-resting-hr')?.[0]).toEqual([{ bpm: 58, hrv: undefined }])
  })

  it('未填心率时提交按钮禁用', async () => {
    const w = mountPanel()
    expect(w.find('.rp-submit').attributes('disabled')).toBeDefined()
    await w.find('.rp-input-bpm').setValue(60)
    expect(w.find('.rp-submit').attributes('disabled')).toBeUndefined()
  })

  it('近期打卡可删除', async () => {
    const rec = mkResting(dayKeyBefore(0), 60, 55)
    const w = mountPanel([rec])
    await w.find('.rp-record-remove').trigger('click')
    expect(w.emitted('remove-resting-hr')?.[0]).toEqual([rec.id])
  })

  it('渲染分量对照明细', () => {
    const w = mountPanel(
      [mkResting(dayKeyBefore(1), 60), mkResting(dayKeyBefore(0), 62)],
      [{ date: dayKeyBefore(0), durationMinutes: 420, stages: { light: 240, deep: 90, rem: 60, awake: 30 } }],
    )
    const comps = w.findAll('.rp-comp')
    expect(comps.length).toBe(4)
    expect(w.text()).toContain('睡眠时长')
    expect(w.text()).toContain('睡眠效率')
    expect(w.text()).toContain('静息心率')
    expect(w.text()).toContain('HRV')
    // 420 分钟 = 7 小时整
    expect(w.text()).toContain('当日 7小时')
  })
})
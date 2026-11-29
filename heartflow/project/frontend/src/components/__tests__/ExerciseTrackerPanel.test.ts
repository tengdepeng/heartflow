import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../engine/storage/core'

/** vi.resetModules() 后必须取同一模块图里的 flush，否则读原始 KV 会拿到防抖前旧值。 */
let flushPanelStorage: () => Promise<void> = async () => {}
import type { ExerciseRecord } from '../../modules/body/exercise-tracker'
import { getLocalDateKey } from '../../utils/time'

function rec(overrides: Partial<ExerciseRecord> = {}): ExerciseRecord {
  return {
    id: `ex_${Math.random().toString(36).slice(2, 8)}`,
    type: 'walking',
    name: '晨跑',
    duration: 30,
    intensity: 'moderate',
    calories: 120,
    moodAfter: 6,
    energyAfter: 4,
    date: '2026-08-28',
    timestamp: '2026-08-28T08:00:00.000Z',
    completion: 1,
    ...overrides,
  }
}

async function mountPanel(records: ExerciseRecord[] = []) {
  vi.resetModules()
  const storageMock = createMockStorage()
  const kv = records.length
    ? { 'hf:body:exercise:records': JSON.stringify(records), 'hf:body:exercise:goals': JSON.stringify([]) }
    : {}
  storageMock.setItem('heartflow:storage', JSON.stringify({ version: 10, kvStore: kv, sessions: [], crystals: [] }))
  ;(globalThis as any).localStorage = storageMock
  invalidateCache()
  const core = await import('../../engine/storage/core')
  core.invalidateCache()
  const mod = await import('../ExerciseTrackerPanel.vue')
  flushPanelStorage = core.flushStorage
  const wrapper = mount(mod.default)
  await wrapper.vm.$nextTick()
  return wrapper
}

describe('ExerciseTrackerPanel 身体数据接入面板', () => {
  it('空状态下给出守候录入提示', async () => {
    const wrapper = await mountPanel()
    expect(wrapper.text()).toContain('身体数据接入')
    expect(wrapper.text()).toContain('从记录一次运动开始')
  })

  it('渲染统计速览（累计/总时长/消耗/连续天数）', async () => {
    const wrapper = await mountPanel([
      rec({ duration: 30, calories: 120 }),
      rec({ duration: 45, calories: 180 }),
    ])
    expect(wrapper.text()).toContain('累计运动')
    expect(wrapper.text()).toContain('2')
    expect(wrapper.text()).toContain('1.3时')
    expect(wrapper.text()).toContain('300')
  })

  it('录入一条运动并持久化到 hf:body:exercise:records', async () => {
    vi.resetModules()
    const storageMock = createMockStorage()
    const kv: Record<string, string> = { 'hf:body:exercise:goals': JSON.stringify([]) }
    storageMock.setItem('heartflow:storage', JSON.stringify({ version: 10, kvStore: kv, sessions: [], crystals: [] }))
    ;(globalThis as any).localStorage = storageMock
    invalidateCache()
    const core = await import('../../engine/storage/core')
    core.invalidateCache()
    const mod = await import('../ExerciseTrackerPanel.vue')
    flushPanelStorage = core.flushStorage
    const wrapper = mount(mod.default)
    await wrapper.vm.$nextTick()

    await wrapper.find('input.ex-name').setValue('晨跑')
    await wrapper.find('input.ex-min').setValue(30)
    await wrapper.find('button.ex-submit').trigger('click')
    await wrapper.vm.$nextTick()

    await flushPanelStorage()

    const persisted = JSON.parse(JSON.parse(storageMock.getItem('heartflow:storage') as string).kvStore['hf:body:exercise:records'])
    expect(persisted.length).toBe(1)
    expect(persisted[0].name).toBe('晨跑')
    expect(wrapper.text()).toContain('晨跑')
  })

  it('周小结与近期记录随预置数据渲染', async () => {
    const wrapper = await mountPanel([
      rec({ date: '2026-08-24', duration: 30, moodAfter: 7 }),
      rec({ date: '2026-08-26', duration: 60, moodAfter: 8 }),
    ])
    expect(wrapper.find('ul.ex-list').exists()).toBe(true)
    expect(wrapper.findAll('li.ex-item').length).toBe(2)
  })
})

describe('ExerciseTrackerPanel 训练负荷与心率区间（INCR-588）', () => {
  function today(): string {
    return getLocalDateKey()
  }
  function daysAgo(n: number): string {
    const d = new Date()
    d.setDate(d.getDate() - n)
    return getLocalDateKey(d)
  }

  it('区间录入可展开、随记录持久化，留空不写入字段', async () => {
    vi.resetModules()
    const storageMock = createMockStorage()
    const kv: Record<string, string> = { 'hf:body:exercise:goals': JSON.stringify([]) }
    storageMock.setItem('heartflow:storage', JSON.stringify({ version: 10, kvStore: kv, sessions: [], crystals: [] }))
    ;(globalThis as any).localStorage = storageMock
    invalidateCache()
    const core = await import('../../engine/storage/core')
    core.invalidateCache()
    const mod = await import('../ExerciseTrackerPanel.vue')
    flushPanelStorage = core.flushStorage
    const wrapper = mount(mod.default)
    await wrapper.vm.$nextTick()

    // 默认收起，点击后展开
    expect(wrapper.find('.ex-zones-body').exists()).toBe(false)
    await wrapper.find('button.ex-zones-toggle').trigger('click')
    expect(wrapper.find('.ex-zones-body').exists()).toBe(true)

    await wrapper.find('input.ex-name').setValue('晨跑')
    await wrapper.find('input.ex-min').setValue(60)
    await wrapper.find('input.ex-zone-z3').setValue(60)
    await wrapper.find('button.ex-submit').trigger('click')
    await wrapper.vm.$nextTick()

    await flushPanelStorage()

    const persisted = JSON.parse(
      JSON.parse(storageMock.getItem('heartflow:storage') as string).kvStore['hf:body:exercise:records'],
    )
    expect(persisted.length).toBe(1)
    expect(persisted[0].hrZones).toEqual({ z1: 0, z2: 0, z3: 60, z4: 0, z5: 0 })

    // 第二笔不填区间 → 不写入 hrZones 字段
    await wrapper.find('input.ex-name').setValue('散步')
    await wrapper.find('button.ex-submit').trigger('click')
    await wrapper.vm.$nextTick()
    await flushPanelStorage()

    const after = JSON.parse(
      JSON.parse(storageMock.getItem('heartflow:storage') as string).kvStore['hf:body:exercise:records'],
    )
    expect(after.length).toBe(2)
    expect(after[1].hrZones).toBeUndefined()
  })

  it('今日负荷按区间加权呈现（Z3 60 分钟 → 9.0）', async () => {
    const wrapper = await mountPanel([
      rec({ date: today(), duration: 60, intensity: 'moderate', hrZones: { z1: 0, z2: 0, z3: 60, z4: 0, z5: 0 } }),
    ])
    expect(wrapper.find('.ex-load-num').text()).toBe('9.0')
    expect(wrapper.find('.ex-load-today').text()).toContain('/ 21')
  })

  it('无区间记录按强度近似负荷，状态 chip 给出记录待积累', async () => {
    const wrapper = await mountPanel([rec({ date: today(), duration: 60, intensity: 'moderate' })])
    expect(wrapper.find('.ex-load-num').text()).toBe('8.1')
    expect(wrapper.find('.ex-band-chip').text()).toBe('记录待积累')
  })

  it('近 7 日负荷集中时状态 chip 显示负荷偏高', async () => {
    const records = Array.from({ length: 7 }, (_, i) =>
      rec({ date: daysAgo(i), duration: 60, intensity: 'moderate' }),
    )
    const wrapper = await mountPanel(records)
    expect(wrapper.find('.ex-band-chip').text()).toBe('负荷偏高')
    expect(wrapper.text()).toContain('近 4 周每周均量')
  })

  it('近 14 日负荷柱与免责声明渲染', async () => {
    const wrapper = await mountPanel([rec({ date: today() })])
    expect(wrapper.findAll('.ex-load-day').length).toBe(14)
    expect(wrapper.find('.ex-load-note').text()).toContain('不构成训练指导')
  })

  it('提供最大心率时区间输入旁给出 bpm 参考', async () => {
    const wrapper = await mountPanel()
    await wrapper.find('button.ex-zones-toggle').trigger('click')
    await wrapper.find('input.ex-max-hr').setValue(180)
    await wrapper.vm.$nextTick()
    const hints = wrapper.findAll('.ex-zone-bpm').map(n => n.text())
    expect(hints[0]).toContain('90-108')
    expect(hints[4]).toContain('162-180')
  })
})
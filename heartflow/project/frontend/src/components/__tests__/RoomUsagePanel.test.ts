// ============================================================
// 常用入口排行面板测试（默认关 / KV 持久化 / 弱近似来源标注）
// ============================================================

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'

const { kvStore } = vi.hoisted(() => ({ kvStore: {} as Record<string, any> }))

vi.mock('../../engine/storage', () => ({
  storage: {
    getKV: (key: string, def: any) => kvStore[key] !== undefined ? kvStore[key] : def,
    setKV: (key: string, val: any) => { kvStore[key] = val },
  },
}))

import RoomUsagePanel from '../RoomUsagePanel.vue'

const ENTRIES = [
  { id: 'home', name: '归处', route: '/home', useCount: 40 },
  { id: 'rest', name: '息壤', route: '/rest', useCount: 25 },
]

function mountPanel() {
  return mount(RoomUsagePanel, { props: { entries: ENTRIES } })
}

describe('RoomUsagePanel', () => {
  beforeEach(() => {
    for (const k of Object.keys(kvStore)) delete kvStore[k]
  })

  it('默认关闭，不写 KV，只显示引导', () => {
    const w = mountPanel()
    expect(w.find('.rup-off').exists()).toBe(true)
    expect(w.find('.rup-list').exists()).toBe(false)
    expect(kvStore['hf:attention:room-usage-on']).toBeUndefined()
  })

  it('点击开启后显示排行与本地估算标注，并持久化到 KV', async () => {
    const w = mountPanel()
    await w.find('.rup-btn').trigger('click')
    expect(w.find('.rup-off').exists()).toBe(false)
    expect(w.find('.rup-list').exists()).toBe(true)
    expect(w.find('.rup-row').text()).toContain('归处')
    expect(w.find('.rup-note').text()).toContain('非系统级 App 时长')
    expect(kvStore['hf:attention:room-usage-on']).toBe('true')
  })

  it('再点关闭后隐藏排行', async () => {
    const w = mountPanel()
    await w.find('.rup-btn').trigger('click')
    await w.find('.rup-btn').trigger('click')
    expect(w.find('.rup-list').exists()).toBe(false)
    expect(kvStore['hf:attention:room-usage-on']).toBe('false')
  })

  it('KV 已开启时挂载即显示排行', () => {
    kvStore['hf:attention:room-usage-on'] = 'true'
    const w = mountPanel()
    expect(w.findAll('.rup-row').map(r => r.text()).join('|')).toContain('息壤')
  })

  it('无入口数据时显示空态而不报错', () => {
    kvStore['hf:attention:room-usage-on'] = 'true'
    const w = mount(RoomUsagePanel, { props: { entries: [] } })
    expect(w.find('.rup-empty').exists()).toBe(true)
    expect(w.findAll('.rup-row')).toHaveLength(0)
  })
})

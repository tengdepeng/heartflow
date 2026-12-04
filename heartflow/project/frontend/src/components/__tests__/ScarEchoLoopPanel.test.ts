// ============================================================
// 工痕 · 回响闭环面板测试
// ============================================================

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'

const { kvStore, goalStore } = vi.hoisted(() => ({
  kvStore: {} as Record<string, any>,
  goalStore: [] as any[],
}))

vi.mock('../../engine/storage', () => ({
  storage: {
    getKV: (key: string, def: any) => kvStore[key] !== undefined ? kvStore[key] : def,
    setKV: (key: string, val: any) => { kvStore[key] = val },
    getGoals: () => goalStore,
  },
}))

import ScarEchoLoopPanel from '../ScarEchoLoopPanel.vue'

function mountPanel() {
  return mount(ScarEchoLoopPanel, {
    global: { stubs: { RouterLink: { template: '<a><slot /></a>' } } },
  })
}

function todayIso(): string {
  const d = new Date()
  d.setHours(12, 0, 0, 0)
  return d.toISOString()
}

const MARK = {
  id: 'm1', description: '项目失败后被否定，感到挫败',
  at: todayIso(), severity: 4, scarType: 'impact',
}
const LOG = {
  id: 'l1', title: '项目复盘', content: '项目失败后被否定',
  mood: 'frustrated', tags: [], sessionIds: [],
  createdAt: todayIso(), updatedAt: todayIso(),
}
const GOAL = {
  id: 'g1', title: '项目复盘能力', description: '从失败中学习',
  status: 'growing', domain: 'growth', anchorCount: 3, anchorDone: 1,
}

describe('ScarEchoLoopPanel', () => {
  beforeEach(() => {
    for (const k of Object.keys(kvStore)) delete kvStore[k]
    goalStore.length = 0
  })

  it('默认关闭只显示引导文案', () => {
    const w = mountPanel()
    expect(w.find('.sel-off-hint').exists()).toBe(true)
    expect(w.find('.sel-overall').exists()).toBe(false)
    expect(kvStore['hf:scar:echo-loop-on']).toBeUndefined()
  })

  it('开启后触发分析并显示三维度与关联度', async () => {
    kvStore['scars'] = [MARK]
    kvStore['worklog:entries'] = [LOG]
    goalStore.push(GOAL)
    const w = mountPanel()
    await w.find('.sel-toggle').trigger('click')
    expect(kvStore['hf:scar:echo-loop-on']).toBe('true')
    expect(w.find('.sel-overall-value').exists()).toBe(true)
    expect(w.findAll('.sel-dim')).toHaveLength(3)
    expect(w.text()).toContain('印记强度')
    expect(w.text()).toContain('日志基调')
    expect(w.text()).toContain('目标牵连')
  })

  it('有三房呼应时显示关联链与跳转', async () => {
    kvStore['scars'] = [MARK]
    kvStore['worklog:entries'] = [LOG]
    goalStore.push(GOAL)
    const w = mountPanel()
    await w.find('.sel-toggle').trigger('click')
    await nextTick()
    expect(w.findAll('.sel-row').length).toBeGreaterThan(0)
    expect(w.text()).toContain('项目复盘能力')
    expect(w.find('.sel-link').exists()).toBe(true)
  })

  it('无数据时显示空态引导', async () => {
    const w = mountPanel()
    await w.find('.sel-toggle').trigger('click')
    expect(w.find('.sel-none').exists()).toBe(true)
    expect(w.text()).toContain('还没有足够数据')
  })

  it('刷新后仍保持开启态', async () => {
    kvStore['hf:scar:echo-loop-on'] = 'true'
    kvStore['scars'] = [MARK]
    kvStore['worklog:entries'] = [LOG]
    goalStore.push(GOAL)
    const w = mountPanel()
    await nextTick()
    expect(w.find('.sel-toggle').text()).toContain('已开启')
    expect(w.findAll('.sel-dim')).toHaveLength(3)
  })
})

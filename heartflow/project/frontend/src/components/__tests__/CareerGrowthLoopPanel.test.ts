// ============================================================
// 业脉 · 成长闭环面板测试
// ============================================================

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'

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

import CareerGrowthLoopPanel from '../CareerGrowthLoopPanel.vue'

function mountPanel() {
  return mount(CareerGrowthLoopPanel, {
    global: { stubs: { RouterLink: { template: '<a><slot /></a>' } } },
  })
}

const SKILL = {
  id: 's1', name: 'Vue前端', category: 'technical', proficiency: 'advanced',
  proficiencyScore: 80, yearsOfExperience: 3, relatedPositions: [], prerequisites: [],
  complements: [], isCore: true,
}
const GOAL = {
  id: 'g1', title: '学习 Vue前端', description: '学习 Vue前端', tier: 'target',
  status: 'growing', domain: 'growth', order: 0, createdAt: '2026-01-01',
  updatedAt: '2026-01-01', anchorCount: 0, anchorDone: 0,
}
const WORK = {
  id: 'w1', name: '站点', icon: '✦', description: '站点', color: '#fff',
  status: 'completed', type: 'code', date: '2026-01-01', evolution: 70,
  tags: ['Vue前端'], createdAt: '2026-01-01', updatedAt: '2026-01-01',
}

describe('CareerGrowthLoopPanel', () => {
  beforeEach(() => {
    for (const k of Object.keys(kvStore)) delete kvStore[k]
    goalStore.length = 0
  })

  it('默认关闭只显示引导文案', () => {
    const w = mountPanel()
    expect(w.find('.cgl-off-hint').exists()).toBe(true)
    expect(w.find('.cgl-overall').exists()).toBe(false)
    expect(kvStore['hf:career:growth-loop-on']).toBeUndefined()
  })

  it('开启后触发分析并显示对齐度与统计', async () => {
    kvStore['hf:career:skills'] = [SKILL]
    goalStore.push(GOAL)
    const w = mountPanel()
    await w.find('.cgl-toggle').trigger('click')
    expect(kvStore['hf:career:growth-loop-on']).toBe('true')
    expect(w.find('.cgl-overall-value').text()).toBe('70')
    expect(w.find('.cgl-counts').text()).toContain('技能 1')
    expect(w.find('.cgl-counts').text()).toContain('目标 1')
  })

  it('有真实作品时展示产出证据区块', async () => {
    kvStore['hf:career:skills'] = [SKILL]
    kvStore['hf:craft:works'] = [WORK]
    goalStore.push(GOAL)
    const w = mountPanel()
    await w.find('.cgl-toggle').trigger('click')
    const blocks = w.findAll('.cgl-block')
    expect(blocks).toHaveLength(3)
    expect(w.text()).toContain('作品「站点」呼应「Vue前端」')
    expect(w.findAll('.cgl-link').length).toBeGreaterThan(0)
  })

  it('重新分析按钮可重复刷新且不改原始数据', async () => {
    kvStore['hf:career:skills'] = [SKILL]
    goalStore.push(GOAL)
    const w = mountPanel()
    await w.find('.cgl-toggle').trigger('click')
    const before = JSON.stringify(kvStore['hf:career:skills'])
    await w.find('.cgl-btn').trigger('click')
    expect(JSON.stringify(kvStore['hf:career:skills'])).toBe(before)
    expect(w.find('.cgl-overall').exists()).toBe(true)
  })
})

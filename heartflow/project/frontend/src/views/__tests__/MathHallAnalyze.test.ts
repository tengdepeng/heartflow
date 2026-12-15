// ============================================================
// INCR-571：MathHall.vue 启用开关 + 自然语言分析 UI 测试
// 隔离挂载。useRouter 以 mock 注入；真实 storage 在 beforeEach 播种少量数据。
// 验证：综合分析入口渲染 / 启用开关默认态与切换 / 分析产出综合呈现指数与结果卡 /
// 处方「解读与提示」组默认隐藏且可见性按钮可切换。
// ============================================================
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'

const { mockRouter } = vi.hoisted(() => ({ mockRouter: { push: vi.fn() } }))

vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/', fullPath: '/', query: {}, params: {}, hash: '', name: undefined, matched: [], meta: {} }),
  useRouter: () => mockRouter,
}))

import MathHall from '../MathHall.vue'
import { storage } from '../../engine/storage'
import { INTERACTION_STORAGE_KEYS } from '../../modules/relation/interaction-journal'
import type { Person } from '../../modules/relation/types'

function daysAgo(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return d.toISOString()
}

function seed(): void {
  const lover: Person = {
    id: 'p1',
    name: '伴侣',
    relation: 'lover',
    tags: [],
    notes: '',
    closeness: 0.8,
    color: '#888888',
    lastContact: null,
    importantDates: [],
    createdAt: daysAgo(30),
    updatedAt: daysAgo(1),
    contactCadenceDays: 7,
  }
  storage.setRelations([lover])
  storage.setKV(INTERACTION_STORAGE_KEYS.INTERACTIONS, [
    {
      id: 'i1',
      personId: 'p1',
      kind: 'message',
      date: daysAgo(2),
      mood: 'positive',
      summary: '',
      tags: [],
      createdAt: daysAgo(2),
    },
  ])
  storage.setEmotions([
    { id: 'e1', type: 'happy', note: '', createdAt: daysAgo(1) },
    { id: 'e2', type: 'calm', note: '', createdAt: daysAgo(2) },
  ])
}

async function analyze(wrapper: ReturnType<typeof mount>, q: string): Promise<void> {
  await wrapper.find('.mh-query-input').setValue(q)
  await wrapper.find('.mh-analyze-btn').trigger('click')
}

describe('MathHall · INCR-571 启用与分析', () => {
  beforeEach(() => {
    mockRouter.push.mockClear()
    seed()
  })

  it('渲染综合分析入口与启用开关', () => {
    const wrapper = mount(MathHall)
    expect(wrapper.find('.mh-analyze').exists()).toBe(true)
    expect(wrapper.find('.mh-query-input').exists()).toBe(true)
    expect(wrapper.find('.mh-analyze-btn').exists()).toBe(true)
    expect(wrapper.findAll('.mh-enable').length).toBeGreaterThan(0)
  })

  it('启用开关默认有已启用项，点击可切换为未启用', async () => {
    const wrapper = mount(MathHall)
    const enabled = wrapper.findAll('.mh-enable').find((b) => b.text() === '已启用')
    expect(enabled).toBeTruthy()
    await enabled!.trigger('click')
    expect(enabled!.text()).toBe('启用')
  })

  it('提交查询后产出综合呈现指数与结果卡', async () => {
    const wrapper = mount(MathHall)
    await analyze(wrapper, '我追这个女生的概率多大')
    expect(wrapper.find('.mh-report').exists()).toBe(true)
    const num = Number(wrapper.find('.mh-composite-num').text())
    expect(Number.isNaN(num)).toBe(false)
    expect(wrapper.findAll('.mh-result-card').length).toBeGreaterThan(0)
  })

  it('处方「解读与提示」组默认隐藏，点击可见性按钮后显示', async () => {
    const wrapper = mount(MathHall)
    await analyze(wrapper, '我追这个女生的概率多大')

    const groups = wrapper.findAll('.mh-result-group')
    const readGroup = groups.find((g) => g.find('.mh-group-name').text() === '解读与提示')
    expect(readGroup).toBeTruthy()
    // 默认隐藏（v-show 置 display:none）
    expect((readGroup!.element as HTMLElement).style.display).toBe('none')

    const readChip = wrapper
      .findAll('.mh-chip')
      .find((c) => c.text().startsWith('解读与提示'))
    expect(readChip).toBeTruthy()
    await readChip!.trigger('click')
    expect((readGroup!.element as HTMLElement).style.display).not.toBe('none')
  })

  it('锚定真实联系人并标注真实数据来源', async () => {
    const wrapper = mount(MathHall)
    await analyze(wrapper, '我追这个女生的概率多大')
    expect(wrapper.find('.mh-report-flag').text()).toContain('伴侣')
    // 真实数据徽章存在
    expect(wrapper.findAll('.mh-badge--ok').length).toBeGreaterThan(0)
  })
})

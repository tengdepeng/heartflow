import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../engine/storage/core'
import { localDateKey } from '../../modules/clepsydra'

async function mountPanel(records: unknown[] = [], countdowns: unknown[] = [], blocks: unknown[] = []) {
  vi.resetModules()
  const storageMock = createMockStorage()
  storageMock.setItem('heartflow:storage', JSON.stringify({
    version: 10,
    kvStore: {
      'hf:clepsydra_records': records,
      'hf:clepsydra_countdowns': countdowns,
      'hf:clepsydra_time_blocks': blocks,
    },
    sessions: [],
    crystals: [],
  }))
  ;(globalThis as any).localStorage = storageMock
  invalidateCache()
  const mod = await import('../ClepsydraPanel.vue')
  const wrapper = mount(mod.default)
  await wrapper.vm.$nextTick()
  return wrapper
}

const now = new Date()
const iso = (offsetMin: number) => new Date(now.getTime() + offsetMin * 60000).toISOString()

/**
 * ⚠️ 造「今日」记录不能用 `now - N 分钟` 回溯：本地时刻小于 N 分钟时（凌晨跑批）
 * 会跨回昨日，而今日窗口 computeFocusGoalProgress(win='today') 只按
 * localDateKey(startedAt) 过滤 ⇒ 命中不到、达成率恒 0%
 * （实测 2026-10-14 00:05：expected '...' to contain '75%' 红）。
 * 改为锚定**本地今日零点 + 偏移**，任意时刻跑都稳落在今日。
 */
const localMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0)
const isoToday = (offsetMin: number) => new Date(localMidnight.getTime() + offsetMin * 60000).toISOString()
const mkRecToday = (id: string, offsetMin: number, durSec: number, cat: string) => ({
  id,
  startedAt: isoToday(offsetMin),
  endedAt: isoToday(offsetMin + durSec / 60),
  durationSeconds: durSec,
  category: cat,
  sourceType: 'manual',
  intensity: 0.7,
  note: cat,
  createdAt: isoToday(offsetMin),
})
const todayKey = (() => {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
})()

describe('ClepsydraPanel 工作光仪', () => {
  it('空状态展示标题与提示', async () => {
    const wrapper = await mountPanel()
    expect(wrapper.text()).toContain('工作光仪')
    expect(wrapper.text()).toContain('工作计时')
    expect(wrapper.text()).toContain('暂无工作记录')
    expect(wrapper.text()).toContain('还没有倒计时')
  })

  it('展示已有工作记录与今日汇总', async () => {
    const records = [
      { id: 'r1', startedAt: iso(-120), endedAt: iso(-60), durationSeconds: 3600, category: 'project', sourceType: 'manual', intensity: 0.7, note: '写周报', createdAt: iso(-120) },
      { id: 'r2', startedAt: iso(-30), endedAt: iso(-10), durationSeconds: 1200, category: 'study', sourceType: 'manual', intensity: 0.5, note: '', createdAt: iso(-30) },
    ]
    const wrapper = await mountPanel(records)
    expect(wrapper.text()).toContain('写周报')
    expect(wrapper.text()).toContain('项目')
    expect(wrapper.text()).toContain('学习')
    expect(wrapper.text()).toContain('总时长')
    expect(wrapper.text()).toContain('记录数')
  })

  it('开始计时后显示进行中状态', async () => {
    const wrapper = await mountPanel()
    const startBtn = wrapper.findAll('button').find(b => b.text().includes('开始计时'))
    expect(startBtn).toBeTruthy()
    await startBtn!.trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('结束')
    expect(wrapper.text()).toContain('项目')
  })

  it('添加倒计时哨塔并展示', async () => {
    const wrapper = await mountPanel()
    // 作用域定位：全局首个 .clp-input 现为 INCR-431 目标输入框，故限定到倒计时新增区
    const labelInput = wrapper.find('.clp-countdown-add .clp-input')
    await labelInput.setValue('番茄专注')
    const addBtn = wrapper.findAll('button').find(b => b.text() === '添加')
    await addBtn!.trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('番茄专注')
    expect(wrapper.text()).toContain('待开始')
  })

  it('删除工作记录后列表更新', async () => {
    const records = [
      { id: 'r1', startedAt: iso(-120), endedAt: iso(-60), durationSeconds: 3600, category: 'project', sourceType: 'manual', intensity: 0.7, note: '待删除记录', createdAt: iso(-120) },
    ]
    const wrapper = await mountPanel(records)
    expect(wrapper.text()).toContain('待删除记录')
    const delBtn = wrapper.findAll('button.hf-btn--danger').find(b => b.attributes('aria-label') === '删除记录')
    await delBtn!.trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).not.toContain('待删除记录')
  })

  it('专注块绑定真实专注会话 → 渲染「专注块 · 计划 vs 实际专注」节（INCR-425）', async () => {
    const block = {
      id: 'fb1', date: todayKey, startMin: 540, durationMin: 60, category: 'project',
      title: '写周报', taskId: null, done: false,
    }
    const records = [
      { id: 'm1', startedAt: iso(-120), endedAt: iso(-60), durationSeconds: 2700, category: 'project', sourceType: 'manual', intensity: 0.7, note: '写周报', createdAt: iso(-120), blockId: 'fb1' },
    ]
    const wrapper = await mountPanel(records, [], [block])
    expect(wrapper.text()).toContain('专注块 · 计划 vs 实际专注')
    expect(wrapper.text()).toContain('写周报')
    expect(wrapper.text()).toContain('计划')
    expect(wrapper.text()).toContain('实际专注')
    // 计划 60 分 vs 实际 45 分（2700s）→ 偏差 +(-15) 分
    expect(wrapper.text()).toContain('60')
    expect(wrapper.text()).toContain('45分')
    expect(wrapper.text()).toContain('偏差')
  })

  it('无绑定专注会话 → 该节不渲染（INCR-425）', async () => {
    const block = {
      id: 'fb2', date: todayKey, startMin: 540, durationMin: 30, category: 'study',
      title: '读书', taskId: null, done: false,
    }
    const wrapper = await mountPanel([], [], [block])
    expect(wrapper.text()).not.toContain('专注块 · 计划 vs 实际专注')
  })

  it('块完成联动的 auto 代理记录不计入实际专注（INCR-425 排除 auto）', async () => {
    const block = {
      id: 'fb3', date: todayKey, startMin: 540, durationMin: 45, category: 'study',
      title: '仅联动', taskId: null, done: true,
    }
    // 仅 auto 代理，无 manual 真实专注会话 → 不聚合
    const records = [
      { id: 'a1', startedAt: iso(-120), endedAt: iso(-75), durationSeconds: 2700, category: 'study', sourceType: 'auto', intensity: 0.5, note: '时间块·仅联动', createdAt: iso(-120), sourceAnchorId: 'fb3' },
    ]
    const wrapper = await mountPanel(records, [], [block])
    expect(wrapper.text()).not.toContain('专注块 · 计划 vs 实际专注')
  })

  it('月视图趋势：块绑定真实专注会话 → 渲染「专注趋势」节（执行率 75%、偏差 under 柱高 75%）', async () => {
    const today = localDateKey(new Date())
    const block = {
      id: 'tr1', date: today, startMin: 540, durationMin: 60, category: 'project',
      title: '周报块', taskId: null, done: false,
    }
    const records = [
      { id: 'm1', startedAt: today + 'T09:30:00', endedAt: today + 'T10:15:00', durationSeconds: 2700, category: 'project', sourceType: 'manual', intensity: 0.7, note: '周报块', createdAt: today + 'T09:30:00' },
    ]
    const wrapper = await mountPanel(records, [], [block])
    expect(wrapper.find('.clp-trend-summary').exists()).toBe(true)
    // 计划 60 分 / 实际 45 分 → 执行率 75%
    expect(wrapper.find('.clp-trend-summary').text()).toContain('执行率 75%')
    // 实际柱高度 = 45/60 = 75%，偏差 under 着色
    const bars = wrapper.findAll('.clp-trend-actual')
    const hit = bars.find(b => (b.element as HTMLElement).style.height === '75%')
    expect(hit).toBeTruthy()
    expect(hit!.classes()).toContain('clp-trend--under')
    // 计划目标线存在
    expect(wrapper.find('.clp-trend-goal').exists()).toBe(true)
  })

  it('月视图趋势：窗口内无数据 → 趋势节不渲染', async () => {
    const wrapper = await mountPanel()
    expect(wrapper.find('.clp-trend-chart').exists()).toBe(false)
  })

  it('季视图趋势：切到「季」标签 → 趋势节显示「近一季」且仍有柱', async () => {
    const today = localDateKey(new Date())
    const block = {
      id: 'tr2', date: today, startMin: 540, durationMin: 60, category: 'project',
      title: '季块', taskId: null, done: false,
    }
    const records = [
      { id: 'm2', startedAt: today + 'T09:30:00', endedAt: today + 'T10:15:00', durationSeconds: 2700, category: 'project', sourceType: 'manual', intensity: 0.7, note: '季块', createdAt: today + 'T09:30:00' },
    ]
    const wrapper = await mountPanel(records, [], [block])
    const quarterBtn = wrapper.findAll('button').find(b => b.text() === '季')
    expect(quarterBtn).toBeTruthy()
    await quarterBtn!.trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.clp-trend-head').text()).toContain('近一季')
    expect(wrapper.find('.clp-trend-chart').exists()).toBe(true)
  })
})

describe('ClepsydraPanel 专注日历热力图（INCR-428）', () => {
  it('有数据 → 渲染热力图节 + 日格 + 当日格 tooltip 含计划/实际/执行率', async () => {
    const today = localDateKey(new Date())
    const block = {
      id: 'hm1', date: today, startMin: 540, durationMin: 60, category: 'project',
      title: '热力块', taskId: null, done: false,
    }
    const records = [
      { id: 'm1', startedAt: today + 'T09:30:00', endedAt: today + 'T10:15:00', durationSeconds: 2700, category: 'project', sourceType: 'manual', intensity: 0.7, note: '热力块', createdAt: today + 'T09:30:00' },
    ]
    const wrapper = await mountPanel(records, [], [block])
    expect(wrapper.find('.clp-heatmap').exists()).toBe(true)
    const cells = wrapper.findAll('.clp-heat-cell')
    expect(cells.length).toBeGreaterThan(0)
    expect(cells.length % 7).toBe(0) // 矩形网格（周列 × 7 行）
    const titles = cells.map(c => (c.element as HTMLElement).getAttribute('title') || '')
    expect(titles.some(t => t.includes('计划60分') && t.includes('实际45分') && t.includes('执行75%'))).toBe(true)
    expect(wrapper.text()).toContain('专注日历热力图')
    expect(wrapper.text()).toContain('近一季') // 默认季窗口
  })

  it('无数据 → 热力图节不渲染', async () => {
    const wrapper = await mountPanel()
    expect(wrapper.find('.clp-heatmap').exists()).toBe(false)
  })

  it('切「年」标签 → 头部显示「近一年」且日格仍渲染', async () => {
    const today = localDateKey(new Date())
    const block = {
      id: 'hm2', date: today, startMin: 540, durationMin: 30, category: 'study',
      title: '年块', taskId: null, done: false,
    }
    const records = [
      { id: 'm2', startedAt: today + 'T09:30:00', endedAt: today + 'T09:45:00', durationSeconds: 900, category: 'study', sourceType: 'manual', intensity: 0.5, note: '年块', createdAt: today + 'T09:30:00' },
    ]
    const wrapper = await mountPanel(records, [], [block])
    const yearBtn = wrapper.findAll('button').find(b => b.text() === '年')
    expect(yearBtn).toBeTruthy()
    await yearBtn!.trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('近一年')
    expect(wrapper.find('.clp-heatmap').exists()).toBe(true)
  })
})

describe('ClepsydraPanel 专注时段分布（INCR-429）', () => {
  function hourlyLabel(wrapper: any): string {
    const el = wrapper.findAll('.clp-block-label').find((n: any) => n.text().includes('专注时段分布'))
    return el ? el.text() : ''
  }

  it('有数据 → 渲染时段分布节 + 24 根小时柱 + 默认「近一月」', async () => {
    const records = [
      { id: 'r1', startedAt: iso(-180), endedAt: iso(-120), durationSeconds: 3600, category: 'project', sourceType: 'manual', intensity: 0.7, note: '上午专注', createdAt: iso(-180) },
    ]
    const wrapper = await mountPanel(records)
    expect(wrapper.find('.clp-hourly-chart').exists()).toBe(true)
    expect(wrapper.findAll('.clp-hour-col').length).toBe(24)
    expect(wrapper.text()).toContain('专注时段分布')
    expect(wrapper.text()).toContain('高峰时段')
    expect(hourlyLabel(wrapper)).toContain('近一月')
  })

  it('无数据 → 时段分布节不渲染', async () => {
    const wrapper = await mountPanel()
    expect(wrapper.find('.clp-hourly-chart').exists()).toBe(false)
  })

  it('切「近一季」标签 → 时段分布头部显示「近一季」且柱仍渲染', async () => {
    const records = [
      { id: 'r2', startedAt: iso(-90), endedAt: iso(-30), durationSeconds: 3600, category: 'study', sourceType: 'manual', intensity: 0.5, note: '专注', createdAt: iso(-90) },
    ]
    const wrapper = await mountPanel(records)
    const quarterBtn = wrapper.findAll('button').find(b => b.text() === '近一季')
    expect(quarterBtn).toBeTruthy()
    await quarterBtn!.trigger('click')
    await wrapper.vm.$nextTick()
    expect(hourlyLabel(wrapper)).toContain('近一季')
    expect(wrapper.find('.clp-hourly-chart').exists()).toBe(true)
  })
})

describe('ClepsydraPanel 专注分类占比（INCR-430）', () => {
  function catLabel(wrapper: any): string {
    const el = wrapper.findAll('.clp-block-label').find((n: any) => n.text().includes('专注分类占比'))
    return el ? el.text() : ''
  }

  it('有数据 → 渲染分类占比节（环形 + 图例）+ 默认「近一月」', async () => {
    const records = [
      { id: 'r1', startedAt: iso(-180), endedAt: iso(-120), durationSeconds: 3600, category: 'project', sourceType: 'manual', intensity: 0.7, note: '项目专注', createdAt: iso(-180) },
      { id: 'r2', startedAt: iso(-90), endedAt: iso(-30), durationSeconds: 1800, category: 'study', sourceType: 'manual', intensity: 0.5, note: '学习专注', createdAt: iso(-90) },
    ]
    const wrapper = await mountPanel(records)
    expect(wrapper.find('.clp-cat-donut').exists()).toBe(true)
    expect(wrapper.findAll('.clp-cat-legend-item').length).toBeGreaterThanOrEqual(2)
    expect(wrapper.text()).toContain('专注分类占比')
    expect(catLabel(wrapper)).toContain('近一月')
  })

  it('无数据 → 分类占比节不渲染', async () => {
    const wrapper = await mountPanel()
    expect(wrapper.find('.clp-cat-donut').exists()).toBe(false)
  })

  it('切「近一季」标签 → 头部显示「近一季」且环形仍渲染', async () => {
    const records = [
      { id: 'r3', startedAt: iso(-60), endedAt: iso(-30), durationSeconds: 2400, category: 'create', sourceType: 'manual', intensity: 0.8, note: '创造专注', createdAt: iso(-60) },
    ]
    const wrapper = await mountPanel(records)
    const quarterBtn = wrapper.findAll('button').find(b => b.text() === '近一季')
    expect(quarterBtn).toBeTruthy()
    await quarterBtn!.trigger('click')
    await wrapper.vm.$nextTick()
    expect(catLabel(wrapper)).toContain('近一季')
    expect(wrapper.find('.clp-cat-donut').exists()).toBe(true)
  })
})

describe('ClepsydraPanel 目标达成率 / 连续天数 / 复盘（INCR-431/432/433）', () => {
  const mkRec = (id: string, startMin: number, durSec: number, cat: string) => ({
    id,
    startedAt: iso(startMin),
    endedAt: iso(startMin + durSec / 60),
    durationSeconds: durSec,
    category: cat,
    sourceType: 'manual',
    intensity: 0.7,
    note: cat,
    createdAt: iso(startMin),
  })

  it('设目标后 → 渲染达成率进度条 + 「还差 X 分达标」', async () => {
    // 今日 45 分（锚本地零点，凌晨跑不跨日）
    const wrapper = await mountPanel([mkRecToday('g1', 30, 2700, 'project')])
    const input = wrapper.find('.clp-goal-set .clp-input--num')
    await input.setValue(60)
    const saveBtn = wrapper.findAll('button').find((b) => b.text() === '保存')
    expect(saveBtn).toBeTruthy()
    await saveBtn!.trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.clp-goal-track').exists()).toBe(true)
    expect(wrapper.text()).toContain('达成率')
    expect(wrapper.text()).toContain('还差')
    expect(wrapper.text()).toContain('75%')
  })

  it('未设目标 → 进度条不渲染', async () => {
    const wrapper = await mountPanel([mkRec('g2', -120, 3600, 'study')])
    expect(wrapper.find('.clp-goal-track').exists()).toBe(false)
  })

  it('有记录 → 渲染连续天数（当前/最长连击）', async () => {
    const wrapper = await mountPanel([mkRec('s1', -120, 3600, 'study')])
    expect(wrapper.find('.clp-streak-body').exists()).toBe(true)
    expect(wrapper.text()).toContain('当前连击')
    expect(wrapper.text()).toContain('最长连击')
  })

  it('有记录 → 渲染复盘卡片（总专注 / 主领域）', async () => {
    const wrapper = await mountPanel([
      mkRec('r1', -240, 3600, 'project'),
      mkRec('r2', -120, 1800, 'study'),
    ])
    expect(wrapper.find('.clp-review-grid').exists()).toBe(true)
    expect(wrapper.text()).toContain('总专注')
    expect(wrapper.text()).toContain('项目')
  })

  it('无记录 → 连续天数与复盘节均不渲染', async () => {
    const wrapper = await mountPanel()
    expect(wrapper.find('.clp-streak-body').exists()).toBe(false)
    expect(wrapper.find('.clp-review-grid').exists()).toBe(false)
  })
})

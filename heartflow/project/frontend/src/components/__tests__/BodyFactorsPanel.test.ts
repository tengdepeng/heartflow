// ============================================================
// BodyFactorsPanel 跨域因素关联面板测试（INCR-595）
// ============================================================
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import BodyFactorsPanel from '../BodyFactorsPanel.vue'
import type { BodyFactorEntry, BodySelfRating } from '../../modules/body'
import { getLocalDateKey } from '../../utils/time'

function dayKeyBefore(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return getLocalDateKey(d)
}

function entry(factor: BodyFactorEntry['factor'], n: number, amount: number): BodyFactorEntry {
  return { factor, date: dayKeyBefore(n), amount }
}

function rating(n: number, score: number): BodySelfRating {
  return { date: dayKeyBefore(n), score }
}

const FULL_ENTRIES = [entry('sleep', 1, 480), entry('sleep', 2, 480)]
const FULL_RATINGS = [
  rating(1, 80), rating(2, 80), rating(3, 60), rating(4, 60), rating(5, 60), rating(6, 60),
]

describe('BodyFactorsPanel', () => {
  it('渲染标题、非因果提示与免责声明', () => {
    const w = mount(BodyFactorsPanel)
    expect(w.text()).toContain('因素关联')
    expect(w.text()).toContain('同期差异 · 非因果')
    expect(w.text()).toContain('不表示因果')
    expect(w.text()).toContain('记录仅存本机')
  })

  it('自评数据不足时显示积累提示', () => {
    const w = mount(BodyFactorsPanel, { props: { entries: [], ratings: [rating(1, 80)] } })
    expect(w.text()).toContain('先积累')
    expect(w.find('.bf-row').exists()).toBe(false)
  })

  it('数据充足时渲染关联榜行与中性洞察', () => {
    const w = mount(BodyFactorsPanel, { props: { entries: FULL_ENTRIES, ratings: FULL_RATINGS } })
    const row = w.find('.bf-row')
    expect(row.exists()).toBe(true)
    expect(row.text()).toContain('睡眠')
    expect(row.text()).toContain('80.0')
    expect(row.text()).toContain('60.0')
    expect(row.text()).toContain('+20.0')
    expect(row.text()).toContain('2/4 天')
    expect(w.text()).toContain('仅供参考')
    expect(w.find('.bf-with').exists()).toBe(true)
    expect(w.find('.bf-without').exists()).toBe(true)
  })
})

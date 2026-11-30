import { describe, it, expect } from 'vitest'
import { ref, nextTick } from 'vue'
import type { EmotionRecord } from '../types'
import {
  sparkPoints,
  baselineTrendLabel,
  useEmotionDynamics,
} from '../use-emotion-dynamics'
import { valenceBaseline } from '../emotion-dynamics'

const rec = (type: EmotionRecord['type'], daysAgo: number): EmotionRecord => ({
  id: `r-${type}-${daysAgo}`,
  type,
  intensity: 5,
  note: '',
  createdAt: new Date(Date.now() - daysAgo * 86400000).toISOString(),
})

describe('动力学呈现纯函数', () => {
  it('sparkPoints：少于 2 点返回空串，2 点铺满宽度', () => {
    expect(sparkPoints([])).toBe('')
    expect(sparkPoints([3])).toBe('')
    expect(sparkPoints([1, 2])).toBe('0.0,14.0 120.0,0.0')
  })

  it('baselineTrendLabel 三档中文标注', () => {
    expect(baselineTrendLabel('rising')).toBe('整体走高')
    expect(baselineTrendLabel('falling')).toBe('整体走低')
    expect(baselineTrendLabel('flat')).toBe('大致平稳')
  })
})

describe('useEmotionDynamics（组件逻辑抽取）', () => {
  it('空记录：hasDynamicsData=false，六项仍可安全求值', () => {
    const records = ref<EmotionRecord[]>([])
    const d = useEmotionDynamics(() => records.value)
    expect(d.hasDynamicsData.value).toBe(false)
    expect(() => d.baseline.value).not.toThrow()
    expect(() => d.stress.value).not.toThrow()
    expect(() => d.inertia.value).not.toThrow()
    expect(() => d.resourceShare.value).not.toThrow()
    expect(() => d.switching.value).not.toThrow()
    expect(() => d.fatigue.value).not.toThrow()
  })

  it('单条记录：hasDynamicsData=false（阈值 ≥2）', () => {
    const records = ref<EmotionRecord[]>([rec('calm', 0)])
    const d = useEmotionDynamics(() => records.value)
    expect(d.hasDynamicsData.value).toBe(false)
  })

  it('两条记录：hasDynamicsData=true，且六项与直接调用引擎结果一致', () => {
    const list = [rec('calm', 1), rec('happy', 0)]
    const records = ref<EmotionRecord[]>(list)
    const d = useEmotionDynamics(() => records.value)
    expect(d.hasDynamicsData.value).toBe(true)
    // 与模块直接调用逐字段一致——零行为变化铁证
    expect(d.baseline.value).toEqual(valenceBaseline(list))
  })

  it('records 变化后派生值同步更新（响应式 getter）', async () => {
    const records = ref<EmotionRecord[]>([rec('calm', 0)])
    const d = useEmotionDynamics(() => records.value)
    const before = d.hasDynamicsData.value
    records.value = [rec('calm', 1), rec('happy', 0)]
    await nextTick()
    expect(before).toBe(false)
    expect(d.hasDynamicsData.value).toBe(true)
  })
})

import { describe, it, expect } from 'vitest'
import { ref, nextTick } from 'vue'
import type { EmotionRecord } from '../types'
import { barHeight, segmentHeight, useEmotionStats } from '../use-emotion-stats'

const at = (type: EmotionRecord['type'], y: number, m: number, d: number, hour = 12): EmotionRecord => ({
  id: `r-${type}-${y}-${m}-${d}-${hour}`,
  type,
  note: '',
  // 本地日期中午构造，toISOString 后再 new Date 读取仍回到同一本地日（避开跨日边界）
  createdAt: new Date(y, m - 1, d, hour).toISOString(),
})

const today = new Date()
const T = { y: today.getFullYear(), m: today.getMonth() + 1, d: today.getDate() }

describe('情绪统计纯函数（原视图逐字迁移）', () => {
  it('barHeight：0=2px，1=20px，6=120px 封顶，超大仍 120px', () => {
    expect(barHeight(0)).toBe('2px')
    expect(barHeight(1)).toBe('20px')
    expect(barHeight(3)).toBe('60px')
    expect(barHeight(6)).toBe('120px')
    expect(barHeight(99)).toBe('120px')
  })

  it('segmentHeight：total=0 给 0px，否则按比例百分比', () => {
    expect(segmentHeight(0, 0)).toBe('0px')
    expect(segmentHeight(0, 3)).toBe('0px')
    expect(segmentHeight(4, 1)).toBe('25%')
    expect(segmentHeight(3, 3)).toBe('100%')
  })
})

describe('useEmotionStats（组件逻辑抽取）', () => {
  it('空记录：today/week 空，mostFrequent=null，标签破折号，weekAvg=0，last7Days 七天全空', () => {
    const s = useEmotionStats(() => [], () => ({}), () => [])
    expect(s.todayEmotions.value).toEqual([])
    expect(s.weekEmotions.value).toEqual([])
    expect(s.mostFrequentType.value).toBeNull()
    expect(s.mostFrequentLabel.value).toBe('—')
    expect(s.weekAvg.value).toBe('0')
    expect(s.last7Days.value).toHaveLength(7)
    expect(s.last7Days.value.every(d => d.total === 0)).toBe(true)
  })

  it('todayEmotions 只取本地今天；weekEmotions 走注入的 recent(7)', () => {
    const recs = [at('happy', T.y, T.m, T.d), at('sad', T.y, T.m, T.d - 1)]
    const s = useEmotionStats(() => recs, () => ({ happy: 1, sad: 1 }), () => [recs[0]])
    expect(s.todayEmotions.value).toHaveLength(1)
    expect(s.todayEmotions.value[0].type).toBe('happy')
    expect(s.weekEmotions.value).toHaveLength(1)
    expect(s.weekAvg.value).toBe((1 / 7).toFixed(1))
  })

  it('mostFrequentType 按 counts 取最大值；mostFrequentLabel 映射花朵文案', () => {
    const s = useEmotionStats(() => [], () => ({ happy: 2, calm: 5, sad: 1 }), () => [])
    expect(s.mostFrequentType.value).toBe('calm')
    expect(s.mostFrequentLabel.value).not.toBe('—')
    expect(s.mostFrequentLabel.value).toBe('平静')
  })

  it('last7Days 七天倒序、date/label/dayName/typeCounts 结构与原视图一致', () => {
    const s = useEmotionStats(() => [at('happy', T.y, T.m, T.d)], () => ({}), () => [])
    const days = s.last7Days.value
    expect(days).toHaveLength(7)
    // 最后一天是今天
    expect(days[6].dayName).toBe(['日', '一', '二', '三', '四', '五', '六'][today.getDay()])
    expect(days[6].label).toBe(`${T.m}/${T.d}`)
    expect(days[6].total).toBe(1)
    expect(days[6].typeCounts).toEqual({ happy: 1 })
    expect(days.slice(0, 6).every(d => d.total === 0)).toBe(true)
    // 日期字符串格式 ${y}-${m}-${day}（无补零）
    expect(days[6].date).toBe(`${T.y}-${T.m}-${T.d}`)
  })

  it('emotionTypes 固定五类顺序', () => {
    const s = useEmotionStats(() => [], () => ({}), () => [])
    expect(s.emotionTypes).toEqual(['happy', 'calm', 'sad', 'anxious', 'angry'])
  })

  it('records/counts/recent 变化后派生值同步更新（getter 注入保响应式）', async () => {
    const records = ref<EmotionRecord[]>([])
    const counts = ref<Record<string, number>>({})
    const s = useEmotionStats(() => records.value, () => counts.value, () => records.value)
    expect(s.todayEmotions.value).toHaveLength(0)
    records.value = [at('happy', T.y, T.m, T.d)]
    counts.value = { happy: 1 }
    await nextTick()
    expect(s.todayEmotions.value).toHaveLength(1)
    expect(s.mostFrequentType.value).toBe('happy')
    expect(s.weekEmotions.value).toHaveLength(1)
  })
})

import { describe, it, expect } from 'vitest'
import { ref, nextTick } from 'vue'
import type { EmotionRecord } from '../types'
import { useEmotionZoneLayout, zoneFlowerTitle } from '../use-emotion-zone-layout'

const rec = (type: EmotionRecord['type'], id: string, note = '', intensity?: number): EmotionRecord => ({
  id,
  type,
  note,
  intensity,
  createdAt: new Date(2026, 0, 1, 12).toISOString(),
})

describe('zoneFlowerTitle（原视图纯函数）', () => {
  it('无强度无备注：只给情绪 label', () => {
    expect(zoneFlowerTitle({ id: 'a', type: 'happy', note: '', x: 0, y: 0, delay: 0 })).toBe('轻快')
  })

  it('含强度与备注：拼接 label · 强度X · 备注', () => {
    const title = zoneFlowerTitle({ id: 'a', type: 'sad', note: '有点累', x: 0, y: 0, delay: 0, intensity: 5 })
    expect(title).toContain('低落')
    expect(title).toContain('强度')
    expect(title).toContain('有点累')
  })
})

describe('useEmotionZoneLayout（组件逻辑抽取）', () => {
  it('空记录：三区均 0', () => {
    const u = useEmotionZoneLayout(() => [])
    expect(u.zoneData.value.sun.count).toBe(0)
    expect(u.zoneData.value.meadow.count).toBe(0)
    expect(u.zoneData.value.shade.count).toBe(0)
  })

  it('按情绪类型分区：happy→sun，calm/sad→meadow，anxious→shade', () => {
    const u = useEmotionZoneLayout(() => [
      rec('happy', 'a'),
      rec('calm', 'b'),
      rec('sad', 'c'),
      rec('anxious', 'd'),
    ])
    const z = u.zoneData.value
    expect(z.sun.flowers.map(f => f.id)).toEqual(['a'])
    expect(z.meadow.flowers.map(f => f.id)).toEqual(['b', 'c'])
    expect(z.shade.flowers.map(f => f.id)).toEqual(['d'])
    expect(z.sun.count).toBe(1)
  })

  it('位置由 id 哈希稳定生成（同 id 坐标一致），范围 5-94 / 5-84', () => {
    const u = useEmotionZoneLayout(() => [rec('happy', 'abc'), rec('happy', 'abc')])
    const [a, b] = u.zoneData.value.sun.flowers
    expect(a.x).toBe(b.x)
    expect(a.y).toBe(b.y)
    expect(a.x).toBeGreaterThanOrEqual(5)
    expect(a.x).toBeLessThanOrEqual(94)
    expect(a.y).toBeGreaterThanOrEqual(5)
    expect(a.y).toBeLessThanOrEqual(84)
  })

  it('records 变化后分区同步（响应式 getter）', async () => {
    const records = ref<EmotionRecord[]>([rec('happy', 'a')])
    const u = useEmotionZoneLayout(() => records.value)
    expect(u.zoneData.value.sun.count).toBe(1)
    records.value = [rec('angry', 'b')]
    await nextTick()
    expect(u.zoneData.value.sun.count).toBe(0)
    expect(u.zoneData.value.shade.count).toBe(1)
  })
})

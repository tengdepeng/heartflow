import { describe, it, expect } from 'vitest'
import { ref, nextTick } from 'vue'
import type { EmotionRecord } from '../types'
import { useEmotionDisplay } from '../use-emotion-display'

const rec = (type: EmotionRecord['type'], id: string): EmotionRecord => ({
  id,
  type,
  note: '',
  createdAt: new Date(2026, 0, 1, 12).toISOString(),
})

describe('useEmotionDisplay（组件逻辑抽取）', () => {
  it('初始 all / grid，displayRecords 为全部记录', () => {
    const records = [rec('happy', 'a'), rec('sad', 'b')]
    const u = useEmotionDisplay(() => records)
    expect(u.filterType.value).toBe('all')
    expect(u.viewMode.value).toBe('grid')
    expect(u.displayRecords.value).toEqual(records)
  })

  it('filterType 切换后只显示对应类型', async () => {
    const data = ref<EmotionRecord[]>([rec('happy', 'a'), rec('sad', 'b'), rec('happy', 'c')])
    const u = useEmotionDisplay(() => data.value)
    u.filterType.value = 'happy'
    await nextTick()
    expect(u.displayRecords.value.map(r => r.id)).toEqual(['a', 'c'])
    u.filterType.value = 'sad'
    await nextTick()
    expect(u.displayRecords.value.map(r => r.id)).toEqual(['b'])
    u.filterType.value = 'all'
    expect(u.displayRecords.value).toHaveLength(3)
  })

  it('viewMode 独立切换不影响过滤', () => {
    const u = useEmotionDisplay(() => [rec('happy', 'a')])
    u.viewMode.value = 'layout'
    expect(u.filterType.value).toBe('all')
    expect(u.displayRecords.value).toHaveLength(1)
  })
})

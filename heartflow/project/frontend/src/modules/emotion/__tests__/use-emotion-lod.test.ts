import { describe, it, expect } from 'vitest'
import { ref, nextTick } from 'vue'
import type { EmotionRecord } from '../types'
import { useEmotionLod } from '../use-emotion-lod'

const recs = (n: number): EmotionRecord[] =>
  Array.from({ length: n }, (unused, i) => ({
    id: `r${i}`,
    type: 'calm',
    note: '',
    createdAt: new Date(2026, 0, 1, 12).toISOString(),
  }))

describe('useEmotionLod（组件逻辑抽取）', () => {
  it('空/边界档位：≤50 full，≤100 simplified，≤200 dot，>200 blur', async () => {
    const records = ref<EmotionRecord[]>([])
    const u = useEmotionLod(() => records.value)
    expect(u.currentLOD.value).toBe('full')
    expect(u.lodInfo.value.label).toBe('完整')

    records.value = recs(50)
    await nextTick()
    expect(u.currentLOD.value).toBe('full')
    records.value = recs(51)
    await nextTick()
    expect(u.currentLOD.value).toBe('simplified')
    expect(u.lodInfo.value.label).toBe('简化')
    records.value = recs(100)
    await nextTick()
    expect(u.currentLOD.value).toBe('simplified')
    records.value = recs(101)
    await nextTick()
    expect(u.currentLOD.value).toBe('dot')
    expect(u.lodInfo.value.label).toBe('光点')
    records.value = recs(200)
    await nextTick()
    expect(u.currentLOD.value).toBe('dot')
    records.value = recs(201)
    await nextTick()
    expect(u.currentLOD.value).toBe('blur')
    expect(u.lodInfo.value.label).toBe('模糊')
  })

  it('lodInfo.desc 与档位一致', () => {
    const u = useEmotionLod(() => recs(10))
    expect(u.lodInfo.value.desc).toBe('花瓣级渲染')
  })
})

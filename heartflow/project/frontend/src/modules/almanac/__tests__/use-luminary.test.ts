// use-luminary composable 单测：验证跨房联动数据聚合正确、响应日期变化。
import { describe, it, expect } from 'vitest'
import { ref } from 'vue'
import { useLuminary, useAlmanacToday } from '../use-luminary'
import { dayMansion } from '../index'
import { sevenLuminaryOf } from '../seven-luminary'

describe('useLuminary', () => {
  it('今日聚合：七曜/值宿与底层引擎一致', () => {
    const info = useAlmanacToday().value
    const today = new Date()
    expect(info.luminary).toBe(sevenLuminaryOf(today))
    expect(info.mansion).toBe(dayMansion(today))
    // 双体系对照的 formula 即体系 A 宿值
    expect(info.mansionDual.formula).toBe(dayMansion(today))
    expect(typeof info.planet).toBe('string')
    expect(typeof info.en).toBe('string')
  })

  it('指定日期：返回该日的七曜/值宿（不随今日漂移）', () => {
    const d = new Date(2026, 9, 24, 12, 0, 0) // 2026-10-24
    const info = useLuminary(d).value
    expect(info.luminary).toBe(sevenLuminaryOf(d))
    expect(info.mansion).toBe(dayMansion(d))
    expect(info.mansionDual.formula).toBe(dayMansion(d))
    expect(info.basis.branch).toBeTruthy()
    expect(info.basis.luminary).toBe(info.luminary)
  })

  it('响应日期 ref 变化：日期切换后聚合自动重算', () => {
    const dRef = ref(new Date(2026, 9, 24, 12, 0, 0))
    const info = useLuminary(dRef)
    const before = info.value.mansion
    dRef.value = new Date(2026, 9, 25, 12, 0, 0) // 2026-10-25
    const after = info.value.mansion
    expect(after).toBe(dayMansion(new Date(2026, 9, 25, 12, 0, 0)))
    // 相邻两日宿值通常不同（28 日轮转），至少保证重算发生
    expect(after).not.toBe(before)
  })
})

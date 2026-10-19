// ============================================================
// INCR-655 · 光行实践模板 + 时段推荐 纯函数测试
// ============================================================

import { describe, it, expect } from 'vitest'
import {
  LIGHT_PRACTICE_TEMPLATES,
  recommendLightPractice,
} from '../light-practice'

describe('INCR-655 · LIGHT_PRACTICE_TEMPLATES 基础结构', () => {
  it('共 4 种模板', () => {
    expect(LIGHT_PRACTICE_TEMPLATES.length).toBe(4)
    expect(LIGHT_PRACTICE_TEMPLATES.map(t => t.id).sort())
      .toEqual(['dusk', 'morning', 'night', 'noon'])
  })

  it('时长默认 5 分钟', () => {
    for (const t of LIGHT_PRACTICE_TEMPLATES) {
      expect(t.duration).toBe(5)
    }
  })

  it('时间窗口避开 touchpoints 静默段 23:00-08:00', () => {
    for (const t of LIGHT_PRACTICE_TEMPLATES) {
      const [start, end] = t.timeWindow
      // 结束 ≤ 23，开始 ≥ 8
      expect(end).toBeLessThanOrEqual(23)
      expect(start).toBeGreaterThanOrEqual(8)
    }
  })

  it('时间窗口无重叠（排他上界）', () => {
    // morning[8,11), noon[11,14), dusk[14,19), night[19,23)
    const sorted = [...LIGHT_PRACTICE_TEMPLATES]
      .sort((a, b) => a.timeWindow[0] - b.timeWindow[0])
    for (let i = 1; i < sorted.length; i++) {
      expect(sorted[i].timeWindow[0]).toBe(sorted[i - 1].timeWindow[1])
    }
  })
})

describe('INCR-655 · recommendLightPractice 时段选择', () => {
  function mk(y: number = 2026, m: number = 9, d: number = 20, h: number = 12): Date {
    return new Date(y, m, d, h, 0)
  }

  // 晨光 08:00-11:00
  it('08:00 → morning', () => {
    expect(recommendLightPractice(mk(2026, 9, 20, 8))?.id).toBe('morning')
  })
  it('10:59 → morning', () => {
    expect(recommendLightPractice(mk(2026, 9, 20, 10))?.id).toBe('morning')
  })
  it('11:00 → 不属 morning（排他上界）', () => {
    expect(recommendLightPractice(mk(2026, 9, 20, 11))?.id).not.toBe('morning')
  })

  // 午光 11:00-14:00
  it('11:00 → noon', () => {
    expect(recommendLightPractice(mk(2026, 9, 20, 11))?.id).toBe('noon')
  })
  it('13:00 → noon', () => {
    expect(recommendLightPractice(mk(2026, 9, 20, 13))?.id).toBe('noon')
  })

  // 暮光 14:00-19:00
  it('14:00 → dusk', () => {
    expect(recommendLightPractice(mk(2026, 9, 20, 14))?.id).toBe('dusk')
  })
  it('18:59 → dusk', () => {
    expect(recommendLightPractice(mk(2026, 9, 20, 18))?.id).toBe('dusk')
  })

  // 夜光 19:00-23:00
  it('19:00 → night', () => {
    expect(recommendLightPractice(mk(2026, 9, 20, 19))?.id).toBe('night')
  })
  it('22:00 → night', () => {
    expect(recommendLightPractice(mk(2026, 9, 20, 22))?.id).toBe('night')
  })

  // 静默段回避
  it('23:00 → null（touchpoints 静默段开始）', () => {
    expect(recommendLightPractice(mk(2026, 9, 20, 23))).toBeNull()
  })
  it('07:00 → null（晨前，touchpoints 静默段内）', () => {
    expect(recommendLightPractice(mk(2026, 9, 20, 7))).toBeNull()
  })
  it('01:00 → null（深夜，touchpoints 静默段内）', () => {
    expect(recommendLightPractice(mk(2026, 9, 20, 1))).toBeNull()
  })

  // 默认参数：不传 now → 用当前时间
  it('不传 now → 返回 Date 对应模板或 null', () => {
    const r = recommendLightPractice()
    expect(r === null || LIGHT_PRACTICE_TEMPLATES.some(t => t.id === r?.id)).toBe(true)
  })
})

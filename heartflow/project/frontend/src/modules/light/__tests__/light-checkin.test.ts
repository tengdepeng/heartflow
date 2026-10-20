// ============================================================
// 留光阁 · 冥想前/后情绪快照 单元测试（INCR-654）
//
// 核心覆盖：
//   ① makeSnapshot clamp 数值到 1-5
//   ② computeCheckinDiff 各维度差值计算
//   ③ 宪法闸门：gentleFacts 不含评价词（只呈现事实不评价）
//   ④ 边界：完全相同的前后快照 → gentleFacts 空数组
// ============================================================

import { describe, it, expect } from 'vitest'
import { makeSnapshot, computeCheckinDiff, BODY_SENSATION_OPTIONS, emotionLabel } from '../light-checkin'
import type { MeditationSnapshot } from '../light-checkin'

// ---- fixture helper ----
function snap(overrides: Partial<MeditationSnapshot> = {}): MeditationSnapshot {
  return makeSnapshot({
    energy: 3,
    pleasantness: 3,
    intensity: 3,
    emotionType: 'calm',
    bodyTags: [],
    ...overrides,
  })
}

// ============================================================
// ① makeSnapshot clamp
// ============================================================

describe('makeSnapshot · clamp 数值（INCR-654）', () => {
  it('① 超边界 clamp：0→1, 99→5', () => {
    const s = makeSnapshot({ energy: 0, pleasantness: 99, intensity: -100 })
    expect(s.energy).toBe(1)
    expect(s.pleasantness).toBe(5)
    expect(s.intensity).toBe(1)
  })

  it('② 小数 → round', () => {
    const s = makeSnapshot({ energy: 3.7, pleasantness: 2.4 })
    expect(s.energy).toBe(4)
    expect(s.pleasantness).toBe(2)
  })

  it('③ NaN/null/undefined → 默认 3', () => {
    const s = makeSnapshot({ energy: NaN, pleasantness: null as unknown as number, intensity: undefined })
    expect(s.energy).toBe(3)
    expect(s.pleasantness).toBe(3)
    expect(s.intensity).toBe(3)
  })

  it('④ emotionType 可 null', () => {
    const s = makeSnapshot({ emotionType: null })
    expect(s.emotionType).toBeNull()
  })

  it('⑤ bodyTags 数组拷贝（不污染原数组）', () => {
    const tags = ['肩颈紧', '头沉']
    const s = makeSnapshot({ bodyTags: tags })
    tags.push('新标签')
    expect(s.bodyTags).not.toContain('新标签')
  })
})

// ============================================================
// ② computeCheckinDiff 差值计算
// ============================================================

describe('computeCheckinDiff · 差值计算（INCR-654）', () => {
  it('① 所有维度都变了 → 差值正确', () => {
    const diff = computeCheckinDiff(
      snap({ energy: 2, pleasantness: 2, intensity: 4, emotionType: 'anxious', bodyTags: ['头沉'] }),
      snap({ energy: 4, pleasantness: 4, intensity: 2, emotionType: 'calm', bodyTags: ['头沉', '胸口松'] }),
    )
    expect(diff.energyDelta).toBe(2)        // 4-2
    expect(diff.pleasantnessDelta).toBe(2)  // 4-2
    expect(diff.intensityDelta).toBe(-2)   // 2-4
    expect(diff.emotionChanged).toBe(true)
    expect(diff.emotionBefore).toBe('anxious')
    expect(diff.emotionAfter).toBe('calm')
    expect(diff.bodyTagsAdded).toEqual(['胸口松'])
    expect(diff.bodyTagsRemoved).toEqual([])
  })

  it('② 身体标签移除', () => {
    const diff = computeCheckinDiff(
      snap({ bodyTags: ['头沉', '肩颈紧'] }),
      snap({ bodyTags: ['头沉'] }),
    )
    expect(diff.bodyTagsRemoved).toEqual(['肩颈紧'])
    expect(diff.bodyTagsAdded).toEqual([])
  })

  it('③ 完全相同的前后 → gentleFacts 空数组', () => {
    const before = snap()
    const after = snap()
    const diff = computeCheckinDiff(before, after)
    expect(diff.gentleFacts).toEqual([])
    expect(diff.emotionChanged).toBe(false)
    expect(diff.energyDelta).toBe(0)
  })

  it('④ emotionType 从 null 变 calm → emotionChanged=true', () => {
    const diff = computeCheckinDiff(
      snap({ emotionType: null }),
      snap({ emotionType: 'happy' }),
    )
    expect(diff.emotionChanged).toBe(true)
    expect(diff.gentleFacts).toContainEqual(expect.stringContaining('情绪'))
  })
})

// ============================================================
// ③ 宪法闸门：gentleFacts 不能含评价词
// ============================================================

describe('gentleFacts · 宪法闸门（只呈现事实不评价）', () => {
  const BANNED = /必须|应该|一定要|好|坏|改善|提升|进步|退步|更.+了|放松|紧张|减轻|加重/

  it('① gentleFacts 所有条目都不触碰评价词', () => {
    const after = snap({ energy: 5, pleasantness: 5, intensity: 1, emotionType: 'calm', bodyTags: ['胸口松'] })
    const before = snap({ energy: 1, pleasantness: 1, intensity: 5, emotionType: 'anxious', bodyTags: ['头沉'] })
    const diff = computeCheckinDiff(before, after)

    for (const fact of diff.gentleFacts) {
      expect(fact).not.toMatch(BANNED)
    }
  })

  it('② 典型输出示例验证', () => {
    const after = snap({ energy: 4, pleasantness: 4, intensity: 2, emotionType: 'calm' })
    const before = snap({ energy: 2, pleasantness: 2, intensity: 4, emotionType: 'anxious' })
    const diff = computeCheckinDiff(before, after)

    const allFacts = diff.gentleFacts.join(' ')
    // 有数值变化陈述
    expect(allFacts).toContain('能量')
    expect(allFacts).toContain('2 → 4')
    expect(allFacts).toContain('愉悦')
    expect(allFacts).toContain('情绪')
    // 无评价词
    expect(allFacts).not.toMatch(/放松|改善|提升|好|坏/)
    // 不出现"更…了"
    expect(allFacts).not.toMatch(/更.+了/)
  })
})

// ============================================================
// ④ BODY_SENSATION_OPTIONS 完整性
// ============================================================

describe('BODY_SENSATION_OPTIONS · 预设标签（INCR-654）', () => {
  it('① 至少 16 种标签，全部温和不评判', () => {
    expect(BODY_SENSATION_OPTIONS.length).toBeGreaterThanOrEqual(16)
    // 所有标签都是描述性的，不含评价词
    for (const tag of BODY_SENSATION_OPTIONS) {
      expect(tag).not.toMatch(/好|坏|改善|问题|病/)
    }
  })
})

// ============================================================
// ⑤ emotionLabel 映射
// ============================================================

describe('emotionLabel · 情绪中文映射（INCR-654）', () => {
  it('① 所有 EmotionType 都有中文标签', () => {
    expect(emotionLabel('happy')).toBeTruthy()
    expect(emotionLabel('calm')).toBeTruthy()
    expect(emotionLabel('sad')).toBeTruthy()
    expect(emotionLabel('anxious')).toBeTruthy()
    expect(emotionLabel('angry')).toBeTruthy()
  })
  it('② null → "—"', () => {
    expect(emotionLabel(null)).toBe('—')
  })
})

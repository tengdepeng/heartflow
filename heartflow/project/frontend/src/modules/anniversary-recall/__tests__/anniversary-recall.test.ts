import { describe, expect, it } from 'vitest'
import type { RecallMemory } from '../../recall/recall'
import { anniversaryGroups, pickRandomWithContext } from '../anniversary-recall'

function mem(id: string, date: string): RecallMemory {
  return { key: id, kind: 'photo', date, at: `${date}T10:00:00`, title: id, text: '' }
}

describe('anniversary-recall 个人同期回望', () => {
  const memories = [
    mem('y1', '2025-12-06'),
    mem('y1-ctx', '2025-12-05'),
    mem('y2', '2024-12-06'),
    mem('unrelated', '2024-06-01'),
    mem('bad', 'not-a-date'),
  ]

  it('按同月日分组，带出前后上下文（非孤立单条）', () => {
    const groups = anniversaryGroups(memories, '2026-12-06', 5, 1)
    expect(groups).toHaveLength(2)
    expect(groups[0].yearsAgo).toBe(1)
    expect(groups[0].memories.map(m => m.key)).toEqual(['y1-ctx', 'y1'])
    expect(groups[1].yearsAgo).toBe(2)
    expect(groups[1].memories.map(m => m.key)).toEqual(['y2'])
  })

  it('maxYears 控制回看年限', () => {
    expect(anniversaryGroups(memories, '2026-12-06', 1, 1)).toHaveLength(1)
  })

  it('contextDays=0 只取当天', () => {
    const groups = anniversaryGroups(memories, '2026-12-06', 5, 0)
    expect(groups[0].memories.map(m => m.key)).toEqual(['y1'])
  })

  it('无匹配返回空，不报错', () => {
    expect(anniversaryGroups(memories, '2026-01-01', 5, 1)).toEqual([])
    expect(anniversaryGroups(memories, 'bad-date', 5, 1)).toEqual([])
    expect(anniversaryGroups([], '2026-12-06')).toEqual([])
  })

  it('闰年 2/29 在非闰年跳过不崩', () => {
    const leap = [mem('leap', '2024-02-29')]
    expect(anniversaryGroups(leap, '2026-02-28', 5, 1).some(g => g.memories.some(m => m.key === 'leap'))).toBe(true)
    expect(anniversaryGroups(leap, '2025-02-28', 5, 0)).toEqual([])
  })

  it('随机拾忆确定性 + 带上下文', () => {
    const a = pickRandomWithContext(memories, 42, 3, 1)
    const b = pickRandomWithContext(memories, 42, 3, 1)
    expect(a).toEqual(b)
    expect(a.length).toBeGreaterThan(0)
    expect(a.length).toBeLessThanOrEqual(3)
    expect(pickRandomWithContext([], 42)).toEqual([])
  })
})

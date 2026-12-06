import { describe, expect, it } from 'vitest'
import {
  dequeue, enqueueAll, groupBySuggestedDate, normalizeCapture, reorder,
  type ICaptureItem,
} from '../capture-queue'

function item(id: string, payload: string, date?: string): ICaptureItem {
  return { id, kind: 'image', payload, suggestedDate: date, createdAt: '2026-01-01' }
}

describe('capture-queue 候捕栏内核', () => {
  it('零文字零标签可入队：只 payload 即可', () => {
    const i = normalizeCapture({ id: 'c1', payload: 'data:image/png;x', createdAt: '2026-01-01' })
    expect(i?.kind).toBe('image')
    expect(i?.caption).toBeUndefined()
    expect(i?.tags).toBeUndefined()
  })

  it('脏数据 fail-soft：无 id / 无 payload 丢弃', () => {
    expect(normalizeCapture(null)).toBeNull()
    expect(normalizeCapture({ payload: 'x' })).toBeNull()
    expect(normalizeCapture({ id: 'c1' })).toBeNull()
    expect(normalizeCapture({ id: 'c1', payload: 'x', kind: 'BAD' })?.kind).toBe('image')
  })

  it('同 payload 去重，保留先入顺序', () => {
    const q = enqueueAll([], [item('c1', 'same'), item('c2', 'same'), item('c3', 'other')])
    expect(q.map(x => x.id)).toEqual(['c1', 'c3'])
  })

  it('出队只移除指定 id', () => {
    const q = [item('c1', 'a'), item('c2', 'b')]
    expect(dequeue(q, ['c1']).map(x => x.id)).toEqual(['c2'])
    expect(q).toHaveLength(2)
  })

  it('拖拽重排', () => {
    const q = [item('c1', 'a'), item('c2', 'b'), item('c3', 'c')]
    expect(reorder(q, 0, 2).map(x => x.id)).toEqual(['c2', 'c3', 'c1'])
    expect(reorder(q, 5, 0)).toEqual(q)
  })

  it('按建议日期分组', () => {
    const q = [item('c1', 'a', '2026-01-01'), item('c2', 'b', '2026-01-01'), item('c3', 'c')]
    const g = groupBySuggestedDate(q)
    expect(g['2026-01-01']).toHaveLength(2)
    expect(g.undated).toHaveLength(1)
  })
})

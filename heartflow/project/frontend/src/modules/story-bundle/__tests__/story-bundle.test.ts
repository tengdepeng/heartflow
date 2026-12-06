import { describe, expect, it } from 'vitest'
import {
  bundleSpan, bundleTimeline, bundlesForAtom, createBundle, danglingAtomIds,
  normalizeBundle, normalizeStatus, removeAtomFromAll, removeBundle,
  type IStoryAtomRef, type IStoryBundle,
} from '../story-bundle'

const atoms: IStoryAtomRef[] = [
  { id: 'p1', date: '2025-03-01', caption: '春' },
  { id: 'p2', date: '2024-08-11', caption: '夏' },
  { id: 'p3', date: '2026-01-02', caption: '冬' },
]

function b(id: string, atomIds: string[]): IStoryBundle {
  return createBundle(id, `故事${id}`, '2026-01-01', atomIds)
}

describe('story-bundle 故事束内核', () => {
  it('软分组铁律：删束不删原子，原子库完好', () => {
    const bundles = [b('s1', ['p1', 'p2']), b('s2', ['p3'])]
    const after = removeBundle(bundles, 's1')
    expect(after.map(x => x.id)).toEqual(['s2'])
    expect(bundles).toHaveLength(2)
    expect(atoms).toHaveLength(3)
  })

  it('一物多属：同一原子可属于多个束', () => {
    const bundles = [b('s1', ['p1', 'p2']), b('s2', ['p1', 'p3'])]
    expect(bundlesForAtom(bundles, 'p1').map(x => x.id)).toEqual(['s1', 's2'])
    expect(bundlesForAtom(bundles, 'p2').map(x => x.id)).toEqual(['s1'])
  })

  it('束内独立时间轴：按日期升序，与全局顺序解耦', () => {
    const bundle = b('s1', ['p3', 'p1', 'p2'])
    expect(bundleTimeline(bundle, atoms).map(a => a.id)).toEqual(['p2', 'p1', 'p3'])
    expect(bundleSpan(bundle, atoms)).toEqual({ from: '2024-08-11', to: '2026-01-02' })
  })

  it('原子删除时清理引用，不改原子本体', () => {
    const bundles = [b('s1', ['p1', 'p2']), b('s2', ['p1', 'p3'])]
    const after = removeAtomFromAll(bundles, 'p1')
    expect(after[0].atomIds).toEqual(['p2'])
    expect(after[1].atomIds).toEqual(['p3'])
    expect(bundles[0].atomIds).toEqual(['p1', 'p2'])
    expect(atoms.find(a => a.id === 'p1')).toBeDefined()
  })

  it('断链检测：束引用了不存在的原子', () => {
    expect(danglingAtomIds(b('s1', ['p1', 'gone']), atoms)).toEqual(['gone'])
  })

  it('脏 KV fail-soft：非法束丢弃、字段逐个回落', () => {
    expect(normalizeBundle(null)).toBeNull()
    expect(normalizeBundle({ name: '无 id' })).toBeNull()
    const b = normalizeBundle({
      id: 's1', name: '  ', atomIds: ['p1', 'p1', 3, ''], status: 'BAD', createdAt: 123,
    })
    expect(b?.name).toBe('未命名故事')
    expect(b?.atomIds).toEqual(['p1'])
    expect(b?.status).toBe('ongoing')
    expect(b?.createdAt).toBe('')
    expect(b?.updatedAt).toBe('')
    expect(normalizeStatus('done')).toBe('done')
    expect(normalizeStatus('archived')).toBe('archived')
  })

  it('空束时间轴与跨度为 null', () => {
    const empty = b('s0', [])
    expect(bundleTimeline(empty, atoms)).toEqual([])
    expect(bundleSpan(empty, atoms)).toBeNull()
  })
})

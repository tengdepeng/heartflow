// ============================================================
// 师徒传承图纯函数测试
// 派生节点去重 / 师徒边 / 旧 inheritor 兼容 / 濒危暗色 / 零造假
// ============================================================
import { describe, it, expect } from 'vitest'
import { buildLineageGraph, lineageSummary } from '../lineage-graph'
import type { FolkloreEntry } from '../types'

function entry(overrides: Partial<FolkloreEntry> = {}): FolkloreEntry {
  return {
    id: 'e1', name: '苏绣', category: 'handicraft', region: '江南', description: '',
    steps: [], materials: [], meanings: [], tags: [], endangered: false,
    source: 'personal', mediaUrls: [], recordedAt: '2026-01-01T00:00:00Z', practiceCount: 0,
    ...overrides,
  }
}

describe('buildLineageGraph 师徒图派生', () => {
  it('空条目返回空图', () => {
    const g = buildLineageGraph([])
    expect(g.people).toEqual([])
    expect(g.edges).toEqual([])
    expect(lineageSummary(g)).toEqual({ people: 0, edges: 0, teachers: 0, heirs: 0, endangered: 0 })
  })

  it('师徒边派生师傅/徒弟两类节点', () => {
    const g = buildLineageGraph([entry({
      lineage: [
        { id: 'l1', fromName: '张师傅', toName: '李徒弟', recordedAt: '2026-01-01T00:00:00Z' },
        { id: 'l2', fromName: '李徒弟', toName: '王小徒', recordedAt: '2026-01-02T00:00:00Z' },
      ],
    })])
    expect(g.people.map(p => p.name)).toEqual(['张师傅', '李徒弟', '王小徒'])
    expect(g.edges).toHaveLength(2)
    expect(g.people.find(p => p.name === '李徒弟')).toMatchObject({ isTeacher: true, isHeir: true })
    expect(g.people.find(p => p.name === '张师傅')).toMatchObject({ isTeacher: true, isHeir: false })
    expect(g.people.find(p => p.name === '王小徒')).toMatchObject({ isTeacher: false, isHeir: true })
  })

  it('同名人物跨条目去重聚合，entryCount 累加', () => {
    const g = buildLineageGraph([
      entry({ id: 'e1', lineage: [{ id: 'l1', fromName: '张师傅', toName: '李徒弟', recordedAt: 'x' }] }),
      entry({ id: 'e2', lineage: [{ id: 'l2', fromName: '张师傅', toName: '赵徒弟', recordedAt: 'x' }] }),
    ])
    const zhang = g.people.find(p => p.name === '张师傅')!
    expect(zhang.entryCount).toBe(2)
    expect(g.edges).toHaveLength(2)
    expect(g.people).toHaveLength(3)
  })

  it('濒危根系的节点标记 endangered（暗色光点依据）', () => {
    const g = buildLineageGraph([entry({
      endangered: true,
      lineage: [{ id: 'l1', fromName: '张师傅', toName: '李徒弟', recordedAt: 'x' }],
    })])
    expect(g.people.every(p => p.endangered)).toBe(true)
    expect(g.edges[0].endangered).toBe(true)
    expect(lineageSummary(g).endangered).toBe(2)
  })

  it('旧 inheritor 字段只纳入传承人节点，不凭空造师傅边（零造假）', () => {
    const g = buildLineageGraph([entry({ inheritor: '王师傅' })])
    expect(g.people).toHaveLength(1)
    expect(g.people[0]).toMatchObject({ name: '王师傅', isHeir: true })
    expect(g.edges).toHaveLength(0)
  })

  it('空姓名师徒边被忽略', () => {
    const g = buildLineageGraph([entry({
      lineage: [
        { id: 'l1', fromName: '  ', toName: '李徒弟', recordedAt: 'x' },
        { id: 'l2', fromName: '张师傅', toName: '', recordedAt: 'x' },
      ],
    })])
    expect(g.edges).toHaveLength(0)
    // 空白边不产生节点（先判空再 touch）
    expect(g.people).toHaveLength(0)
  })

  it('旧 inheritor 与显式 lineage 共存时，不重复造 inheritor 节点', () => {
    const g = buildLineageGraph([entry({
      inheritor: '王师傅',
      lineage: [{ id: 'l1', fromName: '张师傅', toName: '李徒弟', recordedAt: 'x' }],
    })])
    expect(g.people.map(p => p.name)).toEqual(['张师傅', '李徒弟'])
    expect(g.edges).toHaveLength(1)
  })
})

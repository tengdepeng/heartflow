// ============================================================
// knowledge-port · 知识库独立导出/恢复单测
// 覆盖：导出载荷、解析校验、只补不覆盖合并、批量落盘、fail-soft
// ============================================================
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { storage } from '../../../engine/storage'
import {
  KNOWLEDGE_PORT_KEYS,
  exportKnowledgePort,
  parseKnowledgePort,
  mergeKnowledgeKV,
  importKnowledgePort,
} from '../knowledge-port'

const NODES = 'hf:knowledge'
const RELS = 'hf:knowledge_relations'
const BOARDS = 'hf:kb_boards'

function seed() {
  storage.setKV(NODES, [
    { id: 'n1', title: '概念一', desc: 'd1', cat: 'concept', links: ['a'] },
  ])
  storage.setKV(RELS, [])
  storage.setKV(BOARDS, [])
}

describe('knowledge-port · 导出', () => {
  beforeEach(() => { seed() })
  afterEach(() => {
    for (const k of KNOWLEDGE_PORT_KEYS) storage.removeKV(k)
  })

  it('导出知识域数据为合法载荷，含 kind/version/keys/kvStore', () => {
    const json = exportKnowledgePort(new Date('2026-12-03T00:00:00.000Z'))
    const parsed = parseKnowledgePort(json)
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.payload.kind).toBe('heartflow-knowledge')
    expect(parsed.payload.version).toBe(1)
    expect(parsed.payload.exportedAt).toBe('2026-12-03T00:00:00.000Z')
    expect(parsed.payload.keys).toContain(NODES)
    expect((parsed.payload.kvStore[NODES] as any[])[0].id).toBe('n1')
  })

  it('空库导出 keys 为空，不抛错', () => {
    for (const k of KNOWLEDGE_PORT_KEYS) storage.removeKV(k)
    const parsed = parseKnowledgePort(exportKnowledgePort())
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.payload.keys).toEqual([])
  })
})

describe('knowledge-port · 解析校验', () => {
  it('坏 JSON / 非本产品 / 错版本 / 无 kvStore 均 fail-soft 返回错误', () => {
    expect(parseKnowledgePort('not json').ok).toBe(false)
    expect(parseKnowledgePort('{}').ok).toBe(false)
    expect(parseKnowledgePort(JSON.stringify({ kind: 'other', version: 1, kvStore: {} })).ok).toBe(false)
    expect(parseKnowledgePort(JSON.stringify({ kind: 'heartflow-knowledge', version: 2, kvStore: {} })).ok).toBe(false)
    expect(parseKnowledgePort(JSON.stringify({ kind: 'heartflow-knowledge', version: 1 })).ok).toBe(false)
  })
})

describe('knowledge-port · 只补不覆盖合并', () => {
  it('数组按 id 去重追加：新 id 补入，重复 id 不改现有', () => {
    const r = mergeKnowledgeKV(
      [{ id: 'n1', title: '旧' }],
      [{ id: 'n1', title: '新' }, { id: 'n2', title: '二' }],
    )
    expect(r.added).toBe(1)
    expect((r.value as any[])[0].title).toBe('旧')
    expect((r.value as any[])[1].id).toBe('n2')
  })

  it('对象只填空缺键，标量不覆盖', () => {
    const obj = mergeKnowledgeKV({ a: 1 }, { a: 9, b: 2 })
    expect(obj.added).toBe(1)
    expect(obj.value).toEqual({ a: 1, b: 2 })
    const scalar = mergeKnowledgeKV(5, 9)
    expect(scalar.added).toBe(0)
    expect(scalar.value).toBe(5)
  })
})

describe('knowledge-port · 导入落盘', () => {
  beforeEach(() => { seed() })
  afterEach(() => {
    for (const k of KNOWLEDGE_PORT_KEYS) storage.removeKV(k)
  })

  it('导入新节点补入现有库，重复的不覆盖，一次落盘', () => {
    const backup = JSON.stringify({
      kind: 'heartflow-knowledge', version: 1, exportedAt: '', keys: [NODES],
      kvStore: { [NODES]: [
        { id: 'n1', title: '被篡改', desc: 'x', cat: 'concept', links: [] },
        { id: 'n3', title: '新节点', desc: 'd3', cat: 'concept', links: [] },
      ] },
    })
    const r = importKnowledgePort(backup)
    expect(r.ok).toBe(true)
    expect(r.addedKeys).toContain(NODES)
    expect(r.addedRecords).toBe(1)
    const stored = storage.getKV<any[]>(NODES, [])
    expect(stored).toHaveLength(2)
    expect(stored[0].title).toBe('概念一') // 现有未被覆盖
    expect(stored[1].id).toBe('n3')
  })

  it('未识别的键被跳过，不写入存储', () => {
    const backup = JSON.stringify({
      kind: 'heartflow-knowledge', version: 1, exportedAt: '', keys: ['hf:evil'],
      kvStore: { 'hf:evil': ['x'] },
    })
    const r = importKnowledgePort(backup)
    expect(r.ok).toBe(true)
    expect(r.skippedKeys).toContain('hf:evil')
    expect(r.addedKeys).toEqual([])
    expect(storage.getKV('hf:evil', null)).toBeNull()
  })

  it('坏备份不破坏现有数据', () => {
    const before = JSON.stringify(storage.getKV(NODES, []))
    const r = importKnowledgePort('broken')
    expect(r.ok).toBe(false)
    expect(JSON.stringify(storage.getKV(NODES, []))).toBe(before)
  })
})

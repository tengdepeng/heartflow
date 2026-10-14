import { describe, expect, it, vi, beforeEach } from 'vitest'

const { mockGetKV, mockSetKV, store } = vi.hoisted(() => {
  const store: Record<string, any> = {}
  const mockGetKV = vi.fn((k: string, d: any) => store[k] ?? d)
  const mockSetKV = vi.fn((k: string, v: any) => { store[k] = v })
  return { mockGetKV, mockSetKV, store }
})

vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: (...a: any[]) => (mockGetKV as any)(...a),
    setKV: (...a: any[]) => (mockSetKV as any)(...a),
  },
}))

import {
  useDecisionJournal,
  resetDecisionJournal,
  validateDecision,
  summarizeDecisions,
  parseOptions,
  DECISION_JOURNAL_KEY,
  type DecisionEntry,
} from '../decision-journal'

function draft(over: Partial<Parameters<typeof validateDecision>[0]> = {}) {
  return {
    situation: '要不要接下这个外包',
    options: ['接下', '推掉'],
    chosen: '推掉',
    reason: '手上的事已经排到月底',
    expectation: '推掉后对方会另找人，我这边的节奏能保住',
    confidence: 4,
    ...over,
  }
}

function entry(id: string, confidence: number, matched: 'yes' | 'partial' | 'no' | null): DecisionEntry {
  return {
    id,
    at: '2026-10-01T10:00:00.000Z',
    situation: '情境',
    options: ['A', 'B'],
    chosen: 'A',
    reason: '理由',
    expectation: '预期',
    confidence,
    outcome: matched ? { actual: '后来', matched, at: '2026-10-08T10:00:00.000Z' } : null,
  }
}

describe('决策日志 · 校验与备选解析', () => {
  it('必填齐全时通过', () => {
    expect(validateDecision(draft()).ok).toBe(true)
  })

  it('缺情境 / 选择 / 理由 / 预期各自拒绝，且给出具体原因', () => {
    expect(validateDecision(draft({ situation: '  ' }))).toEqual({ ok: false, error: expect.stringContaining('情境') })
    expect(validateDecision(draft({ chosen: '' }))).toEqual({ ok: false, error: expect.stringContaining('最终选了') })
    expect(validateDecision(draft({ reason: '' }))).toEqual({ ok: false, error: expect.stringContaining('为什么') })
    expect(validateDecision(draft({ expectation: '' }))).toEqual({ ok: false, error: expect.stringContaining('预期') })
  })

  it('置信度越界（0 / 6 / 小数）拒绝，边界 1 与 5 通过', () => {
    expect(validateDecision(draft({ confidence: 0 })).ok).toBe(false)
    expect(validateDecision(draft({ confidence: 6 })).ok).toBe(false)
    expect(validateDecision(draft({ confidence: 3.5 })).ok).toBe(false)
    expect(validateDecision(draft({ confidence: 1 })).ok).toBe(true)
    expect(validateDecision(draft({ confidence: 5 })).ok).toBe(true)
  })

  it('超长情境拒绝（500 字上限）', () => {
    expect(validateDecision(draft({ situation: '长'.repeat(501) })).ok).toBe(false)
    expect(validateDecision(draft({ situation: '长'.repeat(500) })).ok).toBe(true)
  })

  it('备选文本支持换行与多种分隔符，去重并限 8 条', () => {
    expect(parseOptions('接下\n推掉，再谈;搁置、回头')).toEqual(['接下', '推掉', '再谈', '搁置', '回头'])
    expect(parseOptions('A\nA\nB')).toEqual(['A', 'B'])
    expect(parseOptions(Array.from({ length: 20 }, (_, i) => `o${i}`).join(','))).toHaveLength(8)
    expect(parseOptions('   ')).toEqual([])
  })
})

describe('决策日志 · 摘要（只计数，不评判）', () => {
  it('空库全 0', () => {
    const s = summarizeDecisions([])
    expect(s).toMatchObject({ total: 0, pending: 0, settled: 0 })
    expect(s.matched).toEqual({ yes: 0, partial: 0, no: 0 })
    expect(s.byConfidence).toEqual([])
  })

  it('区分已回填与待回填', () => {
    const s = summarizeDecisions([entry('a', 3, 'yes'), entry('b', 3, null), entry('c', 5, 'no')])
    expect(s.total).toBe(3)
    expect(s.settled).toBe(2)
    expect(s.pending).toBe(1)
    expect(s.matched).toEqual({ yes: 1, partial: 0, no: 1 })
  })

  it('按置信度分组统计「如其所料」笔数，升序输出', () => {
    const s = summarizeDecisions([
      entry('a', 5, 'yes'),
      entry('b', 5, 'partial'),
      entry('c', 2, 'no'),
      entry('d', 2, 'yes'),
    ])
    expect(s.byConfidence).toEqual([
      { confidence: 2, total: 2, asExpected: 1 },
      { confidence: 5, total: 2, asExpected: 1 },
    ])
  })
})

describe('决策日志 · 单例读写', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    delete store[DECISION_JOURNAL_KEY]
    resetDecisionJournal()
  })

  it('add 落盘 hf:decision_journal（存储单键全量写，须 getKV 读回验证）', () => {
    const { add } = useDecisionJournal()
    const res = add(draft())
    expect(res.ok).toBe(true)
    expect(store[DECISION_JOURNAL_KEY]).toHaveLength(1)
    expect(store[DECISION_JOURNAL_KEY][0].situation).toBe('要不要接下这个外包')
    expect(store[DECISION_JOURNAL_KEY][0].outcome).toBeNull()
  })

  it('add 拒绝非法输入时不写盘', () => {
    const { add, items } = useDecisionJournal()
    const res = add(draft({ situation: '' }))
    expect(res.ok).toBe(false)
    expect(items.value).toHaveLength(0)
    expect(store[DECISION_JOURNAL_KEY]).toBeUndefined()
  })

  it('load 读回既有记录', () => {
    store[DECISION_JOURNAL_KEY] = [entry('x', 3, null)]
    const { items, load } = useDecisionJournal()
    load()
    expect(items.value).toHaveLength(1)
    expect(items.value[0].id).toBe('x')
  })

  it('settle 回填结果并可再次修正', () => {
    const { add, settle, items } = useDecisionJournal()
    const res = add(draft())
    if (!res.ok) throw new Error('add 失败')
    expect(settle(res.id, '对方另找了人，节奏保住', 'yes')).toBe(true)
    expect(items.value[0].outcome?.matched).toBe('yes')

    expect(settle(res.id, '其实拖了三周才交接', 'partial')).toBe(true)
    expect(items.value[0].outcome?.matched).toBe('partial')
    expect(items.value[0].outcome?.actual).toBe('其实拖了三周才交接')
  })

  it('settle 空文本或不存在 id 返回 false，不污染数据', () => {
    const { add, settle } = useDecisionJournal()
    const res = add(draft())
    if (!res.ok) throw new Error('add 失败')
    expect(settle(res.id, '   ', 'yes')).toBe(false)
    expect(settle('不存在', '后来', 'yes')).toBe(false)
    expect(store[DECISION_JOURNAL_KEY][0].outcome).toBeNull()
  })

  it('remove 删除指定条目，未知 id 返回 false', () => {
    const { add, remove, items } = useDecisionJournal()
    const a = add(draft())
    if (!a.ok) throw new Error('add 失败')
    expect(remove('不存在')).toBe(false)
    expect(remove(a.id)).toBe(true)
    expect(items.value).toHaveLength(0)
  })

  it('summary 随写入联动（computed 依赖在 getter 内建立）', () => {
    const { add, summary } = useDecisionJournal()
    expect(summary.value.total).toBe(0)
    add(draft())
    expect(summary.value.total).toBe(1)
    expect(summary.value.pending).toBe(1)
  })
})

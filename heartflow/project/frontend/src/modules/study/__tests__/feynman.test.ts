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
  useFeynman,
  resetFeynman,
  validateFeynmanNote,
  summarizeFeynman,
  FEYNMAN_NOTES_KEY,
  type FeynmanNote,
} from '../feynman'

function note(id: string, over: Partial<FeynmanNote> = {}): FeynmanNote {
  return {
    id,
    at: '2026-10-01T09:00:00.000Z',
    updatedAt: '2026-10-01T09:00:00.000Z',
    concept: '什么是熵',
    explanation: '混乱程度的度量',
    stuck: [],
    simplified: '',
    ...over,
  }
}

describe('费曼技巧 · 校验', () => {
  it('概念 + 复述齐备时通过', () => {
    expect(validateFeynmanNote('什么是熵', '混乱程度的度量').ok).toBe(true)
  })

  it('缺概念 / 缺复述各自拒绝并说明原因', () => {
    expect(validateFeynmanNote('  ', '讲了')).toEqual({ ok: false, error: expect.stringContaining('概念') })
    expect(validateFeynmanNote('熵', '   ')).toEqual({ ok: false, error: expect.stringContaining('讲一遍') })
  })

  it('概念超 100 字 / 复述超 2000 字拒绝，边界值通过', () => {
    expect(validateFeynmanNote('长'.repeat(101), '讲了').ok).toBe(false)
    expect(validateFeynmanNote('长'.repeat(100), '讲了').ok).toBe(true)
    expect(validateFeynmanNote('熵', '长'.repeat(2001)).ok).toBe(false)
    expect(validateFeynmanNote('熵', '长'.repeat(2000)).ok).toBe(true)
  })
})

describe('费曼技巧 · 摘要（只计数，不评判）', () => {
  it('空库全 0', () => {
    expect(summarizeFeynman([])).toEqual({ notes: 0, stuckTotal: 0, stuckResolved: 0, simplifiedCount: 0 })
  })

  it('统计卡点总数 / 已回补数 / 写过更简版本的笔记数', () => {
    const s = summarizeFeynman([
      note('a', {
        stuck: [
          { id: 's1', text: '为什么不可逆', resolved: true },
          { id: 's2', text: '和信息的关系', resolved: false },
        ],
        simplified: '越乱熵越大',
      }),
      note('b', { stuck: [{ id: 's3', text: '卡点', resolved: true }] }),
    ])
    expect(s.notes).toBe(2)
    expect(s.stuckTotal).toBe(3)
    expect(s.stuckResolved).toBe(2)
    expect(s.simplifiedCount).toBe(1)
  })

  it('空白简化版不算写过', () => {
    const s = summarizeFeynman([note('a', { simplified: '   ' })])
    expect(s.simplifiedCount).toBe(0)
  })
})

describe('费曼技巧 · 单例读写', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    delete store[FEYNMAN_NOTES_KEY]
    resetFeynman()
  })

  it('add 落盘 hf:feynman_notes（存储单键全量写，须 getKV 读回验证）', () => {
    const { add } = useFeynman()
    const res = add('什么是熵', '混乱程度的度量')
    expect(res.ok).toBe(true)
    expect(store[FEYNMAN_NOTES_KEY]).toHaveLength(1)
    expect(store[FEYNMAN_NOTES_KEY][0].concept).toBe('什么是熵')
    expect(store[FEYNMAN_NOTES_KEY][0].stuck).toEqual([])
  })

  it('add 拒绝非法输入时不写盘', () => {
    const { add, items } = useFeynman()
    expect(add('', '讲了').ok).toBe(false)
    expect(items.value).toHaveLength(0)
    expect(store[FEYNMAN_NOTES_KEY]).toBeUndefined()
  })

  it('load 读回既有笔记', () => {
    store[FEYNMAN_NOTES_KEY] = [note('x')]
    const { items, load } = useFeynman()
    load()
    expect(items.value).toHaveLength(1)
    expect(items.value[0].id).toBe('x')
  })

  it('addStuck 记录卡点，默认未回补；空文本与未知笔记被拒', () => {
    const { add, addStuck, items } = useFeynman()
    const res = add('什么是熵', '混乱程度的度量')
    if (!res.ok) throw new Error('add 失败')
    expect(addStuck(res.id, '   ').ok).toBe(false)
    expect(addStuck('不存在', '卡点').ok).toBe(false)
    expect(addStuck(res.id, '为什么不可逆').ok).toBe(true)
    expect(items.value[0].stuck).toHaveLength(1)
    expect(items.value[0].stuck[0].resolved).toBe(false)
  })

  it('卡点上限 20 个', () => {
    const { add, addStuck } = useFeynman()
    const res = add('概念', '复述')
    if (!res.ok) throw new Error('add 失败')
    for (let i = 0; i < 20; i++) expect(addStuck(res.id, `卡点 ${i}`).ok).toBe(true)
    expect(addStuck(res.id, '第 21 个').ok).toBe(false)
  })

  it('toggleStuck 在已回补 / 未回补之间切换', () => {
    const { add, addStuck, toggleStuck, items } = useFeynman()
    const res = add('概念', '复述')
    if (!res.ok) throw new Error('add 失败')
    const s = addStuck(res.id, '卡点')
    if (!s.ok) throw new Error('addStuck 失败')
    expect(toggleStuck(res.id, s.stuckId)).toBe(true)
    expect(items.value[0].stuck[0].resolved).toBe(true)
    expect(toggleStuck(res.id, s.stuckId)).toBe(true)
    expect(items.value[0].stuck[0].resolved).toBe(false)
    expect(toggleStuck('不存在', s.stuckId)).toBe(false)
    // 笔记存在但卡点不存在 —— 不能「假装成功」
    expect(toggleStuck(res.id, '不存在的卡点')).toBe(false)
  })

  it('removeStuck 删除指定卡点；setSimplified 写入更简版本', () => {
    const { add, addStuck, removeStuck, setSimplified, items } = useFeynman()
    const res = add('概念', '复述')
    if (!res.ok) throw new Error('add 失败')
    const s = addStuck(res.id, '卡点')
    if (!s.ok) throw new Error('addStuck 失败')
    expect(removeStuck(res.id, s.stuckId)).toBe(true)
    expect(items.value[0].stuck).toHaveLength(0)
    expect(removeStuck(res.id, s.stuckId)).toBe(false)

    expect(setSimplified(res.id, '越乱熵越大')).toBe(true)
    expect(items.value[0].simplified).toBe('越乱熵越大')
    expect(setSimplified('不存在', 'x')).toBe(false)
  })

  it('remove 删除整条笔记，未知 id 返回 false', () => {
    const { add, remove, items } = useFeynman()
    const res = add('概念', '复述')
    if (!res.ok) throw new Error('add 失败')
    expect(remove('不存在')).toBe(false)
    expect(remove(res.id)).toBe(true)
    expect(items.value).toHaveLength(0)
  })

  it('summary 随写入联动（computed 依赖在 getter 内建立）', () => {
    const { add, summary } = useFeynman()
    expect(summary.value.notes).toBe(0)
    add('概念', '复述')
    expect(summary.value.notes).toBe(1)
  })
})

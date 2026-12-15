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
  useCbtRecords,
  makeThoughtRecord,
  hasContent,
  recordMoodDiff,
  CBT_RECORDS_KEY,
  THOUGHT_KIND_LABELS,
  type ThoughtRecord,
} from '../cbt-record'

function filled(id = 'c1'): ThoughtRecord {
  const r = makeThoughtRecord(id, '2026-12-14T00:00:00.000Z')
  r.trigger = '同事说我没干活'
  r.automaticThought = '我确实没用'
  r.evidenceFor = '这周有两件事延期'
  r.evidenceAgainst = '上周按时交付了三件'
  r.thoughtKinds = ['judgment']
  r.balancedThought = '延期不等于没用'
  return r
}

describe('cbt-record 数据层', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    store[CBT_RECORDS_KEY] = []
    useCbtRecords().load()
  })

  it('makeThoughtRecord 全字段留白，不预填标准答案', () => {
    const r = makeThoughtRecord('x', '2026-12-14T00:00:00.000Z')
    expect(r.trigger).toBe('')
    expect(r.automaticThought).toBe('')
    expect(r.balancedThought).toBe('')
    expect(r.thoughtKinds).toEqual([])
    expect(r.moodAfter).toBeNull()
  })

  it('hasContent 空记录判 false，填写后判 true', () => {
    expect(hasContent(makeThoughtRecord('e', 't'))).toBe(false)
    expect(hasContent(filled())).toBe(true)
  })

  it('recordMoodDiff 未复测返回 null，不推测', () => {
    expect(recordMoodDiff(filled())).toBeNull()
  })

  it('recordMoodDiff 复测后返回事实差值', () => {
    const r = filled()
    r.moodBefore = { energy: 2, pleasantness: 2, intensity: 5, emotionType: 'anxious', bodyTags: ['肩颈紧'] }
    r.moodAfter = { energy: 3, pleasantness: 3, intensity: 3, emotionType: 'calm', bodyTags: ['胸口松'] }
    const d = recordMoodDiff(r)!
    expect(d.intensityDelta).toBe(-2)
    expect(d.emotionChanged).toBe(true)
    expect(d.gentleFacts.some(f => f.includes('强度'))).toBe(true)
  })

  it('add 拒绝空记录，接受有内容记录', () => {
    const api = useCbtRecords()
    expect(api.add(makeThoughtRecord('empty', 't'))).toBe(false)
    expect(api.records.value).toHaveLength(0)
    expect(api.add(filled())).toBe(true)
    expect(api.records.value).toHaveLength(1)
  })

  it('add 写入本地 KV，remove 删除', () => {
    const api = useCbtRecords()
    api.add(filled('a'))
    expect(store[CBT_RECORDS_KEY]).toHaveLength(1)
    api.remove('a')
    expect(store[CBT_RECORDS_KEY]).toHaveLength(0)
  })

  it('load 缺失键回退空数组', () => {
    delete store[CBT_RECORDS_KEY]
    const api = useCbtRecords()
    api.load()
    expect(api.records.value).toEqual([])
  })

  it('三分类标签齐全（事实/主观评价/猜测）', () => {
    expect(THOUGHT_KIND_LABELS.fact).toBe('事实')
    expect(THOUGHT_KIND_LABELS.judgment).toBe('主观评价')
    expect(THOUGHT_KIND_LABELS.guess).toBe('猜测')
  })
})

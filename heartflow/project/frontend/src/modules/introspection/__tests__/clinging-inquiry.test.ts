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
  useClingingRecords,
  makeClingingRecord,
  hasContent,
  recordMoodDiff,
  CLINGING_RECORDS_KEY,
  DRIVE_KINDS,
  DRIVE_KIND_LABELS,
  type ClingingRecord,
} from '../clinging-inquiry'

function filled(id = 'c1'): ClingingRecord {
  const r = makeClingingRecord(id, '2026-12-14T00:00:00.000Z')
  r.object = '我必须被所有人认可'
  r.form = '反复回想那句评价，睡前停不下来'
  r.protection = '怕被当成没用的人'
  r.drives = ['recognition', 'selfworth']
  r.origin = '大概从去年那次被当众批评开始'
  r.cost = '睡不好，做事先看别人脸色'
  r.observation = '我注意到我有一个执着是"必须被认可"，它不是我，只是我此刻抓着的东西。'
  return r
}

describe('clinging-inquiry 数据层', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    store[CLINGING_RECORDS_KEY] = []
    useClingingRecords().load()
  })

  it('makeClingingRecord 全字段留白，不预填动机判断', () => {
    const r = makeClingingRecord('x', '2026-12-14T00:00:00.000Z')
    expect(r.object).toBe('')
    expect(r.protection).toBe('')
    expect(r.drives).toEqual([])
    expect(r.driveOther).toBe('')
    expect(r.observation).toBe('')
    expect(r.moodAfter).toBeNull()
  })

  it('hasContent 空记录判 false，填写后判 true', () => {
    expect(hasContent(makeClingingRecord('e', 't'))).toBe(false)
    expect(hasContent(filled())).toBe(true)
  })

  it('hasContent 只勾了驱动力也算有内容', () => {
    const r = makeClingingRecord('d', 't')
    r.drives = ['security']
    expect(hasContent(r)).toBe(true)
  })

  it('recordMoodDiff 未复测返回 null，不推测', () => {
    expect(recordMoodDiff(filled())).toBeNull()
  })

  it('recordMoodDiff 复测后返回事实差值', () => {
    const r = filled()
    r.moodBefore = { energy: 2, pleasantness: 2, intensity: 6, emotionType: 'anxious', bodyTags: ['胸口紧'] }
    r.moodAfter = { energy: 3, pleasantness: 3, intensity: 3, emotionType: 'calm', bodyTags: [] }
    const d = recordMoodDiff(r)!
    expect(d.intensityDelta).toBe(-3)
    expect(d.emotionChanged).toBe(true)
  })

  it('add 拒绝空记录，接受有内容记录', () => {
    const api = useClingingRecords()
    expect(api.add(makeClingingRecord('empty', 't'))).toBe(false)
    expect(api.records.value).toHaveLength(0)
    expect(api.add(filled())).toBe(true)
    expect(api.records.value).toHaveLength(1)
  })

  it('add 写入本地 KV，remove 删除', () => {
    const api = useClingingRecords()
    api.add(filled('a'))
    expect(store[CLINGING_RECORDS_KEY]).toHaveLength(1)
    api.remove('a')
    expect(store[CLINGING_RECORDS_KEY]).toHaveLength(0)
  })

  it('load 缺失键回退空数组', () => {
    delete store[CLINGING_RECORDS_KEY]
    const api = useClingingRecords()
    api.load()
    expect(api.records.value).toEqual([])
  })

  it('驱动力分类齐全且含 other 自填项（系统不替用户判定动机）', () => {
    expect(DRIVE_KINDS).toContain('security')
    expect(DRIVE_KINDS).toContain('other')
    expect(DRIVE_KIND_LABELS.other).toContain('自己写')
  })
})

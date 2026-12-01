// 个人文明收藏 · 根系收录闭环：entryIds 派生 entryCount、幂等、删除级联清理
import { describe, expect, it, vi, beforeEach } from 'vitest'

const { kvStore, clearKV } = vi.hoisted(() => {
  const kvStore = new Map<string, any>()
  return { kvStore, clearKV: () => kvStore.clear() }
})
vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: vi.fn((key: string, def: any) => kvStore.has(key) ? kvStore.get(key) : def),
    setKV: vi.fn((key: string, val: any) => { kvStore.set(key, val) }),
  },
}))

beforeEach(() => {
  clearKV()
  // 模块级单例 ref 跨测试累积，须 reload([]) 归零（真机只加载一次，此乃测试 fixture 必需）
  useTraditions().reload()
})

import { useTraditions } from '../index'

function entry(id: string) {
  return {
    id,
    name: `根系${id}`,
    category: 'handicraft' as const,
    region: '江南',
    description: '',
    steps: [],
    materials: [],
    meanings: [],
    tags: [],
    endangered: false,
    recordedAt: new Date().toISOString(),
    lastPracticedAt: undefined,
    practiceCount: 0,
    source: 'personal' as const,
    mediaUrls: [],
    inheritor: undefined,
  }
}

describe('文明收藏 · 根系收录闭环', () => {
  it('创建收藏无 entryIds 时 entryCount=0，旧数据兼容', () => {
    const t = useTraditions()
    const m = t.createMirror('切片', '江南', '清末', '描述', [], false)
    expect(m.entryCount).toBe(0)
    expect(m.entryIds).toBeUndefined()
  })

  it('收录根系后 entryCount 由 entryIds 派生；重复收录幂等', () => {
    const t = useTraditions()
    t.createEntry(entry('e1'))
    t.createEntry(entry('e2'))
    const m = t.createMirror('切片', '江南', '清末', '描述', [], false)
    expect(t.linkEntryToMirror(m.id, 'e1')).toBe(true)
    expect(t.mirrors.value[0].entryIds).toEqual(['e1'])
    expect(t.mirrors.value[0].entryCount).toBe(1)
    t.linkEntryToMirror(m.id, 'e1')
    expect(t.mirrors.value[0].entryIds).toEqual(['e1'])
    t.linkEntryToMirror(m.id, 'e2')
    expect(t.mirrors.value[0].entryCount).toBe(2)
    // 落盘回读
    expect(kvStore.get('hf:civilization_mirrors')[0].entryCount).toBe(2)
  })

  it('取消收录后 entryCount 回落', () => {
    const t = useTraditions()
    t.createEntry(entry('e1'))
    const m = t.createMirror('切片', '江南', '清末', '描述', [], false)
    t.linkEntryToMirror(m.id, 'e1')
    expect(t.unlinkEntryFromMirror(m.id, 'e1')).toBe(true)
    expect(t.mirrors.value[0].entryIds).toEqual([])
    expect(t.mirrors.value[0].entryCount).toBe(0)
  })

  it('删除根系级联清理所有收藏的 entryIds，不留悬空引用', () => {
    const t = useTraditions()
    t.createEntry(entry('e1'))
    t.createEntry(entry('e2'))
    const m1 = t.createMirror('甲', '江南', '', '', [], false)
    const m2 = t.createMirror('乙', '江南', '', '', [], false)
    t.linkEntryToMirror(m1.id, 'e1')
    t.linkEntryToMirror(m1.id, 'e2')
    t.linkEntryToMirror(m2.id, 'e1')
    t.removeEntry('e1')
    expect(t.mirrors.value.find(m => m.id === m1.id)!.entryIds).toEqual(['e2'])
    expect(t.mirrors.value.find(m => m.id === m1.id)!.entryCount).toBe(1)
    expect(t.mirrors.value.find(m => m.id === m2.id)!.entryIds).toEqual([])
  })

  it('非法 mirror/entry id 返回 false 且不写', () => {
    const t = useTraditions()
    t.createEntry(entry('e1'))
    expect(t.linkEntryToMirror('no-mirror', 'e1')).toBe(false)
    const m = t.createMirror('切片', '', '', '', [], false)
    expect(t.linkEntryToMirror(m.id, 'no-entry')).toBe(false)
  })
})

// ============================================================
// 师徒关系 store CRUD 测试
// 添加 / 删除 / 读取 / 持久化 / 级联清理 / 空姓名拒绝 / fail-soft 迁移
// ============================================================
import { describe, expect, it, vi, beforeEach } from 'vitest'

const { kvStore, clearKV } = vi.hoisted(() => {
  const kvStore = new Map<string, any>()
  return { kvStore, clearKV: () => kvStore.clear() }
})

vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: vi.fn((key: string, defaultValue: any) => kvStore.has(key) ? kvStore.get(key) : defaultValue),
    setKV: vi.fn((key: string, value: any) => { kvStore.set(key, value) }),
  },
}))

function makeEntry(overrides: Record<string, any> = {}) {
  return {
    name: '苏绣', category: 'handicraft', region: '江南', description: '',
    steps: [], materials: [], meanings: [], tags: [], endangered: false,
    source: 'personal', mediaUrls: [], ...overrides,
  }
}

describe('师徒关系 store CRUD', () => {
  let useTraditions: any
  beforeEach(async () => {
    clearKV()
    vi.resetModules()
    useTraditions = (await import('../index')).useTraditions
    await Promise.resolve()
  })

  it('addLineage 添加师徒边并落盘', () => {
    const t = useTraditions()
    const e = t.createEntry(makeEntry())
    const link = t.addLineage(e.id, '张师傅', '李徒弟')
    expect(link).toBeTruthy()
    expect(link.fromName).toBe('张师傅')
    expect(link.toName).toBe('李徒弟')
    expect(t.getLineage(e.id)).toHaveLength(1)
    expect(kvStore.get('hf:folklore_entries')[0].lineage).toHaveLength(1)
  })

  it('addLineage 姓名去空白', () => {
    const t = useTraditions()
    const e = t.createEntry(makeEntry())
    const link = t.addLineage(e.id, '  张师傅  ', ' 李徒弟 ')
    expect(link.fromName).toBe('张师傅')
    expect(link.toName).toBe('李徒弟')
  })

  it('addLineage 空姓名拒绝，不落盘', () => {
    const t = useTraditions()
    const e = t.createEntry(makeEntry())
    expect(t.addLineage(e.id, '', '李徒弟')).toBeNull()
    expect(t.addLineage(e.id, '张师傅', '  ')).toBeNull()
    expect(t.getLineage(e.id)).toEqual([])
  })

  it('addLineage 不存在的条目返回 null', () => {
    const t = useTraditions()
    expect(t.addLineage('missing', '张师傅', '李徒弟')).toBeNull()
  })

  it('removeLineage 删除指定边', () => {
    const t = useTraditions()
    const e = t.createEntry(makeEntry())
    const l1 = t.addLineage(e.id, '张师傅', '李徒弟')
    const l2 = t.addLineage(e.id, '李徒弟', '王小徒')
    expect(t.removeLineage(e.id, l1.id)).toBe(true)
    expect(t.getLineage(e.id).map((l: any) => l.id)).toEqual([l2.id])
  })

  it('removeLineage 不存在的边返回 false', () => {
    const t = useTraditions()
    const e = t.createEntry(makeEntry())
    expect(t.removeLineage(e.id, 'no-such-link')).toBe(false)
    expect(t.removeLineage('missing', 'x')).toBe(false)
  })

  it('getLineage 缺省空数组，不修改原数据', () => {
    const t = useTraditions()
    const e = t.createEntry(makeEntry())
    expect(t.getLineage(e.id)).toEqual([])
    expect(e.lineage).toBeUndefined()
  })

  it('removeEntry 级联清理师徒边（无悬空 id）', () => {
    const t = useTraditions()
    const e = t.createEntry(makeEntry())
    t.addLineage(e.id, '张师傅', '李徒弟')
    expect(kvStore.get('hf:folklore_entries')[0].lineage).toHaveLength(1)
    t.removeEntry(e.id)
    expect(kvStore.get('hf:folklore_entries')).toHaveLength(0)
  })

  it('fail-soft：旧数据无 lineage 字段也能添加', async () => {
    kvStore.set('hf:folklore_entries', [{
      ...makeEntry({ id: 'legacy_1' }),
      id: 'legacy_1', recordedAt: 'x', practiceCount: 0,
    }])
    vi.resetModules()
    const t2 = (await import('../index')).useTraditions()
    const link = t2.addLineage('legacy_1', '张师傅', '李徒弟')
    expect(link).toBeTruthy()
    expect(t2.getLineage('legacy_1')).toHaveLength(1)
  })
})

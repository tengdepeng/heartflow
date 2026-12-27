import { describe, it, expect, beforeEach } from 'vitest'
import { useCoordIgnore, KEY } from '../coord-ignore'

async function disk(): Promise<unknown> {
  const { storage } = await import('../../../engine/storage')
  return storage.getKV(KEY, [])
}

describe('坐标补全 · 不再提示标记', () => {
  beforeEach(async () => {
    const core = await import('../../../engine/storage/core')
    await core.flushStorage()
    localStorage.clear()
    core.invalidateCache()
    useCoordIgnore().load()
  })

  it('默认空：load 后不影响任何地点', async () => {
    const m = useCoordIgnore()
    expect(m.ignoredIds.value).toEqual([])
    expect(m.isIgnored('x')).toBe(false)
  })

  it('标记后落盘，重新 load 仍在；可单个恢复', async () => {
    const m = useCoordIgnore()
    m.add(['a', 'b', 'a'])
    expect(m.ignoredIds.value).toEqual(['a', 'b'])
    expect(await disk()).toEqual(['a', 'b'])

    m.load()
    expect(m.ignoredIds.value).toEqual(['a', 'b'])
    expect(m.isIgnored('b')).toBe(true)

    m.remove('a')
    expect(m.ignoredIds.value).toEqual(['b'])
    expect(await disk()).toEqual(['b'])
    expect(m.isIgnored('a')).toBe(false)
    m.remove('not-exist')
    expect(await disk()).toEqual(['b'])
  })

  it('clear 一次清空；重复 add 不产生多余写入', async () => {
    const m = useCoordIgnore()
    m.add('a')
    m.add('a')
    expect(await disk()).toEqual(['a'])
    m.clear()
    expect(m.ignoredIds.value).toEqual([])
    expect(await disk()).toEqual([])
    m.clear()
    expect(await disk()).toEqual([])
  })

  it('存储被写脏成非数组时 fail-soft 归空', async () => {
    const { storage } = await import('../../../engine/storage')
    storage.setKV(KEY, { oops: true })
    const m = useCoordIgnore()
    m.load()
    expect(m.ignoredIds.value).toEqual([])
  })
})

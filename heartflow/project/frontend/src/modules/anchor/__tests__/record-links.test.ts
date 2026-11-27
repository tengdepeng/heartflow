// ============================================================
// T5-5 · 三类记录双向引用（record-links）纯函数单测
// 全部同步 / fail-soft / 零网络；KV 存于 heartflow:storage 的 kvStore
// ============================================================
import { beforeEach, describe, expect, it } from 'vitest'
import { createMockStorage } from '../../../engine/storage/__tests__/test-utils'
import { flushStorage, invalidateCache } from '../../../engine/storage/core'
import { setKV } from '../../../engine/storage/kv'
import {
  RECORD_LINKS_KEY,
  addRecordLink,
  hasLink,
  linksOf,
  photoRecordId,
  pruneRecordLinks,
  relatedOf,
  removeRecordLink,
  type IRecordRef,
} from '../record-links'

const photo = (id: string): IRecordRef => ({ kind: 'photo', id })
const journal = (id: string): IRecordRef => ({ kind: 'journal', id })
const note = (id: string): IRecordRef => ({ kind: 'note', id })

beforeEach(async () => {
  // 先把上一个测试防抖窗口内的 pending 落盘到旧 mock，
  // 否则新 mock 在首次 load 时会被旧 pending 覆盖（存储层 load 先 flush 的设计）
  await flushStorage()
  const mock = createMockStorage()
  mock.setItem('heartflow:storage', JSON.stringify({
    version: 10, kvStore: {}, sessions: [], crystals: [],
  }))
  ;(globalThis as any).localStorage = mock
  invalidateCache()
})

describe('T5-5 · addRecordLink', () => {
  it('拒绝自连与重复边，无向去重（A→B 与 B→A 视为同一条）', () => {
    const a = photo('p1')
    const b = journal('j1')
    const id = addRecordLink(a, b)
    expect(id).toBeTruthy()
    expect(linksOf(a)).toHaveLength(1)

    expect(addRecordLink(a, b)).toBe('')
    expect(addRecordLink(b, a)).toBe('')
    expect(addRecordLink(a, a)).toBe('')
    expect(addRecordLink(a, photo('p1'))).toBe('')
    expect(linksOf(a)).toHaveLength(1)
  })

  it('非法 ref（空 id / 未知 kind）fail-soft 返回空串', () => {
    expect(addRecordLink(photo(''), journal('j1'))).toBe('')
    expect(addRecordLink({ kind: 'ghost' as any, id: 'x' }, note('n1'))).toBe('')
    expect(linksOf(photo('p1'))).toHaveLength(0)
  })
})

describe('T5-5 · linksOf / hasLink / relatedOf 双向', () => {
  it('from 或 to 命中都返回该边，取对端去重的 relatedOf', () => {
    const a = photo('p1')
    const b = journal('j1')
    const c = note('n1')
    addRecordLink(a, b)
    addRecordLink(a, c)

    expect(linksOf(b)).toHaveLength(1)
    expect(linksOf(c)).toHaveLength(1)
    expect(linksOf(photo('missing'))).toHaveLength(0)

    expect(hasLink(b, a)).toBe(true)
    expect(hasLink(b, c)).toBe(false)

    const rel = relatedOf(a)
    expect(rel).toHaveLength(2)
    expect(rel).toEqual(expect.arrayContaining([b, c]))
  })

  it('脏 KV 里的重复边在 relatedOf 也被去重', () => {
    setKV(RECORD_LINKS_KEY, [
      { id: 'l1', from: photo('p1'), to: note('n1'), createdAt: '2026-01-01' },
      { id: 'l2', from: note('n1'), to: photo('p1'), createdAt: '2026-01-01' },
    ])
    expect(relatedOf(photo('p1'))).toEqual([note('n1')])
  })

  it('removeRecordLink 删除后双向都消失', () => {
    const a = photo('p1')
    const b = journal('j1')
    const id = addRecordLink(a, b)
    expect(removeRecordLink(id)).toBe(true)
    expect(removeRecordLink(id)).toBe(false)
    expect(linksOf(a)).toHaveLength(0)
    expect(linksOf(b)).toHaveLength(0)
  })
})

describe('T5-5 · pruneRecordLinks 按类型清理', () => {
  it('只清理提供了存活集且已失效的边，不误删其它类型', () => {
    addRecordLink(photo('p1'), journal('j1'))
    addRecordLink(photo('p2'), note('n1'))
    addRecordLink(journal('j1'), note('n1'))

    const removed = pruneRecordLinks({ photoIds: new Set(['p1']) })
    expect(removed).toBe(1)
    expect(hasLink(photo('p1'), journal('j1'))).toBe(true)
    expect(hasLink(photo('p2'), note('n1'))).toBe(false)
    // journal / note 未提供存活集 ⇒ 这条边不动
    expect(hasLink(journal('j1'), note('n1'))).toBe(true)
  })

  it('某类型存活集为空集 ⇒ 该类型所有边清空，其它类型保留', () => {
    addRecordLink(note('n1'), journal('j1'))
    addRecordLink(photo('p1'), journal('j1'))
    expect(pruneRecordLinks({ noteIds: new Set() })).toBe(1)
    expect(hasLink(note('n1'), journal('j1'))).toBe(false)
    expect(hasLink(photo('p1'), journal('j1'))).toBe(true)
  })
})

describe('T5-5 · photoRecordId', () => {
  it('相同 imageKey 恒定、不同 imageKey / 日期不同，且是短键', () => {
    const key = 'data:image/png;base64,AAAA...很长的 dataURL'
    expect(photoRecordId('2026-01-01', key)).toBe(photoRecordId('2026-01-01', key))
    expect(photoRecordId('2026-01-01', key)).not.toBe(photoRecordId('2026-01-01', key + 'B'))
    expect(photoRecordId('2026-01-01', key)).not.toBe(photoRecordId('2026-01-02', key))
    expect(photoRecordId('2026-01-01', key).length).toBeLessThan(64)
  })

  it('抗下标漂移：删改前后同一张图的 id 不变', () => {
    const imgA = 'IMG_A'
    const imgB = 'IMG_B'
    const before = [imgA, imgB]
    const after = [imgB, imgA] // 删 A 再重排后，A 从下标 0 漂到 1
    const idBefore = photoRecordId('2026-08-20', before[0])
    const idAfter = photoRecordId('2026-08-20', after[1])
    expect(idAfter).toBe(idBefore)
  })
})

describe('T5-5 · 脏数据 fail-soft 与落盘读回', () => {
  it('非法边整条过滤，合法边照常可读', () => {
    setKV(RECORD_LINKS_KEY, [
      { id: 'ok', from: photo('p1'), to: note('n1'), createdAt: '2026-01-01' },
      { id: 'bad-kind', from: { kind: 'ghost', id: 'p1' }, to: note('n1'), createdAt: 'x' },
      { id: 'bad-id', from: photo(''), to: note('n1'), createdAt: 'x' },
      { id: 'bad-to', from: photo('p1'), to: {}, createdAt: 'x' },
      null, 42, 'x', { junk: true },
    ])
    expect(linksOf(photo('p1'))).toHaveLength(1)
    expect(relatedOf(photo('p1'))).toEqual([note('n1')])
    expect(removeRecordLink('bad-kind')).toBe(false)
  })

  it('存储被写脏成非数组 ⇒ 返回空，不抛错', () => {
    setKV(RECORD_LINKS_KEY, { junk: true } as any)
    expect(linksOf(photo('p1'))).toEqual([])
    expect(hasLink(photo('p1'), note('n1'))).toBe(false)
  })

  it('flushStorage 后清缓存重读，关联仍在', async () => {
    addRecordLink(photo('p1'), journal('j1'))
    await flushStorage()
    invalidateCache()
    expect(hasLink(photo('p1'), journal('j1'))).toBe(true)
    expect(linksOf(photo('p1'))).toHaveLength(1)
  })
})

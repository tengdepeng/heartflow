// ============================================================
// 思绪书房模块 · 测试
// ============================================================

import { describe, expect, it, beforeEach, vi } from 'vitest'
import { createMockStorage } from '../../../engine/storage/__tests__/test-utils'
import type { Note } from '../types'

describe('study 模块', () => {
  beforeEach(async () => {
    // useStudy holds module-level refs: flush, then reset the module graph.
    const prior = await import('../../../engine/storage/core')
    await prior.flushStorage()
    vi.resetModules()
    ;(globalThis as any).localStorage = createMockStorage()
    const freshCore = await import('../../../engine/storage/core')
    freshCore.invalidateCache()
  })

  async function fresh() {
    const mod = await import('../index')
    const api = mod.useStudy()
    api.load()
    return api
  }

  it('导出 useStudy 函数', async () => {
    const mod = await import('../index')
    expect(typeof mod.useStudy).toBe('function')
  })

  it('useStudy 返回预期 API', async () => {
    const api = await fresh()
    expect(api.notes).toBeDefined()
    expect(api.allTags).toBeDefined()
    expect(typeof api.create).toBe('function')
    expect(typeof api.update).toBe('function')
    expect(typeof api.remove).toBe('function')
    expect(typeof api.byTag).toBe('function')
  })

  it('create 创建笔记', async () => {
    const api = await fresh()
    const note = api.create('测试笔记', '这是内容', ['tag1'])
    expect(note.title).toBe('测试笔记')
    expect(note.content).toBe('这是内容')
    expect(note.tags).toEqual(['tag1'])
    expect(note.id).toBeTruthy()
  })

  it('create 多条笔记', async () => {
    const api = await fresh()
    api.create('笔记1', '内容1')
    api.create('笔记2', '内容2')
    expect(api.notes.value).toHaveLength(2)
  })

  it('update 更新笔记', async () => {
    const api = await fresh()
    const note = api.create('原标题', '原内容')
    api.update(note.id, { title: '新标题', content: '新内容' })
    const updated = api.notes.value.find(n => n.id === note.id)
    expect(updated?.title).toBe('新标题')
    expect(updated?.content).toBe('新内容')
  })

  it('remove 删除笔记', async () => {
    const api = await fresh()
    const note = api.create('待删除', '内容')
    api.remove(note.id)
    expect(api.notes.value).toHaveLength(0)
  })

  it('allTags 收集所有标签', async () => {
    const api = await fresh()
    api.create('笔记1', '内容', ['tag1', 'tag2'])
    api.create('笔记2', '内容', ['tag2', 'tag3'])
    expect(api.allTags.value).toEqual(['tag1', 'tag2', 'tag3'])
  })

  it('byTag 按标签筛选', async () => {
    const api = await fresh()
    api.create('笔记1', '内容', ['tag1'])
    api.create('笔记2', '内容', ['tag2'])
    api.create('笔记3', '内容', ['tag1', 'tag2'])
    const result = api.byTag('tag1')
    expect(result).toHaveLength(2)
    expect(result.map((r: any) => r.title).sort()).toEqual(['笔记1', '笔记3'])
  })

  it('archive 标记笔记为已归档', async () => {
    const api = await fresh()
    const note = api.create('待归档', '内容')
    api.archive(note.id)
    const found = api.notes.value.find((n: any) => n.id === note.id)
    expect(found?.archived).toBe(true)
  })

  it('unarchive 取消归档', async () => {
    const api = await fresh()
    const note = api.create('待归档', '内容')
    api.archive(note.id)
    api.unarchive(note.id)
    const found = api.notes.value.find((n: any) => n.id === note.id)
    expect(found?.archived).toBe(false)
  })

  it('archive 对不存在的 id 安全无操作', async () => {
    const api = await fresh()
    expect(() => api.archive('nope')).not.toThrow()
    expect(() => api.unarchive('nope')).not.toThrow()
  })

  it('create 支持 isAtomic 标记原子笔记', async () => {
    const api = await fresh()
    const note = api.create('原子笔记', '一个想法', [], true)
    expect(note.isAtomic).toBe(true)
    const found = api.notes.value.find((n: any) => n.id === note.id)
    expect(found?.isAtomic).toBe(true)
  })

  it('create 默认非原子', async () => {
    const api = await fresh()
    const note = api.create('普通笔记', '内容')
    expect(note.isAtomic).toBeFalsy()
  })

  it('update 可切换 isAtomic', async () => {
    const api = await fresh()
    const note = api.create('笔记', '内容')
    api.update(note.id, { isAtomic: true })
    const found = api.notes.value.find((n: any) => n.id === note.id)
    expect(found?.isAtomic).toBe(true)
  })
})

// ============================================================
// computeStudyStreak · 连续活跃天数
// ⚠️ 每条用例都用「本地时刻」构造数据（禁用写死 UTC 串），
//    否则在非 UTC+8 的机器上会得出与时区相关的假绿/假红。
// ============================================================
describe('computeStudyStreak', () => {
  /** 构造一条 createdAt/updatedAt 落在「本地 N 天前 hh:mm」的笔记 */
  function noteAt(dayOffset: number, hour = 12, minute = 0, archived = false): Note {
    const d = new Date()
    d.setHours(hour, minute, 0, 0)
    d.setDate(d.getDate() - dayOffset)
    const iso = d.toISOString()
    return {
      id: `n_${dayOffset}_${hour}_${minute}_${archived ? 'a' : 'n'}`,
      title: 't',
      content: 'c',
      tags: [],
      createdAt: iso,
      updatedAt: iso,
      ...(archived ? { archived: true } : {}),
    } as Note
  }

  async function streak(notes: Note[]): Promise<number> {
    const mod = await import('../index')
    return mod.computeStudyStreak(notes)
  }

  it('无笔记返回 0', async () => {
    expect(await streak([])).toBe(0)
  })

  it('今天写过返回 1', async () => {
    expect(await streak([noteAt(0)])).toBe(1)
  })

  it('连续三天（含今天）返回 3', async () => {
    expect(await streak([noteAt(0), noteAt(1), noteAt(2)])).toBe(3)
  })

  it('今天没写但昨天写过返回 1（契约：今天未写不算断）', async () => {
    expect(await streak([noteAt(1)])).toBe(1)
  })

  it('今天没写、昨天与前天都写过返回 2', async () => {
    expect(await streak([noteAt(1), noteAt(2)])).toBe(2)
  })

  it('今天与昨天都没写则返回 0（断档即停）', async () => {
    expect(await streak([noteAt(2)])).toBe(0)
  })

  it('已归档笔记不计入连续天数', async () => {
    expect(await streak([noteAt(0, 12, 0, true)])).toBe(0)
  })

  it('按本地日历日归日：本地凌晨写作不被算到 UTC 前一天', async () => {
    // 造「本地今天 00:30」+「本地前天 12:00」，本地昨天无记录（中间断档一天）。
    // 本地口径：今天命中 → 数到 1，昨天断档即停 → 1。
    // 若误用 UTC 切日：那条凌晨笔记的 UTC 日期是「昨天」，UTC 的今天落空 →
    //   补偿逻辑退到 UTC 昨天，于是「昨天 + 前天」连成 2 天 → 多算一天。
    expect(await streak([noteAt(0, 0, 30), noteAt(2, 12, 0)])).toBe(1)
  })
})
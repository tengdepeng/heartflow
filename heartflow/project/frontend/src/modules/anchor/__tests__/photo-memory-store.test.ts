// E1：回忆配置 KV——默认关零写入、fail-soft 归一化、CRUD、深拷贝、提醒门控
import { describe, it, expect, beforeEach } from 'vitest'
import { clearAll, flushStorage } from '../../../engine/storage/core'
import {
  DEFAULT_PHOTO_MEMORY,
  PHOTO_MEMORY_KEY,
  addMemoryExclude,
  clearMemoryExcludes,
  loadPhotoMemory,
  markMemoryReminded,
  memoryShouldRemind,
  normalizePhotoMemory,
  removeMemoryExclude,
  setMemoryEnabled,
  setMemoryFrequency,
} from '../photo-memory-store'

const TODAY = '2026-12-03'

beforeEach(() => clearAll())

describe('默认关 = 零写入零变化', () => {
  it('load 返回默认配置且不落任何 KV', () => {
    expect(loadPhotoMemory()).toEqual(DEFAULT_PHOTO_MEMORY)
    expect(localStorage.getItem('heartflow:storage')).toBeNull()
  })

  it('默认关时即使有频率也不提醒', () => {
    expect(memoryShouldRemind(TODAY)).toBe(false)
    expect(localStorage.getItem('heartflow:storage')).toBeNull()
  })
})

describe('fail-soft 归一化', () => {
  it('非对象 / 缺字段 → 默认', () => {
    expect(normalizePhotoMemory(null)).toEqual(DEFAULT_PHOTO_MEMORY)
    expect(normalizePhotoMemory('bad')).toEqual(DEFAULT_PHOTO_MEMORY)
  })

  it('enabled 严格 true、频率白名单、排除归一、提醒键定长校验', () => {
    const d = normalizePhotoMemory({
      version: 1, enabled: 1, frequency: 'bad',
      excludes: [' 旅行 ', '', '旅行', 3],
      lastReminderKey: '2026-12-3',
    })
    expect(d).toEqual({
      version: 1, enabled: false, frequency: 'daily', excludes: ['旅行'], lastReminderKey: '',
    })
    const ok = normalizePhotoMemory({ enabled: true, frequency: 'weekly', lastReminderKey: TODAY })
    expect(ok.enabled).toBe(true)
    expect(ok.frequency).toBe('weekly')
    expect(ok.lastReminderKey).toBe(TODAY)
  })
})

describe('CRUD 与持久化', () => {
  it('开关 / 频率 / 排除项增删清空各自写入', async () => {
    setMemoryEnabled(true)
    setMemoryFrequency('weekly')
    addMemoryExclude('樱花')
    addMemoryExclude('东京')
    let s = loadPhotoMemory()
    expect(s.enabled).toBe(true)
    expect(s.frequency).toBe('weekly')
    expect(s.excludes).toEqual(['樱花', '东京'])

    removeMemoryExclude(0)
    expect(loadPhotoMemory().excludes).toEqual(['东京'])
    clearMemoryExcludes()
    expect(loadPhotoMemory().excludes).toEqual([])
    await flushStorage()
    const raw = JSON.parse(localStorage.getItem('heartflow:storage') ?? '{}')
    expect(raw.kvStore?.[PHOTO_MEMORY_KEY]).toMatchObject({
      version: 1, enabled: true, frequency: 'weekly', excludes: [],
    })
  })

  it('非法 / 重复新增与越界删除均零变化', () => {
    setMemoryEnabled(true)
    addMemoryExclude('樱花')
    const before = loadPhotoMemory()
    expect(addMemoryExclude('  ')).toEqual(before)
    expect(addMemoryExclude(null)).toEqual(before)
    expect(addMemoryExclude('樱花')).toEqual(before)
    expect(removeMemoryExclude(-1)).toEqual(before)
    expect(removeMemoryExclude(99)).toEqual(before)
    expect(loadPhotoMemory()).toEqual(before)
  })

  it('深拷贝：调用方改返回值不会污染存储', () => {
    setMemoryEnabled(true)
    addMemoryExclude('樱花')
    const snapshot = loadPhotoMemory()
    snapshot.excludes.push('污染')
    snapshot.enabled = false
    expect(loadPhotoMemory().excludes).toEqual(['樱花'])
    expect(loadPhotoMemory().enabled).toBe(true)
  })
})

describe('提醒门控（仅页面内，不写系统通知/定时器）', () => {
  it('关闭时不提醒；开启按 daily 同日抑制、次日恢复', () => {
    setMemoryFrequency('daily') // 写入配置但仍默认关
    expect(memoryShouldRemind(TODAY)).toBe(false)
    setMemoryEnabled(true)
    expect(memoryShouldRemind(TODAY)).toBe(true)
    markMemoryReminded(TODAY)
    expect(memoryShouldRemind(TODAY)).toBe(false)
    expect(memoryShouldRemind('2026-12-04')).toBe(true)
  })

  it('weekly：同周已提醒过则不再提醒', () => {
    setMemoryEnabled(true)
    setMemoryFrequency('weekly')
    markMemoryReminded('2026-11-30')
    expect(memoryShouldRemind(TODAY)).toBe(false)
    expect(memoryShouldRemind('2026-12-07')).toBe(true)
  })

  it('off 不提醒；非法日期键 mark 零变化', () => {
    setMemoryEnabled(true)
    setMemoryFrequency('off')
    expect(memoryShouldRemind(TODAY)).toBe(false)
    const before = loadPhotoMemory()
    expect(markMemoryReminded('bad')).toEqual(before)
  })
})

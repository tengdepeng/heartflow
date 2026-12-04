// D5：端侧增强副本 KV——默认关零写入、fail-soft、CRUD 持久化与深拷贝
import { describe, it, expect, beforeEach } from 'vitest'
import { clearAll, flushStorage } from '../../../engine/storage/core'
import {
  DEFAULT_PHOTO_ENHANCE,
  ENHANCE_COPY_LIMIT,
  addEnhanceCopy,
  clearEnhanceCopies,
  deleteEnhanceCopy,
  findCopiesBySourceKey,
  loadPhotoEnhance,
  normalizePhotoEnhance,
  setPhotoEnhanceEnabled,
} from '../photo-enhance-store'

const GIF = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='

beforeEach(() => clearAll())

describe('默认关零写入', () => {
  it('默认空清单、零写入', () => {
    expect(loadPhotoEnhance()).toEqual(DEFAULT_PHOTO_ENHANCE)
    expect(localStorage.getItem('heartflow:storage')).toBeNull()
  })
})

describe('fail-soft 归一化', () => {
  it('非对象 / 非数组 / 空串回落', () => {
    expect(normalizePhotoEnhance(null)).toEqual(DEFAULT_PHOTO_ENHANCE)
    expect(normalizePhotoEnhance('bad')).toEqual(DEFAULT_PHOTO_ENHANCE)
    expect(normalizePhotoEnhance({ copies: 'bad' })).toEqual(DEFAULT_PHOTO_ENHANCE)
    expect(normalizePhotoEnhance({ enabled: 1, copies: [] }).enabled).toBe(false)
    expect(normalizePhotoEnhance({ enabled: true, copies: [] }).enabled).toBe(true)
  })

  it('逐条校验：非法 id / algo / 强度 / 非 data:image / 空 sourceKey 全丢弃', () => {
    const d = normalizePhotoEnhance({
      enabled: true,
      copies: [
        { id: 'cp_ok', sourceKey: '2026-01-01#0', algo: 'sharpen', strength: 0.5, dataUrl: GIF, createdAt: 't' },
        { id: 'toString', sourceKey: 'x', algo: 'sharpen', strength: 0.5, dataUrl: GIF, createdAt: 't' },
        { id: 'cp_badalgo', sourceKey: 'x', algo: 'bogus', strength: 0.5, dataUrl: GIF, createdAt: 't' },
        { id: 'cp_badurl', sourceKey: 'x', algo: 'sharpen', strength: 0.5, dataUrl: 'javascript:alert(1)', createdAt: 't' },
        { id: 'cp_nosrc', sourceKey: '', algo: 'sharpen', strength: 0.5, dataUrl: GIF, createdAt: 't' },
        { id: 'cp_ok', sourceKey: 'dup', algo: 'denoise', strength: 0.5, dataUrl: GIF, createdAt: 't' },
      ],
    })
    expect(d.copies).toHaveLength(1)
    expect(d.copies[0]).toMatchObject({ id: 'cp_ok', algo: 'sharpen', strength: 0.5 })
  })

  it('强度越界归一，条数超过上限截断', () => {
    const list = Array.from({ length: ENHANCE_COPY_LIMIT + 3 }, (_, i) => ({
      id: `cp_${i}`, sourceKey: `k${i}`, algo: 'deblur', strength: 9, dataUrl: GIF, createdAt: 't',
    }))
    const d = normalizePhotoEnhance({ copies: list })
    expect(d.copies).toHaveLength(ENHANCE_COPY_LIMIT)
    expect(d.copies[0].strength).toBe(1)
  })
})

describe('CRUD 与持久化', () => {
  it('开关写入 KV', async () => {
    setPhotoEnhanceEnabled(true)
    expect(loadPhotoEnhance().enabled).toBe(true)
    await flushStorage()
    expect(localStorage.getItem('heartflow:storage')).not.toBeNull()
  })

  it('新增：合法副本落 KV、深拷贝；非法入参返回 null 且零写入', () => {
    const c = addEnhanceCopy('2026-01-01#0', 'sharpen', 0.6, GIF)
    expect(c?.id).toMatch(/^cp_[a-z0-9_-]{1,21}$/)
    if (c) c.dataUrl = 'mutated'
    expect(loadPhotoEnhance().copies[0].dataUrl).toBe(GIF)
    expect(addEnhanceCopy('', 'sharpen', 0.5, GIF)).toBeNull()
    expect(addEnhanceCopy('k', 'bogus', 0.5, GIF)).toBeNull()
    expect(addEnhanceCopy('k', 'sharpen', 0.5, 'http://evil')).toBeNull()
  })

  it('删除 / 清空 / 按 sourceKey 查', () => {
    const a = addEnhanceCopy('k1', 'sharpen', 0.5, GIF)!
    const b = addEnhanceCopy('k1', 'denoise', 0.4, GIF)!
    const c = addEnhanceCopy('k2', 'deblur', 0.3, GIF)!
    expect(findCopiesBySourceKey('k1')).toHaveLength(2)
    expect(findCopiesBySourceKey('nope')).toHaveLength(0)
    deleteEnhanceCopy(a.id)
    expect(findCopiesBySourceKey('k1').map(x => x.id)).toEqual([b.id])
    deleteEnhanceCopy('cp_nope')
    expect(loadPhotoEnhance().copies).toHaveLength(2)
    clearEnhanceCopies()
    expect(loadPhotoEnhance().copies).toHaveLength(0)
    expect(loadPhotoEnhance().enabled).toBe(false)
    expect(c.id).toBeTruthy()
  })
})

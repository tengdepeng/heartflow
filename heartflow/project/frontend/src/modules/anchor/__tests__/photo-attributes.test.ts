// C4：属性词表 / 端侧倾向分类 / 索引 attrs 局部写入 / 属性检索条件
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { clearAll, flushStorage } from '../../../engine/storage/core'
import {
  ATTR_GROUPS,
  ATTR_VALUES,
  DEFAULT_PHOTO_ATTRS,
  PHOTO_ATTRS_KEY,
  classifyFromRgb,
  loadPhotoAttrs,
  normalizeAttrs,
  normalizePhotoAttrs,
  setPhotoAttrsEnabled,
  setPhotoAutoClassify,
  syncAttrsToIndex,
  type RgbPixel,
} from '../photo-attributes'
import {
  loadPhotoSearch,
  searchPhotoIndex,
  setPhotoSearchEnabled,
  upsertSearchDoc,
} from '../photo-search-index'

beforeEach(() => clearAll())

function solid(color: RgbPixel, count = 64): RgbPixel[] {
  return Array.from({ length: count }, () => ({ ...color }))
}

describe('photo-attributes 开关与词表', () => {
  it('两个开关都默认关，默认关零写入', () => {
    expect(loadPhotoAttrs()).toEqual(DEFAULT_PHOTO_ATTRS)
    expect(localStorage.getItem('heartflow:storage')).toBeNull()
  })

  it('normalize fail-soft：开关均严格 true', async () => {
    expect(normalizePhotoAttrs({ enabled: 1, autoClassify: 'yes' })).toEqual(DEFAULT_PHOTO_ATTRS)
    expect(normalizePhotoAttrs({ enabled: true, autoClassify: true })).toEqual({
      version: 1, enabled: true, autoClassify: true,
    })
    setPhotoAttrsEnabled(true)
    setPhotoAutoClassify(true)
    expect(loadPhotoAttrs()).toEqual({ version: 1, enabled: true, autoClassify: true })
    await flushStorage()
    const raw = JSON.parse(localStorage.getItem('heartflow:storage') as string || '{}')
    expect(raw.kvStore?.[PHOTO_ATTRS_KEY]).toEqual({ version: 1, enabled: true, autoClassify: true })
  })

  it('normalizeAttrs：词表过滤、去重、按词表顺序确定性输出', () => {
    const a = normalizeAttrs(['蓝', '不存在', '红', '蓝', ' 绿 ', 42])
    const b = normalizeAttrs(['绿', '红', '蓝'])
    expect(a).toEqual(['红', '绿', '蓝'])
    expect(b).toEqual(a)
    expect(normalizeAttrs('bad')).toEqual([])
    expect(Object.values(ATTR_GROUPS).flat().every(v => ATTR_VALUES.includes(v))).toBe(true)
  })
})

describe('classifyFromRgb 端侧倾向', () => {
  it('红 / 蓝 / 暗样本确定性输出，且只含词表内属性', () => {
    const red = classifyFromRgb(solid({ r: 240, g: 10, b: 10 }))
    const blue = classifyFromRgb(solid({ r: 20, g: 30, b: 240 }))
    const dark = classifyFromRgb(solid({ r: 5, g: 5, b: 5 }))
    expect(red).toEqual(['红'])
    expect(blue).toEqual(['蓝'])
    expect(dark).toEqual(['黑', '夜晚'])
    expect(classifyFromRgb(solid({ r: 240, g: 10, b: 10 }))).toEqual(red)
    for (const value of [...red, ...blue, ...dark]) expect(ATTR_VALUES).toContain(value)
    expect(classifyFromRgb([])).toEqual([])
  })

  it('亮且偏冷给出室外弱倾向，不输出诊断文本', () => {
    const result = classifyFromRgb(solid({ r: 80, g: 200, b: 240 }))
    expect(result).toContain('室外')
    expect(result.every(v => ATTR_VALUES.includes(v))).toBe(true)
  })
})

describe('syncAttrsToIndex', () => {
  it('只写已存在文档；空数组清空；OCR/location/event 等字段保留', () => {
    upsertSearchDoc({
      key: '2026-12-01#0',
      date: '2026-12-01',
      caption: '海边',
      ocr: '门票',
      location: '青岛',
      event: '旅行',
      tags: ['旅行'],
      attrs: ['旧'],
    })
    syncAttrsToIndex({ date: '2026-12-01', images: ['i0', 'i1'] }, ['红', '蓝', '不存在'])
    let docs = loadPhotoSearch().docs
    expect(docs).toHaveLength(1)
    expect(docs[0]).toMatchObject({
      key: '2026-12-01#0',
      attrs: ['红', '蓝'],
      ocr: '门票',
      location: '青岛',
      event: '旅行',
      tags: ['旅行'],
    })

    syncAttrsToIndex({ date: '2026-12-01', images: ['i0'] }, [])
    docs = loadPhotoSearch().docs
    expect(docs).toHaveLength(1)
    expect(docs[0].attrs).toEqual([])
    expect(docs[0].ocr).toBe('门票')
  })
})

describe('属性检索条件', () => {
  it('复用现有打分：勾选属性作为硬条件，不勾选时行为零变化', () => {
    setPhotoSearchEnabled(true)
    upsertSearchDoc({ key: 'a', caption: 'x', attrs: ['红'] })
    upsertSearchDoc({ key: 'b', caption: 'x', attrs: ['蓝'] })
    const base = searchPhotoIndex('x', loadPhotoSearch())
    expect(base.map(h => h.key).sort()).toEqual(['a', 'b'])

    const filtered = searchPhotoIndex('x', loadPhotoSearch(), ['红'])
    expect(filtered.map(h => h.key)).toEqual(['a'])
    expect(filtered[0].reasons).toContain('属性:红')

    const attrsOnly = searchPhotoIndex('', loadPhotoSearch(), ['蓝'])
    expect(attrsOnly.map(h => h.key)).toEqual(['b'])
    expect(searchPhotoIndex('', loadPhotoSearch())).toEqual([])
  })

  it('全程零联网：分类与索引写入不调用 fetch', () => {
    const spy = typeof globalThis.fetch === 'function' ? vi.spyOn(globalThis, 'fetch') : null
    classifyFromRgb(solid({ r: 240, g: 10, b: 10 }))
    syncAttrsToIndex({ date: '2026-12-01', images: ['i0'] }, ['红'])
    expect(spy?.mock.calls.length ?? 0).toBe(0)
    spy?.mockRestore()
  })
})

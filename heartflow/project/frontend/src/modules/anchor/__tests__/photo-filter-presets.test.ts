// D1：用户自定义滤镜预设——默认空、fail-soft 归一化、白名单校验、增删改与深拷贝
import { describe, it, expect, beforeEach } from 'vitest'
import { clearAll, flushStorage } from '../../../engine/storage/core'
import {
  DEFAULT_PHOTO_FILTER_PRESETS,
  PHOTO_FILTER_PRESETS_KEY,
  addFilterPreset,
  deleteFilterPreset,
  loadPhotoFilterPresets,
  normalizePhotoFilterPresets,
  presetsToCssMap,
} from '../photo-filter-presets'

beforeEach(() => clearAll())

describe('默认空清单 = 零变化', () => {
  it('默认无预设、零写入', () => {
    expect(loadPhotoFilterPresets()).toEqual(DEFAULT_PHOTO_FILTER_PRESETS)
    expect(loadPhotoFilterPresets().presets).toHaveLength(0)
    expect(localStorage.getItem('heartflow:storage')).toBeNull()
  })
})

describe('fail-soft 归一化', () => {
  it('非对象 / 非数组 / 空串一律回落空清单', () => {
    expect(normalizePhotoFilterPresets(null)).toEqual(DEFAULT_PHOTO_FILTER_PRESETS)
    expect(normalizePhotoFilterPresets('bad')).toEqual(DEFAULT_PHOTO_FILTER_PRESETS)
    expect(normalizePhotoFilterPresets({ presets: 'bad' })).toEqual(DEFAULT_PHOTO_FILTER_PRESETS)
  })

  it('逐项校验：非法 id / 内置 id 冲突 / 空 label / 恶意 css / 重复 id 全部剔除', () => {
    const d = normalizePhotoFilterPresets({
      version: 1,
      presets: [
        { id: 'u_ok', label: '暖', css: 'sepia(0.4)' },
        { id: 'mono', label: '内置冲突', css: 'grayscale(1)' },   // 内置 id 冲突
        { id: 'toString', label: '原型键', css: 'grayscale(1)' }, // 非法 id
        { id: 'u_nolabel', label: '  ', css: 'grayscale(1)' },    // 空 label
        { id: 'u_evil', label: '恶意', css: 'url(http://evil)' }, // 非白名单 css
        { id: 'u_ok', label: '重复', css: 'invert(1)' },          // id 去重（先到先得）
        null,
      ],
    })
    expect(d.presets).toEqual([{ id: 'u_ok', label: '暖', css: 'sepia(0.4)' }])
  })
})

describe('增删改与持久化', () => {
  it('新增：合法 css 落 KV，深拷贝返回；flush 后 localStorage 有值', async () => {
    const created = addFilterPreset('胶片', 'sepia(0.35) saturate(1.15)')
    expect(created).not.toBeNull()
    expect(created?.id).toMatch(/^u_[a-z0-9_-]{1,21}$/)
    expect(created?.label).toBe('胶片')
    // 深拷贝：外部改动返回值不影响 KV
    if (created) created.label = '被篡改'
    expect(loadPhotoFilterPresets().presets[0].label).toBe('胶片')
    await flushStorage()
    expect(localStorage.getItem(PHOTO_FILTER_PRESETS_KEY + ':v') || localStorage.getItem('heartflow:storage')).not.toBeNull()
  })

  it('新增：非法 label / 恶意 css 返回 null 且零写入', () => {
    expect(addFilterPreset('', 'sepia(0.4)')).toBeNull()
    expect(addFilterPreset('x', 'url(http://evil)')).toBeNull()
    expect(addFilterPreset('x', 'grayscale(1);url(y)')).toBeNull()
    expect(loadPhotoFilterPresets().presets).toHaveLength(0)
    expect(localStorage.getItem('heartflow:storage')).toBeNull()
  })

  it('删除：按 id 移除，不存在的 id 零变化', () => {
    const a = addFilterPreset('A', 'sepia(0.4)')
    const b = addFilterPreset('B', 'grayscale(1)')
    expect(a).not.toBeNull()
    expect(b).not.toBeNull()
    expect(loadPhotoFilterPresets().presets).toHaveLength(2)
    deleteFilterPreset(a!.id)
    expect(loadPhotoFilterPresets().presets.map(p => p.id)).toEqual([b!.id])
    deleteFilterPreset('u_nonexistent')
    expect(loadPhotoFilterPresets().presets).toHaveLength(1)
  })

  it('presetsToCssMap 只导出合法预设，恶意 css 不进映射', () => {
    const created = addFilterPreset('冷', 'saturate(0.9) hue-rotate(-12deg)')
    expect(created).not.toBeNull()
    const map = presetsToCssMap()
    expect(map[created!.id]).toBe('saturate(0.9) hue-rotate(-12deg)')
    const dirty = normalizePhotoFilterPresets({ presets: [{ id: 'u_bad', label: 'x', css: 'expression(1)' }] })
    expect(Object.keys(presetsToCssMap(dirty))).toHaveLength(0)
  })
})

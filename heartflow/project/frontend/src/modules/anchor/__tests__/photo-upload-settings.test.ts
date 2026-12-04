// A1：导入参数独立 KV 的边界与默认口径
import { describe, expect, it, beforeEach } from 'vitest'
import { clearAll } from '../../../engine/storage/core'
import {
  DEFAULT_PHOTO_UPLOAD_SETTINGS,
  loadPhotoUploadSettings,
  normalizePhotoUploadSettings,
  savePhotoUploadSettings,
} from '../photo-upload-settings'

beforeEach(() => clearAll())

describe('photo-upload-settings', () => {
  it('默认与旧版完全一致：压缩 / 1280px / 9 张', () => {
    expect(loadPhotoUploadSettings()).toEqual(DEFAULT_PHOTO_UPLOAD_SETTINGS)
  })

  it('脏数据 fail-soft：越界数值夹到安全区间，非法模式回压缩', () => {
    const s = normalizePhotoUploadSettings({
      mode: 'ai-super-res', fullDim: 99999, fullQuality: 9,
      thumbDim: 1, thumbQuality: -1, maxPerEntry: 1000,
    })
    expect(s).toEqual({
      version: 1, mode: 'compressed', fullDim: 4096, fullQuality: 1,
      thumbDim: 96, thumbQuality: 0.3, maxPerEntry: 30,
    })
  })

  it('局部 patch 持久化，未给字段保留当前值', () => {
    savePhotoUploadSettings({ mode: 'original' })
    savePhotoUploadSettings({ maxPerEntry: 12 })
    const s = loadPhotoUploadSettings()
    expect(s.mode).toBe('original')
    expect(s.maxPerEntry).toBe(12)
    expect(s.fullDim).toBe(DEFAULT_PHOTO_UPLOAD_SETTINGS.fullDim)
  })
})

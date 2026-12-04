// D2/D3：参数式裁剪与基础调整（纯函数层）
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_ADJUST,
  cropRectForPreset,
  editToCssFilter,
  isEditEmpty,
  normalizeEdit,
  planDraw,
  setAdjust,
  setCrop,
} from '../photo-edit'

describe('photo-edit 裁剪与调整', () => {
  it('默认态无 crop/adjust，isEditEmpty 仍为真', () => {
    const e = normalizeEdit(null)
    expect(e.crop).toBeUndefined()
    expect(e.adjust).toBeUndefined()
    expect(isEditEmpty(e)).toBe(true)
    expect(editToCssFilter(e)).toBe('none')
  })

  it('脏 crop 被丢弃：越界、负宽、非数字', () => {
    expect(normalizeEdit({ crop: { x: 0.8, y: 0, w: 0.5, h: 0.5 } }).crop).toBeUndefined()
    expect(normalizeEdit({ crop: { x: 0, y: 0, w: -1, h: 0.5 } }).crop).toBeUndefined()
    expect(normalizeEdit({ crop: { x: NaN, y: 0, w: 0.5, h: 0.5 } }).crop).toBeUndefined()
  })

  it('脏 adjust 夹到安全区间；全中性归一为 undefined', () => {
    expect(normalizeEdit({ adjust: { brightness: 99, contrast: -2, saturate: 3, exposure: NaN, temperature: 0 } }).adjust)
      .toEqual({ brightness: 1.5, contrast: 0.5, saturate: 2, exposure: 1, temperature: 0 })
    expect(normalizeEdit({ adjust: { ...DEFAULT_ADJUST } }).adjust).toBeUndefined()
    expect(isEditEmpty(normalizeEdit({ adjust: { ...DEFAULT_ADJUST } }))).toBe(true)
  })

  it('planDraw：crop 先于旋转，90° 时裁剪宽高互换', () => {
    const e = setCrop(normalizeEdit(null), { x: 0.25, y: 0, w: 0.5, h: 1 })
    const p = planDraw(e, 400, 200)
    expect(p).toMatchObject({ sx: 100, sy: 0, sw: 200, sh: 200, dstW: 200, dstH: 200, swapped: false })
    const r = planDraw(setAdjust(e, { brightness: 1.2 }), 400, 200)
    r.dstW = r.swapped ? r.sh : r.sw
    expect(r.swapped).toBe(false)
    const rotated = planDraw({ ...e, rotateTurns: 1 }, 400, 200)
    expect(rotated).toMatchObject({ sx: 100, sw: 200, sh: 200, dstW: 200, dstH: 200, swapped: true })
  })

  it('裁剪预设按比例取居中最大框；free 还原整图', () => {
    const one = cropRectForPreset('1:1', 400, 200)
    expect(one).toMatchObject({ x: 0.25, y: 0, w: 0.5, h: 1 })
    const wide = cropRectForPreset('16:9', 400, 200)
    expect(wide?.h).toBeGreaterThan(0.5)
    expect(cropRectForPreset('free', 400, 200)).toBeUndefined()
    expect(setCrop(setCrop(normalizeEdit(null), one), undefined).crop).toBeUndefined()
  })

  it('基础调整合成稳定 filter 字符串，曝光并入亮度', () => {
    const e = setAdjust(normalizeEdit(null), { brightness: 1.1, contrast: 1.2, saturate: 0.8, exposure: 1.1, temperature: 0.5 })
    const f = editToCssFilter(e)
    expect(f).toContain('brightness(1.21)')
    expect(f).toContain('contrast(1.2)')
    expect(f).toContain('saturate(0.8)')
    expect(f).toContain('sepia(0.2)')
    expect(f).toContain('hue-rotate(6deg)')
    expect(editToCssFilter(e)).toBe(f)
  })

  it('滤镜预设与调整可叠加，未知滤镜归原色', () => {
    const e = setAdjust(normalizeEdit({ filter: 'mono' }), { brightness: 1.2 })
    expect(editToCssFilter(e)).toContain('grayscale(1)')
    expect(editToCssFilter(normalizeEdit({ filter: 'unknown' }))).toBe('none')
  })
})

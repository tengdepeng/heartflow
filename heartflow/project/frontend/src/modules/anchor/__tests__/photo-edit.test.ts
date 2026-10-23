// ============================================================
// 逐日心锚 · 图片日记 · 参数式编辑纯函数 单元测试
// ------------------------------------------------------------
// 零 DOM 纯函数层：只算参数 / 尺寸 / 绘制方案，可 100% 单测
// （happy-dom 的 canvas 是空壳，运行时壳由 T03 负责）
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  FILTER_PRESETS,
  FILTER_LABELS,
  normalizeEdit,
  isEditEmpty,
  rotateEdit,
  flipEdit,
  setFilter,
  planDraw,
  filterToCssFilter,
} from '../photo-edit'
import type { IPhotoImageEdit } from '../photo-diary'

const NONE: IPhotoImageEdit = { rotateTurns: 0, flipped: false, filter: 'none' }

describe('normalizeEdit 编辑态归一', () => {
  it('null / undefined → 默认态', () => {
    expect(normalizeEdit(null)).toEqual(NONE)
    expect(normalizeEdit(undefined)).toEqual(NONE)
  })

  it('rotateTurns 归一到 0..3（mod 4，负数也归正）', () => {
    expect(normalizeEdit({ rotateTurns: 4 }).rotateTurns).toBe(0)
    expect(normalizeEdit({ rotateTurns: 5 }).rotateTurns).toBe(1)
    expect(normalizeEdit({ rotateTurns: -1 }).rotateTurns).toBe(3)
    expect(normalizeEdit({ rotateTurns: -5 }).rotateTurns).toBe(3)
  })

  it('非整数 / NaN 的 rotateTurns → 0', () => {
    expect(normalizeEdit({ rotateTurns: 1.5 }).rotateTurns).toBe(0)
    expect(normalizeEdit({ rotateTurns: NaN }).rotateTurns).toBe(0)
  })

  it('flipped 非 boolean → false', () => {
    expect(normalizeEdit({ flipped: 'yes' as unknown as boolean }).flipped).toBe(false)
    expect(normalizeEdit({ flipped: true }).flipped).toBe(true)
  })

  it('未知 filter 归一到 none', () => {
    expect(normalizeEdit({ filter: 'no-such' }).filter).toBe('none')
    expect(normalizeEdit({ filter: 'mono' }).filter).toBe('mono')
  })

  it('不修改入参（纯函数）', () => {
    const raw = { rotateTurns: 9, flipped: true, filter: 'warm' }
    normalizeEdit(raw)
    expect(raw.rotateTurns).toBe(9)
  })

  // ---- QA BUG-3：原型链白名单绕过 ----
  it('原型链上的属性名不是合法滤镜 id（toString/constructor/valueOf/hasOwnProperty）', () => {
    for (const evil of ['toString', 'constructor', 'valueOf', 'hasOwnProperty', '__proto__']) {
      expect(normalizeEdit({ filter: evil }).filter).toBe('none')
    }
  })
})

describe('isEditEmpty 空态判定', () => {
  it('默认态为空', () => {
    expect(isEditEmpty(NONE)).toBe(true)
  })

  it('任一参数非默认即非空', () => {
    expect(isEditEmpty({ rotateTurns: 1, flipped: false, filter: 'none' })).toBe(false)
    expect(isEditEmpty({ rotateTurns: 0, flipped: true, filter: 'none' })).toBe(false)
    expect(isEditEmpty({ rotateTurns: 0, flipped: false, filter: 'mono' })).toBe(false)
  })
})

describe('rotateEdit 旋转', () => {
  it('顺时针 +1 mod 4，连转 4 次回到原样', () => {
    let e = NONE
    for (let i = 0; i < 4; i++) e = rotateEdit(e)
    expect(e.rotateTurns).toBe(0)
  })

  it('单次旋转 0 → 1', () => {
    expect(rotateEdit(NONE).rotateTurns).toBe(1)
  })

  it('旋转不影响其它参数', () => {
    const e = rotateEdit({ rotateTurns: 1, flipped: true, filter: 'mono' })
    expect(e.flipped).toBe(true)
    expect(e.filter).toBe('mono')
  })
})

describe('flipEdit 翻转', () => {
  it('取反 flipped', () => {
    expect(flipEdit(NONE).flipped).toBe(true)
    expect(flipEdit({ rotateTurns: 1, flipped: true, filter: 'none' }).flipped).toBe(false)
  })

  it('不影响其它参数', () => {
    const e = flipEdit({ rotateTurns: 2, flipped: false, filter: 'warm' })
    expect(e.rotateTurns).toBe(2)
    expect(e.filter).toBe('warm')
  })
})

describe('setFilter 滤镜', () => {
  it('设置合法滤镜', () => {
    expect(setFilter(NONE, 'mono').filter).toBe('mono')
  })

  it('未知 id 归一到 none', () => {
    expect(setFilter({ rotateTurns: 1, flipped: true, filter: 'warm' }, 'bogus').filter).toBe('none')
  })

  it('原型链上的属性名归一到 none（QA BUG-3）', () => {
    for (const evil of ['toString', 'constructor', 'valueOf', 'hasOwnProperty']) {
      expect(setFilter(NONE, evil).filter).toBe('none')
    }
  })

  it('不影响其它参数', () => {
    const e = setFilter({ rotateTurns: 3, flipped: true, filter: 'none' }, 'cool')
    expect(e.rotateTurns).toBe(3)
    expect(e.flipped).toBe(true)
  })
})

describe('planDraw 绘制方案（纯几何）', () => {
  it('0° / 180° 不换宽高', () => {
    const p0 = planDraw(NONE, 800, 600)
    expect(p0).toEqual({ srcW: 800, srcH: 600, dstW: 800, dstH: 600, swapped: false, sx: 0, sy: 0, sw: 800, sh: 600 })
    const p2 = planDraw({ rotateTurns: 2, flipped: false, filter: 'none' }, 800, 600)
    expect(p2.dstW).toBe(800)
    expect(p2.dstH).toBe(600)
    expect(p2.swapped).toBe(false)
  })

  it('90° / 270° 宽高互换', () => {
    const p1 = planDraw({ rotateTurns: 1, flipped: false, filter: 'none' }, 800, 600)
    expect(p1.swapped).toBe(true)
    expect(p1.dstW).toBe(600)
    expect(p1.dstH).toBe(800)
    const p3 = planDraw({ rotateTurns: 3, flipped: false, filter: 'none' }, 800, 600)
    expect(p3.swapped).toBe(true)
    expect(p3.dstW).toBe(600)
    expect(p3.dstH).toBe(800)
  })

  it('源矩形恒为整图（翻转/旋转由 canvas 变换承担）', () => {
    const p = planDraw({ rotateTurns: 1, flipped: true, filter: 'mono' }, 800, 600)
    expect(p.sx).toBe(0)
    expect(p.sy).toBe(0)
    expect(p.sw).toBe(800)
    expect(p.sh).toBe(600)
  })

  it('非法尺寸归 0', () => {
    const p = planDraw(NONE, -100, NaN)
    expect(p.srcW).toBe(0)
    expect(p.srcH).toBe(0)
  })
})

describe('filterToCssFilter CSS 串', () => {
  it('五个预设都有对应 CSS', () => {
    expect(filterToCssFilter('none')).toBe('none')
    expect(filterToCssFilter('mono')).toContain('grayscale')
    expect(filterToCssFilter('warm')).toContain('sepia')
    expect(filterToCssFilter('cool')).toContain('hue-rotate')
    expect(filterToCssFilter('bright')).toContain('brightness')
  })

  it('未知 id → none', () => {
    expect(filterToCssFilter('bogus')).toBe('none')
    expect(filterToCssFilter('')).toBe('none')
  })

  // ---- QA BUG-3：返回值必须是 string，不能是原型链上的函数 ----
  it('原型链上的属性名返回 none 字符串而非函数（QA BUG-3）', () => {
    for (const evil of ['toString', 'constructor', 'valueOf', 'hasOwnProperty', '__proto__']) {
      const css = filterToCssFilter(evil)
      expect(typeof css).toBe('string')
      expect(css).toBe('none')
    }
  })

  it('FILTER_PRESETS 与 FILTER_LABELS 键集合一致', () => {
    expect(Object.keys(FILTER_PRESETS).sort()).toEqual(Object.keys(FILTER_LABELS).sort())
  })

  it('FILTER_PRESETS 无原型链污染（toString 不是自有属性）', () => {
    expect(Object.prototype.hasOwnProperty.call(FILTER_PRESETS, 'toString')).toBe(false)
  })
})

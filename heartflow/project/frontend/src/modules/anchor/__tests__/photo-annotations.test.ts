// D4：标注覆盖层——normalizeAnnotations fail-soft、颜色白名单、坐标归一、
// normalizeEdit / isEditEmpty 纳入、空数组删字段（纯函数层，零 DOM）
import { describe, expect, it } from 'vitest'
import type { IPhotoImageEdit } from '../../../modules/anchor/photo-diary'
import {
  ANNOTATION_LIMITS,
  annotationColorPalette,
  isAnnotationColor,
  isEditEmpty,
  normalizeAnnotations,
  normalizeEdit,
  type PhotoAnnotation,
} from '../photo-edit'

const NONE: IPhotoImageEdit = { rotateTurns: 0, flipped: false, filter: 'none' }

const PATH: PhotoAnnotation = { kind: 'path', points: [{ x: 0.1, y: 0.2 }, { x: 0.9, y: 0.8 }], color: '#ff3b30', width: 3 }
const TEXT: PhotoAnnotation = { kind: 'text', x: 0.5, y: 0.6, text: '你好', color: '#ffffff', size: 16 }
const ARROW: PhotoAnnotation = { kind: 'arrow', x1: 0.1, y1: 0.1, x2: 0.9, y2: 0.9, color: '#007aff', width: 4 }

describe('annotationColorPalette / 颜色白名单', () => {
  it('调色板是白名单子集', () => {
    for (const c of annotationColorPalette) expect(isAnnotationColor(c)).toBe(true)
  })

  it('只认 #rgb / #rrggbb，拒绝注入与命名色', () => {
    expect(isAnnotationColor('#fff')).toBe(true)
    expect(isAnnotationColor('#a1B2c3')).toBe(true)
    for (const bad of ['red', 'url(x)', 'expression(1)', '#12345', '#1234567', '#gggggg', '', 123, null]) {
      expect(isAnnotationColor(bad)).toBe(false)
    }
  })
})

describe('normalizeAnnotations fail-soft', () => {
  it('非数组 / 空数组 → undefined', () => {
    expect(normalizeAnnotations(null)).toBeUndefined()
    expect(normalizeAnnotations('bad')).toBeUndefined()
    expect(normalizeAnnotations([])).toBeUndefined()
    expect(normalizeAnnotations([null, 1, {}])).toBeUndefined()
  })

  it('三种形态合法条目保留，坐标 3 位取整', () => {
    const out = normalizeAnnotations([PATH, TEXT, ARROW])
    expect(out).toHaveLength(3)
    expect(out?.[0]).toEqual({ kind: 'path', points: [{ x: 0.1, y: 0.2 }, { x: 0.9, y: 0.8 }], color: '#ff3b30', width: 3 })
    expect(out?.[1]).toEqual({ kind: 'text', x: 0.5, y: 0.6, text: '你好', color: '#ffffff', size: 16 })
    expect(out?.[2]).toEqual({ kind: 'arrow', x1: 0.1, y1: 0.1, x2: 0.9, y2: 0.9, color: '#007aff', width: 4 })
  })

  it('非法 kind / 坐标越界 / 越界点 / 单点点 / 空文本一律丢弃该条', () => {
    const out = normalizeAnnotations([
      { ...PATH, kind: 'bogus' },
      { ...PATH, points: [{ x: 1.2, y: 0.2 }, { x: 0.5, y: 0.5 }] },
      { ...PATH, points: [{ x: 0.1, y: 0.1 }] },
      { ...TEXT, x: -0.1 },
      { ...TEXT, text: '   ' },
      ARROW,
    ])
    expect(out).toEqual([{ ...ARROW, x1: 0.1, y1: 0.1, x2: 0.9, y2: 0.9 }])
  })

  it('非法颜色 / 文本超长 / 点数超上限丢弃，宽高限幅不丢条', () => {
    const longText = '字'.repeat(ANNOTATION_LIMITS.maxTextLen + 1)
    const manyPoints = Array.from({ length: ANNOTATION_LIMITS.maxPoints + 1 }, () => ({ x: 0.1, y: 0.1 }))
    const out = normalizeAnnotations([
      { ...PATH, color: 'red' },
      { ...TEXT, text: longText },
      { ...PATH, points: manyPoints },
      { ...PATH, width: 999 },
      { ...TEXT, size: -5 },
    ])
    // width 限幅到 maxWidth，size 限幅到 minSize，其余三条被丢弃
    expect(out).toHaveLength(2)
    expect(out?.[0].kind === 'path' && out[0].width).toBe(ANNOTATION_LIMITS.maxWidth)
    expect(out?.[1].kind === 'text' && out[1].size).toBe(ANNOTATION_LIMITS.minSize)
  })

  it('条数超过上限截断到 maxItems，保留先到条目', () => {
    const list = Array.from({ length: ANNOTATION_LIMITS.maxItems + 5 }, (_, i) => ({ ...ARROW, x1: i / 100 }))
    const out = normalizeAnnotations(list)
    expect(out).toHaveLength(ANNOTATION_LIMITS.maxItems)
  })

  it('不修改入参（纯函数）', () => {
    const raw = [PATH]
    normalizeAnnotations(raw)
    expect(raw[0]).toEqual(PATH)
  })
})

describe('normalizeEdit / isEditEmpty 纳入标注', () => {
  it('normalizeEdit 保留合法标注、丢弃非法标注', () => {
    const withAnn = normalizeEdit({ ...NONE, annotations: [PATH, { ...TEXT, x: 2 }] })
    expect(withAnn.annotations).toHaveLength(1)
    expect(withAnn.annotations?.[0]).toEqual(PATH)
  })

  it('空标注归一后删除字段，保持旧数据零变化', () => {
    const empty = normalizeEdit({ ...NONE, annotations: [] })
    expect(empty.annotations).toBeUndefined()
    expect(normalizeEdit({ ...NONE, annotations: 'bad' as unknown as PhotoAnnotation[] }).annotations).toBeUndefined()
    expect(normalizeEdit(NONE)).toEqual(NONE)
  })

  it('isEditEmpty 把标注纳入判定', () => {
    expect(isEditEmpty(NONE)).toBe(true)
    expect(isEditEmpty({ ...NONE, annotations: [] })).toBe(true)
    expect(isEditEmpty({ ...NONE, annotations: [PATH] })).toBe(false)
  })
})

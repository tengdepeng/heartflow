// D6：贴纸/相框覆盖层——emoji 白名单、fail-soft 归一化、坐标/scale/rotation 处理、
// idb: 引用校验、条数上限、接入 normalizeEdit/isEditEmpty、默认空删字段（纯函数层，零 DOM）
import { describe, expect, it } from 'vitest'
import type { IPhotoImageEdit } from '../../../modules/anchor/photo-diary'
import {
  BUILTIN_STICKERS,
  FRAME_STYLES,
  STICKER_LIMITS,
  isBuiltinSymbol,
  isEditEmpty,
  normalizeEdit,
  normalizeFrame,
  normalizeStickers,
  type PhotoSticker,
} from '../photo-edit'

const NONE: IPhotoImageEdit = { rotateTurns: 0, flipped: false, filter: 'none' }

const EMOJI: PhotoSticker = {
  id: 'stk_emoji1', kind: 'emoji', x: 0.25, y: 0.5, scale: 1, rotation: 0, symbol: '❤️',
}
const CUSTOM: PhotoSticker = {
  id: 'stk_custom1', kind: 'custom', x: 0.5, y: 0.75, scale: 2, rotation: 90, ref: 'idb:blob-abc123',
}

describe('isBuiltinSymbol / emoji 白名单', () => {
  it('内置表全部通过白名单', () => {
    for (const sym of BUILTIN_STICKERS) expect(isBuiltinSymbol(sym)).toBe(true)
  })

  it('拒绝未知符号 / 注入串 / 超长 / 非字符串', () => {
    for (const bad of ['😀', '❤️❤️', 'url(x)', 'expression(1)', '', 'A'.repeat(STICKER_LIMITS.maxSymbolLen + 1), 123, null, undefined]) {
      expect(isBuiltinSymbol(bad)).toBe(false)
    }
  })
})

describe('normalizeStickers fail-soft', () => {
  it('非数组 / 空数组 / 全非法条目 → undefined', () => {
    expect(normalizeStickers(null)).toBeUndefined()
    expect(normalizeStickers('bad')).toBeUndefined()
    expect(normalizeStickers([])).toBeUndefined()
    expect(normalizeStickers([null, 1, {}, { ...EMOJI, id: 'BAD' }])).toBeUndefined()
  })

  it('emoji 与 custom 合法条目保留，坐标 3 位取整', () => {
    const out = normalizeStickers([{ ...EMOJI, x: 0.12345 }, CUSTOM])
    expect(out).toHaveLength(2)
    expect(out?.[0]).toEqual({ ...EMOJI, x: 0.123 })
    expect(out?.[1]).toEqual(CUSTOM)
  })

  it('非法 id / 重复 id / 坐标越界 / 未知 symbol / 非 idb: ref / 未知 kind 一律丢弃该条', () => {
    const out = normalizeStickers([
      { ...EMOJI, id: 'BAD' },          // id 前缀不合法
      { ...EMOJI, id: '' },             // id 空
      { ...EMOJI },                     // 合法，先到先得
      { ...CUSTOM, id: 'stk_emoji1' },  // 重复 id 丢弃
      { ...EMOJI, id: 'stk_x1', x: 1.2 },// 坐标越界
      { ...EMOJI, id: 'stk_x2', y: -0.1 },
      { ...EMOJI, id: 'stk_x3', symbol: '😀' }, // 非白名单
      { ...CUSTOM, id: 'stk_x4', ref: 'https://evil/x.png' }, // 非 idb:
      { ...CUSTOM, id: 'stk_x5', ref: 'idb:' }, // 空引用
      { ...EMOJI, id: 'stk_x6', kind: 'bogus' }, // 未知 kind
    ])
    expect(out).toEqual([EMOJI])
  })

  it('scale 越界限幅、rotation 归一 0~360、非法 rotation 归 0（同 D4 口径，不丢条）', () => {
    const out = normalizeStickers([
      { ...EMOJI, id: 'stk_s1', scale: 999, rotation: -90 },
      { ...EMOJI, id: 'stk_s2', scale: -5, rotation: 370 },
      { ...EMOJI, id: 'stk_s3', scale: 'bad', rotation: 'bad' },
    ])
    expect(out).toHaveLength(3)
    expect(out?.[0].scale).toBe(STICKER_LIMITS.maxScale)
    expect(out?.[0].rotation).toBe(270)
    expect(out?.[1].scale).toBe(STICKER_LIMITS.minScale)
    expect(out?.[1].rotation).toBe(10)
    expect(out?.[2].scale).toBe(1)
    expect(out?.[2].rotation).toBe(0)
  })

  it('条数超过上限截断到 maxItems，保留先到条目', () => {
    const list = Array.from({ length: STICKER_LIMITS.maxItems + 5 }, (_, i) => ({
      ...EMOJI, id: `stk_i${i}`, x: i / 100,
    }))
    const out = normalizeStickers(list)
    expect(out).toHaveLength(STICKER_LIMITS.maxItems)
    expect(out?.[0].id).toBe('stk_i0')
  })

  it('不修改入参（纯函数）', () => {
    const raw: PhotoSticker[] = [{ ...EMOJI, x: 0.98765 }]
    normalizeStickers(raw)
    expect(raw[0].x).toBe(0.98765)
  })
})

describe('normalizeFrame fail-soft', () => {
  it('全部内置相框样式通过，缺省颜色省略', () => {
    for (const f of FRAME_STYLES) {
      expect(normalizeFrame({ style: f.id })).toEqual({ style: f.id })
    }
  })

  it('合法 #rgb / #rrggbb 颜色保留', () => {
    expect(normalizeFrame({ style: 'thin', color: '#fff' })).toEqual({ style: 'thin', color: '#fff' })
    expect(normalizeFrame({ style: 'thick', color: '#a1B2c3' })).toEqual({ style: 'thick', color: '#a1B2c3' })
  })

  it('未知 style → undefined；注入色/命名色 → 保留 style 且省略 color', () => {
    expect(normalizeFrame({ style: 'bogus' })).toBeUndefined()
    expect(normalizeFrame({ style: 'thin', color: 'url(x)' })).toEqual({ style: 'thin' })
    expect(normalizeFrame({ style: 'thin', color: 'red' })).toEqual({ style: 'thin' })
    expect(normalizeFrame({ style: 'thin', color: '#12345' })).toEqual({ style: 'thin' })
    expect(normalizeFrame(null)).toBeUndefined()
    expect(normalizeFrame('thin')).toBeUndefined()
  })
})

describe('normalizeEdit / isEditEmpty 纳入贴纸/相框', () => {
  it('normalizeEdit 保留合法条目、丢弃非法条目', () => {
    const out = normalizeEdit({
      ...NONE,
      stickers: [EMOJI, { ...CUSTOM, ref: 'https://evil/x' }],
      frame: { style: 'rounded', color: '#fff' },
    })
    expect(out.stickers).toEqual([EMOJI])
    expect(out.frame).toEqual({ style: 'rounded', color: '#fff' })
  })

  it('默认态 / 空数组 / 非法输入一律删字段，保持旧数据逐字节不变', () => {
    expect(normalizeEdit(NONE)).toEqual(NONE)
    expect(normalizeEdit(NONE).stickers).toBeUndefined()
    expect(normalizeEdit(NONE).frame).toBeUndefined()
    const cleared = normalizeEdit({
      ...NONE, stickers: [], frame: { style: 'bogus' } as unknown as IPhotoImageEdit['frame'],
    })
    expect(cleared.stickers).toBeUndefined()
    expect(cleared.frame).toBeUndefined()
  })

  it('isEditEmpty 把贴纸/相框纳入判定', () => {
    expect(isEditEmpty(NONE)).toBe(true)
    expect(isEditEmpty({ ...NONE, stickers: [] })).toBe(true)
    expect(isEditEmpty({ ...NONE, frame: { style: 'bogus' } as unknown as IPhotoImageEdit['frame'] })).toBe(true)
    expect(isEditEmpty({ ...NONE, stickers: [EMOJI] })).toBe(false)
    expect(isEditEmpty({ ...NONE, frame: { style: 'thin' } })).toBe(false)
  })
})

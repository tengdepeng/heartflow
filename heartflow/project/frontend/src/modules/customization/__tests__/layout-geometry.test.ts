// 布局坐标生成器 TDD：8 种布局产出真实、确定性、不重叠的房间坐标
import { describe, expect, it } from 'vitest'
import {
  generateLayoutPositions,
  LAYOUT_CANVAS,
  type GeometryLayoutType,
} from '../layout-geometry'

type LayoutType = GeometryLayoutType

const ROOMS = ['home', 'garden', 'study', 'craft', 'relation', 'archive', 'emotion', 'touchpoints', 'career']

function overlaps(a: { x: number; y: number; width: number; height: number }, b: typeof a): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

describe('布局坐标生成器', () => {
  const types: LayoutType[] = ['grid', 'list', 'masonry', 'freeform', 'radial', 'spiral', 'honeycomb', 'sticker']

  it.each(types)('%s 产出与房间数一致的坐标', (type) => {
    const pos = generateLayoutPositions(type, ROOMS)
    expect(pos).toHaveLength(ROOMS.length)
    expect(pos.map(p => p.roomId)).toEqual(ROOMS)
  })

  it.each(types)('%s 坐标确定性（同输入同输出）', (type) => {
    expect(generateLayoutPositions(type, ROOMS)).toEqual(generateLayoutPositions(type, ROOMS))
  })

  it.each(types)('%s 所有房间在画布范围内', (type) => {
    for (const p of generateLayoutPositions(type, ROOMS)) {
      expect(p.x).toBeGreaterThanOrEqual(0)
      expect(p.y).toBeGreaterThanOrEqual(0)
      expect(p.x + p.width).toBeLessThanOrEqual(LAYOUT_CANVAS.width + 1)
      expect(p.y + p.height).toBeLessThanOrEqual(LAYOUT_CANVAS.height + 1)
      expect(p.width).toBeGreaterThan(0)
      expect(p.height).toBeGreaterThan(0)
    }
  })

  it.each(types)('%s 房间之间不重叠', (type) => {
    const pos = generateLayoutPositions(type, ROOMS)
    for (let i = 0; i < pos.length; i++) {
      for (let j = i + 1; j < pos.length; j++) {
        expect(overlaps(pos[i], pos[j]), `${type}: ${pos[i].roomId} 与 ${pos[j].roomId} 重叠`).toBe(false)
      }
    }
  })

  it('不同布局类型的坐标确实不同（非空壳）', () => {
    const signatures = new Set(types.map(t => JSON.stringify(generateLayoutPositions(t, ROOMS))))
    expect(signatures.size).toBe(types.length)
  })

  it('空房间列表返回空数组', () => {
    expect(generateLayoutPositions('grid', [])).toEqual([])
  })

  it('sticker 每张房间卡带 ±3°~±9° 倾角，跳过 ±2° 内', () => {
    const pos = generateLayoutPositions('sticker', ROOMS)
    expect(pos.length).toBeGreaterThan(0)
    for (const p of pos) {
      expect(p.rotation).toBeDefined()
      const r = p.rotation as number
      expect(Math.abs(r)).toBeGreaterThanOrEqual(3)
      expect(Math.abs(r)).toBeLessThanOrEqual(9)
    }
  })

  it('sticker 不注入 kind/text（便签由预设数据另行提供）', () => {
    for (const p of generateLayoutPositions('sticker', ROOMS)) {
      expect(p.kind).toBeUndefined()
      expect(p.text).toBeUndefined()
    }
  })
})

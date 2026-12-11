// 单书进度曲线纯函数：按日聚合、累计时长、SVG 点映射
import { describe, it, expect } from 'vitest'
import { buildProgressCurve, curveToPoints } from '../reading-progress'
import type { ReadingSession } from '../types'

function s(bookId: string, date: string, startPage: number, endPage: number, duration: number, timestamp = date): ReadingSession {
  return { id: `${bookId}-${date}-${startPage}`, bookId, startPage, endPage, duration, date, timestamp }
}

describe('buildProgressCurve', () => {
  it('只聚合指定书的会话', () => {
    const rows = [s('a', '2026-12-01', 1, 10, 20), s('b', '2026-12-01', 1, 30, 40)]
    expect(buildProgressCurve(rows, 'a')).toHaveLength(1)
    expect(buildProgressCurve(rows, 'a')[0].page).toBe(10)
  })

  it('同一日多会话：页取最大 endPage，时长累加，会话数累计', () => {
    const rows = [
      s('a', '2026-12-01', 1, 10, 20, 'a'),
      s('a', '2026-12-01', 10, 25, 15, 'b'),
      s('a', '2026-12-02', 25, 40, 30),
    ]
    const pts = buildProgressCurve(rows, 'a')
    expect(pts).toHaveLength(2)
    expect(pts[0]).toMatchObject({ page: 25, minutes: 35, sessions: 2 })
    expect(pts[1]).toMatchObject({ page: 40, minutes: 65, sessions: 1 })
  })

  it('按日期升序，忽略非法时长与页码', () => {
    const rows = [s('a', '2026-12-03', 1, 5, 10), s('a', '2026-12-01', 0, 2, -5), s('a', '2026-12-02', 2, 3, NaN)]
    const pts = buildProgressCurve(rows, 'a')
    expect(pts.map(p => p.date)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03'])
    expect(pts[0].minutes).toBe(0)
    expect(pts[1].minutes).toBe(0)
    expect(pts[2].minutes).toBe(10)
  })

  it('空会话返回空数组', () => {
    expect(buildProgressCurve([], 'a')).toEqual([])
  })
})

describe('curveToPoints', () => {
  it('空集返回空串', () => {
    expect(curveToPoints([], 'page')).toBe('')
  })

  it('单点落中轴，多点均匀分布', () => {
    const pts = buildProgressCurve([s('a', '2026-12-01', 0, 5, 10)], 'a')
    expect(curveToPoints(pts, 'page')).toBe('50.00,0.00')
    const two = buildProgressCurve([s('a', '2026-12-01', 0, 5, 10), s('a', '2026-12-02', 5, 10, 10)], 'a')
    expect(curveToPoints(two, 'page', 10)).toBe('0.00,50.00 100.00,0.00')
  })

  it('max 参数控制纵轴缩放', () => {
    const pts = buildProgressCurve([s('a', '2026-12-01', 0, 5, 10)], 'a')
    expect(curveToPoints(pts, 'page', 10)).toBe('50.00,50.00')
  })
})

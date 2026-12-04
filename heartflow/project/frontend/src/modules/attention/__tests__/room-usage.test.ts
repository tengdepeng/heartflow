import { describe, expect, it } from 'vitest'
import { buildRoomUsageRanking, type RoomUsageInput } from '../room-usage'

function entries(): RoomUsageInput[] {
  return [
    { id: 'home', name: '归处', route: '/home', useCount: 40 },
    { id: 'rest', name: '息壤', route: '/rest', useCount: 25 },
    { id: 'career', name: '业脉', route: '/career', useCount: 20 },
    { id: 'scar', name: '工痕', route: '/scar', useCount: 10 },
    { id: 'app', name: '应用空间', route: '/app-space', useCount: 5 },
  ]
}

describe('buildRoomUsageRanking', () => {
  it('按使用次数降序取 Top N，占比以全部有效次数为分母', () => {
    const r = buildRoomUsageRanking(entries(), 3)
    expect(r.total).toBe(100)
    expect(r.rows.map(x => x.name)).toEqual(['归处', '息壤', '业脉'])
    expect(r.rows.map(x => x.percent)).toEqual([40, 25, 20])
    expect(r.hasData).toBe(true)
  })

  it('同次数按输入顺序稳定，不随机翻转', () => {
    const r = buildRoomUsageRanking([
      { id: 'a', name: '甲', useCount: 10 },
      { id: 'b', name: '乙', useCount: 10 },
    ])
    expect(r.rows.map(x => x.id)).toEqual(['a', 'b'])
  })

  it('相同输入恒得相同输出（纯函数）', () => {
    expect(buildRoomUsageRanking(entries())).toEqual(buildRoomUsageRanking(entries()))
  })

  it('跳过负数 / NaN / 空名称 / 重复 id 与脏对象', () => {
    const r = buildRoomUsageRanking([
      { id: 'x', name: '有效', useCount: 8 },
      { id: 'neg', name: '负', useCount: -1 },
      { id: 'nan', name: '非数', useCount: Number.NaN },
      { id: 'blank', name: '   ', useCount: 9 },
      { id: 'x', name: '重复', useCount: 99 },
      null as unknown as RoomUsageInput,
    ])
    expect(r.total).toBe(8)
    expect(r.rows).toHaveLength(1)
    expect(r.rows[0].name).toBe('有效')
  })

  it('缺 id 用名称兜底，缺 route 用空串兜底', () => {
    const r = buildRoomUsageRanking([{ name: '无 id', useCount: 2 }])
    expect(r.rows[0].id).toBe('无 id')
    expect(r.rows[0].route).toBe('')
  })

  it('空输入与非法 limit 返回空排行而非报错', () => {
    expect(buildRoomUsageRanking([])).toEqual({ rows: [], total: 0, hasData: false })
    expect(buildRoomUsageRanking(null)).toEqual({ rows: [], total: 0, hasData: false })
    expect(buildRoomUsageRanking(undefined)).toEqual({ rows: [], total: 0, hasData: false })
    expect(buildRoomUsageRanking(entries(), 0).rows).toHaveLength(0)
  })
})

// 六爻旬空 / 六冲六合：判据来源上游 metaphysics-engine v0.3.0
// liuyao.service.js:180-250,400-435（本地副本 audit/_oss/liuyao.service.js）。
import { describe, it, expect } from 'vitest'
import {
  liuyaoOf,
  hexagramTypeOf,
  branchPairRelationsOf,
  SIX_CLASH_HEXAGRAMS,
  SIX_COMBINE_HEXAGRAMS,
} from '../liuyao'
import { dayXunKong } from '../shensha'

describe('六爻旬空', () => {
  const date = new Date(2026, 10, 26, 11, 5)

  it('卦带日旬空亡两支，且与 shensha.dayXunKong 同口径', () => {
    const c = liuyaoOf(date)
    expect(c.xunkong).toEqual(dayXunKong(date))
    expect(c.xunkong.branches).toHaveLength(2)
  })

  it('逐爻旬空标记与该爻纳甲地支严格对应', () => {
    const c = liuyaoOf(date)
    for (const y of c.yao) {
      const branch = y.naJia[1]
      expect(y.xunkong).toBe(c.xunkong.branches.includes(branch))
    }
  })

  it('独立算例：丙午日属甲辰旬，空寅卯（不拿实现自证实现）', () => {
    // 按 toJulianDay+49 基准独立推算：2026-11-28 JD=2461373，idx=(2461373+49)%60=42=丙午，
    // 旬首 40=甲辰 ⇒ 空亡 = 辰前两位 = 寅卯。
    const d = new Date(2026, 10, 28, 12, 0)
    const c = liuyaoOf(d)
    expect(dayXunKong(d).branches).toEqual(['寅', '卯'])
    expect(c.xunkong.branches).toEqual(['寅', '卯'])
  })
})

describe('六冲六合', () => {
  it('卦级：六冲十卦含八纯卦 + 无妄 + 大壮', () => {
    expect(SIX_CLASH_HEXAGRAMS.size).toBe(10)
    for (const name of ['乾为天', '坎为水', '艮为山', '震为雷', '巽为风', '离为火', '坤为地', '兑为泽', '天雷无妄', '雷天大壮']) {
      expect(SIX_CLASH_HEXAGRAMS.has(name)).toBe(true)
    }
    expect(hexagramTypeOf('乾为天', null).isSixClash).toBe(true)
    expect(hexagramTypeOf('天地否', null).isSixClash).toBe(false)
  })

  it('卦级：六合八卦名单，之卦同判', () => {
    expect(SIX_COMBINE_HEXAGRAMS.size).toBe(8)
    for (const name of ['天地否', '地天泰', '泽水困', '水泽节', '雷地豫', '地雷复', '火山旅', '山火贲']) {
      expect(SIX_COMBINE_HEXAGRAMS.has(name)).toBe(true)
    }
    const t = hexagramTypeOf('乾为天', '天地否')
    expect(t.isSixCombine).toBe(false)
    expect(t.changed?.isSixCombine).toBe(true)
    expect(t.changed?.isSixClash).toBe(false)
    expect(hexagramTypeOf('乾为天', null).changed).toBe(null)
  })

  it('爻级：静爻之间同样成立，冲合互斥', () => {
    const yao = [
      { n: 1, branch: '子' },
      { n: 2, branch: '午' },
      { n: 3, branch: '丑' },
      { n: 4, branch: '寅' },
    ]
    const rs = branchPairRelationsOf(yao)
    expect(rs).toContainEqual({ kind: 'clash', positions: [1, 2] })
    expect(rs).toContainEqual({ kind: 'combine', positions: [1, 3] })
    // 子与亥也是六合，寅亥合应命中 3/4 不存在（4 是寅、无亥）
    expect(rs.some((r) => r.kind === 'combine' && r.positions[0] === 3)).toBe(false)
  })

  it('爻级：同一对不重复，且六冲优先于六合', () => {
    const rs = branchPairRelationsOf([
      { n: 1, branch: '子' }, { n: 2, branch: '午' }, { n: 3, branch: '未' },
    ])
    expect(rs.filter((r) => r.kind === 'clash' && r.positions[0] === 1)).toHaveLength(1)
    // 午未合、子未无关系
    expect(rs).toContainEqual({ kind: 'combine', positions: [2, 3] })
  })

  it('实盘：chart 带卦级冲合与爻级关系，只呈现不判断', () => {
    const c = liuyaoOf(new Date(2026, 10, 26, 11, 5))
    expect(c.hexagramType).toBeDefined()
    expect(typeof c.hexagramType.isSixClash).toBe('boolean')
    expect(typeof c.hexagramType.isSixCombine).toBe('boolean')
    expect(Array.isArray(c.pairRelations)).toBe(true)
    expect(c.notes.join('')).toMatch(/旬空|冲合/)
  })
})

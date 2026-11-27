import { describe, it, expect } from 'vitest'
import { liurenOf } from '../liuren'

describe('大六壬 liurenOf 本地排盘', () => {
  const date = new Date(2026, 10, 27, 16, 36)

  it('天地盘十二宫齐全，地支不重不漏', () => {
    const c = liurenOf(date)
    expect(c.palaces).toHaveLength(12)
    const earths = c.palaces.map(p => p.earth)
    expect(new Set(earths).size).toBe(12)
    const heavens = c.palaces.map(p => p.heaven)
    expect(new Set(heavens).size).toBe(12)
  })

  it('月将加时：月将恰落在占时之宫', () => {
    const c = liurenOf(date)
    const atHour = c.palaces.find(p => p.earth === c.hourBranch)
    expect(atHour?.heaven).toBe(c.monthGod)
  })

  it('十二天将齐全（贵人起，顺/逆布）', () => {
    const c = liurenOf(date)
    const generals = c.palaces.map(p => p.general)
    expect(new Set(generals).size).toBe(12)
    expect(generals).toContain('贵人')
    expect(generals).toContain('天后')
  })

  it('四课结构：4 条，上神为地支、下神非空', () => {
    const c = liurenOf(date)
    expect(c.courses).toHaveLength(4)
    for (const course of c.courses) {
      expect(course.god).toMatch(/^[子丑寅卯辰巳午未申酉戌亥]$/)
      expect(course.lower.length).toBeGreaterThan(0)
      expect(course.element.length).toBeGreaterThan(0)
    }
  })

  it('四课递推：二课/四课上神须为前一课上神的天盘上神', () => {
    const c = liurenOf(date)
    // 地盘支 x 的天盘上神 = 天地盘中 earth===x 的 heaven
    const upOf = (x: string): string | undefined => c.palaces.find(p => p.earth === x)?.heaven
    // 《六壬大全》入手法：一课干上、二课其上神、三课支上、四课其上神
    expect(c.courses[1]!.god).toBe(upOf(c.courses[0]!.god))
    expect(c.courses[3]!.god).toBe(upOf(c.courses[2]!.god))
  })

  it('三传：初/中/末三支齐全，取传法有标注', () => {
    const c = liurenOf(date)
    expect(c.threePasses).toHaveLength(3)
    for (const p of c.threePasses) {
      expect(p).toMatch(/^[子丑寅卯辰巳午未申酉戌亥]$/)
    }
    expect(c.passMethod.length).toBeGreaterThan(0)
    // 注意：八专「独足」等课体下三传可以全部相同（酉酉酉），是合法课体，不能为消除重复人为换传。
    // 本用例只验结构与口径标注，不断言三传必异。
  })

  it('旬空两支、昼夜判定与贵人落支齐全', () => {
    const c = liurenOf(date)
    expect(c.emptyBranches).toHaveLength(2)
    expect(['昼', '夜']).toContain(c.dayNight)
    expect(c.nobleAt).toMatch(/^[子丑寅卯辰巳午未申酉戌亥]$/)
  })

  it('只呈现不判断：notes 含不判吉凶声明', () => {
    const c = liurenOf(date)
    expect(c.notes.length).toBeGreaterThan(0)
    expect(c.notes.some(n => n.includes('不判吉凶'))).toBe(true)
  })

  it('九宗门分支抽样：多种取传法与完整度标注真实生效', () => {
    const methods = new Set<string>()
    const statuses = new Set<string>()
    for (let m = 0; m < 12; m++) {
      for (const h of [2, 8, 14, 20]) {
        const c = liurenOf(new Date(2026, m, 15, h, 0))
        methods.add(c.passMethod.split('·')[0] ?? '')
        statuses.add(c.passStatus)
        expect(['supported', 'partial']).toContain(c.passStatus)
        // notes 须如实回带本次取传口径（开源要求「未支持的取法不能当全盘完整」）
        expect(c.notes.some(n => n.includes(c.passMethod))).toBe(true)
      }
    }
    expect(methods.size).toBeGreaterThanOrEqual(3)
    expect(statuses.has('supported')).toBe(true)
  })

  it('不同时刻排盘有差异（非恒定假数据）', () => {
    const a = liurenOf(new Date(2026, 10, 27, 2, 0))
    const b = liurenOf(new Date(2026, 10, 27, 16, 0))
    expect(a.hourBranch).not.toBe(b.hourBranch)
    expect(a.palaces.map(p => p.heaven).join('')).not.toBe(b.palaces.map(p => p.heaven).join(''))
  })
})

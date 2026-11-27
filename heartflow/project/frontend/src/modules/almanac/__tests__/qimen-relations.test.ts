import { describe, expect, it } from 'vitest'
import { qimenOf } from '../qimen'

/** 五行相克（测试内独立口径，不依赖引擎导出） */
const KE: Record<string, string> = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' }
const PALACE_EL: Record<number, string> = { 1: '水', 2: '土', 3: '木', 4: '木', 5: '土', 6: '金', 7: '金', 8: '土', 9: '火' }
const GATE_EL: Record<string, string> = {
  休门: '水', 生门: '土', 伤门: '木', 杜门: '木', 景门: '火', 死门: '土', 惊门: '金', 开门: '金',
}
const TOMB: Record<string, number> = { 甲: 2, 乙: 2, 丙: 6, 丁: 6, 戊: 6, 己: 6, 庚: 8, 辛: 8, 壬: 4, 癸: 4 }
const JIXING: Record<string, number> = { 戊: 3, 己: 2, 庚: 8, 辛: 9, 壬: 4, 癸: 4 }
const YIMA: Record<string, string> = {
  申: '寅', 子: '寅', 辰: '寅', 寅: '申', 午: '申', 戌: '申',
  亥: '巳', 卯: '巳', 未: '巳', 巳: '亥', 酉: '亥', 丑: '亥',
}
const BRANCH_PALACE: Record<string, number> = {
  子: 1, 丑: 8, 寅: 8, 卯: 3, 辰: 4, 巳: 4, 午: 9, 未: 2, 申: 2, 酉: 7, 戌: 6, 亥: 6,
}
describe('奇门关系量（开源判据移植 · 只呈现不判断）', () => {
  it('relations 字段存在：九宫每宫都有客观关系量', () => {
    const q = qimenOf(new Date(2026, 10, 27, 14, 0, 0))
    expect(q.cells).toHaveLength(9)
    for (const c of q.cells) {
      // 红灯点：未实现时 relations 为 undefined
      expect(c.relations, `宫${c.n} relations 未实现`).toBeDefined()
    }
  })

  it('门迫=门克宫、门制=宫克门（定义级断言，遍历样本）', () => {
    let poCount = 0
    let zhiCount = 0
    for (let d = 1; d <= 28; d++) {
      const q = qimenOf(new Date(2026, 10, d, 14, 0, 0))
      for (const c of q.cells) {
        const r = c.relations!
        if (r.isGatePo) {
          poCount++
          expect(KE[GATE_EL[c.gate!]]).toBe(PALACE_EL[c.n]) // 门克宫
          expect(r.isGateZhi).toBe(false)
        }
        if (r.isGateZhi) {
          zhiCount++
          expect(KE[PALACE_EL[c.n]]).toBe(GATE_EL[c.gate!]) // 宫克门
          expect(r.isGatePo).toBe(false)
        }
      }
    }
    expect(poCount, '应命中门迫样本').toBeGreaterThan(0)
    expect(zhiCount, '应命中门制样本').toBeGreaterThan(0)
  })

  it('入墓取天盘干、击刑取地盘干（三奇不论击刑）', () => {
    let tombCount = 0
    let jixingCount = 0
    for (let h = 0; h < 24; h++) {
      const q = qimenOf(new Date(2026, 10, 27, h, 0, 0))
      for (const c of q.cells) {
        const r = c.relations!
        if (r.heavenStemTomb) { tombCount++; expect(TOMB[c.heavenStem]).toBe(c.n) }
        if (r.isJixing) { jixingCount++; expect(JIXING[c.earthStem]).toBe(c.n); expect('乙丙丁'.includes(c.earthStem)).toBe(false) }
      }
    }
    expect(tombCount).toBeGreaterThan(0)
    expect(jixingCount).toBeGreaterThan(0)
  })

  it('时旬空亡落宫 + 中宫恒非空；驿马按日支、同一日各时辰不变', () => {
    const date = new Date(2026, 10, 27, 14, 0, 0)
    const q = qimenOf(date)
    // 时旬空亡：时干支所属旬的空亡二支
    expect(q.xunkong).toBeDefined()
    const empties = q.xunkong!.branches
    expect(empties).toHaveLength(2)
    for (const c of q.cells) {
      if (c.n === 5) expect(c.relations!.isXunkong).toBe(false)
    }
    const xkPalaces = empties.map((b) => BRANCH_PALACE[b]).filter((n) => n !== 5)
    for (const c of q.cells) expect(c.relations!.isXunkong).toBe(xkPalaces.includes(c.n))

    // 驿马：日支定
    const dayBranch = q.dayGanzhi[1] ?? ''
    expect(q.yima).toBeDefined()
    expect(q.yima!.branch).toBe(YIMA[dayBranch])
    expect(q.yima!.palace).toBe(BRANCH_PALACE[YIMA[dayBranch]!])
    const yimaHours = [2, 8, 14, 20].map((h) => qimenOf(new Date(2026, 10, 27, h, 0, 0)).yima!.branch)
    expect(new Set(yimaHours).size).toBe(1)
  })

  it('天地盘同干为非中宫伏吟；中宫恒排除；notes 如实标注口径', () => {
    let fuyinCount = 0
    for (let d = 1; d <= 28; d++) {
      const q = qimenOf(new Date(2026, 9, d, 9, 0, 0))
      for (const c of q.cells) {
        if (c.relations!.isFuyin) {
          fuyinCount++
          expect(c.n).not.toBe(5)
          expect(c.heavenStem).toBe(c.earthStem)
        }
        if (c.n === 5) expect(c.relations!.isFuyin).toBe(false)
      }
    }
    expect(fuyinCount).toBeGreaterThan(0)
    const q = qimenOf(new Date(2026, 10, 27, 14, 0, 0))
    expect(q.notes.some((n) => n.includes('门迫'))).toBe(true)
    expect(q.notes.some((n) => n.includes('不作吉凶判断'))).toBe(true)
  })
})

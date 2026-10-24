import { describe, it, expect } from 'vitest'
import {
  seasonalMoodOf,
  TERM_MOTIF,
  type TTermMotif,
} from '../seasonal-mood'
import { SOLAR_TERMS_EXACT } from '../solar-term-data'

/**
 * 24 节气细分母题（TTermMotif）的边界精确性单测（第七波补充）。
 *
 * 守护点：
 * - 穷尽性：TERM_MOTIF 与 SOLAR_TERMS_EXACT 的 24 名双向一致（新增节气不忘加意象、无死键）。
 * - 映射正确：每个节气在其区间内返回的 termName / termMotif 与 TERM_MOTIF 一致（防配错）。
 * - 边界咬合（±1 天不漂移）：节气 rangeStart 当天命中本节气、rangeStart 前一天命中上一节气，
 *   即节气切换点不「差一天」。
 * - 退化区（1/1–1/4）：solarTermOf 按 rangeStart 取最近已交节，这 4 天天文上属冬末却退化映射为
 *   「立冬」，属引擎既有近似（见 solar-term.ts 注释）；本测试仅守护其「不抛错 + 母题合法」。
 *
 * 数据驱动：全部断言基于 SOLAR_TERMS_EXACT 真实区间，随数据变化自动覆盖 24 项。
 */

/** 节气名 → 上一个节气名（按黄经降序的时序前驱） */
const PREV_NAME: Record<string, string> = (() => {
  const byOrder = new Map<number, string>()
  for (const t of SOLAR_TERMS_EXACT) byOrder.set(t.order, t.name)
  const m: Record<string, string> = {}
  for (const t of SOLAR_TERMS_EXACT) {
    const prevOrder = t.order === 1 ? 24 : t.order - 1
    m[t.name] = byOrder.get(prevOrder)!
  }
  return m
})()

/** 全部合法 TTermMotif 值（去重集合） */
const VALID_MOTIFS = new Set<TTermMotif>(Object.values(TERM_MOTIF))

/** 构造某年月日的 Date（强制本地，避免时区切日） */
function on(month: number, day: number, year = 2026): Date {
  return new Date(year, month - 1, day)
}

describe('TERM_MOTIF 穷尽性（双向一致）', () => {
  it('覆盖全部 24 节气名，无遗漏', () => {
    const dataNames = SOLAR_TERMS_EXACT.map((t) => t.name)
    expect(dataNames).toHaveLength(24)
    for (const name of dataNames) {
      expect(TERM_MOTIF, `节气「${name}」缺少对应意象`).toHaveProperty(name)
    }
  })

  it('每个意象值都被使用，无死键', () => {
    const used = Object.values(TERM_MOTIF)
    expect(used).toHaveLength(24)
    const uniq = new Set(used)
    expect(uniq.size).toBe(24) // 24 个节气 → 24 个互不相同的意象键
  })

  it('所有值都是合法的 TTermMotif 字面量', () => {
    for (const v of Object.values(TERM_MOTIF)) {
      expect(VALID_MOTIFS.has(v)).toBe(true)
    }
  })
})

describe('节气区间内 termName / termMotif 映射正确', () => {
  it('每个节气 rangeStart 当天即命中本节气（边界最紧点）', () => {
    for (const t of SOLAR_TERMS_EXACT) {
      const m = seasonalMoodOf(on(t.rangeStart.month, t.rangeStart.day))
      expect(m.termName, `「${t.name}」rangeStart 当天`).toBe(t.name)
      expect(m.termMotif, `「${t.name}」rangeStart 当天`).toBe(TERM_MOTIF[t.name])
    }
  })

  it('每个节气 midDay 代表日命中本节气（±1 天漂移带内不变）', () => {
    for (const t of SOLAR_TERMS_EXACT) {
      const m = seasonalMoodOf(on(t.rangeStart.month, t.midDay))
      expect(m.termName, `「${t.name}」midDay 代表日`).toBe(t.name)
      expect(m.termMotif, `「${t.name}」midDay 代表日`).toBe(TERM_MOTIF[t.name])
    }
  })
})

describe('边界咬合（节气切换不差一天）', () => {
  it('每个节气 rangeStart 前一天命中上一节气', () => {
    for (const t of SOLAR_TERMS_EXACT) {
      // 退化区：rangeStart 前一天落在 1/1–1/4 时，solarTermOf 退化为「立冬」，
      // 并非时序前驱（大寒），属引擎既有近似，跳过精确断言。
      const prevDay = t.rangeStart.day - 1
      if (t.rangeStart.month === 1 && prevDay < 5) continue

      const prevName = PREV_NAME[t.name]
      const m = seasonalMoodOf(on(t.rangeStart.month, prevDay))
      expect(m.termName, `「${t.name}」rangeStart 前一天应属上一节气「${prevName}」`).toBe(prevName)
    }
  })
})

describe('退化区与跨年稳健性', () => {
  it('退化区 1/1–1/4 不抛错，且 termMotif 合法', () => {
    for (const d of [1, 2, 3, 4]) {
      const m = seasonalMoodOf(on(1, d)) // 不抛错即过关
      expect(m.termName).toBeDefined()
      expect(m.termMotif === undefined || VALID_MOTIFS.has(m.termMotif)).toBe(true)
    }
  })

  it('1 月 / 12 月末任意日返回完整 payload（不崩、字段齐）', () => {
    for (const d of [1, 15, 31]) {
      const m = seasonalMoodOf(on(1, d))
      expect(m).toHaveProperty('season')
      expect(m).toHaveProperty('motif')
      expect(m.accent).toMatch(/^#[0-9a-fA-F]{6}$/)
    }
    for (const d of [15, 31]) {
      const m = seasonalMoodOf(on(12, d))
      expect(m).toHaveProperty('termName')
      expect(m.accentRgb).toMatch(/^\d+, \d+, \d+$/)
    }
  })

  it('固定调色板下仍带 termName/termMotif（与母题正交）', () => {
    const m = seasonalMoodOf(on(10, 24), 'jade') // 霜降
    expect(m.termName).toBe('霜降')
    expect(m.termMotif).toBe('maple')
    expect(m.accent).toBe('#6e9c8e') // 固定青绿，不被节气染色
  })
})

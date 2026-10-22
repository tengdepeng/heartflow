// ============================================================
// 择吉事项库测试
//
// 判别力：
//  · 事项目录必须覆盖宜忌表里出现的所有条目（防"下拉里有、判定表里没有"的错位）
//  · itemOutlook 的宜/忌计数必须与逐日直查一致（防"筛出来的日子其实不宜"）
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  ZERI_CATALOG,
  ZERI_CATEGORY_LABEL,
  zeriItemOf,
  zeriItemsByCategory,
  allZeriNames,
  isYiFor,
  isJiFor,
  type ZeriCategory,
} from '../zeri-catalog'
import { ZERI_ITEMS, itemOutlook, findLuckyDays } from '../fortune'
import { dayYiJi, dayBuilding } from '../index'

function ymd(y: number, m: number, d: number): Date {
  return new Date(y, m - 1, d, 12, 0, 0)
}

describe('事项目录', () => {
  it('条目数足够（≥50 项）', () => {
    expect(ZERI_CATALOG.length).toBeGreaterThanOrEqual(50)
  })

  it('事项名无重复', () => {
    const names = ZERI_CATALOG.map((i) => i.name)
    expect(new Set(names).size).toBe(names.length)
  })

  it('每个事项的类别合法且说明非空', () => {
    const valid: ZeriCategory[] = ['human', 'earth', 'wealth', 'life', 'move', 'house', 'misc']
    for (const it of ZERI_CATALOG) {
      expect(valid).toContain(it.category)
      expect(ZERI_CATEGORY_LABEL[it.category].length).toBeGreaterThan(0)
      expect(it.note.length).toBeGreaterThan(6)
    }
  })

  it('按类别取事项非空', () => {
    for (const cat of Object.keys(ZERI_CATEGORY_LABEL) as ZeriCategory[]) {
      expect(zeriItemsByCategory(cat).length).toBeGreaterThan(0)
    }
  })

  it('allZeriNames 返回全部去重事项名，且与目录一致', () => {
    const names = allZeriNames()
    expect(names.length).toBe(ZERI_CATALOG.length)
    expect(new Set(names).size).toBe(names.length)
    for (const n of names) expect(zeriItemOf(n)?.name).toBe(n)
  })

  it('查事项元信息：命中与未命中', () => {
    expect(zeriItemOf('嫁娶')?.category).toBe('human')
    expect(zeriItemOf('动土')?.category).toBe('earth')
    expect(zeriItemOf('不存在的项')).toBeUndefined()
  })

  it('宜/忌判定函数按精确名匹配', () => {
    expect(isYiFor(['嫁娶', '动土'], '嫁娶')).toBe(true)
    expect(isYiFor(['嫁娶'], '动土')).toBe(false)
    expect(isJiFor(['安葬'], '安葬')).toBe(true)
    expect(isJiFor(['嫁娶'], '安葬')).toBe(false)
  })
})

describe('事项目录与宜忌表对齐（防错位）', () => {
  it('宜忌表里出现的每个条目都能在事项库查到（或至少是可理解的通用词）', () => {
    // 允许的"不在目录内"词：建除专有或不属于择吉事项的术语
    const ALLOW = new Set(['好', '五富', '坚柱', '经渠', '塞穴', '修补', '远行', '乘船', '开市', '登高'])
    const missing = new Set<string>()
    for (let i = 1; i <= 28; i++) {
      for (const day of [ymd(2024, 1, i), ymd(2024, 6, i), ymd(2024, 11, i)]) {
        const r = dayYiJi(day)
        for (const name of [...r.yi, ...r.ji]) {
          if (!zeriItemOf(name) && !ALLOW.has(name)) missing.add(name)
        }
      }
    }
    expect([...missing]).toEqual([])
  })

  it('择吉下拉项全部存在于事项库', () => {
    for (const it of ZERI_ITEMS) {
      expect(zeriItemOf(it.key), `${it.key} 不在事项库`).toBeTruthy()
    }
  })

  it('择吉下拉不含"判定表里查不到"的项（曾出现过「开业」错位）', () => {
    // 逐项验证：下拉里的每个事项，在 90 天内至少能命中一次「宜」
    for (const it of ZERI_ITEMS) {
      const hits = findLuckyDays(ymd(2024, 1, 1), 90, it.key)
      expect(hits.length, `${it.key} 在 90 天内一次都没命中，疑似错位`).toBeGreaterThan(0)
    }
  })

  it('下拉项无重复', () => {
    const keys = ZERI_ITEMS.map((i) => i.key)
    expect(new Set(keys).size).toBe(keys.length)
  })
})

describe('itemOutlook（通书式查询）', () => {
  it('宜日计数与逐日直查一致', () => {
    const from = ymd(2024, 1, 1)
    const days = 90
    const o = itemOutlook(from, days, '嫁娶')
    let expectYi = 0
    for (let i = 0; i < days; i++) {
      const d = new Date(2024, 0, 1 + i, 12)
      if (dayYiJi(d).yi.includes('嫁娶')) expectYi++
    }
    expect(o.yiDays).toHaveLength(expectYi)
    expect(o.total).toBe(days)
  })

  it('忌日计数与逐日直查一致', () => {
    const from = ymd(2024, 1, 1)
    const days = 90
    const o = itemOutlook(from, days, '嫁娶')
    let expectJi = 0
    for (let i = 0; i < days; i++) {
      const d = new Date(2024, 0, 1 + i, 12)
      const r = dayYiJi(d)
      if (!r.yi.includes('嫁娶') && r.ji.includes('嫁娶')) expectJi++
    }
    expect(o.jiDays).toHaveLength(expectJi)
  })

  it('宜与忌不重叠（同一日不会既宜又忌）', () => {
    const o = itemOutlook(ymd(2024, 1, 1), 120, '嫁娶')
    const yiSet = new Set(o.yiDays.map((d) => d.dateKey))
    for (const j of o.jiDays) expect(yiSet.has(j.dateKey)).toBe(false)
  })

  it('返回事项元信息（类别与说明）', () => {
    const o = itemOutlook(ymd(2024, 1, 1), 30, '动土')
    expect(o.item).toBe('动土')
    expect(o.category).toBe('earth')
    expect(o.note.length).toBeGreaterThan(6)
  })

  it('未知事项：元信息为空但仍能跑（不抛异常）', () => {
    const o = itemOutlook(ymd(2024, 1, 1), 30, '不存在的项')
    expect(o.category).toBe('misc')
    expect(o.note).toBe('')
    expect(o.yiDays).toHaveLength(0)
  })

  it('宜日的建除值与逐日直查一致', () => {
    const o = itemOutlook(ymd(2024, 1, 1), 60, '开市')
    for (const d of o.yiDays) {
      expect(d.building).toBe(dayBuilding(d.date))
    }
  })

  it('days 为 0 或负数时返回空而不抛错', () => {
    expect(itemOutlook(ymd(2024, 1, 1), 0, '嫁娶').yiDays).toHaveLength(0)
    expect(itemOutlook(ymd(2024, 1, 1), -5, '嫁娶').yiDays).toHaveLength(0)
  })
})

describe('事项说明守宪法', () => {
  it('说明文本不得出现评判性断言', () => {
    for (const it of ZERI_CATALOG) {
      expect(it.note, `${it.name} 含评判性断言`).not.toMatch(/大吉|大凶|必|保证|定能|诸事不宜/)
    }
  })

  it('说明文本应带"传统"限定（表明是民俗口径而非事实）', () => {
    const withoutHedge = ZERI_CATALOG.filter((i) => !/传统|通书/.test(i.note))
    expect(withoutHedge.map((i) => i.name)).toEqual([])
  })
})
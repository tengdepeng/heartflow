// ============================================================
// QA · P2-3 三处日期炸弹修复的**判别力**独立验证（查假绿）
// ------------------------------------------------------------
// 主理人改了 3 个测试文件。本文件**不复用**实现方的任何断言与种子，
// 独立重算判据，专门回答「改完之后断言还是不是有判别力」：
//   A  AlmanacCalendar：跨年窗口下**旧方法必红、新方法必绿**（复现原始炸弹）
//                      + title→dateKey 的 DOM 级核对 + 变异测试（防空转）
//   B  BagBridgePanel ：两点间隔是否严格 30 天 ⇒ dailyGrowthRate 0.2 ⇒ 275/75
//                      + 变异（间隔改 15 天 ⇒ 预测必变 ⇒ 断言会红）
//                      + 两点是否都落在 getGrowthTrend(90) 窗口内
//   C  Archive        ：selectInactive 只选中 3 条且「10 天前那条」不入选
//                      + 变异（那条滑过 90 天 ⇒ 4 条 ⇒「归档 3 条」必红）
// ⚠️ 只读实现，不改任何产品/测试文件。
// ============================================================
import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { getLocalDateKey } from '../utils/time'
import { nextFestivals } from '../modules/almanac/festival'
import { selectInactive, DEFAULT_THRESHOLD_DAYS } from '../modules/archive/auto-archive'

// ---- AlmanacCalendar 的 constitution-effect 门控（与实现方同口径，仅本文件内 mock）----
vi.mock('../engine/constitution-effect', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../engine/constitution-effect')>()
  return {
    ...actual,
    isTargetActive: vi.fn(() => actual.isTargetActive('almanac:neutral' as never)),
  }
})

afterEach(() => {
  vi.useRealTimers()
})

// ============================================================
// A · AlmanacCalendar 跨年排序
// ============================================================
describe('QA-P23-A AlmanacCalendar 跨年排序判别力', () => {
  /** 跨年窗口：2026-12-10 ⇒ 接下来 3 个节日含次年 01-01 */
  const CROSS_YEAR_TODAY = new Date(2026, 11, 10, 12, 0, 0)

  it('A1 旧方法（MM-DD 文本排序）在跨年窗口必红，新方法（完整 YYYY-MM-DD）必绿', () => {
    const full = nextFestivals(CROSS_YEAR_TODAY, 3).map((f) => f.dateKey)
    const mmdd = full.map((k) => k.slice(5))
    console.log('   A1 full=', full, ' mmdd=', mmdd)
    expect(full.length).toBe(3)
    expect(new Set(full).size).toBe(3) // 三个日期互不相同 ⇒ 排序断言不是空转
    expect([...full].sort()).toEqual(full) // 新方法：升序
    expect([...mmdd].sort()).not.toEqual(mmdd) // 旧方法：必红（= 原始炸弹最小复现）
    expect(mmdd).toContain('01-01') // 确实跨年
  })

  it('A2 变异测试：交换两个日期后新方法的断言必须能红（证明非空转）', () => {
    const full = nextFestivals(CROSS_YEAR_TODAY, 3).map((f) => f.dateKey)
    const swapped = [full[0], full[2], full[1]]
    expect([...swapped].sort()).not.toEqual(swapped)
  })

  it('A3 DOM 级：title 前 10 位 === 完整 dateKey，且与渲染的 MM-DD 同源；DOM 顺序按完整日期升序', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(CROSS_YEAR_TODAY)
    const { default: AlmanacCalendar } = await import('../components/AlmanacCalendar.vue')
    const w = mount(AlmanacCalendar, { props: { initialYear: 2026, initialMonth: 12 } })
    const items = w.findAll('.ac-upcoming-item')
    expect(items.length).toBe(3)
    const full = items.map((b) => (b.attributes('title') ?? '').slice(0, 10))
    const mmdd = items.map((b) => b.find('.ac-upcoming-date').text())
    console.log('   A3 DOM full=', full, ' mmdd=', mmdd)
    for (const d of full) expect(d).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    // title 的 MM-DD 段与组件渲染的 .ac-upcoming-date 必须一致 ⇒ slice(0,10) 真的取到了 dateKey
    expect(full.map((d) => d.slice(5))).toEqual(mmdd)
    expect([...full].sort()).toEqual(full) // DOM 顺序按完整日期升序
    expect([...mmdd].sort()).not.toEqual(mmdd) // MM-DD 顺序确实"看起来乱"（这正是旧炸弹）
  })
})

// ============================================================
// B · BagBridgePanel 趋势间隔 / 预测判别力
// ============================================================
describe('QA-P23-B BagBridgePanel 趋势判别力', () => {
  const dayKey = (daysAgo: number) => getLocalDateKey(new Date(Date.now() - daysAgo * 86_400_000))
  /** 与 bag-analytics 计算 dailyGrowthRate 完全同口径：date 字符串按 UTC 解析 */
  const calc = (lastAvg: number, firstAvg: number, d1: string, d2: string) => {
    const days = (new Date(d2).getTime() - new Date(d1).getTime()) / (1000 * 60 * 60 * 24)
    const rate = days > 0 ? (lastAvg - firstAvg) / days : 0
    return { days, rate }
  }

  it('B1 修复后两点间隔严格 30 天 ⇒ rate = 0.2 ⇒ 预测 275 / 75（与实现断言同值）', () => {
    const d60 = dayKey(60)
    const d30 = dayKey(30)
    const { days, rate } = calc(51, 45, d60, d30)
    console.log(`   B1 d60=${d60} d30=${d30} 间隔=${days}天 rate=${rate}`)
    expect(days).toBe(30)
    expect(rate).toBeCloseTo(0.2, 10)
    expect(Math.ceil((80 - 25) / rate)).toBe(275) // 技能 25 → 275 天
    expect(Math.ceil((80 - 65) / rate)).toBe(75) // 工具 65 → 75 天
  })

  it('B2 变异：间隔若不是 30 天（如 15 天）⇒ 预测必变 ⇒ 实现断言会红（判别力成立）', () => {
    const { rate } = calc(51, 45, dayKey(60), dayKey(45))
    const d80_25 = Math.ceil((80 - 25) / rate)
    console.log(`   B2 变异（间隔15天）rate=${rate} ⇒ 约${d80_25}天（≠275）`)
    expect(d80_25).not.toBe(275)
  })

  it('B3 两点都落在 getGrowthTrend(90) 窗口内（cutoff = 今天 − 90 天，本地日键，字符串比较）', () => {
    const cutoff = getLocalDateKey(new Date(Date.now() - 90 * 86_400_000))
    console.log(`   B3 cutoff=${cutoff} d60=${dayKey(60)} d30=${dayKey(30)}`)
    expect(dayKey(60) >= cutoff).toBe(true)
    expect(dayKey(30) >= cutoff).toBe(true)
  })
})

// ============================================================
// C · Archive 自动归档判别力
// ============================================================
describe('QA-P23-C Archive 自动归档判别力', () => {
  const iso = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()

  it('C1 200天前 ×3 + 10天前 ×1 ⇒ 只选中 3 条，「10 天前那条」不入选', () => {
    const items = [
      { id: 'm1', ts: iso(200) },
      { id: 'm2', ts: iso(10) },
      { id: 'r1', ts: iso(200) },
      { id: 'n1', ts: iso(200) },
    ]
    const sel = selectInactive(items, (i) => i.ts, () => true, DEFAULT_THRESHOLD_DAYS, new Date())
    console.log('   C1 选中=', sel.map((i) => i.id).join(','))
    expect(DEFAULT_THRESHOLD_DAYS).toBe(90)
    expect(sel.length).toBe(3)
    expect(sel.map((i) => i.id)).not.toContain('m2')
  })

  it('C2 变异：那条「近期项」滑过 90 天阈值 ⇒ 选中 4 条 ⇒「归档 3 条」断言必红（判别力成立）', () => {
    const items = [
      { id: 'm1', ts: iso(200) },
      { id: 'm2', ts: iso(100) },
      { id: 'r1', ts: iso(200) },
      { id: 'n1', ts: iso(200) },
    ]
    const sel = selectInactive(items, (i) => i.ts, () => true, DEFAULT_THRESHOLD_DAYS, new Date())
    console.log('   C2 变异后选中=', sel.map((i) => i.id).join(','))
    expect(sel.length).toBe(4)
  })
})

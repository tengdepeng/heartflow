// ============================================================
// 四维时间轴 / 时间账本 · 纯逻辑回归
// 口径：过去=真实记录，今天=当前真实，未来=近 7 天日均线性外推；无记录绝不编造
// ============================================================

const ORIGINAL_TZ = process.env.TZ
process.env.TZ = 'Asia/Shanghai'

import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

type TSession = Record<string, unknown>
type TAnchor = Record<string, unknown>

const { kv, sessions, anchors } = vi.hoisted(() => ({
  kv: new Map<string, unknown>(),
  sessions: [] as TSession[],
  anchors: [] as TAnchor[],
}))

vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: (key: string, def: unknown) => (kv.has(key) ? kv.get(key) : def),
    getSessions: () => sessions,
    getAnchors: () => anchors,
  },
}))

vi.mock('../../garden/plant-growth', () => ({
  gardenSlotLabel: (id: string) => ({ novel: '写小说', reading: '读论文', calligraphy: '练字' }[id] || id),
}))

import {
  SPATIAL_DAY_MAX,
  SPATIAL_DAY_MIN,
  buildSpatialDayTrail,
  buildSpatialTimeSummary,
  clampSpatialDayOffset,
  formatSpatialDayLabel,
  loadSpatialDayFacts,
  loadSpatialDayLedger,
  resolveBootSpatialDayOffset,
} from '../spatial-time'

const NOW = new Date(2026, 11, 19, 16, 0, 0)
const pad = (n: number) => String(n).padStart(2, '0')
const isoAt = (offset: number, h: number, m = 0) => new Date(2026, 11, 19 + offset, h, m, 0, 0).toISOString()
const dayKey = (offset: number) => {
  const d = new Date(2026, 11, 19 + offset, 12, 0, 0, 0)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function seedFull() {
  kv.clear()
  sessions.length = 0
  anchors.length = 0
  kv.set('hf:reading:books', JSON.stringify([
    { id: 'book1', title: '时间之书', author: '测试书', totalPages: 100, currentPage: 50, status: 'reading', quotes: [] },
  ]))
  kv.set('hf:reading:sessions', JSON.stringify([
    { id: 'rs-y', bookId: 'book1', startPage: 20, endPage: 40, duration: 20, date: dayKey(-1), timestamp: isoAt(-1, 12) },
    { id: 'rs-t', bookId: 'book1', startPage: 40, endPage: 50, duration: 10, date: dayKey(0), timestamp: isoAt(0, 9) },
  ]))
  kv.set('anchor_journals', JSON.stringify([
    { id: 'j-y', title: '昨日手札', content: '真实手札记录', type: 'diary', createdAt: isoAt(-1, 21), roomId: 'reading' },
  ]))
  // 同一篇手札同时存在于兼容键里，账本必须按 id 去重
  kv.set('hf:anchor_journals', JSON.stringify([
    { id: 'j-y', title: '昨日手札', content: '真实手札记录', type: 'diary', createdAt: isoAt(-1, 21), roomId: 'reading' },
  ]))
  kv.set('ui:garden-plant-growth', {
    novel: { cycleMinutes: 30, lifetimeMinutes: 30, todayMinutes: 30, todayDate: dayKey(0), rounds: 1, blooms: 0, lastFocusAt: isoAt(0, 9) },
  })
  sessions.push(
    { id: 'nap-y', status: 'completed', mode: 'nap', plannedDuration: 30 * 60000, elapsed: 30 * 60000, startedAt: isoAt(-1, 13, 30), completedAt: isoAt(-1, 14), tags: [], remark: '' },
    { id: 'focus-y', status: 'completed', mode: 'focus', plannedDuration: 50 * 60000, elapsed: 50 * 60000, startedAt: isoAt(-1, 9), completedAt: isoAt(-1, 9, 50), tags: ['seed'], remark: '' },
    // 未完成会话绝不能计入
    { id: 'focus-running', status: 'running', mode: 'focus', plannedDuration: 50 * 60000, elapsed: 50 * 60000, startedAt: isoAt(0, 8), completedAt: null, tags: [], remark: '' },
  )
  anchors.push(
    { id: 'a-done', text: '昨日已完成心锚', done: true, targetDate: dayKey(-1), createdAt: isoAt(-2, 8), doneAt: isoAt(-1, 11), priority: 1, stage: 'today', driftCount: 0, remark: '' },
    { id: 'a-plan', text: '两天后的心锚', done: false, targetDate: dayKey(2), createdAt: isoAt(0, 8), priority: 1, stage: 'today', driftCount: 0, remark: '' },
  )
}

function seedNoBasis() {
  kv.clear()
  sessions.length = 0
  anchors.length = 0
  kv.set('hf:reading:books', JSON.stringify([
    { id: 'book1', title: '时间之书', author: '测试书', totalPages: 100, currentPage: 20, status: 'reading', quotes: [] },
  ]))
  kv.set('hf:reading:sessions', '[]')
  kv.set('anchor_journals', '[]')
  kv.set('hf:anchor_journals', '[]')
  anchors.push(
    { id: 'a-plan', text: '两天后的心锚', done: false, targetDate: dayKey(2), createdAt: isoAt(0, 8), priority: 1, stage: 'today', driftCount: 0, remark: '' },
  )
}

beforeEach(() => {
  seedFull()
})

afterAll(() => {
  process.env.TZ = ORIGINAL_TZ
})

describe('四维时间轴基础', () => {
  it('游标钳制在 -7..+7，并对日期标签区分记录/今天/预判', () => {
    expect(clampSpatialDayOffset(-99)).toBe(SPATIAL_DAY_MIN)
    expect(clampSpatialDayOffset(99)).toBe(SPATIAL_DAY_MAX)
    expect(clampSpatialDayOffset(Number.NaN)).toBe(0)
    expect(formatSpatialDayLabel(-1, NOW)).toBe('12-18 记录')
    expect(formatSpatialDayLabel(0, NOW)).toBe('12-19 今天')
    expect(formatSpatialDayLabel(2, NOW)).toBe('12-21 预判')
  })

  it('昨天聚合只认真实完成记录：5 条，未完成会话不计', () => {
    const facts = loadSpatialDayFacts(-1, NOW)
    expect(facts.isPast).toBe(true)
    expect(facts.focusMinutes).toBe(50)
    expect(facts.focusSessions).toBe(1)
    expect(facts.napMinutes).toBe(30)
    expect(facts.readingMinutes).toBe(20)
    expect(facts.readingPages).toBe(20)
    expect(facts.anchorsDone).toBe(1)
    expect(facts.journals).toBe(1)
    expect(facts.totalRecords).toBe(5)
    expect(facts.hasRecord).toBe(true)
    expect(buildSpatialTimeSummary(facts)).toContain('专注 50 分')
  })

  it('今天包含真实花园照料分钟，且不把未完成会话算作今日记录', () => {
    const facts = loadSpatialDayFacts(0, NOW)
    expect(facts.isToday).toBe(true)
    expect(facts.gardenTodayMinutes).toBe(30)
    expect(facts.focusMinutes).toBe(0)
    expect(facts.readingPages).toBe(10)
    expect(facts.anchorsDone).toBe(0) // 昨日完成只归属昨日
    expect(buildSpatialTimeSummary(facts)).toContain('心流花园 30 分')
  })

  it('未来按近 7 天总额 ÷7×天数取整：+2 天为专注+14 / 阅读+9页+9分 / 记录+2，并保留计划心锚', () => {
    const facts = loadSpatialDayFacts(2, NOW)
    expect(facts.isFuture).toBe(true)
    expect(facts.forecast.hasBasis).toBe(true)
    expect(facts.forecast.forecastFocusMinutes).toBe(14)
    expect(facts.forecast.forecastReadingPages).toBe(9)
    expect(facts.forecast.forecastReadingMinutes).toBe(9)
    expect(facts.forecast.forecastNapMinutes).toBe(9)
    expect(facts.forecast.forecastRecords).toBe(2)
    expect(facts.plannedAnchors).toBe(1)
    const summary = buildSpatialTimeSummary(facts)
    expect(summary).toContain('专注 +14 分')
    expect(summary).toContain('阅读 +9 页 / 9 分')
    expect(summary).toContain('已排心锚 1 项')
  })

  it('近 7 天没有任何真实记录时诚实暂不预判，不产生任何增量', () => {
    seedNoBasis()
    const facts = loadSpatialDayFacts(3, NOW)
    expect(facts.forecast.hasBasis).toBe(false)
    expect(facts.forecast.forecastFocusMinutes).toBe(0)
    expect(facts.forecast.forecastReadingPages).toBe(0)
    expect(facts.forecast.forecastRecords).toBe(0)
    expect(buildSpatialTimeSummary(facts)).toBe('近 7 天没有足够记录，暂不预判')
  })
})

describe('时间账本明细与依据', () => {
  it('昨日账本逐条列出 5 条真实记录并按时间排序，手札跨键去重', () => {
    const ledger = loadSpatialDayLedger(-1, NOW)
    expect(ledger.items).toHaveLength(5)
    expect(ledger.items.map(item => item.time)).toEqual(['09:50', '11:00', '12:00', '14:00', '21:00'])
    expect(ledger.items.map(item => item.kind)).toEqual(['focus', 'anchor', 'reading', 'nap', 'journal'])
    expect(ledger.items[0].title).toBe('专注 50 分钟')
    expect(ledger.items[1].detail).toContain('昨日已完成心锚')
    expect(ledger.items[2].title).toBe('《时间之书》')
    expect(ledger.items[2].detail).toContain('+20 页')
    expect(ledger.items[3].title).toBe('小憩 30 分钟')
    expect(ledger.items[4].title).toBe('昨日手札')
    expect(ledger.items[4].detail).toContain('真实手札记录')
    expect(ledger.formulas).toEqual([])
  })

  it('今日账本只列今日真实阅读与今日花园，不借用昨日记录', () => {
    const ledger = loadSpatialDayLedger(0, NOW)
    expect(ledger.items).toHaveLength(2)
    expect(ledger.items[0].kind).toBe('reading')
    expect(ledger.items[0].title).toBe('《时间之书》')
    expect(ledger.items[0].detail).toContain('+10 页')
    expect(ledger.items[1].kind).toBe('garden')
    expect(ledger.items[1].title).toContain('写小说')
    expect(ledger.items[1].detail).toContain('今日已照料 30 分')
  })

  it('无记录的一天账本为空，不补写也不借用别的日期', () => {
    const ledger = loadSpatialDayLedger(-3, NOW)
    expect(ledger.items).toEqual([])
    expect(ledger.facts.hasRecord).toBe(false)
    expect(buildSpatialTimeSummary(ledger.facts)).toBe('这一天没有留下记录')
  })

  it('未来账本给出 7 天逐日依据、可核对公式与独立计划心锚', () => {
    const ledger = loadSpatialDayLedger(2, NOW)
    expect(ledger.basisDays).toHaveLength(7)
    expect(ledger.basisActiveDays).toBe(2)
    expect(ledger.basisDays[5]).toMatchObject({ dateKey: dayKey(-1), focusMinutes: 50, readingPages: 20, records: 5 })
    expect(ledger.basisDays[6]).toMatchObject({ dateKey: dayKey(0), focusMinutes: 0, readingPages: 10, records: 1 })
    expect(ledger.formulas.some(f => f === '专注：近 7 天合计 50 分 ÷ 7 × 2 天 ≈ +14 分')).toBe(true)
    expect(ledger.formulas.some(f => f === '阅读页数：近 7 天合计 30 页 ÷ 7 × 2 天 ≈ +9 页')).toBe(true)
    expect(ledger.formulas.some(f => f === '总记录：近 7 天合计 6 条 ÷ 7 × 2 天 ≈ +2 条')).toBe(true)
    expect(ledger.plannedItems).toEqual([{ id: 'a-plan', text: '两天后的心锚' }])
  })

  it('无依据未来账本只留 7 天无记录行和诚实说明，不出现近似增量', () => {
    seedNoBasis()
    const ledger = loadSpatialDayLedger(3, NOW)
    expect(ledger.basisDays).toHaveLength(7)
    expect(ledger.basisDays.every(d => d.records === 0)).toBe(true)
    expect(ledger.formulas).toHaveLength(1)
    expect(ledger.formulas[0]).toContain('近 7 天没有可外推的真实记录')
    expect(ledger.formulas[0]).not.toContain('≈ +')
    expect(ledger.plannedItems).toEqual([])
  })
})

describe('当日真实足迹（v1.6）', () => {
  it('昨日 5 条真实记录按时间顺序映射到房间，相邻同房才合并', () => {
    const ledger = loadSpatialDayLedger(-1, NOW)
    const trail = buildSpatialDayTrail(ledger.items)
    expect(trail.map(s => s.roomId)).toEqual(['garden', 'anchor', 'reading', 'garden', 'anchor'])
    expect(trail.map(s => s.time)).toEqual(['09:50', '11:00', '12:00', '14:00', '21:00'])
    expect(trail.every(s => s.count === 1 && s.label.length > 0)).toBe(true)
  })

  it('相邻同房只并成一段并保留起止时间与条数；不生成预判足迹', () => {
    const mk = (id: string, time: string, roomId: 'advisor' | 'rest' | 'study') => ({
      id, dateKey: '2026-12-19', time, kind: 'advisor' as const, label: '对白', title: 't', detail: 'd', roomId,
    })
    const trail = buildSpatialDayTrail([
      mk('1', '09:00', 'advisor'), mk('2', '09:10', 'advisor'), mk('3', '09:30', 'rest'), mk('4', '10:00', 'study'),
    ])
    expect(trail).toHaveLength(3)
    expect(trail[0]).toMatchObject({ roomId: 'advisor', time: '09:00', endTime: '09:10', count: 2, label: '幕僚阁' })
    expect(trail[1]).toMatchObject({ roomId: 'rest', count: 1 })
    expect(trail[2]).toMatchObject({ roomId: 'study', count: 1 })
    expect(buildSpatialDayTrail([])).toEqual([])
  })
})

describe('近 7 天真实记录日期条（v1.7）', () => {
  it('近 7 天按时间从 -6 到今天排列，只统计真实记录并给出房间数', () => {
    const ledger = loadSpatialDayLedger(-1, NOW)
    expect(ledger.recentDays).toHaveLength(7)
    expect(ledger.recentDays.map(d => d.offset)).toEqual([-6, -5, -4, -3, -2, -1, 0])
    const y = ledger.recentDays[5]
    expect(y).toMatchObject({ offset: -1, dateKey: dayKey(-1), count: 5, roomCount: 3 })
    expect([...y.rooms].sort()).toEqual(['anchor', 'garden', 'reading'])
    const t = ledger.recentDays[6]
    expect(t).toMatchObject({ offset: 0, dateKey: dayKey(0), count: 2, roomCount: 2 })
    expect([...t.rooms].sort()).toEqual(['garden', 'reading'])
    expect(ledger.recentDays[0]).toMatchObject({ offset: -6, count: 0, roomCount: 0, rooms: [] })
    expect(ledger.recentDays.every(d => /^\d{2}-\d{2}$/.test(d.label))).toBe(true)
  })

  it('未来账本的日期条仍只列今天及过去 6 天的真实记录，不把预判算进日期条', () => {
    const future = loadSpatialDayLedger(3, NOW)
    expect(future.facts.isFuture).toBe(true)
    expect(future.recentDays).toHaveLength(7)
    expect(future.recentDays[6]).toMatchObject({ offset: 0, count: 2 })
    expect(future.recentDays.every(d => d.offset <= 0)).toBe(true)
    expect(future.recentDays.reduce((sum, d) => sum + d.count, 0)).toBe(7)
  })
})

describe('冷启动游标兜底', () => {
  it('存着未来游标但近 7 天无任何记录时回到今天并写回 0', () => {
    seedNoBasis()
    window.localStorage.setItem('hf:spatial:day-offset', '1')
    expect(resolveBootSpatialDayOffset(NOW)).toBe(0)
    expect(window.localStorage.getItem('hf:spatial:day-offset')).toBe('0')
    window.localStorage.removeItem('hf:spatial:day-offset')
  })

  it('有预判依据时保留未来游标；过去/今天游标也不改动', () => {
    seedFull()
    window.localStorage.setItem('hf:spatial:day-offset', '2')
    expect(resolveBootSpatialDayOffset(NOW)).toBe(2)
    expect(window.localStorage.getItem('hf:spatial:day-offset')).toBe('2')

    window.localStorage.setItem('hf:spatial:day-offset', '-1')
    expect(resolveBootSpatialDayOffset(NOW)).toBe(-1)
    expect(window.localStorage.getItem('hf:spatial:day-offset')).toBe('-1')
    window.localStorage.removeItem('hf:spatial:day-offset')
  })
})
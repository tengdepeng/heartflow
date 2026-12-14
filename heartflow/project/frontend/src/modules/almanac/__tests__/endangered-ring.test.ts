// ============================================================
// 濒危仪式岁环映射测试
// 判别力：用可独立核实的农历月锚点（端午=5月/中秋=8月/春节=1月/腊八=12月）验映射，
//        验别名、验岁时未定不造月、验只读不改入参、验 fail-soft。
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  buildEndangeredRing,
  ringSummary,
  LUNAR_MONTH_LABELS,
} from '../endangered-ring'
import type { FolkloreEntry } from '../../traditions/types'

function e(id: string, name: string, extra: Partial<FolkloreEntry> = {}): FolkloreEntry {
  const base: FolkloreEntry = {
    id, name, category: 'custom', region: '', description: '',
    steps: [], materials: [], meanings: [], tags: [], endangered: true,
    recordedAt: '2026-01-01T00:00:00.000Z', practiceCount: 0,
    source: 'personal', mediaUrls: [],
  }
  // extra 里可能含 undefined 值（测试故意传残缺字段），过滤掉避免覆盖必填字段类型
  const cleaned = Object.fromEntries(
    Object.entries(extra).filter(([, v]) => v !== undefined),
  ) as Partial<FolkloreEntry>
  return { ...base, ...cleaned }
}

describe('endangered-ring · 濒危仪式岁环映射', () => {
  it('按真实节日把濒危仪式投到农历月', () => {
    const data = buildEndangeredRing([
      e('a', '端午龙舟祭', { description: '五月初五赛龙舟' }),
      e('b', '中秋赏月', { tags: ['团圆'] }),
      e('c', '腊八施粥', { name: '腊八粥' }),
    ])
    expect(data.byMonth.get(5)?.[0].festivalName).toBe('端午')
    expect(data.byMonth.get(8)?.[0].festivalName).toBe('中秋')
    expect(data.byMonth.get(12)?.[0].festivalName).toBe('腊八')
    expect(data.undated).toHaveLength(0)
    expect(data.total).toBe(3)
  })

  it('别名命中（汤圆→元宵、登高→重阳、祭灶→小年）', () => {
    const data = buildEndangeredRing([
      e('a', '做汤圆', { description: '上元夜分食汤圆' }),
      e('b', '九月登高', {}),
      e('c', '糖瓜祭灶', {}),
    ])
    expect(data.byMonth.get(1)?.[0].festivalName).toBe('元宵')
    expect(data.byMonth.get(9)?.[0].festivalName).toBe('重阳')
    expect(data.byMonth.get(12)?.[0].festivalName).toBe('小年')
  })

  it('匹配不到真实节日归入岁时未定，绝不造月份', () => {
    const data = buildEndangeredRing([
      e('a', '祖母的私房针法', { description: '家族代代相传的女红' }),
      e('b', '秋收祭祀', { tags: ['农耕'] }),
    ])
    expect(data.byMonth.size).toBe(0)
    expect(data.undated.map(u => u.id)).toEqual(['a', 'b'])
    expect(data.total).toBe(2)
  })

  it('只处理 endangered=true，非濒危条目完全忽略', () => {
    const data = buildEndangeredRing([
      e('a', '端午', {}),
      e('b', '中秋', { endangered: false }),
    ])
    expect(data.total).toBe(1)
    expect(data.byMonth.get(8)).toBeUndefined()
  })

  it('同月多仪式并列，沿半径错层由组件处理', () => {
    const data = buildEndangeredRing([
      e('a', '端午龙舟', {}),
      e('b', '端午佩香囊', {}),
    ])
    expect(data.byMonth.get(5)).toHaveLength(2)
  })

  it('fail-soft：空数组 / undefined / 残缺字段不抛错', () => {
    expect(buildEndangeredRing([]).total).toBe(0)
    expect(buildEndangeredRing(undefined as unknown as FolkloreEntry[]).total).toBe(0)
    // 真实脏数据：字段直接缺失，不走 helper 的默认值
    const broken = { id: 'x', name: '', endangered: true } as unknown as FolkloreEntry
    const data = buildEndangeredRing([broken])
    expect(data.total).toBe(1)
    expect(data.undated[0].name).toBe('(未命名)')
  })

  it('只读派生：不改入参数组与条目', () => {
    const entries = [e('a', '端午', { tags: ['x'] })]
    const snapshot = JSON.stringify(entries)
    buildEndangeredRing(entries)
    expect(JSON.stringify(entries)).toBe(snapshot)
  })

  it('摘要文案区分「全入岁」与「含岁时未定」', () => {
    expect(ringSummary(buildEndangeredRing([e('a', '端午', {})]))).toContain('皆入岁')
    expect(ringSummary(buildEndangeredRing([e('a', '无名俗', {})]))).toContain('岁时未定')
  })

  it('12 月刻度齐全、公历节日不混入农历岁环', () => {
    expect(LUNAR_MONTH_LABELS).toHaveLength(12)
    const data = buildEndangeredRing([e('a', '圣诞节', { description: '十二月二十五日' })])
    // 「圣诞节」是公历节日，不在农历节日表；不应被误映射
    expect(data.undated).toHaveLength(1)
  })
})

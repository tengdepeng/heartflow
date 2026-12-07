// ================================================================
// QA 独立证伪 · 第二期行动源（阅读 / 冥想适配器）
// ================================================================
// 与工程师自测不同源：不复述其用例断言，专挑能推翻实现的输入面。
// 冥想侧刻意使用真实 storage（setKV / removeKV），不 mock getKV 的数组归一化；
// 这样「上游写成 JSON 字符串」这一真实形态才有机会暴露。
// 只写测试，不改实现。

import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Article } from '../../../engine/library/types'
import { storage } from '../../../engine/storage'
import { getLocalDateKey } from '../../../utils/time'
import { MEDITATION_STORAGE_KEYS, type MeditationSession } from '../../cognition/types'
import {
  actionUnitToNode,
  ingestActionUnits,
  markStaleActionRefs,
  type ActionSourceAdapter,
  type ActionUnit,
} from '../action-ref'
import { createMeditationAdapter } from '../adapters/meditation'
import { createReadingAdapter } from '../adapters/reading'
import { addEdge, addNode } from '../graph-mutations'
import { recentInvestmentDeltas } from '../metrics'
import {
  createEmptyGraph,
  type ActionRefNode,
  type AspirationNode,
  type MotivationGraphData,
  type MotivationNode,
} from '../types'

const SESSION_KEY = MEDITATION_STORAGE_KEYS.sessions
const NOW = new Date('2026-03-01T10:00:00.000Z')
const READ_MS = Date.parse('2026-02-19T09:30:00.000Z')
const READ_ISO = '2026-02-19T09:30:00.000Z'
const FALLBACK_MS = Date.parse('2026-02-17T07:00:00.000Z')

// ---------------------------------------------------------------
// 夹具（脏值以 Record<string, unknown> 注入，绕过 TS 窄类型以模拟真实脏数据）
// ---------------------------------------------------------------

function article(id: string, overrides: Record<string, unknown> = {}): Article {
  return {
    id,
    sourceKind: 'note',
    sourceAccount: '',
    author: '',
    title: `QA-${id}`,
    url: '',
    urlCanonical: '',
    publishedAt: null,
    contentMdPath: '',
    contentTextPath: '',
    excerpt: '',
    wordCount: 0,
    coverPath: '',
    fetchStatus: 'ok',
    fetchError: '',
    assetsPartial: false,
    fetchedAt: null,
    contentHash: '',
    readStatus: 'read',
    progress: 0.5,
    lastReadAt: READ_MS,
    trashed: false,
    trashedAt: null,
    createdAt: Date.parse('2026-01-05T00:00:00.000Z'),
    updatedAt: Date.parse('2026-01-06T00:00:00.000Z'),
    metadata: {},
    tags: [],
    ...overrides,
  } as Article
}

function session(
  id: string,
  date: string,
  duration: unknown,
  timestamp = `${date}T09:00:00.000Z`,
  overrides: Record<string, unknown> = {},
): MeditationSession {
  return {
    id,
    date,
    timestamp,
    duration,
    type: 'breath',
    mood: 'calm',
    moodAfter: 'peaceful',
    completed: true,
    interrupted: false,
    ...overrides,
  } as MeditationSession
}

function makeUnit(partial: Partial<ActionUnit> = {}): ActionUnit {
  return {
    source: 'library.reading',
    recordId: 'reading:qa:base',
    occurredAt: '2026-02-19',
    amount: 1,
    unit: 'count',
    basis: 'QA 归一化口径',
    ...partial,
  }
}

function makeAspiration(id: string): AspirationNode {
  return {
    id,
    kind: 'aspiration',
    title: id,
    weight: 0.5,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }
}

function makeRefNode(recordId: string, source: ActionUnit['source']): ActionRefNode {
  return {
    id: `action_ref:${source}:${recordId}`,
    kind: 'action_ref',
    title: recordId,
    createdAt: '2026-02-20T00:00:00.000Z',
    updatedAt: '2026-02-20T00:00:00.000Z',
    ref: { source, recordId, occurredAt: '2026-02-19', amount: 1, unit: 'count' },
  }
}

/**
 * 找一个「本地日 == dateKey，UTC 日 != dateKey」的 ISO 时刻。
 * happy-dom 内改 process.env.TZ 不生效，故按当前本地时区逐小时反推；
 * 若运行环境为纯 UTC（无跨日时刻）返回 null，用例退化为跳过。
 */
function crossDayIso(dateKey: string): string | null {
  const [year, month, day] = dateKey.split('-').map(Number)
  for (let hour = 0; hour < 24; hour += 1) {
    const iso = new Date(year, month - 1, day, hour, 0, 0).toISOString()
    if (iso.slice(0, 10) !== dateKey) return iso
  }
  return null
}

/** 单个行动单元 → 志向 support 链，返回图与 ref 节点 id。 */
function chainToAspiration(
  unit: ActionUnit,
  aspirationId = 'A',
): { graph: MotivationGraphData; refId: string } {
  const base = addNode(createEmptyGraph(), makeAspiration(aspirationId))
  const ingested = ingestActionUnits(base, [unit], NOW)
  const refId = ingested.added[0].id
  return {
    graph: addEdge(ingested.graph, { from: refId, to: aspirationId, kind: 'support' }),
    refId,
  }
}

/** 用真实适配器 exists 作为 stale 判定器（端到端删源桥接）。 */
function aliveBridge(adapter: ActionSourceAdapter): (node: ActionRefNode) => boolean {
  return (node: ActionRefNode) => adapter.exists(node.ref.recordId)
}

beforeEach(() => {
  storage.clear()
})

// ===============================================================
// A · 阅读适配器对抗面
// ===============================================================

describe('A · reading 对抗面', () => {
  it('A1 lastReadAt 脏值矩阵：null/undefined 跳过，0/NaN/负数/超界走兜底且 occurredAt 可解析', () => {
    const adapter = createReadingAdapter(
      [
        article('r-null', { lastReadAt: null }),
        article('r-undef', { lastReadAt: undefined }),
        article('r-zero', { lastReadAt: 0, updatedAt: FALLBACK_MS }),
        article('r-nan', { lastReadAt: Number.NaN, updatedAt: FALLBACK_MS }),
        article('r-neg', { lastReadAt: -12345, updatedAt: FALLBACK_MS }),
        article('r-huge', { lastReadAt: 9e15, updatedAt: FALLBACK_MS }),
        article('r-ok', { lastReadAt: READ_MS }),
      ],
      () => NOW,
    )

    let units: ActionUnit[] = []
    expect(() => {
      units = adapter.collect('2026-02-16', '2026-02-20')
    }).not.toThrow()
    expect(units.map((unit) => unit.recordId)).toEqual([
      'reading:r-zero',
      'reading:r-nan',
      'reading:r-neg',
      'reading:r-huge',
      'reading:r-ok',
    ])
    for (const unit of units) {
      expect(Number.isFinite(Date.parse(unit.occurredAt))).toBe(true)
    }
    const byId = new Map(units.map((unit) => [unit.recordId, unit]))
    for (const id of ['r-zero', 'r-nan', 'r-neg', 'r-huge']) {
      expect(byId.get(`reading:${id}`)?.occurredAt).toBe(new Date(FALLBACK_MS).toISOString())
    }
    expect(byId.get('reading:r-ok')?.occurredAt).toBe(READ_ISO)
  })

  it('A2 伪合法日键边界视为不限：正常记录不被误伤，反向窗口仍为空', () => {
    const adapter = createReadingAdapter(
      [article('r-a'), article('r-b', { lastReadAt: Date.parse('2026-02-20T08:00:00.000Z') })],
      () => NOW,
    )

    for (const bad of ['2026-02-30', '2026-13-99', '2026-00-00']) {
      expect(() => adapter.collect(bad, bad)).not.toThrow()
      expect(adapter.collect(bad, bad).map((unit) => unit.recordId)).toEqual([
        'reading:r-a',
        'reading:r-b',
      ])
    }
    // 一侧伪合法 ⇒ 该侧退化为不限，另一侧照常生效
    expect(adapter.collect('2026-02-30', '2026-02-19').map((unit) => unit.recordId)).toEqual([
      'reading:r-a',
    ])
    expect(adapter.collect('2026-02-20', '2026-13-99').map((unit) => unit.recordId)).toEqual([
      'reading:r-b',
    ])
    expect(adapter.collect('2026-02-20', '2026-02-19')).toEqual([])
  })

  const PROGRESS_CASES: Array<[number, string | null]> = [
    [0, '0%'],
    [1, '100%'],
    [0.5, '50%'],
    [1.5, null],
    [-0.2, null],
    [Number.NaN, null],
    [Number.POSITIVE_INFINITY, null],
  ]

  it.each(PROGRESS_CASES)(
    'A3 progress=%s：投入量恒为 1/count，basis 百分比口径为 %s',
    (progress, expectedPercent) => {
      const adapter = createReadingAdapter([article('r-prog', { progress })], () => NOW)
      const units = adapter.collect('2026-02-18', '2026-02-20')

      expect(units).toHaveLength(1)
      expect(units[0].amount).toBe(1)
      expect(units[0].unit).toBe('count')
      if (expectedPercent === null) {
        expect(units[0].basis).toBe('一次阅读记录')
      } else {
        expect(units[0].basis).toContain(expectedPercent)
      }
    },
  )

  it('A4 同批重复 id 只产一次且取首条口径；回收副本不翻转存活判定；空 id 守卫生效', () => {
    const adapter = createReadingAdapter(
      [
        article('r-dup', { progress: 0.25 }),
        article('r-dup', { progress: 0.75, trashed: true }),
        article('r-trashed', { trashed: true }),
      ],
      () => NOW,
    )
    const units = adapter.collect('2026-02-18', '2026-02-20')

    expect(units.map((unit) => unit.recordId)).toEqual(['reading:r-dup'])
    expect(units[0].basis).toContain('25%')
    expect(adapter.exists('reading:r-trashed')).toBe(false)
    expect(adapter.exists('reading:r-dup')).toBe(true)
    expect(adapter.exists('reading:')).toBe(false)
    expect(adapter.exists('')).toBe(false)
  })

  it('A5 跨 UTC 日界：本地当日记录按本地日窗命中，occurredAt 保留 UTC 时刻', () => {
    const iso = crossDayIso('2026-02-19')
    if (iso === null) return // 纯 UTC 环境无跨日时刻，本用例退化
    const ms = Date.parse(iso)
    const utcKey = iso.slice(0, 10)
    expect(getLocalDateKey(new Date(ms))).toBe('2026-02-19')
    expect(utcKey).not.toBe('2026-02-19')

    const adapter = createReadingAdapter([article('r-cross', { lastReadAt: ms })], () => NOW)
    const inWindow = adapter.collect('2026-02-19', '2026-02-19')
    expect(inWindow.map((unit) => unit.recordId)).toEqual(['reading:r-cross'])
    expect(inWindow[0].occurredAt).toBe(iso)
    // 同一时刻按 UTC 日键取窗则落空：证明窗比较走本地日界而非 UTC 日期截断
    expect(adapter.collect(utcKey, utcKey)).toEqual([])
  })

  it('A6 大批量注入：200 篇有效 + 20 组重复 + 10 篇噪声，去重后仅 200 个唯一单元', () => {
    const articles: Article[] = []
    for (let i = 0; i < 200; i += 1) {
      articles.push(article(`r-${i}`, { lastReadAt: READ_MS + i * 1000 }))
    }
    for (let i = 0; i < 20; i += 1) {
      articles.push(article(`r-${i}`, { lastReadAt: READ_MS + 9e6, progress: 1 }))
    }
    for (let i = 0; i < 10; i += 1) {
      articles.push(article(`r-none-${i}`, { lastReadAt: null }))
    }

    const adapter = createReadingAdapter(articles, () => NOW)
    const units = adapter.collect('2026-02-18', '2026-02-20')

    expect(units).toHaveLength(200)
    expect(new Set(units.map((unit) => unit.recordId)).size).toBe(200)
    expect(units[0].basis).toContain('50%') // 重复项取首条口径，未被 progress=1 覆盖
  })
})

// ===============================================================
// B · 冥想适配器对抗面
// ===============================================================

describe('B · meditation 对抗面', () => {
  it('B1 真实 setKV：数组形态与 JSON 字符串形态都可读，removeKV 后 exists 翻转为 false', () => {
    const adapter = createMeditationAdapter(() => NOW)

    storage.setKV(SESSION_KEY, [session('m-arr', '2026-02-19', 12)])
    expect(adapter.collect('2026-02-18', '2026-02-20').map((unit) => unit.recordId)).toEqual([
      'meditation:m-arr',
    ])

    storage.setKV(SESSION_KEY, JSON.stringify([session('m-str', '2026-02-19', 17)]))
    // 控制组：证实数组默认值会把字符串形态吞成 []，中性读才救得回来
    expect(storage.getKV<unknown>(SESSION_KEY, [])).toEqual([])
    expect(storage.getKV<unknown>(SESSION_KEY, null)).toBe(
      JSON.stringify([session('m-str', '2026-02-19', 17)]),
    )
    const stringUnits = adapter.collect('2026-02-18', '2026-02-20')
    expect(stringUnits.map((unit) => unit.recordId)).toEqual(['meditation:m-str'])
    expect(stringUnits[0].amount).toBe(17)

    storage.removeKV(SESSION_KEY)
    expect(adapter.exists('meditation:m-str')).toBe(false)
    expect(adapter.collect('2026-02-18', '2026-02-20')).toEqual([])
  })

  it('B2 对象脏值 / 损坏 JSON / 数组含 null 与无 id 对象：不崩且只收合法记录', () => {
    const valid = session('m-ok', '2026-02-19', 9)
    const cases: unknown[] = [
      { broken: true },
      '{',
      JSON.stringify({ id: 'not-an-array' }),
      [null, undefined, {}, { id: 123 }, { id: 'm-no-duration' }, valid],
    ]

    for (let index = 0; index < cases.length; index += 1) {
      storage.setKV(SESSION_KEY, cases[index])
      const adapter = createMeditationAdapter(() => NOW)
      let units: ActionUnit[] = []
      expect(() => {
        units = adapter.collect('2026-02-18', '2026-02-20')
      }).not.toThrow()
      const ids = units.map((unit) => unit.recordId)
      expect(ids.every((id) => id.startsWith('meditation:'))).toBe(true)
      if (index === 3) {
        expect(ids).toEqual(['meditation:m-ok'])
      } else {
        expect(ids).toEqual([])
      }
    }
  })

  it('B2b 伪合法日键边界视为不限：单侧/双侧伪合法均不误伤正常会话，另一侧边界仍生效', () => {
    storage.setKV(SESSION_KEY, [session('m-bound', '2026-02-19', 9)])
    const adapter = createMeditationAdapter(() => NOW)

    // 起始伪合法：旧实现会把 '2026-02-99' 当字典序边界且 start > end，整窗返回空。
    expect(adapter.collect('2026-02-99', '2026-02-20').map((u) => u.recordId)).toEqual([
      'meditation:m-bound',
    ])
    // 上界伪合法：视为不限，正常命中。
    expect(adapter.collect('2026-02-18', '2026-02-99').map((u) => u.recordId)).toEqual([
      'meditation:m-bound',
    ])
    // 双侧伪合法：整窗不限，仍命中。
    expect(adapter.collect('2026-02-99', '2026-13-99').map((u) => u.recordId)).toEqual([
      'meditation:m-bound',
    ])
    // 另一侧合法边界仍生效：上界 02-18 早于会话 02-19，不应命中。
    expect(adapter.collect('2026-02-99', '2026-02-18')).toEqual([])
  })

  const DURATION_CASES: Array<[unknown, boolean]> = [
    [Number.NaN, false],
    [Number.POSITIVE_INFINITY, false],
    [-5, false],
    [0, false],
    ['60', false],
    [7.5, true],
  ]

  it.each(DURATION_CASES)('B3 duration=%s：仅有限正数入账（kept=%s）', (duration, kept) => {
    storage.setKV(SESSION_KEY, [session('m-dur', '2026-02-19', duration)])
    const units = createMeditationAdapter(() => NOW).collect('2026-02-18', '2026-02-20')
    expect(units).toHaveLength(kept ? 1 : 0)
    if (kept) expect(units[0].amount).toBe(7.5)
  })

  it('B4 date 伪合法时回退 timestamp 折算本地日键，occurredAt 与窗过滤一致', () => {
    const timestamp = '2026-02-19T09:00:00.000Z'
    expect(getLocalDateKey(new Date(timestamp))).toBe('2026-02-19')
    storage.setKV(SESSION_KEY, [session('m-fake', '2026-02-99', 10, timestamp)])
    const adapter = createMeditationAdapter(() => NOW)

    const inWindow = adapter.collect('2026-02-18', '2026-02-20')
    expect(inWindow).toHaveLength(1)
    expect(inWindow[0].occurredAt).toBe(timestamp)
    // 若实现误用伪合法 dateKey 做字典序判窗，会错排到后续日期
    expect(adapter.collect('2026-02-20', '2026-02-28')).toEqual([])
  })

  it('B5 timestamp 缺失/非法用日键兜底；date 与 timestamp 俱脏不崩且跳过', () => {
    storage.setKV(SESSION_KEY, [
      session('m-no-ts', '2026-02-19', 8, ''),
      session('m-bad-ts', '2026-02-19', 8, 'not-a-timestamp'),
      session('m-both-dirty', '2026-02-99', 8, 'not-a-timestamp'),
    ])
    const adapter = createMeditationAdapter(() => NOW)
    let units: ActionUnit[] = []
    expect(() => {
      units = adapter.collect('2026-02-18', '2026-02-20')
    }).not.toThrow()

    expect(units.map((unit) => unit.recordId)).toEqual([
      'meditation:m-no-ts',
      'meditation:m-bad-ts',
    ])
    expect(units.map((unit) => unit.occurredAt)).toEqual(['2026-02-19', '2026-02-19'])
  })

  it('B6 删源端到端：写存储 → collect → ingest → 改写数组删 id → exists 桥接 → stale → 投入归零', () => {
    storage.setKV(SESSION_KEY, [session('m-e2e', '2026-02-19', 10)])
    const adapter = createMeditationAdapter(() => NOW)
    const units = adapter.collect('2026-02-18', '2026-02-20')
    expect(units).toHaveLength(1)

    const { graph, refId } = chainToAspiration(units[0])
    const before = recentInvestmentDeltas(graph, NOW)
    expect(before.injected).toBeCloseTo(1, 9)
    expect(before.deltas['A']).toBeCloseTo(1, 9)
    expect(markStaleActionRefs(graph, aliveBridge(adapter), NOW).marked).toEqual([])

    // 模拟单条删除：同键改写为不含该 id 的数组（非整库清空）
    storage.setKV(SESSION_KEY, [session('m-other', '2026-02-19', 5)])
    expect(adapter.exists(units[0].recordId)).toBe(false)

    const stale = markStaleActionRefs(graph, aliveBridge(adapter), NOW)
    expect(stale.marked).toEqual([refId])
    expect(stale.graph.nodes).toHaveLength(graph.nodes.length)
    expect(stale.graph.edges).toHaveLength(graph.edges.length)
    expect((stale.graph.nodes.find((node) => node.id === refId) as ActionRefNode).stale).toBe(true)

    const after = recentInvestmentDeltas(stale.graph, NOW)
    expect(after.injected).toBe(0)
    expect(after.totalDistributed).toBe(0)
    expect(after.deltas['A'] ?? 0).toBe(0)
  })

  it('B7 同批重复 session id 只产一次；多次 collect 结果稳定；空 id 守卫生效', () => {
    storage.setKV(SESSION_KEY, [
      session('m-dup', '2026-02-19', 10),
      session('m-dup', '2026-02-19', 30),
    ])
    const adapter = createMeditationAdapter(() => NOW)
    const first = adapter.collect('2026-02-18', '2026-02-20')
    expect(first).toHaveLength(1)
    expect(first[0].amount).toBe(10)
    expect(adapter.collect('2026-02-18', '2026-02-20')).toEqual(first)
    expect(adapter.collect('2026-02-18', '2026-02-20')).toEqual(first)
    expect(adapter.exists('meditation:')).toBe(false)
    expect(adapter.exists('')).toBe(false)
  })
})

// ===============================================================
// C · 守恒与联合一致性
// ===============================================================

describe('C · 守恒与联合一致性', () => {
  it('C1 新源 amount 被指标层消费：阅读 1 次 vs 冥想 3 分钟按 1:3 分流', () => {
    storage.setKV(SESSION_KEY, [session('m-share', '2026-02-19', 3)])
    const readingUnits = createReadingAdapter([article('r-share')], () => NOW).collect(
      '2026-02-18',
      '2026-02-20',
    )
    const meditationUnits = createMeditationAdapter(() => NOW).collect('2026-02-18', '2026-02-20')
    expect(readingUnits).toHaveLength(1)
    expect(meditationUnits).toHaveLength(1)

    let graph = addNode(addNode(createEmptyGraph(), makeAspiration('R')), makeAspiration('M'))
    const ingested = ingestActionUnits(graph, [...readingUnits, ...meditationUnits], NOW)
    expect(ingested.added).toHaveLength(2)
    graph = addEdge(ingested.graph, { from: ingested.added[0].id, to: 'R', kind: 'support' })
    graph = addEdge(graph, { from: ingested.added[1].id, to: 'M', kind: 'support' })

    const result = recentInvestmentDeltas(graph, NOW)
    expect(result.injected).toBeCloseTo(1, 9)
    expect(result.totalDistributed).toBeCloseTo(1, 9)
    expect(result.deltas['R']).toBeCloseTo(0.25, 9)
    expect(result.deltas['M']).toBeCloseTo(0.75, 9)
  })

  it('C2 五源混合摄入：复合去重键互不冲突，节点/事件/拓扑版本一致', () => {
    const units: ActionUnit[] = [
      makeUnit({ source: 'discipline.habit', recordId: 'habit:qa:H', basis: 'QA 习惯' }),
      makeUnit({ source: 'body.exercise', recordId: 'shared-id', amount: 2, unit: 'min', basis: 'QA 运动' }),
      makeUnit({ source: 'manual', recordId: 'shared-id', basis: 'QA 手动' }),
      makeUnit({ source: 'library.reading', recordId: 'shared-id', basis: 'QA 阅读' }),
      makeUnit({ source: 'cognition.meditation', recordId: 'shared-id', amount: 4, unit: 'min', basis: 'QA 冥想' }),
    ]

    const ingested = ingestActionUnits(createEmptyGraph(), units, NOW)
    expect(ingested.skipped).toBe(0)
    expect(ingested.added).toHaveLength(5)
    expect(new Set(ingested.added.map((node) => node.id)).size).toBe(5)
    expect(ingested.graph.nodes).toHaveLength(5)
    expect(ingested.graph.events).toHaveLength(5)
    expect(ingested.graph.events.every((event) => event.type === 'node_add')).toBe(true)
    // addNode 不改拓扑版本；后续加边才 +1
    expect(ingested.graph.topologyVersion).toBe(0)
    const wired = addEdge(ingested.graph, {
      from: ingested.added[0].id,
      to: ingested.added[1].id,
      kind: 'support',
    })
    expect(wired.topologyVersion).toBe(1)

    const expectedTitles = ['habit 完成', '运动记录', '手动行动', '阅读记录', '冥想记录']
    ingested.added.forEach((node, index) => {
      expect(node.title).toContain(expectedTitles[index])
    })
  })

  it('C3 两处 source 联合同步：五源各一条 ActionUnit 均可转节点且 ref 原样回显', () => {
    const sources: ActionUnit['source'][] = [
      'discipline.habit',
      'body.exercise',
      'manual',
      'library.reading',
      'cognition.meditation',
    ]
    const expectedTitle: Record<ActionUnit['source'], string> = {
      'discipline.habit': 'habit 完成',
      'body.exercise': '运动记录',
      manual: '手动行动',
      'library.reading': '阅读记录',
      'cognition.meditation': '冥想记录',
    }

    for (const source of sources) {
      const unit = makeUnit({ source, recordId: `qa-${source}`, basis: 'QA 联合一致性' })
      let node: ActionRefNode | undefined
      expect(() => {
        node = actionUnitToNode(unit, NOW)
      }).not.toThrow()
      expect(node).toBeDefined()
      expect(node?.kind).toBe('action_ref')
      expect(node?.ref.source).toBe(source)
      expect(node?.ref.recordId).toBe(`qa-${source}`)
      expect(node?.title).toContain(expectedTitle[source])
    }
  })

  it('C4 新源判定器抛错不崩并降级 stale；manual 源不进入判定器', () => {
    const reading = makeRefNode('reading:qa:r', 'library.reading')
    const meditation = makeRefNode('meditation:qa:m', 'cognition.meditation')
    const manual = makeRefNode('manual:qa', 'manual')
    const graph = { ...createEmptyGraph(), nodes: [reading, meditation, manual] as MotivationNode[] }

    const judge = vi.fn((node: ActionRefNode) => {
      if (node.ref.source === 'library.reading') throw new Error('源存储读取异常')
      return true
    })
    const result = markStaleActionRefs(graph, judge, NOW)

    expect(result.marked).toEqual([reading.id])
    expect(judge.mock.calls.map((call) => call[0].id)).toEqual([reading.id, meditation.id])
    expect((result.graph.nodes[0] as ActionRefNode).stale).toBe(true)
    expect((result.graph.nodes[1] as ActionRefNode).stale).toBeUndefined()
    expect((result.graph.nodes[2] as ActionRefNode).stale).toBeUndefined()
    expect((graph.nodes[0] as ActionRefNode).stale).toBeUndefined()
  })
})

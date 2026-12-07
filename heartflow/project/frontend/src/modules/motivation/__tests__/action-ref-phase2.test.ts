// ================================================================
// 动机图谱 · 第二期行动源测试：阅读（同步注入式）/ 冥想（数组源）
// ================================================================
// 阅读适配器为纯函数，无需 mock Tauri；冥想走真实 storage（setKV 写数组），
// beforeEach 用 storage.clear() 清缓存与后端，不 mock 掉 getKV 的数组归一化。

import { beforeEach, describe, expect, it } from 'vitest'

import type { Article } from '../../../engine/library/types'
import { storage } from '../../../engine/storage'
import { MEDITATION_STORAGE_KEYS, type MeditationSession } from '../../cognition/types'
import {
  actionUnitToNode,
  ingestActionUnits,
  type ActionUnit,
} from '../action-ref'
import { createMeditationAdapter } from '../adapters/meditation'
import { createReadingAdapter } from '../adapters/reading'
import { addEdge, addNode } from '../graph-mutations'
import { recentInvestmentDeltas } from '../metrics'
import { createEmptyGraph, type ActionRefNode, type AspirationNode } from '../types'

const NOW = new Date('2026-03-01T00:00:00.000Z')
const READ_MS = Date.parse('2026-02-19T10:00:00.000Z')
const READ_ISO = '2026-02-19T10:00:00.000Z'

function makeArticle(id: string, overrides: Partial<Article> = {}): Article {
  return {
    id,
    sourceKind: 'note',
    sourceAccount: '',
    author: '',
    title: id,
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
    progress: 0.8,
    lastReadAt: READ_MS,
    trashed: false,
    trashedAt: null,
    createdAt: Date.parse('2026-01-01T00:00:00.000Z'),
    updatedAt: Date.parse('2026-01-02T00:00:00.000Z'),
    metadata: {},
    tags: [],
    ...overrides,
  }
}

function makeSession(
  id: string,
  date: string,
  duration: number,
  timestamp = `${date}T10:00:00.000Z`,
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
  }
}

function makeAspiration(id = 'A'): AspirationNode {
  return {
    id,
    kind: 'aspiration',
    title: id,
    weight: 0.5,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }
}

beforeEach(() => {
  storage.clear()
})

// ===============================================================
// 阅读适配器
// ===============================================================

describe('reading 适配器 · 同步注入与完成事实口径', () => {
  it('只收 lastReadAt 非空的未回收文章，recordId/occurredAt/amount 口径正确', () => {
    const adapter = createReadingAdapter(
      [
        makeArticle('a1'),
        makeArticle('a2', { lastReadAt: null }),
        makeArticle('a3', { trashed: true }),
      ],
      () => NOW,
    )
    const units = adapter.collect('2026-02-18', '2026-02-20')

    expect(units.map((unit) => unit.recordId)).toEqual(['reading:a1'])
    expect(units[0]).toMatchObject({
      source: 'library.reading',
      occurredAt: READ_ISO,
      amount: 1,
      unit: 'count',
    })
    expect(units[0].basis).toContain('一次阅读记录')
    expect(units[0].basis).toContain('80%')
    expect(actionUnitToNode(units[0], NOW).title).toContain('阅读记录')
  })

  it('exists 对回收/缺失文章为 false，同批重复 id 只产一次，重注入反映源状态', () => {
    const first = makeArticle('dup')
    const duplicate = makeArticle('dup', { title: '另一份脏副本' })
    const adapter = createReadingAdapter(
      [first, makeArticle('trashed', { trashed: true }), duplicate],
      () => NOW,
    )

    expect(adapter.collect('2026-02-18', '2026-02-20').map((u) => u.recordId)).toEqual([
      'reading:dup',
    ])
    expect(adapter.exists('reading:dup')).toBe(true)
    expect(adapter.exists('reading:trashed')).toBe(false)
    expect(adapter.exists('reading:missing')).toBe(false)
    expect(adapter.exists('dup')).toBe(false)

    // 上层重新预取注入后，源状态变化立即反映（快照语义）。
    const refreshed = createReadingAdapter([makeArticle('dup', { trashed: true })], () => NOW)
    expect(refreshed.exists('reading:dup')).toBe(false)
    expect(refreshed.collect('2026-02-18', '2026-02-20')).toEqual([])
  })

  it('ISO 边界与本地日键边界均可过滤；非法边界视为不限，反向窗口返回空', () => {
    const adapter = createReadingAdapter(
      [
        makeArticle('a-iso', { lastReadAt: READ_MS }),
        makeArticle('a-late', { lastReadAt: Date.parse('2026-02-20T01:00:00.000Z') }),
      ],
      () => NOW,
    )

    expect(
      adapter
        .collect('2026-02-19T00:00:00.000Z', '2026-02-19T23:59:59.999Z')
        .map((u) => u.recordId),
    ).toEqual(['reading:a-iso'])
    expect(adapter.collect('2026-02-19', '2026-02-19').map((u) => u.recordId)).toEqual([
      'reading:a-iso',
    ])

    // 非法边界不崩且按「不限」处理，两条有效记录都返回。
    expect(() => adapter.collect('not-a-date', 'not-a-date')).not.toThrow()
    expect(adapter.collect('not-a-date', 'not-a-date')).toHaveLength(2)
    expect(adapter.collect('2026-02-20', '2026-02-18')).toEqual([])
  })
})

// ===============================================================
// 冥想适配器
// ===============================================================

describe('meditation 适配器 · 数组源', () => {
  it('按 date 窗过滤、跳过非正时长，exists 随源删除翻转为 false', () => {
    storage.setKV(MEDITATION_STORAGE_KEYS.sessions, [
      makeSession('m1', '2026-02-19', 20),
      makeSession('m2', '2026-02-19', 0),
      makeSession('m3', '2026-02-21', 30),
      makeSession('m4', '2026-02-19', -5),
    ])
    const adapter = createMeditationAdapter(() => NOW)
    const units = adapter.collect('2026-02-18', '2026-02-20')

    expect(units.map((unit) => unit.recordId)).toEqual(['meditation:m1'])
    expect(units[0]).toMatchObject({
      source: 'cognition.meditation',
      occurredAt: '2026-02-19T10:00:00.000Z',
      amount: 20,
      unit: 'min',
      basis: '冥想时长（主观记录）',
    })
    expect(actionUnitToNode(units[0], NOW).title).toContain('冥想记录')

    expect(adapter.exists('meditation:m1')).toBe(true)
    expect(adapter.exists('meditation:missing')).toBe(false)
    expect(adapter.exists('m1')).toBe(false)

    storage.setKV(MEDITATION_STORAGE_KEYS.sessions, [])
    expect(adapter.exists('meditation:m1')).toBe(false)
    expect(adapter.collect('2026-02-18', '2026-02-20')).toEqual([])
  })

  it('兼容历史 JSON 字符串形态，并容忍 timestamp 缺失回退到 date', () => {
    storage.setKV(
      MEDITATION_STORAGE_KEYS.sessions,
      JSON.stringify([makeSession('m-str', '2026-02-19', 15, '')]),
    )
    const units = createMeditationAdapter(() => NOW).collect('2026-02-18', '2026-02-20')

    expect(units).toHaveLength(1)
    expect(units[0].recordId).toBe('meditation:m-str')
    expect(units[0].occurredAt).toBe('2026-02-19')
    expect(units[0].amount).toBe(15)
  })

  it('同 id 重复只产一次，对象脏值不崩', () => {
    storage.setKV(MEDITATION_STORAGE_KEYS.sessions, [
      makeSession('m-dup', '2026-02-19', 10),
      makeSession('m-dup', '2026-02-19', 25),
    ])
    const adapter = createMeditationAdapter(() => NOW)
    const units = adapter.collect('2026-02-18', '2026-02-20')
    expect(units).toHaveLength(1)
    expect(units[0].amount).toBe(10)

    storage.setKV(MEDITATION_STORAGE_KEYS.sessions, { broken: true })
    expect(() => adapter.collect('2026-02-18', '2026-02-20')).not.toThrow()
    expect(adapter.collect('2026-02-18', '2026-02-20')).toEqual([])
    expect(adapter.exists('meditation:m-dup')).toBe(false)
  })
})

// ===============================================================
// 守恒接线与 T2-A 无回归
// ===============================================================

describe('第二期源的守恒接线与 T2-A 无回归', () => {
  it('阅读 + 冥想产出的 ActionUnit 经 ingest 接 support 边后能被指标消费', () => {
    storage.setKV(MEDITATION_STORAGE_KEYS.sessions, [makeSession('m1', '2026-02-19', 20)])
    const readingUnits = createReadingAdapter([makeArticle('r1')], () => NOW).collect(
      '2026-02-18',
      '2026-02-20',
    )
    const meditationUnits = createMeditationAdapter(() => NOW).collect('2026-02-18', '2026-02-20')
    expect(readingUnits).toHaveLength(1)
    expect(meditationUnits).toHaveLength(1)

    let graph = addNode(createEmptyGraph(), makeAspiration())
    const ingested = ingestActionUnits(graph, [...readingUnits, ...meditationUnits], NOW)
    expect(ingested.skipped).toBe(0)
    expect(ingested.added.map((node) => node.id)).toEqual([
      'action_ref:library.reading:reading:r1',
      'action_ref:cognition.meditation:meditation:m1',
    ])
    // 再次摄入按 source + recordId 去重，不放大投入。
    expect(ingestActionUnits(ingested.graph, [...readingUnits, ...meditationUnits], NOW).added).toEqual([])

    graph = ingested.added.reduce(
      (current, node) => addEdge(current, { from: node.id, to: 'A', kind: 'support' }),
      ingested.graph,
    )
    const result = recentInvestmentDeltas(graph, NOW)
    expect(result.injected).toBe(1)
    expect(result.totalDistributed).toBeCloseTo(1, 9)
    expect(result.deltas['A']).toBeCloseTo(1, 9)
  })

  it('T2-A 既有 source（habit / exercise / manual）在联合扩展后仍正常工作', () => {
    const units: ActionUnit[] = [
      {
        source: 'discipline.habit',
        recordId: 'habit:h1:2026-02-20',
        occurredAt: '2026-02-20',
        amount: 1,
        unit: 'count',
        basis: '一次习惯完成',
      },
      {
        source: 'body.exercise',
        recordId: 'exercise:e1',
        occurredAt: '2026-02-20T10:00:00.000Z',
        amount: 30,
        unit: 'min',
        basis: '运动时长（客观）',
      },
      {
        source: 'manual',
        recordId: 'manual-1',
        occurredAt: '2026-02-20',
        amount: 1,
        unit: 'count',
        basis: '手动行动',
      },
    ]

    const manualNode = actionUnitToNode(units[2], NOW)
    expect(manualNode.kind).toBe('action_ref')
    expect(manualNode.id).toBe('action_ref:manual:manual-1')

    const ingested = ingestActionUnits(createEmptyGraph(), units, NOW)
    expect(ingested.added.map((node) => node.id)).toEqual([
      'action_ref:discipline.habit:habit:h1:2026-02-20',
      'action_ref:body.exercise:exercise:e1',
      'action_ref:manual:manual-1',
    ])
    const actionRef = ingested.added[0] as ActionRefNode
    expect(actionRef.ref.source).toBe('discipline.habit')
  })
})

// ===============================================================
// 脏数据兜底
// ===============================================================

describe('脏数据兜底', () => {
  it('阅读 lastReadAt 非法时退回 updatedAt / 注入 now，不崩', () => {
    const adapter = createReadingAdapter(
      [
        makeArticle('r-nan', {
          lastReadAt: Number.NaN,
          updatedAt: Date.parse('2026-02-18T08:00:00.000Z'),
        }),
        makeArticle('r-zero', { lastReadAt: 0, updatedAt: -1 }),
        makeArticle('r-progress', { progress: Number.NaN }),
      ],
      () => NOW,
    )

    expect(() => adapter.collect('2026-02-18', '2026-03-01')).not.toThrow()
    const units = adapter.collect('2026-02-18', '2026-03-01')
    const byId = new Map(units.map((unit) => [unit.recordId, unit]))
    expect(byId.get('reading:r-nan')?.occurredAt).toBe('2026-02-18T08:00:00.000Z')
    expect(byId.get('reading:r-zero')?.occurredAt).toBe(NOW.toISOString())
    expect(byId.get('reading:r-progress')?.basis).toBe('一次阅读记录')
  })

  it('冥想 duration 为 NaN / Infinity 时跳过且整体不崩', () => {
    storage.setKV(MEDITATION_STORAGE_KEYS.sessions, [
      makeSession('m-inf', '2026-02-19', Number.POSITIVE_INFINITY),
      makeSession('m-nan', '2026-02-19', Number.NaN),
      makeSession('m-ok', '2026-02-19', 12),
    ])
    const adapter = createMeditationAdapter(() => NOW)
    expect(() => adapter.collect('2026-02-18', '2026-02-20')).not.toThrow()
    expect(adapter.collect('2026-02-18', '2026-02-20').map((unit) => unit.recordId)).toEqual([
      'meditation:m-ok',
    ])
  })
})

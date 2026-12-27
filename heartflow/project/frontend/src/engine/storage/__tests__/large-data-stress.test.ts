// ============================================================
// 大规模数据压测（存储 Schema 层）
// 目标：模拟数万条记录 / 数十 MB JSON 一次性读入、迁移、序列化，
//       验证不抛异常、数据不丢失、统计一致、耗时可接受，并导出 fixture
//       供真实桌面端启动压测使用。
// ============================================================
import { describe, it, expect } from 'vitest'
import { writeFileSync, mkdirSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { migrate, hydrate, SCHEMA_VERSION, DEFAULT_CONFIG } from '../core'
import type { StorageSchema } from '../../../types'

const OUT_DIR = resolve(__dirname, '../../../../../../audit')
const FIXTURE_PATH = resolve(OUT_DIR, '_stress_large_storage.json')

/** 确定性伪随机，便于复现同一批数据 */
function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rnd = mulberry32(20261218)
const pick = <T,>(arr: T[]): T => arr[Math.floor(rnd() * arr.length)]
const iso = (daysAgo: number, minute = 0, second = 0) =>
  new Date(Date.UTC(2026, 11, 18, 12, minute, second) - daysAgo * 86400000).toISOString()
const dateStr = (daysAgo: number) => iso(daysAgo).slice(0, 10)

const TAGS = ['工作', '学习', '阅读', '写作', '运动', '冥想', '复盘', '项目', '英语', '编程', '灵感', '生活']
const TAG_POOL = TAGS.concat(['专注', '深度工作', '储能', '机器人', '电气', '考研', '记忆', '计划', '读书笔记'])
const NOTE_TITLE_PREFIX = ['复盘', '灵感', '摘录', '待办', '会议纪要', '读书笔记', '项目记录', '随想']

function makeParagraph(i: number, len: number): string {
  const base = `第${i}条记录：本地优先的知识管理需要可预测的读写路径与世界一致的计数。`
  const extra = '这是一个用于压力测试的自然段，包含中文、English words、数字 1234567890 与标点符号，检验编码、序列化、渲染与截断逻辑。'
  let out = ''
  while (out.length < len) out += base + extra
  return out.slice(0, len)
}

function buildLargeDataset(): {
  schema: StorageSchema
  expected: {
    sessionElapsedSum: number
    sessionCompletedCount: number
    noteChars: number
    ledgerIncome: number
    ledgerExpense: number
    counts: Record<string, number>
  }
  size: number
} {
  const N_SESSIONS = 20_000
  const N_CRYSTALS = 20_000
  const N_NOTES = 6_000
  const N_EMOTIONS = 8_000
  const N_ANCHORS = 6_000
  const N_GOALS = 4_000
  const N_RELATIONS = 3_000
  const N_LEDGER = 10_000
  const N_MESSAGES = 12_000
  const N_KV = 2_500

  let sessionElapsedSum = 0
  let sessionCompletedCount = 0
  const sessions = Array.from({ length: N_SESSIONS }, (_, i) => {
    const daysAgo = (i * 7) % 365
    const planned = pick([25, 45, 60, 90]) * 60000
    const elapsed = planned + Math.floor(rnd() * 120000)
    const status = i % 37 === 0 ? 'interrupted' : 'completed'
    if (status === 'completed') {
      sessionCompletedCount++
      sessionElapsedSum += elapsed
    }
    return {
      id: `sess-${i}`,
      status,
      mode: pick(['focus', 'pomodoro', 'countdown', 'free'] as const),
      plannedDuration: planned,
      elapsed,
      startedAt: iso(daysAgo, i % 60, i % 60),
      pausedDuration: i % 5 === 0 ? 60000 : 0,
      pausedAt: null,
      completedAt: status === 'completed' ? iso(daysAgo, (i % 60) + 1, i % 60) : null,
      tags: [TAG_POOL[i % TAG_POOL.length], TAG_POOL[(i * 3) % TAG_POOL.length]],
      note: `专注记录 ${i}：` + makeParagraph(i, 60 + (i % 120)),
      carrierId: i % 4 === 0 ? `carrier-${i % 30}` : null,
    }
  })

  const crystals = Array.from({ length: N_CRYSTALS }, (_, i) => ({
    id: `crys-${i}`,
    sessionId: `sess-${i}`,
    color: pick(['#80b8d0', '#f0c040', '#e0a96d', '#8a9a7a', '#d98c7a']),
    intensity: Math.round(rnd() * 100) / 100,
    createdAt: iso((i * 7) % 365, i % 60, 0),
    shape: pick(['sphere', 'tetrahedron', 'octahedron', 'dodecahedron', 'irregular'] as const),
    tags: [TAG_POOL[(i + 1) % TAG_POOL.length]],
    insight: i % 3 === 0 ? makeParagraph(i, 80) : null,
  }))

  let noteChars = 0
  const notes = Array.from({ length: N_NOTES }, (_, i) => {
    const content = makeParagraph(i, 500 + (i % 6) * 150)
    noteChars += content.length
    const created = iso(365 - ((i * 13) % 365), i % 60, i % 60)
    return {
      id: `note-${i}`,
      title: `${pick(NOTE_TITLE_PREFIX)} ${i} · 数据压测样本`,
      content,
      tags: [TAG_POOL[i % TAG_POOL.length], TAG_POOL[(i * 5) % TAG_POOL.length]],
      createdAt: created,
      updatedAt: created,
      archived: i % 17 === 0,
      deletedAt: null,
      roomId: pick(['study', 'knowledge', 'worklog', 'emotion-garden', 'guard']),
      priority: pick(['low', 'normal', 'high'] as const),
    }
  })

  const emotions = Array.from({ length: N_EMOTIONS }, (_, i) => ({
    id: `emo-${i}`,
    type: pick(['happy', 'calm', 'sad', 'anxious', 'angry'] as const),
    note: makeParagraph(i, 60 + (i % 80)),
    createdAt: iso((i * 3) % 365, i % 60, i % 60),
  }))

  const anchors = Array.from({ length: N_ANCHORS }, (_, i) => ({
    id: `anchor-${i}`,
    text: `心锚 ${i}：` + makeParagraph(i, 40 + (i % 60)),
    done: i % 2 === 0,
    targetDate: dateStr((i * 11) % 180),
    createdAt: iso((i * 11) % 200, i % 60, 0),
    priority: pick(['must', 'can', 'float'] as const),
    stage: i % 3 === 0 ? ('pool' as const) : ('active' as const),
    driftCount: i % 4,
    tags: [TAG_POOL[i % TAG_POOL.length]],
    category: pick(['工作', '学习', '生活', '健康']),
  }))

  const goals = Array.from({ length: N_GOALS }, (_, i) => {
    const tier = i % 5 === 0 ? 'vision' : i % 5 <= 2 ? 'target' : 'plan'
    return {
      id: `goal-${i}`,
      title: `目标 ${i}：长期能力建设`,
      description: makeParagraph(i, 80 + (i % 100)),
      tier: tier as 'vision' | 'target' | 'plan',
      parentId: tier === 'plan' ? `goal-${Math.max(0, i - 1)}` : undefined,
      status: pick(['seed', 'sprout', 'growing', 'bloom', 'dormant'] as const),
      domain: pick(['work', 'growth', 'health', 'relation', 'wealth', 'play', 'other'] as const),
      order: i,
      createdAt: iso((i * 17) % 300, i % 60, 0),
      updatedAt: iso((i * 17) % 300, i % 60, 30),
      anchorCount: i % 12,
      anchorDone: i % 7,
    }
  })

  const relations = Array.from({ length: N_RELATIONS }, (_, i) => ({
    id: `person-${i}`,
    name: `联系人 ${i}`,
    relation: pick(['family', 'lover', 'friend', 'colleague', 'mentor', 'other'] as const),
    tags: [pick(TAG_POOL)],
    circles: [pick(['同事', '同学', '家人', '行业'])],
    notes: makeParagraph(i, 60 + (i % 120)),
    closeness: Math.round(rnd() * 100) / 100,
    color: '#80b8d0',
    lastContact: i % 4 === 0 ? dateStr((i * 2) % 120) : null,
    contactCadenceDays: pick([0, 7, 14, 30, 90]),
    importantDates: i % 3 === 0 ? [{ label: '生日', date: `0${(i % 9) + 1}-1${i % 9}` }] : [],
    createdAt: iso((i * 5) % 400, 0, 0),
    updatedAt: iso((i * 5) % 400, 0, 0),
  }))

  let ledgerIncome = 0
  let ledgerExpense = 0
  const ledger = Array.from({ length: N_LEDGER }, (_, i) => {
    const isIncome = i % 5 === 0
    const amount = Math.round((50 + rnd() * 4950) * 100) / 100
    if (isIncome) ledgerIncome += amount
    else ledgerExpense += amount
    return {
      id: `ledger-${i}`,
      type: isIncome ? ('income' as const) : ('expense' as const),
      category: isIncome
        ? pick(['salary', 'freelance', 'investment', 'gift', 'other-income'] as const)
        : pick(['food', 'transport', 'shopping', 'entertainment', 'bills', 'health', 'education', 'other-expense'] as const),
      amount,
      note: `账目 ${i}：` + makeParagraph(i, 20 + (i % 60)),
      at: iso((i * 2) % 365, i % 60, 0),
    }
  })

  const advisorMessages = Array.from({ length: N_MESSAGES }, (_, i) => ({
    id: `msg-${i}`,
    text: makeParagraph(i, 40 + (i % 120)),
    at: iso((i * 2) % 100, i % 60, 0),
    trigger: pick(['daily', 'focus-complete', 'emotion', 'manual']),
  }))

  const kvStore: Record<string, unknown> = {}
  for (let i = 0; i < N_KV; i++) {
    const prefix = ['dream:', 'bookmark:', 'word:', 'exercise:', 'checkin:', 'diary:', 'timeline:', 'extra:'][i % 8]
    kvStore[`${prefix}${i}`] = {
      id: `${prefix}${i}`,
      createdAt: iso(i % 365, i % 60, 0),
      title: `扩展数据 ${i}`,
      payload: makeParagraph(i, 300 + (i % 8) * 120),
      tags: [TAG_POOL[i % TAG_POOL.length]],
      nested: { index: i, flags: [i % 2 === 0, i % 3 === 0], metric: Math.round(rnd() * 1000) / 10 },
    }
  }

  const carriers = Array.from({ length: 30 }, (_, i) => ({
    id: `carrier-${i}`,
    name: `玉珠载体 ${i}`,
    type: 'jade-bead' as const,
    beadCount: i % 10,
    maxBeads: 108,
    segment: i % 9,
    colors: { primary: '#80b8d0', secondary: '#f0c040', accent: '#ffffff' },
    active: i === 0,
    advisorId: null,
    createdAt: iso(200 + i, 0, 0),
    lifecycleStage: pick(['newborn', 'growing', 'mature', 'aging', 'retired'] as const),
    lastUsedAt: iso(i, 0, 0),
    usageCount: i * 13,
    inheritedTo: null,
    inheritedFrom: null,
  }))

  const tagCategories = Array.from({ length: 10 }, (_, i) => ({
    id: `tag-root-${i}`,
    name: `分类 ${i}`,
    color: '#80b8d0',
    children: Array.from({ length: 5 }, (__, j) => ({
      id: `tag-child-${i}-${j}`,
      name: `子分类 ${i}-${j}`,
      color: '#f0c040',
      children: [],
      tags: [TAG_POOL[(i + j) % TAG_POOL.length]],
    })),
    tags: [TAG_POOL[i % TAG_POOL.length]],
  }))

  const scenePresets = Array.from({ length: 20 }, (_, i) => ({
    id: `preset-${i}`,
    name: `场景 ${i}`,
    background: {
      type: 'default',
      presetScene: 'none',
      dataUrl: null,
      mimeType: null,
      fileName: null,
      updatedAt: null,
    },
    createdAt: iso(100 + i, 0, 0),
    updatedAt: iso(100 + i, 0, 0),
  }))

  const schema = {
    version: SCHEMA_VERSION,
    sessions,
    crystals,
    carriers,
    constitution: null,
    advisors: [],
    config: structuredClone(DEFAULT_CONFIG),
    emotions,
    notes,
    anchors,
    goals,
    relations,
    advisorMessages,
    ledger,
    tagCategories,
    scenePresets,
    kvStore,
  } as unknown as StorageSchema

  const size = JSON.stringify(schema).length
  return {
    schema,
    size,
    expected: {
      sessionElapsedSum,
      sessionCompletedCount,
      noteChars,
      ledgerIncome: Math.round(ledgerIncome * 100) / 100,
      ledgerExpense: Math.round(ledgerExpense * 100) / 100,
      counts: {
        sessions: N_SESSIONS,
        crystals: N_CRYSTALS,
        notes: N_NOTES,
        emotions: N_EMOTIONS,
        anchors: N_ANCHORS,
        goals: N_GOALS,
        relations: N_RELATIONS,
        ledger: N_LEDGER,
        advisorMessages: N_MESSAGES,
        kvStore: N_KV,
        carriers: 30,
        tagCategories: 10,
        scenePresets: 20,
      },
    },
  }
}

describe('大规模数据输入 · 存储稳定性与正确性', () => {
  it('数万条记录 / 数十 MB 数据：序列化、迁移、二次迁移均不丢数据且耗时受控', () => {
    const built = buildLargeDataset()
    const MB = built.size / 1024 / 1024
    // 真实规模应达到数十 MB
    expect(MB).toBeGreaterThan(15)

    // 1) 序列化 + 反序列化（模拟读文件 / 落盘）
    const t0 = performance.now()
    const json = JSON.stringify(built.schema)
    const parsed = JSON.parse(json) as StorageSchema
    const tIo = performance.now() - t0
    expect(parsed.sessions.length).toBe(built.expected.counts.sessions)
    expect(parsed.notes.length).toBe(built.expected.counts.notes)

    // 2) migrate（真实应用启动读库路径）
    const t1 = performance.now()
    const migrated = migrate(parsed)
    const tMigrate = performance.now() - t1
    expect(migrated.version).toBe(SCHEMA_VERSION)
    expect(migrated.sessions.length).toBe(built.expected.counts.sessions)
    expect(migrated.crystals.length).toBe(built.expected.counts.crystals)
    expect(migrated.notes.length).toBe(built.expected.counts.notes)
    expect(migrated.emotions.length).toBe(built.expected.counts.emotions)
    expect(migrated.anchors.length).toBe(built.expected.counts.anchors)
    expect(migrated.goals.length).toBe(built.expected.counts.goals)
    expect(migrated.relations.length).toBe(built.expected.counts.relations)
    expect(migrated.ledger.length).toBe(built.expected.counts.ledger)
    expect(migrated.advisorMessages.length).toBe(built.expected.counts.advisorMessages)
    expect(Object.keys(migrated.kvStore).length).toBe(built.expected.counts.kvStore)
    expect(migrated.carriers.length).toBe(built.expected.counts.carriers)
    expect(migrated.tagCategories.length).toBe(built.expected.counts.tagCategories)
    expect(migrated.scenePresets.length).toBe(built.expected.counts.scenePresets)

    // 3) 数据内容完整性（首尾记录逐字段抽样）
    expect(migrated.sessions[0].id).toBe('sess-0')
    expect(migrated.sessions[migrated.sessions.length - 1].id).toBe('sess-19999')
    expect(migrated.notes[0].content.length).toBeGreaterThan(400)
    expect(migrated.notes[migrated.notes.length - 1].id).toBe('note-5999')
    expect(Object.keys(migrated.kvStore)).toContain('extra:2495')

    // 4) 聚合口径正确性（模拟统计卡 / 图谱计算，验证大数不丢失、不溢出、不 NaN）
    const completed = migrated.sessions.filter(s => s.status === 'completed')
    const elapsedSum = completed.reduce((acc, s) => acc + s.elapsed, 0)
    expect(completed.length).toBe(built.expected.sessionCompletedCount)
    expect(elapsedSum).toBe(built.expected.sessionElapsedSum)
    expect(Number.isSafeInteger(elapsedSum)).toBe(true)
    const chars = migrated.notes.reduce((acc, n) => acc + n.content.length, 0)
    expect(chars).toBe(built.expected.noteChars)
    const income = migrated.ledger.filter(l => l.type === 'income').reduce((a, l) => a + l.amount, 0)
    const expense = migrated.ledger.filter(l => l.type === 'expense').reduce((a, l) => a + l.amount, 0)
    expect(Math.round(income * 100) / 100).toBe(built.expected.ledgerIncome)
    expect(Math.round(expense * 100) / 100).toBe(built.expected.ledgerExpense)

    // 5) 迁移补齐的默认字段与不变量
    expect(migrated.config?.craft).toBeTruthy()
    expect(migrated.config?.complianceOverride?.allowExternalAI).toBe(false)
    expect(migrated.motivationGraph).toBeTruthy()
    expect(Array.isArray(migrated.motivationGraph?.nodes)).toBe(true)

    // 6) 幂等：二次迁移不改变数据规模与内容摘要
    const t2 = performance.now()
    const again = migrate(migrated)
    const tAgain = performance.now() - t2
    expect(again.sessions.length).toBe(migrated.sessions.length)
    expect(again.notes[123].content).toBe(migrated.notes[123].content)
    expect(again.kvStore['extra:2495']).toEqual(migrated.kvStore['extra:2495'])
    expect(JSON.stringify(again) === JSON.stringify(migrated)).toBe(true)

    // 7) hydrate（版本已匹配分支）同样安全
    const hydrated = hydrate(parsed)
    expect(hydrated.sessions.length).toBe(migrated.sessions.length)
    expect(hydrated.notes.length).toBe(migrated.notes.length)

    // 耗时仅记录为信息，设宽松上限防明显退化（本机应远低于阈值）
    console.log(
      `[stress] size=${MB.toFixed(2)}MB io=${tIo.toFixed(0)}ms migrate=${tMigrate.toFixed(0)}ms re-migrate=${tAgain.toFixed(0)}ms sessions=${migrated.sessions.length} notes=${migrated.notes.length}`,
    )
    expect(tMigrate).toBeLessThan(8000)
    expect(tAgain).toBeLessThan(8000)

    // 8) 导出 fixture 给桌面端真实启动压测（单文件 = 前端 Plaintext 后端落盘格式）
    mkdirSync(OUT_DIR, { recursive: true })
    writeFileSync(FIXTURE_PATH, json, 'utf-8')
    expect(statSync(FIXTURE_PATH).size).toBeGreaterThan(MB * 1024 * 1024 * 0.95)
  }, 60_000)
})
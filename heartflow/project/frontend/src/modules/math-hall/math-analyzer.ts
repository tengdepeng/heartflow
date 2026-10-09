// ============================================================
// INCR-571：数学殿堂 · 自然语言触发「某类所有模型」综合分析引擎
//
// 设计约束（宪法第4条·只呈现不评判）：
//   - 全部输出为中性数据呈现，不评分、不评判、不给建议、不替你说完。
//   - 不输出「追到概率」这类裁判式结论；只给各模型数值 + 贡献分解 +
//     一个明确标注「呈现指数（非概率）」的综合数值。
//   - 真实数据优先；缺真实数据时降级为默认参数并显著标注。
//
// 本引擎为纯函数，不读 storage / 不触碰 Vue 响应式；数据由调用方传入，
// 便于单元测试与「镜我对话 / 殿堂输入框」两套入口复用同一套算法。
// ============================================================

import type { Person } from '../relation/types'
import type { InteractionEntry } from '../relation/interaction-journal'
import type { EmotionRecord } from '../emotion/types'
import {
  importanceOf,
  expectedIntervalDays,
  decayRisk,
  daysToCold,
  decayTrend,
  buildDecayBoard,
  summarizeDecay,
} from '../relation/relation-decay'
import {
  valenceBaseline,
  stressAccumulation,
  emotionInertia,
  emotionResourceShare,
  emotionSwitching,
  emotionFatigue,
} from '../emotion/emotion-dynamics'

/** 分析所需的真实数据（由调用方从 stores / storage 采集后传入） */
export interface AnalysisData {
  persons: Person[]
  interactions: InteractionEntry[]
  emotions: EmotionRecord[]
}

/** 单条模型贡献结果 */
export interface ModelResult {
  /** 对应 math-inventory 的模型编号（APP-xx）或 GLOBAL 上下文编号 */
  id: string
  name: string
  domain: string
  /** 主数值（无数值型结论时为 null，仅给文字） */
  value: number | null
  unit: string
  /** 一句贡献说明：这个数值如何参与整体解读 */
  detail: string
  /** 是否属「解读 / 处方」类（默认折叠，不喧宾夺主） */
  prescription: boolean
  /** 数据来源：real=真实记录；default=缺数据用默认参数；none=无任何数据 */
  dataBasis: 'real' | 'default' | 'none'
}

/** 一次分析的完整报告 */
export interface AnalysisReport {
  query: string
  /** 命中的领域（按关键词分类；未命中则回退到全部可分析领域） */
  domains: string[]
  /** 分析锚定的目标人物（关系类）；纯情绪分析时为 null */
  targetName: string | null
  /** 目标是否缺真实数据（用了默认参数） */
  targetMissingData: boolean
  results: ModelResult[]
  /** 综合呈现指数 0-100（明确非概率）；无信号时为 null */
  composite: number | null
  compositeNote: string
}

/** 当前可经自然语言触发的分析领域（与 math-inventory 的 domain 对齐） */
export const ANALYZABLE_DOMAINS = ['关系与连接', '情绪动力'] as const

/**
 * 关键词 → 领域 映射。
 * 同一句话可同时命中多个领域（如「感情」既关系又情绪）。
 */
const DOMAIN_RULES: { domains: string[]; keywords: string[] }[] = [
  {
    domains: ['关系与连接', '情绪动力'],
    keywords: [
      '追', '感情', '恋爱', '暧昧', '喜欢', '情侣', '分手', '暗恋', '表白',
      '在一起', '关系', '交往', '脱单', '相亲', '心动', 'crush', '谈恋爱',
    ],
  },
  {
    domains: ['情绪动力'],
    keywords: ['情绪', '心情', '压力', '焦虑', '开心', '难过', 'emo', '心态', '状态', '低落'],
  },
  {
    domains: ['关系与连接'],
    keywords: ['朋友', '家人', '联系', '疏远', '冷落', '变淡', '多久没'],
  },
]

/**
 * 把自然语言归类到领域。
 * 命中多个领域返回并集；未命中任何关键词返回空（调用方回退到全部可分析领域）。
 */
export function classifyQuery(text: string): string[] {
  const t = (text || '').toLowerCase()
  const hits = new Set<string>()
  for (const rule of DOMAIN_RULES) {
    if (rule.keywords.some((k) => t.includes(k.toLowerCase()))) {
      rule.domains.forEach((d) => hits.add(d))
    }
  }
  return [...hits]
}

/**
 * 为关系类分析选定锚定人物：
 *   1) 查询文本里直接出现某个已录入联系人姓名 → 该人（真实数据）
 *   2) 存在「伴侣」关系 → 伴侣（真实数据）
 *   3) 有其他联系人 → 亲密度最高者（真实数据）
 *   4) 完全没有联系人 → 合成默认「目标对象」（缺数据，用默认参数降级）
 */
export function resolveTarget(
  persons: Person[],
  query: string,
): { person: Person | null; missingData: boolean } {
  const q = (query || '').trim()

  const byName = persons.find((p) => p.name && q.includes(p.name))
  if (byName) return { person: byName, missingData: false }

  const lover = persons.find((p) => p.relation === 'lover')
  if (lover) return { person: lover, missingData: false }

  if (persons.length) {
    const top = [...persons].sort((a, b) => (b.closeness ?? 0) - (a.closeness ?? 0))[0]
    return { person: top, missingData: false }
  }

  // 缺数据：合成默认对象（仅用于演示公式；所有指标标注 default）
  const now = new Date().toISOString()
  const synthetic: Person = {
    id: '__prospect__',
    name: '目标对象',
    relation: 'other',
    tags: [],
    notes: '',
    closeness: 0.3,
    color: '#888888',
    lastContact: null,
    importantDates: [],
    createdAt: now,
    updatedAt: now,
  }
  return { person: synthetic, missingData: true }
}

function pct(n: number): number {
  return Math.round(n * 100)
}

/**
 * 核心：用一句话触发「命中领域里的所有数学模型」做综合分析。
 * 纯函数——数据由 data 传入，不读 storage。
 *
 * @param text  用户自然语言（如「我追这个女生的概率多大」）
 * @param data  真实数据（persons / interactions / emotions）
 * @returns 完整分析报告
 */
export function analyzeQuery(text: string, data: AnalysisData): AnalysisReport {
  const rawDomains = classifyQuery(text)
  const domains = rawDomains.length ? rawDomains : [...ANALYZABLE_DOMAINS]

  const { person, missingData } = resolveTarget(data.persons, text)
  const targetName = person?.name ?? null
  const personInteractions = person
    ? data.interactions.filter((i) => i.personId === person.id)
    : []

  const results: ModelResult[] = []
  const signals: number[] = []

  const wantRelation = domains.includes('关系与连接')
  const wantEmotion = domains.includes('情绪动力')

  // ---------------- 关系与连接（APP-21 ~ APP-26） ----------------
  if (wantRelation && person) {
    const basis: ModelResult['dataBasis'] = missingData ? 'default' : 'real'

    // APP-21 关系重要度
    const importance = importanceOf(person)
    results.push({
      id: 'APP-21',
      name: '关系重要度',
      domain: '关系与连接',
      value: pct(importance),
      unit: '%',
      detail: `亲密度与关系类型加权（亲密 60% + 类型权重 40%），是后续风险与指数计算的基础权重。`,
      prescription: false,
      dataBasis: basis,
    })
    signals.push(pct(importance))

    // APP-22 期望联系间隔
    const interval = expectedIntervalDays(person)
    results.push({
      id: 'APP-22',
      name: '期望联系间隔',
      domain: '关系与连接',
      value: interval,
      unit: '天',
      detail: `已设节奏优先，否则按重要度落档（兜底 90 天）；间隔越短，同样空窗期风险越高。`,
      prescription: false,
      dataBasis: basis,
    })

    // APP-23 关系衰减风险（0-100）
    const risk = decayRisk(person, personInteractions)
    if (risk !== null) {
      signals.push(100 - risk)
      results.push({
        id: 'APP-23',
        name: '关系衰减风险',
        domain: '关系与连接',
        value: risk,
        unit: '',
        detail: `按「已过天数 / 期望间隔」折算；风险越低，关系越温热，正向拉高综合呈现指数。`,
        prescription: false,
        dataBasis: basis,
      })
    }

    // APP-24 转冷剩余天数
    const toCold = daysToCold(person, personInteractions)
    if (toCold !== null) {
      results.push({
        id: 'APP-24',
        name: '转冷剩余天数',
        domain: '关系与连接',
        value: toCold,
        unit: '天',
        detail: `正值＝还有 N 天到「变冷」阈值；负值＝已超阈值。是关系经营紧迫度的直观标尺。`,
        prescription: false,
        dataBasis: basis,
      })
    }

    // APP-25 衰减趋势（解读类，折叠）
    const trend = decayTrend(personInteractions)
    const trendLabel = trend.trend === 'warming' ? '往来变密' : trend.trend === 'cooling' ? '往来变疏' : '基本持平'
    results.push({
      id: 'APP-25',
      name: '衰减趋势',
      domain: '关系与连接',
      value: null,
      unit: '',
      detail: `近 30 天 vs 前 30 天互动数：${trendLabel}（变化 ${trend.deltaPct >= 0 ? '+' : ''}${trend.deltaPct}%）。`,
      prescription: true,
      dataBasis: basis,
    })

    // APP-26 全局关系衰减概览（跨全部联系人，作为背景）
    if (data.persons.length && !missingData) {
      const board = summarizeDecay(buildDecayBoard(data.persons, data.interactions))
      results.push({
        id: 'APP-26',
        name: '全局关系衰减概览',
        domain: '关系与连接',
        value: board.atRiskCount,
        unit: '人',
        detail: `你全部关系里处于「正在变冷 / 已冷」的有 ${board.atRiskCount} 人；最冷的一段：${
          board.coldest ? board.coldest.name : '无'
        }。`,
        prescription: false,
        dataBasis: 'real',
      })
    }
  } else if (wantRelation && !person) {
    // 无任何联系人也无合成目标（理论上 resolveTarget 总返回合成目标，这里兜底）
    results.push({
      id: 'APP-21',
      name: '关系重要度',
      domain: '关系与连接',
      value: null,
      unit: '',
      detail: '你还没有在「羁绊之厅」录入任何联系人，无法计算关系类指标。',
      prescription: false,
      dataBasis: 'none',
    })
  }

  // ---------------- 情绪动力（APP-15 ~ APP-20） ----------------
  if (wantEmotion) {
    const emotions = data.emotions
    if (emotions.length) {
      // APP-15 效价基线
      const base = valenceBaseline(emotions)
      results.push({
        id: 'APP-15',
        name: '效价基线',
        domain: '情绪动力',
        value: pct(base.mean),
        unit: '%',
        detail: `全期均价态（−100~+100）：${base.trend === 'rising' ? '整体走高' : base.trend === 'falling' ? '整体走低' : '基本平稳'}。正向基线利好关系经营状态。`,
        prescription: false,
        dataBasis: 'real',
      })
      if (base.mean > 0) signals.push(pct(base.mean))

      // APP-16 压力累积
      const stress = stressAccumulation(emotions)
      results.push({
        id: 'APP-16',
        name: '压力累积',
        domain: '情绪动力',
        value: stress.current,
        unit: '点',
        detail: `压力型事件累加、释放型事件回落；当前累积 ${stress.current}（峰值 ${stress.peak}）。`,
        prescription: false,
        dataBasis: 'real',
      })

      // APP-17 情绪惯性
      const inertia = emotionInertia(emotions)
      results.push({
        id: 'APP-17',
        name: '情绪惯性',
        domain: '情绪动力',
        value: inertia.longestRunLength,
        unit: '连',
        detail: `最长同类情绪连续段 ${inertia.longestRunLength}${inertia.longestRunType ? `（${inertia.longestRunType}）` : ''}；越长代表情绪越「黏」。`,
        prescription: false,
        dataBasis: 'real',
      })

      // APP-18 情绪资源份额（解读类，折叠）
      const share = emotionResourceShare(emotions)
      results.push({
        id: 'APP-18',
        name: '情绪资源份额',
        domain: '情绪动力',
        value: pct(share.positivePct / 100),
        unit: '%',
        detail: `正向 ${pct(share.positivePct / 100)}% / 负向 ${pct(share.negativePct / 100)}% / 中性 ${pct(share.neutralPct / 100)}%。正向占比高，状态更适合主动经营关系。`,
        prescription: true,
        dataBasis: 'real',
      })

      // APP-19 情绪切换率
      const sw = emotionSwitching(emotions)
      results.push({
        id: 'APP-19',
        name: '情绪切换率',
        domain: '情绪动力',
        value: pct(sw.rate),
        unit: '%',
        detail: `相邻两条不同类型的切换频率 ${pct(sw.rate)}%；切换越频繁，情绪波动越大。`,
        prescription: false,
        dataBasis: 'real',
      })

      // APP-20 情绪疲劳（解读类，折叠）
      const fatigue = emotionFatigue(emotions)
      results.push({
        id: 'APP-20',
        name: '情绪疲劳',
        domain: '情绪动力',
        value: Math.round(fatigue.current * 10) / 10,
        unit: '负效价',
        detail: `负向价态负荷的累积值 ${Math.round(fatigue.current * 10) / 10}；过高说明情绪资源被持续消耗，需先顾好自己的状态。`,
        prescription: true,
        dataBasis: 'real',
      })
    } else {
      results.push({
        id: 'APP-15',
        name: '效价基线',
        domain: '情绪动力',
        value: null,
        unit: '',
        detail: '你还没有任何情绪记录，无法计算情绪类指标。',
        prescription: false,
        dataBasis: 'none',
      })
    }
  }

  // ---------------- 综合呈现指数（明确非概率） ----------------
  const composite = signals.length ? Math.round(signals.reduce((s, v) => s + v, 0) / signals.length) : null

  return {
    query: text,
    domains,
    targetName,
    targetMissingData: missingData,
    results,
    composite,
    compositeNote: composite === null
      ? ''
      : '综合呈现指数由「关系重要度 / 衰减风险 / 情绪正性」等信号等权聚合，是一组中性数据的呈现，并非「追到概率」，仅供参考。',
  }
}

/**
 * 给镜我对话气泡用的精简摘要（纯文字，便于在分身回应里一句话带过，
 * 完整分解引导去数学殿堂）。
 */
export function summarizeReportForMirror(report: AnalysisReport): string {
  const head = report.targetMissingData
    ? `（你还没在羁绊之厅录入这段关系，以下按默认参数呈现）`
    : report.targetName
      ? `（锚定「${report.targetName}」的真实记录）`
      : ''

  const parts: string[] = []
  if (head) parts.push(head)

  if (report.composite !== null) {
    parts.push(`基于你历史数据的呈现：综合呈现指数 ${report.composite} / 100。`)
  }

  const shown = report.results.filter((r) => r.dataBasis !== 'none').slice(0, 4)
  if (shown.length) {
    parts.push(
      shown
        .map((r) => `${r.name} ${r.value !== null ? `${r.value}${r.unit}` : '—'}`)
        .join('；') + '。',
    )
  }

  parts.push('更完整的各模型数值与贡献分解，见数学殿堂的「综合分析」。')
  return parts.join('')
}

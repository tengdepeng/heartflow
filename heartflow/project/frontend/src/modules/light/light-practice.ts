// ============================================================
// 留光阁 · 修习实践引擎
// 冥想序列、释怀仪式、澄明追踪、光点收集
// ============================================================

import { ref, computed } from 'vue'
import { storage } from '../../engine/storage'
import { getLocalDateKey } from '../../utils/time'
import type { MeditationRecord, MeditationType, ReleaseEntry, ClarityLevel } from './types'

// ============================================================
// 类型定义
// ============================================================

/** 冥想序列 */
export interface MeditationSequence {
  id: string
  name: string
  description: string
  /** 序列步骤 */
  steps: MeditationSequenceStep[]
  /** 总时长（分钟） */
  totalDuration: number
  /** 难度 */
  difficulty: 'beginner' | 'intermediate' | 'advanced'
  /** 使用次数 */
  useCount: number
}

/** 冥想序列步骤 */
export interface MeditationSequenceStep {
  type: MeditationType
  duration: number
  instruction: string
  /** 背景音 */
  ambientSound?: string
}

/** 释怀仪式 */
export interface ReleaseRitual {
  id: string
  name: string
  method: ReleaseEntry['method']
  steps: string[]
  /** 预计时长（分钟） */
  duration: number
  /** 适用场景 */
  scenario: string
}

/** 光点 */
export interface LightPoint {
  id: string
  name: string
  /** 来源 */
  source: 'meditation' | 'release' | 'insight' | 'streak' | 'milestone'
  /** 亮度 0-1 */
  brightness: number
  /** 颜色 */
  color: string
  /** 获得时间 */
  acquiredAt: string
  /** 描述 */
  description: string
}

/** 澄明追踪 */
export interface ClarityTracker {
  /** 当前澄明度 */
  level: ClarityLevel
  /** 澄明度分数 0-100 */
  score: number
  /** 连续冥想天数 */
  streak: number
  /** 总冥想分钟数 */
  totalMinutes: number
  /** 释怀条目数 */
  releaseCount: number
  /** 光点收集数 */
  lightPointCount: number
  /** 最近7天澄明趋势 */
  trend: { date: string; score: number; level: ClarityLevel }[]
}

// ============================================================
// INCR-655 · 光行实践模板（晨光/午光/暮光/夜光）
// 区别于 MEDITATION_SEQUENCES：时间绑定的每日仪式模板
// ============================================================

/** 光行实践模板（INCR-655） */
export interface LightPracticeTemplate {
  /** 唯一 ID */
  id: 'morning' | 'noon' | 'dusk' | 'night'
  /** 中文标签 */
  label: string
  /** 时段描述 */
  period: string
  /** 时段小时范围 [startHour, endHour) */
  timeWindow: [number, number]
  /** 推荐的冥想类型（取 INCR-650 已扩展的 MEDITATION_TYPE_META） */
  meditationType: MeditationType
  /** 建议时长（分钟，默认 5） */
  duration: number
  /** 温和引导语（1-2 句） */
  prompt: string
  /** 简短描述 */
  description: string
}

/**
 * 4 种光行实践模板
 * 时间窗口主动避开 touchpoints 的 23:00-08:00 静默段
 * （night 结束于 23:00，morning 开始于 08:00）
 */
export const LIGHT_PRACTICE_TEMPLATES: LightPracticeTemplate[] = [
  {
    id: 'morning',
    label: '晨光',
    period: '08:00 - 11:00',
    timeWindow: [8, 11],
    meditationType: 'breath',
    duration: 5,
    prompt: '晨光里，用五声深长的呼吸，让身体知道新的一天来了。',
    description: '迎接新一天的第一道光，轻轻唤醒身心',
  },
  {
    id: 'noon',
    label: '午光',
    period: '11:00 - 14:00',
    timeWindow: [11, 14],
    meditationType: 'silent',
    duration: 5,
    prompt: '午光正盛，在静默里片刻休息，让思绪归于平静。',
    description: '在忙碌的正午找回片刻静默',
  },
  {
    id: 'dusk',
    label: '暮光',
    period: '14:00 - 19:00',
    timeWindow: [14, 19],
    meditationType: 'body_scan',
    duration: 5,
    prompt: '暮光渐深，扫过今天的身体，让紧张慢慢松开。',
    description: '从身体扫描开始，温柔地放下一天的疲惫',
  },
  {
    id: 'night',
    label: '夜光',
    period: '19:00 - 23:00',
    timeWindow: [19, 23],
    meditationType: 'visualization',
    duration: 5,
    prompt: '夜已深了，想象一个让你安心的地方，让它的宁静包围你。',
    description: '在夜光里放下一切，让心回到安全的港湾',
  },
]

/**
 * 纯函数：根据当前时间推荐光行实践模板
 * 时间窗口逻辑：h >= start && h < end（排他上界，避免重叠）
 * 08:00 之前 / 23:00 之后 → 无推荐（避开静默段 + 晨前深夜）
 */
export function recommendLightPractice(now?: Date): LightPracticeTemplate | null {
  const d = now ?? new Date()
  const h = d.getHours()
  for (const tpl of LIGHT_PRACTICE_TEMPLATES) {
    const [start, end] = tpl.timeWindow
    if (h >= start && h < end) return tpl
  }
  return null
}

/** 预设冥想序列 */
export const MEDITATION_SEQUENCES: MeditationSequence[] = [
  {
    id: 'seq-morning-awaken',
    name: '晨间唤醒',
    description: '用呼吸和身体扫描开启新的一天',
    steps: [
      { type: 'breath', duration: 3, instruction: '深呼吸，感受气息流过鼻腔与胸腔' },
      { type: 'body_scan', duration: 5, instruction: '从头顶到脚尖，逐一唤醒身体各部位' },
      { type: 'visualization', duration: 3, instruction: '想象金色阳光从头顶洒下，温暖全身' },
    ],
    totalDuration: 11,
    difficulty: 'beginner',
    useCount: 0,
  },
  {
    id: 'seq-midday-reset',
    name: '午间重置',
    description: '在忙碌中找回内心的平静',
    steps: [
      { type: 'breath', duration: 2, instruction: '三次深长的腹式呼吸' },
      { type: 'silent', duration: 5, instruction: '在静默中观察思绪的来去，不评判' },
      { type: 'breath', duration: 2, instruction: '回到呼吸，感受此刻的平静' },
    ],
    totalDuration: 9,
    difficulty: 'beginner',
    useCount: 0,
  },
  {
    id: 'seq-evening-release',
    name: '晚间释怀',
    description: '放下一天的疲惫与心结',
    steps: [
      { type: 'body_scan', duration: 5, instruction: '扫描身体，找到紧张与不适的部位' },
      { type: 'loving_kindness', duration: 5, instruction: '向自己发送善意，接纳今天的一切' },
      { type: 'silent', duration: 5, instruction: '在静默中，让一切自然而然地消散' },
    ],
    totalDuration: 15,
    difficulty: 'intermediate',
    useCount: 0,
  },
  {
    id: 'seq-deep-insight',
    name: '深度洞察',
    description: '在深度冥想中探索内在智慧',
    steps: [
      { type: 'breath', duration: 5, instruction: '建立稳定的呼吸节奏' },
      { type: 'visualization', duration: 10, instruction: '想象自己走进一座光的殿堂，每一束光都是一个答案' },
      { type: 'silent', duration: 10, instruction: '在完全的静默中，等待洞察浮现' },
    ],
    totalDuration: 25,
    difficulty: 'advanced',
    useCount: 0,
  },
]

/** 预设释怀仪式 */
export const RELEASE_RITUALS: ReleaseRitual[] = [
  {
    id: 'ritual-letter',
    name: '书信仪式',
    method: 'write',
    steps: [
      '准备纸笔，找一个安静的地方坐下',
      '写下你想释怀的事情，不加修饰，如实地表达',
      '重读一遍，感受字里行间的情绪',
      '将纸折好，放入信封，封存',
      '告诉自己：这件事已经写下来了，不再需要背负',
    ],
    duration: 15,
    scenario: '心中积压了想说却未说的话',
  },
  {
    id: 'ritual-leaf',
    name: '落叶仪式',
    method: 'float',
    steps: [
      '找一片落叶或花瓣',
      '在心中默念需要释怀的事情',
      '想象这件事随着叶片飘落',
      '将叶片放入溪流或水面，看着它漂远',
      '深呼吸三次，感受释怀后的轻盈',
    ],
    duration: 10,
    scenario: '感到被过去的事情牵绊',
  },
  {
    id: 'ritual-transform',
    name: '转化仪式',
    method: 'transform',
    steps: [
      '写下让你困扰的事情',
      '在下方列出从这件事中学到的三样东西',
      '写下你因此变得更强大的三个理由',
      '将正面表述大声读出来',
      '保留这张纸作为成长的见证',
    ],
    duration: 20,
    scenario: '想要从困境中汲取力量',
  },
]

/** 存储键 */
const LIGHT_PRACTICE_KEY = 'hf:light:practice'
const LIGHT_POINTS_KEY = 'hf:light:points'
const CLARITY_TRACKER_KEY = 'hf:light:clarity'
const LIGHT_PRACTICE_TODAY_KEY = 'hf:light:practice_today' // INCR-655 每日完成去重
const LIGHT_PRACTICE_HISTORY_KEY = 'hf:light:practice_history' // INCR-659 二期：光行完成历史（append-only 数组）

/** 单条光行历史记录 */
export interface LightPracticeHistoryEntry {
  /** YYYY-MM-DD */
  date: string
  templateId: string
  /** ISO 时间戳（精确到分钟，避免同日多次无法区分先后） */
  timestamp: string
}

// ============================================================
// 修习实践引擎
// ============================================================

export function useLightPractice() {
  const sequences = ref<MeditationSequence[]>(loadSequences())
  const lightPoints = ref<LightPoint[]>(loadLightPoints())
  const clarityTracker = ref<ClarityTracker>(loadClarityTracker())

  // ---- 持久化 ----

  function loadSequences(): MeditationSequence[] {
    try {
      const raw = storage.getKV<string>(LIGHT_PRACTICE_KEY, '')
      // 兜底返回预设的**深拷贝**：MEDITATION_SEQUENCES 是模块级共享常量，
      // 浅拷贝（[...MEDITATION_SEQUENCES]）只换新数组、元素仍是同一批对象，
      // 而 useSequence 的 useCount++ / addStepToSequence 的 steps.push 会经reactive
      // 代理写穿到这些原始对象上，永久抬高面板展示的「已用 N 次」。
      // 同 useHomeReplica.readManifest() 的处理：深拷贝切断别名。
      if (!raw) return structuredClone(MEDITATION_SEQUENCES)
      return JSON.parse(raw)
    } catch { return structuredClone(MEDITATION_SEQUENCES) }
  }

  function saveSequences() {
    storage.setKV(LIGHT_PRACTICE_KEY, JSON.stringify(sequences.value))
  }

  function loadClarityTracker(): ClarityTracker {
    try {
      const raw = storage.getKV<string>(CLARITY_TRACKER_KEY, '')
      if (!raw) {
        return {
          level: 'neutral',
          score: 50,
          streak: 0,
          totalMinutes: 0,
          releaseCount: 0,
          lightPointCount: 0,
          trend: [],
        }
      }
      return JSON.parse(raw)
    } catch {
      return {
        level: 'neutral',
        score: 50,
        streak: 0,
        totalMinutes: 0,
        releaseCount: 0,
        lightPointCount: 0,
        trend: [],
      }
    }
  }

  function loadLightPoints(): LightPoint[] {
    try {
      const raw = storage.getKV<string>(LIGHT_POINTS_KEY, '[]')
      return JSON.parse(raw)
    } catch { return [] }
  }

  function saveClarityTracker() {
    storage.setKV(CLARITY_TRACKER_KEY, JSON.stringify(clarityTracker.value))
  }

  // ---- 冥想序列 ----

  /** 使用冥想序列 */
  function useSequence(sequenceId: string, record: MeditationRecord): boolean {
    const seq = sequences.value.find(s => s.id === sequenceId)
    if (!seq) return false
    seq.useCount++
    saveSequences()

    // 更新澄明追踪
    clarityTracker.value.totalMinutes += record.duration
    updateClarityAfterMeditation(record)
    saveClarityTracker()

    // 可能获得光点
    maybeAwardLightPoint('meditation', record as unknown as Record<string, unknown>)

    return true
  }

  /** 创建自定义冥想序列 */
  function createSequence(name: string, description: string, difficulty: MeditationSequence['difficulty']): MeditationSequence {
    const sequence: MeditationSequence = {
      id: `seq_${Date.now()}`,
      name,
      description,
      steps: [],
      totalDuration: 0,
      difficulty,
      useCount: 0,
    }
    sequences.value.push(sequence)
    saveSequences()
    return sequence
  }

  /** 向序列添加步骤 */
  function addStepToSequence(sequenceId: string, step: MeditationSequenceStep): boolean {
    const seq = sequences.value.find(s => s.id === sequenceId)
    if (!seq) return false
    seq.steps.push(step)
    seq.totalDuration = seq.steps.reduce((sum, s) => sum + s.duration, 0)
    saveSequences()
    return true
  }

  // ---- 释怀仪式 ----

  /** 完成释怀仪式 */
  function completeReleaseRitual(ritualId: string, release: ReleaseEntry): void {
    const ritual = RELEASE_RITUALS.find(r => r.id === ritualId)
    if (!ritual) return

    clarityTracker.value.releaseCount++
    updateClarityAfterRelease()
    saveClarityTracker()

    maybeAwardLightPoint('release', { ritual, release })
  }

  // ---- 光点管理 ----

  /** 光点列表 */
  const collectedLightPoints = computed(() => {
    return [...lightPoints.value].sort(
      (a, b) => new Date(b.acquiredAt).getTime() - new Date(a.acquiredAt).getTime()
    )
  })

  /** 光点总亮度 */
  const totalBrightness = computed(() => {
    return lightPoints.value.reduce((sum, p) => sum + p.brightness, 0)
  })

  // ---- 澄明追踪 ----

  /** 更新澄明度 */
  function updateClarityAfterMeditation(record: MeditationRecord) {
    const tracker = clarityTracker.value
    // 根据冥想时长和类型加分
    const scoreGain = Math.min(record.duration * 0.5, 10)
    tracker.score = Math.min(100, tracker.score + scoreGain)
    tracker.level = calculateClarityLevel(tracker.score)

    // 更新趋势
    const today = getLocalDateKey()
    const existing = tracker.trend.find(t => t.date === today)
    if (existing) {
      existing.score = tracker.score
      existing.level = tracker.level
    } else {
      tracker.trend.push({ date: today, score: tracker.score, level: tracker.level })
    }
    if (tracker.trend.length > 90) tracker.trend = tracker.trend.slice(-90)
  }

  function updateClarityAfterRelease() {
    const tracker = clarityTracker.value
    tracker.score = Math.min(100, tracker.score + 2)
    tracker.level = calculateClarityLevel(tracker.score)
  }

  /** 更新连续天数 */
  function updateStreak(date: string) {
    const tracker = clarityTracker.value
    const today = new Date(date)
    const yesterday = new Date(today)
    yesterday.setDate(yesterday.getDate() - 1)
    const yesterdayStr = getLocalDateKey(yesterday)

    const trend = tracker.trend
    const hasYesterday = trend.some(t => t.date === yesterdayStr)
    if (hasYesterday) {
      tracker.streak++
    } else {
      tracker.streak = 1
    }
    saveClarityTracker()
  }

  // ---- INCR-655 · 光行实践 ----

  /** 每日推荐（被动显示，不过 checkTouchGuard——同 widget 架构决策） */
  const dailyLightPractice = computed(() => recommendLightPractice())

  /** 今日是否已完成（避免重复推荐同一时段） */
  function isLightPracticeCompleted(templateId: string): boolean {
    try {
      const today = getLocalDateKey()
      const raw = storage.getKV<Record<string, string>>(LIGHT_PRACTICE_TODAY_KEY, {})
      return raw[templateId] === today
    } catch { return false }
  }

  /** 标记今日光行已完成 —— 同步写入去重标记 + 追加历史 */
  function markLightPracticeCompleted(templateId: string): void {
    try {
      const today = getLocalDateKey()
      const nowIso = new Date().toISOString()

      // ① 每日去重标记（原逻辑不变）
      const raw = storage.getKV<Record<string, string>>(LIGHT_PRACTICE_TODAY_KEY, {})
      raw[templateId] = today
      storage.setKV(LIGHT_PRACTICE_TODAY_KEY, raw)

      // ② INCR-659 二期：历史 append（供 insight 面板 computePracticeCompletion 消费）
      const history = storage.getKV<LightPracticeHistoryEntry[]>(LIGHT_PRACTICE_HISTORY_KEY, [])
      history.push({ date: today, templateId, timestamp: nowIso })
      // 裁剪到 90 天窗口（覆盖 insight 默认 30d + 未来扩展）
      const cutoff = Date.now() - 90 * 86400000
      const trimmed = history.filter(h => new Date(h.timestamp).getTime() >= cutoff)
      storage.setKV(LIGHT_PRACTICE_HISTORY_KEY, trimmed)
    } catch { /* 忽略存储错误 */ }
  }

  /** INCR-659 二期：读取光行历史（供 InsightPanel 传给 computePracticeCompletion） */
  function getPracticeHistory(): LightPracticeHistoryEntry[] {
    try {
      const arr = storage.getKV<LightPracticeHistoryEntry[]>(LIGHT_PRACTICE_HISTORY_KEY, [])
      return Array.isArray(arr) ? arr : []
    } catch { return [] }
  }

  /** 清除旧日期（保留近 90 天，与历史裁剪窗口对齐） */
  function cleanupLightPracticeLog(): void {
    try {
      const cutoff = Date.now() - 90 * 86400000

      // ① 去重标记裁剪
      const raw = storage.getKV<Record<string, string>>(LIGHT_PRACTICE_TODAY_KEY, {})
      const filtered: Record<string, string> = {}
      for (const [k, v] of Object.entries(raw)) {
        if (new Date(v).getTime() >= cutoff) filtered[k] = v
      }
      storage.setKV(LIGHT_PRACTICE_TODAY_KEY, filtered)

      // ② 历史同步裁剪
      const history = storage.getKV<LightPracticeHistoryEntry[]>(LIGHT_PRACTICE_HISTORY_KEY, [])
      if (Array.isArray(history)) {
        storage.setKV(LIGHT_PRACTICE_HISTORY_KEY, history.filter(h => new Date(h.timestamp).getTime() >= cutoff))
      }
    } catch { /* 忽略 */ }
  }

  return {
    // 状态
    sequences,
    lightPoints,
    clarityTracker,

    // 计算属性
    collectedLightPoints,
    totalBrightness,
    dailyLightPractice,    // INCR-655

    // 冥想序列
    useSequence,
    createSequence,
    addStepToSequence,

    // 释怀
    completeReleaseRitual,

    // 澄明
    updateStreak,

    // INCR-655 · 光行
    isLightPracticeCompleted,
    markLightPracticeCompleted,
    cleanupLightPracticeLog,
    // INCR-659 二期 · 光行历史
    getPracticeHistory,
  }
}

// ============================================================
// 辅助函数
// ============================================================

function calculateClarityLevel(score: number): ClarityLevel {
  if (score >= 85) return 'crystal'
  if (score >= 65) return 'clear'
  if (score >= 40) return 'neutral'
  if (score >= 20) return 'unclear'
  return 'clouded'
}

function maybeAwardLightPoint(
  _source: LightPoint['source'],
  _data: Record<string, unknown>
) {
  // 光点获取逻辑：根据来源和里程碑决定
  // 实际实现中应调用 lightPoints ref 来添加光点
  // 这里保留接口，由调用方根据具体数据决定
}
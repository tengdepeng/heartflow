// ============================================================
// 息壤 · 恢复闭环联动引擎
// 聚合三房数据：更漏(worklog) 工作负荷 + 情绪花园(emotion) 情绪余量 + 身体温室(body) 睡眠恢复
// 生成「恢复建议」——只呈现数据关联与温和提示，不做医疗判断、不替代专业建议。
// 纯函数：输入三份数据数组 → 输出分析结果；不 import 任何 composable，避免 bridge 环路。
// ============================================================

import { ref, computed } from 'vue'
import { storage } from '../../engine/storage'
import { getLocalDateKey } from '../../utils/time'

/** 工作日志轻量结构（只取需要的字段，避免耦合完整 LogEntry） */
export interface WorkloadEntry {
  createdAt: string
  mood?: string
  content?: string
}

/** 情绪记录轻量结构 */
export interface MoodEntry {
  createdAt: string
  pleasantness?: number
  energy?: number
  intensity?: number
  type?: string
}

/** 睡眠记录轻量结构（身体温室：时长单位分钟，日期取 sleepAt） */
export interface SleepEntry {
  sleepAt: string
  duration?: number
  quality?: number
}

/** 数字健康样本轻量结构（来自 modules/attention，避免跨模块 import 造成环路） */
export interface DigitalSample {
  dateStr: string
  report: {
    wellbeingIndex: number
    fatigueSignal: number
    rhythmAlignment: number
    focusRatio?: number
  }
}

export type RecoveryLevel = 'low' | 'medium' | 'good'
export type SuggestionKind = 'rest' | 'move' | 'quiet' | 'connect' | 'digital'

export interface RecoveryDimension {
  key: 'workload' | 'mood' | 'sleep' | 'digital'
  label: string
  /** 0-100 的归一化分值 */
  score: number
  level: RecoveryLevel
  /** 人类可读的现状描述 */
  detail: string
}

export interface RecoverySuggestion {
  id: string
  kind: SuggestionKind
  title: string
  reason: string
  /** 建议跳转的房间路径 */
  to: string
}

export interface RecoveryReport {
  dimensions: RecoveryDimension[]
  suggestions: RecoverySuggestion[]
  /** 综合恢复度 0-100 */
  overall: number
  /** 一句话总结 */
  summary: string
  /** 数据是否充足（任一维度有数据） */
  hasData: boolean
}

const LEVEL_THRESHOLD = { low: 40, medium: 70 } as const

function levelOf(score: number): RecoveryLevel {
  if (score < LEVEL_THRESHOLD.low) return 'low'
  if (score < LEVEL_THRESHOLD.medium) return 'medium'
  return 'good'
}

/** 取最近 N 个本地日历日键 */
function recentDayKeys(now: Date, days: number): string[] {
  const keys: string[] = []
  for (let i = 0; i < days; i += 1) {
    const d = new Date(now)
    d.setDate(d.getDate() - i)
    keys.push(getLocalDateKey(d))
  }
  return keys
}

function dayKeyOf(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return getLocalDateKey(d)
}

function clamp(v: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(v)))
}

/**
 * 工作负荷维度：近 7 日日志量 + 疲惫基调占比。
 * 负荷越高，分值越低（分值表示「剩余精力」）。
 */
export function analyzeWorkload(entries: WorkloadEntry[], now = new Date()): RecoveryDimension {
  const keys = new Set(recentDayKeys(now, 7))
  const recent = entries.filter(e => keys.has(dayKeyOf(e.createdAt)))
  const count = recent.length
  const tired = recent.filter(e => e.mood === 'tired' || e.mood === 'frustrated').length
  const tiredRatio = count > 0 ? tired / count : 0
  // 日志 0 条 = 数据不足给中性分；≥7 条视为满负荷
  const volumeScore = count === 0 ? 70 : clamp(100 - (count / 7) * 60)
  const moodScore = clamp(100 - tiredRatio * 70)
  const score = clamp(volumeScore * 0.6 + moodScore * 0.4)
  const detail = count === 0
    ? '近 7 日暂无工作日志'
    : `近 7 日 ${count} 条日志，疲惫基调 ${Math.round(tiredRatio * 100)}%`
  return { key: 'workload', label: '精力余量', score, level: levelOf(score), detail }
}

/**
 * 情绪余量维度：近 7 日愉悦轴 / 能量轴均值（缺省 3 = 中性）。
 */
export function analyzeMood(entries: MoodEntry[], now = new Date()): RecoveryDimension {
  const keys = new Set(recentDayKeys(now, 7))
  const recent = entries.filter(e => keys.has(dayKeyOf(e.createdAt)))
  const valued = recent.filter(e => e.pleasantness != null || e.energy != null)
  if (valued.length === 0) {
    return { key: 'mood', label: '情绪余量', score: 70, level: 'medium', detail: '近 7 日暂无情绪记录' }
  }
  const pleasantAvg = avg(valued.map(e => e.pleasantness ?? 3))
  const energyAvg = avg(valued.map(e => e.energy ?? 3))
  // 1-5 轴映射到 0-100
  const score = clamp(((pleasantAvg + energyAvg) / 2 - 1) / 4 * 100)
  const detail = `近 ${valued.length} 条情绪记录，愉悦 ${pleasantAvg.toFixed(1)} / 能量 ${energyAvg.toFixed(1)}（1-5）`
  return { key: 'mood', label: '情绪余量', score, level: levelOf(score), detail }
}

/**
 * 睡眠恢复维度：近 7 日睡眠时长（7-8h 最佳）与质量。
 */
export function analyzeSleep(entries: SleepEntry[], now = new Date()): RecoveryDimension {
  const keys = new Set(recentDayKeys(now, 7))
  const recent = entries.filter(e => keys.has(dayKeyOf(e.sleepAt)) && (e.duration != null || e.quality != null))
  if (recent.length === 0) {
    return { key: 'sleep', label: '睡眠恢复', score: 70, level: 'medium', detail: '近 7 日暂无睡眠记录' }
  }
  const hoursList = recent.filter(e => e.duration != null).map(e => (e.duration as number) / 60)
  const hoursAvg = avg(hoursList)
  const qualityAvg = avg(recent.filter(e => e.quality != null).map(e => e.quality as number))
  // 时长分：以 7.5h 为峰，偏离越多越低；无时长数据则忽略
  const hourScore = hoursAvg > 0 ? clamp(100 - Math.abs(hoursAvg - 7.5) * 18) : 70
  // 质量分：1-5 轴映射；无质量数据则中性
  const qualityScore = qualityAvg > 0 ? clamp((qualityAvg - 1) / 4 * 100) : 70
  const score = clamp(hourScore * 0.5 + qualityScore * 0.5)
  const hText = hoursAvg > 0 ? `均 ${hoursAvg.toFixed(1)}h` : '时长未记'
  const qText = qualityAvg > 0 ? `质量 ${qualityAvg.toFixed(1)}/5` : '质量未记'
  return { key: 'sleep', label: '睡眠恢复', score, level: levelOf(score), detail: `近 ${recent.length} 晚，${hText} · ${qText}` }
}

/**
 * 数字节奏维度：近 7 日本地注意力样本的数字舒展 / 疲劳 / 作息对齐。
 * 数据来自感知层「应用内近似」而非系统级用量统计，只呈现关联不评判。
 */
export function analyzeDigital(samples: DigitalSample[], now = new Date()): RecoveryDimension {
  const keys = new Set(recentDayKeys(now, 7))
  const recent = samples.filter(s => keys.has(s.dateStr) && s.report)
  if (recent.length === 0) {
    return {
      key: 'digital', label: '数字节奏', score: 70, level: 'medium',
      detail: '近 7 日暂无本地注意力样本（需在应用空间开启感知）',
    }
  }
  const wellbeing = avg(recent.map(s => Number(s.report.wellbeingIndex) || 0))
  const fatigue = avg(recent.map(s => Number(s.report.fatigueSignal) || 0))
  const rhythm = avg(recent.map(s => Number(s.report.rhythmAlignment) || 0))
  const score = clamp(wellbeing * 0.4 + (100 - fatigue) * 0.3 + rhythm * 0.3)
  return {
    key: 'digital', label: '数字节奏', score, level: levelOf(score),
    detail: `近 ${recent.length} 日样本，舒展 ${Math.round(wellbeing)} · 疲劳 ${Math.round(fatigue)} · 作息 ${Math.round(rhythm)}`,
  }
}

function avg(values: number[]): number {
  if (values.length === 0) return 0
  return values.reduce((a, b) => a + b, 0) / values.length
}

/**
 * 生成恢复建议：按最低维度优先，最多 3 条。
 * 只做温和提示 + 跳转，不做医疗判断。
 */
export function buildSuggestions(dims: RecoveryDimension[]): RecoverySuggestion[] {
  const byKey = Object.fromEntries(dims.map(d => [d.key, d])) as Record<RecoveryDimension['key'], RecoveryDimension>
  const out: RecoverySuggestion[] = []
  if (byKey.workload?.level === 'low') {
    out.push({
      id: 'workload-low',
      kind: 'rest',
      title: '给自己一段留白',
      reason: '近期工作日志密集、疲惫基调偏多，精力余量偏低。',
      to: '/rest',
    })
  }
  if (byKey.sleep?.level === 'low') {
    out.push({
      id: 'sleep-low',
      kind: 'quiet',
      title: '先照顾睡眠',
      reason: '近 7 日睡眠时长或质量偏低，恢复从一夜好眠开始。',
      to: '/rest',
    })
  }
  if (byKey.mood?.level === 'low') {
    out.push({
      id: 'mood-low',
      kind: 'connect',
      title: '去情绪花园坐坐',
      reason: '近期愉悦与能量轴偏低，情绪需要一点空间。',
      to: '/garden',
    })
  }
  if (byKey.digital?.level === 'low') {
    out.push({
      id: 'digital-low',
      kind: 'digital',
      title: '给屏幕留一段空白',
      reason: '近 7 日数字舒展 / 疲劳 / 作息对齐偏低，可试试数字安息日。',
      to: '/app-space',
    })
  }
  if (byKey.digital && byKey.digital.detail.indexOf('暂无') >= 0) {
    out.push({
      id: 'digital-optin',
      kind: 'digital',
      title: '开启本地感知',
      reason: '数字节奏还没有样本，可在应用空间开启本地感知（默认关闭）。',
      to: '/app-space',
    })
  }
  if (out.length === 0) {
    out.push({
      id: 'balanced',
      kind: 'move',
      title: '状态平稳，动一动',
      reason: '四个维度都处于平稳区间，可以安排一次舒展身体。',
      to: '/movement',
    })
  }
  return out.slice(0, 3)
}

/** 汇总完整报告 */
export function buildRecoveryReport(
  worklog: WorkloadEntry[],
  moods: MoodEntry[],
  sleeps: SleepEntry[],
  now = new Date(),
  samples: DigitalSample[] = [],
): RecoveryReport {
  const dimensions = [
    analyzeWorkload(worklog, now),
    analyzeMood(moods, now),
    analyzeSleep(sleeps, now),
    analyzeDigital(samples, now),
  ]
  const overall = clamp(avg(dimensions.map(d => d.score)))
  const hasData = dimensions.some(d => d.detail.indexOf('暂无') < 0)
  const lowest = [...dimensions].sort((a, b) => a.score - b.score)[0]
  const summary = !hasData
    ? '还没有足够数据，先记几条工作日志、情绪或睡眠吧。'
    : `当前恢复度 ${overall}，最短板是「${lowest.label}」。`
  return { dimensions, suggestions: buildSuggestions(dimensions), overall, summary, hasData }
}

// ============================================================
// Composable：读三房数据 → 报告。开关默认关闭（弹性条款门控）。
// ============================================================

const ENABLED_KEY = 'hf:rest:recovery-loop-on'

function loadEnabled(): boolean {
  try {
    return storage.getKV<string>(ENABLED_KEY, '') === 'true'
  } catch {
    return false
  }
}

export function useRecoveryLoop() {
  const enabled = ref<boolean>(loadEnabled())
  const report = ref<RecoveryReport | null>(null)

  function setEnabled(value: boolean): void {
    enabled.value = value
    storage.setKV(ENABLED_KEY, String(value))
  }

  function toggleEnabled(): void {
    setEnabled(!enabled.value)
  }

  /** 重新读取三房数据并计算 */
  function refresh(now = new Date()): RecoveryReport {
    let worklog: WorkloadEntry[] = []
    let moods: MoodEntry[] = []
    let sleeps: SleepEntry[] = []
    let samples: DigitalSample[] = []
    try {
      worklog = storage.getKV<WorkloadEntry[]>('worklog:entries', [])
    } catch { /* fail-soft */ }
    try {
      moods = storage.getEmotions() as MoodEntry[]
    } catch { /* fail-soft */ }
    try {
      // 身体温室睡眠记录在 hf:body:sleep 键下以 JSON 字符串存储（见 modules/body/greenhouse.ts）
      sleeps = JSON.parse(storage.getKV<string>('hf:body:sleep', '[]')) as SleepEntry[]
    } catch { sleeps = [] /* fail-soft */ }
    try {
      // 感知层每日样本；未开启感知时为空数组，维度自动降级为中性分。
      const raw = storage.getKV<DigitalSample[]>('hf:attention:samples_v1', [])
      samples = Array.isArray(raw) ? raw : []
    } catch { samples = [] /* fail-soft */ }
    const result = buildRecoveryReport(worklog, moods, sleeps, now, samples)
    report.value = result
    return result
  }

  const summary = computed(() => report.value)

  return { enabled, report, summary, setEnabled, toggleEnabled, refresh }
}

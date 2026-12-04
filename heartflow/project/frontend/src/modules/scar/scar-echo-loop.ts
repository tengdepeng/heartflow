// ============================================================
// 工痕 · 回响闭环联动引擎（联动清单 #2）
// 聚合三房数据：锻炉印记(scar) + 更漏日志(worklog) + 留光目标(goals)
// 呈现「印记 ↔ 日志基调 ↔ 未达成目标」的时间邻近与弱语义关联。
// 只呈现数据关联，不做心理判断、不替代专业建议。
// 纯函数：输入三份数组 → 输出报告；不 import composable，避免 bridge 环路。
// ============================================================

import { ref, computed } from 'vue'
import { storage } from '../../engine/storage'
import { getLocalDateKey } from '../../utils/time'

/** 印记轻量结构（视图层 ScarMark 用 at，模块层 BodyMark 用 recordedAt） */
export interface EchoMark {
  id: string
  description: string
  at?: string
  recordedAt?: string
  severity?: number
  scarType?: string
}

/** 日志轻量结构 */
export interface EchoWorklog {
  id?: string
  createdAt: string
  mood?: string
  content?: string
  title?: string
  tags?: string[]
  sessionIds?: string[]
  updatedAt?: string
}

/** 目标轻量结构 */
export interface EchoGoal {
  id: string
  title: string
  description?: string
  status?: string
  domain?: string
  anchorCount?: number
  anchorDone?: number
}

export type EchoLevel = 'low' | 'medium' | 'good'

export interface EchoDimension {
  key: 'mark' | 'tone' | 'goal'
  label: string
  score: number
  level: EchoLevel
  detail: string
}

export interface EchoLink {
  id: string
  markText: string
  worklogText: string
  worklogMood: string
  goalTitle: string
  reason: string
  to: string
}

export interface EchoReport {
  dimensions: EchoDimension[]
  links: EchoLink[]
  overall: number
  summary: string
  hasData: boolean
}

const LEVEL_THRESHOLD = { low: 40, medium: 70 } as const
const NEAR_DAYS = 3

function levelOf(score: number): EchoLevel {
  if (score < LEVEL_THRESHOLD.low) return 'low'
  if (score < LEVEL_THRESHOLD.medium) return 'medium'
  return 'good'
}

function clamp(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v)))
}

function dayKey(iso?: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return getLocalDateKey(d)
}

function dayKeyFromNow(now: Date, offset: number): string {
  const d = new Date(now)
  d.setDate(d.getDate() - offset)
  return getLocalDateKey(d)
}

/** 中文 2-gram 弱语义匹配：只取名称/正文，不把 status/type 枚举当语义（避免假命中） */
function grams(text: string): Set<string> {
  const cleaned = (text || '').replace(/[\s\p{P}\p{S}]/gu, '')
  const out = new Set<string>()
  for (let i = 0; i < cleaned.length - 1; i += 1) out.add(cleaned.slice(i, i + 2))
  return out
}

function overlap(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0
  let n = 0
  for (const g of a) if (b.has(g)) n += 1
  return n / Math.min(a.size, b.size)
}

const TIRED_MOODS = new Set(['tired', 'frustrated'])
const DORMANT_STATUSES = new Set(['seed', 'sprout', 'growing', 'dormant'])

/** 印记强度：近 30 日印记数量 + 平均严重度（越多/越重分值越低） */
export function analyzeMarks(marks: EchoMark[], now = new Date()): EchoDimension {
  const keys = new Set(Array.from({ length: 30 }, (_, i) => dayKeyFromNow(now, i)))
  const recent = marks.filter(m => keys.has(dayKey(m.at || m.recordedAt)))
  if (recent.length === 0) {
    return { key: 'mark', label: '印记强度', score: 70, level: 'medium', detail: '近 30 日暂无印记' }
  }
  const severityAvg = recent.reduce((a, m) => a + (Number(m.severity) || 3), 0) / recent.length
  const score = clamp(100 - Math.min(recent.length, 10) * 6 - (severityAvg - 3) * 12)
  return {
    key: 'mark', label: '印记强度', score, level: levelOf(score),
    detail: `近 30 日 ${recent.length} 道印记，平均强度 ${severityAvg.toFixed(1)}/5`,
  }
}

/** 日志基调：与印记时间邻近（±3 日）的日志疲惫占比（越高分值越低） */
export function analyzeTone(marks: EchoMark[], logs: EchoWorklog[], _now = new Date()): EchoDimension {
  const markTimes = marks
    .map(m => new Date(m.at || m.recordedAt || '').getTime())
    .filter(t => Number.isFinite(t))
  if (markTimes.length === 0 || logs.length === 0) {
    return { key: 'tone', label: '日志基调', score: 70, level: 'medium', detail: '暂无可对照的印记或日志' }
  }
  const near = logs.filter(l => {
    const t = new Date(l.createdAt).getTime()
    if (!Number.isFinite(t)) return false
    return markTimes.some(mt => Math.abs(t - mt) <= NEAR_DAYS * 86400000)
  })
  if (near.length === 0) {
    return { key: 'tone', label: '日志基调', score: 70, level: 'medium', detail: '印记前后 3 日暂无日志' }
  }
  const tired = near.filter(l => TIRED_MOODS.has(l.mood || '')).length
  const ratio = tired / near.length
  const score = clamp(100 - ratio * 70)
  return {
    key: 'tone', label: '日志基调', score, level: levelOf(score),
    detail: `印记前后 3 日 ${near.length} 条日志，疲惫基调 ${Math.round(ratio * 100)}%`,
  }
}

/** 目标牵连：未达成目标与印记/邻近日志的语义命中数（命中越多分值越低） */
export function analyzeGoalEcho(
  marks: EchoMark[], logs: EchoWorklog[], goals: EchoGoal[], _now = new Date(),
): EchoDimension {
  const active = goals.filter(g => DORMANT_STATUSES.has(g.status || 'growing') &&
    (g.anchorCount == null || (g.anchorDone || 0) < g.anchorCount))
  if (marks.length === 0 || active.length === 0) {
    return { key: 'goal', label: '目标牵连', score: 70, level: 'medium', detail: '暂无印记或未达成目标可对照' }
  }
  const markText = marks.map(m => m.description || '').join(' ')
  const nearLogs = logs.filter(l => {
    const t = new Date(l.createdAt).getTime()
    return Number.isFinite(t) && marks.some(m => {
      const mt = new Date(m.at || m.recordedAt || '').getTime()
      return Number.isFinite(mt) && Math.abs(t - mt) <= NEAR_DAYS * 86400000
    })
  }).map(l => `${l.title || ''} ${l.content || ''}`).join(' ')
  const source = grams(`${markText} ${nearLogs}`)
  const hits = active.filter(g => overlap(source, grams(`${g.title} ${g.description || ''}`)) >= 0.12)
  const score = clamp(100 - hits.length * 18)
  return {
    key: 'goal', label: '目标牵连', score, level: levelOf(score),
    detail: hits.length
      ? `${active.length} 个未达成目标中，${hits.length} 个与印记或邻近日志用词相近`
      : `${active.length} 个未达成目标，用词暂无明显相近`,
  }
}

/** 生成三元组关联：印记 → 邻近日志 → 未达成目标，最多 4 条 */
export function buildEchoLinks(
  marks: EchoMark[], logs: EchoWorklog[], goals: EchoGoal[], _now = new Date(),
): EchoLink[] {
  const active = goals.filter(g => DORMANT_STATUSES.has(g.status || 'growing') &&
    (g.anchorCount == null || (g.anchorDone || 0) < g.anchorCount))
  const out: EchoLink[] = []
  for (const m of marks) {
    if (out.length >= 4) break
    const mt = new Date(m.at || m.recordedAt || '').getTime()
    if (!Number.isFinite(mt)) continue
    const near = logs
      .filter(l => {
        const t = new Date(l.createdAt).getTime()
        return Number.isFinite(t) && Math.abs(t - mt) <= NEAR_DAYS * 86400000
      })
      .sort((a, b) => Math.abs(new Date(a.createdAt).getTime() - mt) - Math.abs(new Date(b.createdAt).getTime() - mt))
    if (near.length === 0) continue
    const log = near[0]
    const logGrams = grams(`${log.title || ''} ${log.content || ''}`)
    const matched = active
      .map(g => ({ g, score: overlap(logGrams, grams(`${g.title} ${g.description || ''}`)) }))
      .sort((a, b) => b.score - a.score)[0]
    const markGrams = grams(m.description || '')
    const shared = overlap(markGrams, logGrams) >= 0.12
    if (!matched || matched.score < 0.12) continue
    out.push({
      id: `echo-${m.id}`,
      markText: m.description || '未命名印记',
      worklogText: log.title || (log.content || '').slice(0, 30),
      worklogMood: log.mood || '未记基调',
      goalTitle: matched.g.title,
      reason: `印记与 ${dayKey(log.createdAt)} 的日志用词相近${shared ? '，日志也呼应了印记' : ''}，且该日志与目标用词相近`,
      to: '/goals',
    })
  }
  return out
}

/** 汇总完整报告 */
export function buildEchoReport(
  marks: EchoMark[], logs: EchoWorklog[], goals: EchoGoal[], now = new Date(),
): EchoReport {
  const dimensions = [
    analyzeMarks(marks, now),
    analyzeTone(marks, logs, now),
    analyzeGoalEcho(marks, logs, goals, now),
  ]
  const links = buildEchoLinks(marks, logs, goals, now)
  const overall = clamp(dimensions.reduce((a, d) => a + d.score, 0) / dimensions.length)
  const hasData = dimensions.some(d => d.detail.indexOf('暂无') < 0)
  const lowest = [...dimensions].sort((a, b) => a.score - b.score)[0]
  const summary = !hasData
    ? '还没有足够数据，先记一道印记、一条日志或一个目标吧。'
    : `当前关联度 ${overall}，最值得留意的是「${lowest.label}」${links.length ? `；找到 ${links.length} 条三房呼应` : ''}。`
  return { dimensions, links, overall, summary, hasData }
}

// ============================================================
// Composable：读三房数据 → 报告。开关默认关闭（弹性条款门控）。
// ============================================================

const ENABLED_KEY = 'hf:scar:echo-loop-on'

function loadEnabled(): boolean {
  try {
    return storage.getKV<string>(ENABLED_KEY, '') === 'true'
  } catch {
    return false
  }
}

export function useScarEchoLoop() {
  const enabled = ref<boolean>(loadEnabled())
  const report = ref<EchoReport | null>(null)

  function setEnabled(value: boolean): void {
    enabled.value = value
    storage.setKV(ENABLED_KEY, String(value))
  }

  function toggleEnabled(): void {
    setEnabled(!enabled.value)
  }

  /** 重新读取三房数据并计算 */
  function refresh(now = new Date()): EchoReport {
    let marks: EchoMark[] = []
    let logs: EchoWorklog[] = []
    let goals: EchoGoal[] = []
    try {
      const raw = storage.getKV<EchoMark[]>('scars', [])
      marks = Array.isArray(raw) ? raw : []
    } catch { /* fail-soft */ }
    try {
      const raw = storage.getKV<EchoWorklog[]>('worklog:entries', [])
      logs = Array.isArray(raw) ? raw : []
    } catch { /* fail-soft */ }
    try {
      const raw = storage.getGoals()
      goals = Array.isArray(raw) ? raw : []
    } catch { /* fail-soft */ }
    const result = buildEchoReport(marks, logs, goals, now)
    report.value = result
    return result
  }

  const summary = computed(() => report.value)

  return { enabled, report, summary, setEnabled, toggleEnabled, refresh }
}

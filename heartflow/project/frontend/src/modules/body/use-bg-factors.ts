import { computed, type Ref } from 'vue'
import type { BodyFactorEntry, BodySelfRating } from './index'

export function useBgFactors(
  logs: Ref<any[]>,
  bodyMetrics: Ref<any[]>,
  emotionBridge: { records?: Ref<any[]> },
  sessions: () => any[],
  emotionValence: Record<string, number>,
) {
  function clampSelfScore(v: number): number {
    return Math.max(0, Math.min(100, Number.isFinite(v) ? v : 0))
  }

  /** 各因素按记录时间的原始条目（睡眠/运动/饮水/专注/情绪），交由纯函数引擎按日聚合 */
  const factorEntries = computed<BodyFactorEntry[]>(() => {
    const out: BodyFactorEntry[] = []
    for (const l of logs.value ?? []) {
      if (l.type === 'sleep') {
        const hours = Number(l.value?.hours)
        if (Number.isFinite(hours) && hours > 0) out.push({ factor: 'sleep', at: l.at, amount: Math.round(hours * 60) })
      } else if (l.type === 'exercise') {
        const min = Number(l.value?.minutes)
        if (Number.isFinite(min) && min > 0) out.push({ factor: 'exercise', at: l.at, amount: min })
      }
    }
    for (const m of bodyMetrics.value ?? []) {
      if (m.type === 'water') {
        const ml = Number(m.value)
        if (Number.isFinite(ml) && ml > 0) out.push({ factor: 'water', at: m.timestamp, amount: ml })
      }
    }
    for (const s of sessions()) {
      if (s.status !== 'completed' || !s.completedAt) continue
      const min = Math.round((s.elapsed || 0) / 60000)
      if (min > 0) out.push({ factor: 'focus', at: s.completedAt, amount: min })
    }
    for (const r of emotionBridge.records?.value ?? []) {
      out.push({ factor: 'emotion', at: r.createdAt, amount: emotionValence[r.type] ?? 0 })
    }
    return out
  })

  /** 当日身体自评 0-100：由当天「精力」(1-5→×20) 与「心情」(0-10→×10) 指标归一化后取均值 */
  const bodyRatings = computed<BodySelfRating[]>(() => {
    const byDay = new Map<string, number[]>()
    for (const m of bodyMetrics.value ?? []) {
      let score: number | null = null
      if (m.type === 'energy') score = clampSelfScore(m.value * 20)
      else if (m.type === 'mood') score = clampSelfScore(m.value * 10)
      if (score === null || !m.date) continue
      const arr = byDay.get(m.date) ?? []
      arr.push(score)
      byDay.set(m.date, arr)
    }
    const out: BodySelfRating[] = []
    for (const [date, arr] of byDay) {
      out.push({ date, score: Math.round((arr.reduce((s, x) => s + x, 0) / arr.length) * 10) / 10 })
    }
    return out
  })

  return { factorEntries, bodyRatings }
}

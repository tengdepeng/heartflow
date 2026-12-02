// 工作光仪 · 专注分析纯展示 helper 与常量（从 ClepsydraPanel.vue 抽出）
import type {
  HeatDay, FocusCategoryBreakdown, FocusGoalProgress, TrendPeriod, HeatRange, HourWindow, FocusGoalWindow,
} from './index'

export const trendPeriods: Array<{ key: TrendPeriod; label: string }> = [
  { key: 'month', label: '月' },
  { key: 'quarter', label: '季' },
]

export const heatRanges: Array<{ key: HeatRange; label: string }> = [
  { key: 'quarter', label: '季' },
  { key: 'year', label: '年' },
]

export const hourWindows: Array<{ key: HourWindow; label: string }> = [
  { key: 'week', label: '本周' },
  { key: 'month', label: '近一月' },
  { key: 'quarter', label: '近一季' },
]

export const goalWindows: Array<{ key: FocusGoalWindow; label: string }> = [
  { key: 'today', label: '今日' },
  { key: 'week', label: '本周' },
]

export function rateClass(rate: number): string {
  return rate >= 1 ? 'clp-trend--over' : 'clp-trend--under'
}

export function heatCellClass(d: HeatDay): string {
  if (d.isFuture) return 'clp-heat--future'
  if (!d.hasData) return 'clp-heat--empty'
  return d.rate >= 1 ? 'clp-heat--over' : 'clp-heat--under'
}

export function heatCellStyle(d: HeatDay): Record<string, string> {
  if (d.isFuture) return { background: 'rgba(255, 255, 255, 0.02)' }
  if (!d.hasData) return { background: 'rgba(255, 255, 255, 0.05)' }
  const over = d.rate >= 1
  const rgb = over ? '143, 201, 154' : '196, 106, 90'
  const alpha = over
    ? Math.min(0.55 + 0.4 * Math.min(Math.max(d.rate - 1, 0), 0.5) / 0.5, 0.95)
    : 0.25 + 0.6 * d.rate
  return { background: `rgba(${rgb}, ${alpha.toFixed(2)})` }
}

export function heatTitle(d: HeatDay): string {
  if (d.isFuture) return `${d.label}（未来）`
  if (!d.hasData) return `${d.label} 无数据`
  return `${d.label} 计划${d.plannedMin}分 · 实际${d.actualMin}分 · 执行${Math.round(d.rate * 100)}%`
}

export function catDonutStyle(b: FocusCategoryBreakdown): Record<string, string> {
  if (!b.hasData) return {}
  let acc = 0
  const stops: string[] = []
  for (const s of b.slices) {
    const deg = (s.minutes / b.totalMinutes) * 360
    stops.push(`${s.color} ${acc}deg ${acc + deg}deg`)
    acc += deg
  }
  return { background: `conic-gradient(${stops.join(', ')})` }
}

export function goalBarPct(p: FocusGoalProgress): number {
  if (!p.hasGoal) return 0
  return Math.min(100, Math.max(0, p.rate * 100))
}

export function goalHint(p: FocusGoalProgress): string {
  if (!p.hasGoal) return '未设目标'
  if (p.achieved) return `已达标（超额 ${Math.round(p.actualMinutes - p.goalMinutes)} 分）`
  return `还差 ${Math.round(p.remainingMinutes)} 分达标`
}

import { computed, type Ref } from 'vue'
import { getLocalDateKey, getLocalMonthKey } from '../../utils/time'
import { storage } from '../../engine/storage'
import { SCAR_STORAGE_KEYS } from '../scar/types'
import { REWARD_STORAGE_KEYS } from '../reward/types'
import { REST_STORAGE_KEYS } from '../rest/types'
import { DEFAULT_CATEGORIES } from '../bag/defaults'
import { useClepsydra, workRhythmPerception } from '../clepsydra'
import { useWorklogAnalytics } from './index'
import type { WorkShift } from './index'

export interface TShiftAnalyticsDeps {
  shifts: Ref<WorkShift[]>
}

/** 工作统计可视化：节律感知 / 分析汇总 / 30日分布 / 月度年轮 / 光仪编织 / 周度呼吸 / 跨房间 */
export function useShiftAnalytics(deps: TShiftAnalyticsDeps) {
  const { shifts } = deps
  const clep = useClepsydra()
  const rhythm = computed(() => workRhythmPerception(clep.records.value))
  const hasRhythmData = computed(() => rhythm.value.entropy.recordCount > 0)
  const pct = (v: number): number => Math.round(v * 100)
  const entropyBits = computed(() => rhythm.value.entropy.entropy)
  const entropyMaxBits = computed(() => rhythm.value.entropy.maxEntropy)
  const entropyPct = computed(() => pct(rhythm.value.entropy.normalized))
  const switchRatePct = computed(() => pct(rhythm.value.switch.switchRate))

  const worklogAnalytics = useWorklogAnalytics()
  const analyticsSummary = computed(() => {
    const a = worklogAnalytics.analytics.value
    return {
      totalEntries: a.totalEntries, weeklyEntries: a.weeklyEntries, monthlyEntries: a.monthlyEntries,
      streak: a.streak, bestStreak: a.bestStreak, avgContentLength: a.avgContentLength,
    }
  })

  const dailyHours30 = computed(() => {
    const now = new Date()
    const map: Record<string, number> = {}
    for (const s of shifts.value) map[s.date] = (map[s.date] || 0) + s.hours
    const days: { date: string; hours: number; dayLabel: string; isToday: boolean }[] = []
    for (let i = 29; i >= 0; i--) {
      const d = new Date(now)
      d.setDate(d.getDate() - i)
      const dateStr = getLocalDateKey(d)
      days.push({
        date: dateStr, hours: Math.round((map[dateStr] || 0) * 10) / 10,
        dayLabel: String(d.getDate()), isToday: i === 0,
      })
    }
    return days
  })
  const maxDailyHours = computed(() => Math.max(...dailyHours30.value.map(d => d.hours), 1))
  const avgHours30 = computed(() => Math.round((dailyHours30.value.reduce((s, d) => s + d.hours, 0) / 30) * 10) / 10)
  const typeStats = computed(() => {
    const typeMap: Record<string, { count: number; label: string; color: string }> = {
      regular: { count: 0, label: '常规班次', color: '#6b9fc4' },
      night: { count: 0, label: '夜班', color: '#a07c8c' },
      overtime: { count: 0, label: '加班', color: '#ef4444' },
    }
    for (const s of shifts.value) if (typeMap[s.type]) typeMap[s.type].count++
    const total = shifts.value.length
    return Object.entries(typeMap).map(([type, info]) => ({
      type, ...info, percent: total > 0 ? Math.round((info.count / total) * 100) : 0,
    }))
  })
  const monthlySummary = computed(() => {
    const map: Record<string, { totalHours: number; count: number }> = {}
    for (const s of shifts.value) {
      const m = getLocalMonthKey(s.date)
      if (!map[m]) map[m] = { totalHours: 0, count: 0 }
      map[m].totalHours += s.hours
      map[m].count++
    }
    return Object.entries(map).sort((a, b) => b[0].localeCompare(a[0])).map(([month, data]) => ({
      month, totalHours: Math.round(data.totalHours * 10) / 10, count: data.count,
      avgDuration: Math.round((data.totalHours / data.count) * 10) / 10,
    }))
  })
  const monthlyRings = computed(() => {
    const map: Record<string, { regular: number; night: number; overtime: number }> = {}
    for (const s of shifts.value) {
      const m = getLocalMonthKey(s.date)
      if (!map[m]) map[m] = { regular: 0, night: 0, overtime: 0 }
      map[m][s.type] += s.hours
    }
    return Object.entries(map).sort().slice(-6).map(([month, d]) => {
      const total = d.regular + d.night + d.overtime
      const nightRatio = d.night / Math.max(total, 1)
      const hue = 40 - nightRatio * 30
      return { month: month.slice(5), hours: Math.round(total), color: `hsl(${hue}, 60%, ${50 + Math.min(total / 200, 30)}%)` }
    })
  })
  const shiftSundialPoints = computed(() => {
    const sorted = [...shifts.value].sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))
    const maxHours = Math.max(...sorted.map(s => s.hours), 1)
    const centerX = 120, centerY = 120, radius = 90
    const colorMap: Record<string, string> = { regular: '#d4a574', night: '#b8865a', overtime: '#e8a040' }
    return sorted.map((s, i) => {
      const angle = (i / Math.max(sorted.length, 1)) * Math.PI * 2 - Math.PI / 2
      const r = 3 + (s.hours / maxHours) * 8
      return {
        x: centerX + Math.cos(angle) * radius, y: centerY + Math.sin(angle) * radius,
        r: Math.round(r * 10) / 10, color: colorMap[s.type] || '#d4a574',
      }
    })
  })
  const weeklyBreath = computed(() => {
    const now = new Date()
    const weeks: { label: string; shortLabel: string; hours: number }[] = []
    for (let i = 7; i >= 0; i--) {
      const weekStart = new Date(now)
      weekStart.setDate(weekStart.getDate() - weekStart.getDay() - i * 7)
      const weekEnd = new Date(weekStart)
      weekEnd.setDate(weekEnd.getDate() + 6)
      const startStr = getLocalDateKey(weekStart)
      const endStr = getLocalDateKey(weekEnd)
      let hours = 0
      for (const s of shifts.value) if (s.date >= startStr && s.date <= endStr) hours += s.hours
      const label = `${weekStart.getMonth() + 1}/${weekStart.getDate()}`
      weeks.push({
        label: `${weekStart.getMonth() + 1}/${weekStart.getDate()} - ${weekEnd.getMonth() + 1}/${weekEnd.getDate()}`,
        shortLabel: label, hours: Math.round(hours * 10) / 10,
      })
    }
    const maxHours = Math.max(...weeks.map(w => w.hours), 1)
    return weeks.map(w => ({ ...w, percent: Math.round((w.hours / maxHours) * 100), ratio: w.hours / maxHours }))
  })
  const crossRoomStats = computed(() => {
    const scars = storage.getKV<any[]>(SCAR_STORAGE_KEYS.MARKS, [])
    const rewards = storage.getKV<any[]>(REWARD_STORAGE_KEYS.RECORDS, [])
    const craftWorks = storage.getKV<any[]>('hf:craft:works', [])
    const careerContacts = storage.getKV<any[]>('career:contacts', [])
    const bagCategories = storage.getKV<any[]>('bag:categories', DEFAULT_CATEGORIES)
    const restRecords = storage.getKV<any[]>(REST_STORAGE_KEYS.RECORDS, [])
    const currentMonth = getLocalMonthKey()
    const monthIncome = rewards
      .filter((r: any) => r?.type === 'income' && getLocalMonthKey(r?.recordedAt) === currentMonth)
      .reduce((sum: number, r: any) => sum + (Number(r?.amount) || 0), 0)
    const bagItemsCount = Array.isArray(bagCategories)
      ? bagCategories.reduce((sum: number, c: any) => sum + (Array.isArray(c?.items) ? c.items.length : 0), 0)
      : 0
    // 休息天数按自然日去重：同一天多次休息只算一天。
    const restDaysCount = new Set(
      restRecords
        .map((r: any) => {
          if (typeof r?.date !== 'string' || !r.date) return ''
          return /^\d{4}-\d{2}-\d{2}/.test(r.date) ? r.date.slice(0, 10) : getLocalDateKey(new Date(r.date))
        })
        .filter(Boolean),
    ).size
    return [
      { key: 'scar', icon: '🩸', name: '工痕', label: '工痕印记', value: scars.length },
      { key: 'reward', icon: '💰', name: '劳酬', label: '本月收入', value: `¥${monthIncome}` },
      { key: 'craft', icon: '🔨', name: '匠庐', label: '作品数', value: craftWorks.length },
      { key: 'career', icon: '📇', name: '业脉', label: '联系人', value: careerContacts.length },
      { key: 'bag', icon: '🎒', name: '行囊', label: '物品数', value: bagItemsCount },
      { key: 'rest', icon: '🛌', name: '息壤', label: '休息天数', value: restDaysCount },
    ]
  })

  return {
    rhythm, hasRhythmData, entropyBits, entropyMaxBits, entropyPct, switchRatePct,
    analyticsSummary, dailyHours30, maxDailyHours, avgHours30, typeStats,
    monthlySummary, monthlyRings, shiftSundialPoints, weeklyBreath, crossRoomStats,
  }
}

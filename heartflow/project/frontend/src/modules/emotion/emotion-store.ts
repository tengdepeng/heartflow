// ============================================================
// 情绪花房 · 主状态层（从 index barrel 下沉，避免 bridge 反向依赖整包）
// 对外 API 由 index re-export 保持兼容；单例 ref 仅在此文件持有。
// ============================================================

import { ref, computed } from 'vue'
import type { EmotionRecord, EmotionType, EmotionAmbientMood, EmotionWeather } from './types'
import { storage } from '../../engine/storage'
import { normalizeIntensity } from './types'
import { normalizeActivities } from './emotion-activities'
import { normalizeAxis } from './emotion-granularity'
import { normalizeBodySensations } from './emotion-body-map'

const records = ref<EmotionRecord[]>([])

export function useEmotionGarden() {
  function load() {
    records.value = storage.getEmotions()
  }

  function add(type: EmotionType, note: string = '', weather?: EmotionWeather, intensity?: number, activities?: string[], energy?: number, pleasantness?: number, bodySensations?: string[]) {
    const acts = activities && activities.length ? normalizeActivities(activities) : undefined
    const record: EmotionRecord = {
      id: `emotion_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      type,
      note: note.trim(),
      createdAt: new Date().toISOString(),
      weather,
      intensity: intensity === undefined ? undefined : normalizeIntensity(intensity),
      activities: acts,
      energy: energy === undefined ? undefined : normalizeAxis(energy),
      pleasantness: pleasantness === undefined ? undefined : normalizeAxis(pleasantness),
      bodySensations: bodySensations && bodySensations.length ? normalizeBodySensations(bodySensations) : undefined,
    }
    records.value.unshift(record)
    storage.setEmotions(records.value)
    return record
  }

  function remove(id: string) {
    records.value = records.value.filter(r => r.id !== id)
    storage.setEmotions(records.value)
  }

  /** 编辑已有情绪记录的类型、备注、天气第二轴、强度、活动、能量/愉悦轴或身体感受 */
  function update(id: string, data: { type?: EmotionType; note?: string; weather?: EmotionWeather; intensity?: number; activities?: string[]; energy?: number; pleasantness?: number; bodySensations?: string[] }) {
    const record = records.value.find(r => r.id === id)
    if (!record) return false
    if (data.type) record.type = data.type
    if (data.note !== undefined) record.note = data.note.trim()
    if (data.weather !== undefined) record.weather = data.weather
    if (data.intensity !== undefined) record.intensity = normalizeIntensity(data.intensity)
    if (data.activities !== undefined) {
      record.activities = data.activities.length ? normalizeActivities(data.activities) : undefined
    }
    if (data.energy !== undefined) record.energy = normalizeAxis(data.energy)
    if (data.pleasantness !== undefined) record.pleasantness = normalizeAxis(data.pleasantness)
    if (data.bodySensations !== undefined) {
      record.bodySensations = data.bodySensations.length ? normalizeBodySensations(data.bodySensations) : undefined
    }
    storage.setEmotions(records.value)
    return true
  }

  /** 按情绪类型统计 */
  const counts = computed(() => {
    const map: Record<string, number> = {}
    for (const r of records.value) {
      map[r.type] = (map[r.type] || 0) + 1
    }
    return map
  })

  /** 最近 N 天的记录 */
  function recent(days: number = 7) {
    const cutoff = new Date()
    cutoff.setDate(cutoff.getDate() - days)
    return records.value.filter(r => new Date(r.createdAt) >= cutoff)
  }

  function getAmbientMood(sampleSize: number = 6): EmotionAmbientMood {
    const recentRecords = records.value.slice(0, sampleSize)
    if (recentRecords.length === 0) return 'normal'

    const sadCount = recentRecords.filter(r => r.type === 'sad').length
    const anxiousCount = recentRecords.filter(r => r.type === 'anxious').length
    const happyCount = recentRecords.filter(r => r.type === 'happy').length

    if (sadCount >= 2) return 'warm'
    if (anxiousCount >= 2) return 'dim'
    if (happyCount >= 2) return 'bright'
    return 'normal'
  }

  return {
    records,
    counts,
    load,
    add,
    remove,
    update,
    recent,
    getAmbientMood,
  }
}

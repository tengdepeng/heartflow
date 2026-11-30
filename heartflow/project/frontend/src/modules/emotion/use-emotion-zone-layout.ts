// ============================================================
// 情绪花房 · 花房空间布局数据（从 EmotionGarden.vue 抽出的内聚逻辑）
// 情绪类型 → 三区（sun/meadow/shade）映射，id 哈希稳定坐标。
// records getter 注入保留响应式；原视图逐字迁移，零行为变化。
// ============================================================

import { computed, type ComputedRef } from 'vue'
import type { EmotionRecord, EmotionType } from './types'
import { EMOTION_FLOWERS, INTENSITY_LEVELS, normalizeIntensity } from './types'

// 情绪类型 → 空间区域映射
const FLOWER_ZONES: Record<string, 'sun' | 'meadow' | 'shade'> = {
  happy: 'sun',
  excited: 'sun',
  calm: 'meadow',
  sad: 'meadow',
  anxious: 'shade',
  angry: 'shade',
}

export interface IZoneFlower {
  id: string
  type: EmotionType
  note: string
  x: number
  y: number
  delay: number
  /** 情绪强度 1-5（INCR-550，可选） */
  intensity?: number
}

export interface IZoneData {
  sun: { count: number; flowers: IZoneFlower[] }
  meadow: { count: number; flowers: IZoneFlower[] }
  shade: { count: number; flowers: IZoneFlower[] }
}

export interface IEmotionZoneLayout {
  zoneData: ComputedRef<IZoneData>
}

/**
 * 花房空间布局。传入 records getter（通常 `() => garden.records.value`）
 * 保留响应式；分区与坐标生成逐字迁移自原视图。
 */
export function useEmotionZoneLayout(recordsOf: () => EmotionRecord[]): IEmotionZoneLayout {
  const zoneData = computed<IZoneData>(() => {
    const sun: IZoneFlower[] = []
    const meadow: IZoneFlower[] = []
    const shade: IZoneFlower[] = []

    const records = recordsOf()

    // 按区域分配花朵
    for (const r of records) {
      const zone = FLOWER_ZONES[r.type] || 'meadow'
      // 在该区域内随机位置（使用 id 哈希确保稳定）
      const hash = r.id.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0)
      const x = 5 + ((hash * 13) % 90)
      const y = 5 + ((hash * 7) % 80)
      const delay = (hash % 20) * 0.3
      const flower: IZoneFlower = { id: r.id, type: r.type, note: r.note || '', x, y, delay, intensity: r.intensity }
      if (zone === 'sun') sun.push(flower)
      else if (zone === 'shade') shade.push(flower)
      else meadow.push(flower)
    }

    return {
      sun: { count: sun.length, flowers: sun },
      meadow: { count: meadow.length, flowers: meadow },
      shade: { count: shade.length, flowers: shade },
    }
  })

  return { zoneData }
}

/** INCR-550：布局视图花朵悬浮文案（含强度档位，原视图纯函数） */
export function zoneFlowerTitle(f: IZoneFlower): string {
  const parts = [EMOTION_FLOWERS[f.type].label]
  if (f.intensity !== undefined) {
    const label = INTENSITY_LEVELS.find(l => l.value === normalizeIntensity(f.intensity))?.label || ''
    if (label) parts.push(`强度${label}`)
  }
  if (f.note) parts.push(f.note)
  return parts.join(' · ')
}

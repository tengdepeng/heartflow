// ============================================================
// 真太阳时 · 跨房间联动（四形态 · 各自独立开关）
// ------------------------------------------------------------
// 这是「真太阳时和时钟记录，跨房间联动」的接线层：
//   · 共享位置（geo.ts）—— 单一真相源，各房间读同一份
//   · 四个 EffectTarget 开关 —— 用户可只用其中一两个，互不牵连
//   · 每种形态各自的纯函数 —— 便于单测且不耦合 UI
//
// 宪法口径（重要）：
//  四形态全部**默认关闭**（stores/constitution.ts 的 elastic-solar-time 默认
//  enabled:false），关闭时 `isXxxActive` 为假、消费方不渲染任何内容 ⇒
//  **与改造前逐字节一致（零行为变化）**。这是弹性条款的落法，
//  不是「声明存在但不影响运行时」的假开关。
//
// 另注：**真太阳时只在用户设定位置后才有意义**。未设定时一律回退到
// 「时区中央经线」（即只有均时差），并在 UI 上如实标注是回退口径。
// ============================================================

import { computed, type ComputedRef, type Ref } from 'vue'
import { useEffect } from '../constitution/use-effect'
import { useGeoLocation, type GeoPoint } from './geo'
import {
  trueSolarTime,
  trueSolarMinutesOfDay,
  solarDateKey,
  shichenOfSolarMinutes,
  formatOffset,
  formatOffsetHM,
  type SolarTimeReading,
  type ShichenResult,
} from './solar-time'
import { useNow } from '../../utils/clock'

/** 时区中央经线（未设位置时的回退口径：只有均时差，无经度时差） */
export function centralMeridian(timezoneOffsetMin: number): number {
  // ⚠️ 加 `+ 0` 消除 -0：`-0/4` 在 JS 里是 -0（`Object.is(-0, 0)` 为 false，
  //    会让严格相等断言与快照序列化出现「-0 vs 0」噪声）。
  return -timezoneOffsetMin / 4 + 0
}

/** 共享读数计算（供任何房间调用） */
export interface UseSolarTimeResult {
  /** 四形态开关（各自独立） */
  clockActive: Ref<boolean>
  timelineActive: Ref<boolean>
  rebucketActive: Ref<boolean>
  shichenActive: Ref<boolean>
  /** 任一形态开启（用于决定是否做任何计算） */
  anyActive: ComputedRef<boolean>
  /** 是否已设定位置 */
  hasLocation: ComputedRef<boolean>
  /** 生效的经纬度（未设定则用时区中央经线回退） */
  effective: ComputedRef<{ lat: number; lng: number; fallback: boolean }>
  /** 当前时刻的真太阳时读数（任一形态开启才有值） */
  reading: ComputedRef<SolarTimeReading | null>
  /** 当前时刻的十二时辰（仅 shichen 开启且有位置） */
  shichen: ComputedRef<ShichenResult | null>
  /** 当前真太阳时的 HH:mm */
  trueSolarClock: ComputedRef<string>
  /** 差值格式化（供 UI 直接用） */
  offsetText: ComputedRef<string>
  offsetTextHM: ComputedRef<string>
  /** 时区中央经线上的读数（对照用：证明差值来自经度而非算法误差） */
  centralReading: ComputedRef<SolarTimeReading | null>
}

/**
 * 真太阳时接线（跨房间通用）。
 * ⚠️ 必须在组件 setup 内调用（内部用 onMounted 订阅开关变化）。
 */
export function useSolarTime(): UseSolarTimeResult {
  const now = useNow()
  const clock = useEffect('time:solar-clock')
  const timeline = useEffect('time:solar-timeline')
  const rebucket = useEffect('time:solar-rebucket')
  const shichenFx = useEffect('time:solar-shichen')

  const clockActive = clock.active
  const timelineActive = timeline.active
  const rebucketActive = rebucket.active
  const shichenActive = shichenFx.active

  const anyActive = computed(
    () => clockActive.value || timelineActive.value || rebucketActive.value || shichenActive.value,
  )

  // ⚠️ 必须用 **响应式** 的 geo 源（useGeoLocation），不能用 currentLocation()：
  //    后者是一次性快照，用户在别处改位置后本组件不会重算（实测真机复现：
  //    写入位置后时钟条仍显示「未设位置」）。跨房间联动要求「改一处、全站即时生效」。
  const { state: geoState, has: hasLocation } = useGeoLocation()

  /** 生效位置：有位置用之，否则回退时区中央经线（只算均时差） */
  const effective = computed(() => {
    const g = geoState.value
    if (hasLocation.value) return { lat: g.lat, lng: g.lng, fallback: false }
    return { lat: 0, lng: centralMeridian(now.value.getTimezoneOffset()), fallback: true }
  })

  const reading = computed<SolarTimeReading | null>(() => {
    if (!anyActive.value) return null
    const p = effective.value
    return trueSolarTime({ lng: p.lng, lat: p.lat, at: now.value })
  })

  /** 对照读数：强制用时区中央经线 ⇒ 差值只剩均时差 */
  const centralReading = computed<SolarTimeReading | null>(() => {
    if (!anyActive.value) return null
    return trueSolarTime({
      lng: centralMeridian(now.value.getTimezoneOffset()),
      lat: effective.value.lat,
      at: now.value,
    })
  })

  const shichen = computed<ShichenResult | null>(() => {
    if (!shichenActive.value) return null
    const r = reading.value
    if (!r) return null
    return shichenOfSolarMinutes(r.trueSolar.getHours() * 60 + r.trueSolar.getMinutes())
  })

  const trueSolarClock = computed(() => {
    const r = reading.value
    if (!r) return ''
    const d = r.trueSolar
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  })

  const offsetText = computed(() => (reading.value ? formatOffset(reading.value.totalOffsetMin) : ''))
  const offsetTextHM = computed(() =>
    reading.value ? formatOffsetHM(reading.value.totalOffsetMin) : '',
  )

  return {
    clockActive,
    timelineActive,
    rebucketActive,
    shichenActive,
    anyActive,
    hasLocation,
    effective,
    reading,
    shichen,
    trueSolarClock,
    offsetText,
    offsetTextHM,
    centralReading,
  }
}

// ============================================================
// 形态 ②：真太阳时读数入时间线
// ============================================================

/** 一条真太阳时时间线条目（可回溯） */
export interface SolarTimelineEntry {
  /** 条目 id（用时间戳，稳定可去重） */
  id: string
  /** 钟表时 ISO */
  clockIso: string
  /** 真太阳时 ISO */
  trueSolarIso: string
  /** 真太阳时 HH:mm */
  trueSolarClock: string
  /** 总差（分钟） */
  offsetMin: number
  /** 差值可读文本 */
  offsetText: string
  /** 经度时差 / 均时差（分开记，便于溯源哪个在起作用） */
  longitudeOffsetMin: number
  eqTimeMin: number
  /** 所属房间（跨房间联动的关键：同一读数在不同房间被引用） */
  roomSource: string
  /** 真太阳时对应的时辰（仅在 shichen 开启时才有意义，否则 null） */
  shichen: string | null
  /** 是否使用了「未设位置」的回退口径 */
  fallback: boolean
}

/**
 * 生成一条真太阳时时间线条目。
 * ⚠️ **只在 timelineActive 为真时调用**；否则返回 null（不产生任何条目）。
 */
export function makeSolarTimelineEntry(
  at: Date,
  point: { lat: number; lng: number; fallback: boolean },
  roomSource: string,
  withShichen: boolean,
): SolarTimelineEntry | null {
  const r = trueSolarTime({ lng: point.lng, lat: point.lat, at })
  const d = r.trueSolar
  const minutes = d.getHours() * 60 + d.getMinutes()
  return {
    id: `solar_${at.getTime()}`,
    clockIso: at.toISOString(),
    trueSolarIso: d.toISOString(),
    trueSolarClock: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
    offsetMin: Math.round(r.totalOffsetMin),
    offsetText: formatOffset(r.totalOffsetMin),
    longitudeOffsetMin: Math.round(r.longitudeOffsetMin),
    eqTimeMin: Math.round(r.eqTimeMin),
    roomSource,
    shichen: withShichen ? shichenOfSolarMinutes(minutes).label : null,
    fallback: point.fallback,
  }
}

// ============================================================
// 形态 ③：时段记录按真太阳时重切
// ============================================================

/** 重切后的时段归属结果 */
export interface SolarRebucketResult {
  /** 该时刻在真太阳时下的「一天内分钟数」 */
  solarMinutes: number
  /** 归属的时段名（依真太阳时） */
  bucket: string
  /** 归属时辰（子丑寅…），真太阳时口径 */
  shichen: string
  /** 真太阳时 HH:mm */
  clock: string
  /** 真太阳时的日键（可能与钟表日不同，如 23:30 + 正差 → 次日） */
  solarDateKey: string
}

/** 时段划分（按真太阳时的小时数） */
const BUCKETS: readonly { name: string; from: number; to: number }[] = [
  { name: '深夜', from: 23, to: 5 },
  { name: '凌晨', from: 5, to: 8 },
  { name: '上午', from: 8, to: 12 },
  { name: '午后', from: 12, to: 14 },
  { name: '下午', from: 14, to: 18 },
  { name: '晚间', from: 18, to: 23 },
]

/** 由真太阳时分钟数取时段名 */
export function solarBucketOf(minutesOfDay: number): string {
  const h = (((minutesOfDay % 1440) + 1440) % 1440) / 60
  for (const b of BUCKETS) {
    // 深夜跨日：h >= 23 或 h < 5
    if (b.from > b.to) {
      if (h >= b.from || h < b.to) return b.name
    } else if (h >= b.from && h < b.to) {
      return b.name
    }
  }
  return '深夜'
}

/**
 * 把一个钟表时刻的记录按真太阳时重新归类。
 * ⚠️ **只在 rebucketActive 为真时调用**；关闭时调用方应继续用钟表时口径。
 */
export function rebucketBySolar(
  timestamp: number,
  point: GeoPoint | null,
  at: Date = new Date(timestamp),
): SolarRebucketResult {
  const tz = at.getTimezoneOffset()
  const lng = point ? point.lng : centralMeridian(tz)
  const solarMinutes = trueSolarMinutesOfDay(timestamp, { lng, lat: point?.lat ?? 0 })
  const r = trueSolarTime({ lng, lat: point?.lat ?? 0, at })
  const d = r.trueSolar
  return {
    solarMinutes,
    bucket: solarBucketOf(solarMinutes),
    shichen: shichenOfSolarMinutes(solarMinutes).label,
    clock: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
    solarDateKey: solarDateKey(d),
  }
}

export { BUCKETS as SOLAR_BUCKETS }
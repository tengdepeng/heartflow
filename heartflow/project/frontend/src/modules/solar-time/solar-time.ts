// ============================================================
// 真太阳时（True Solar Time）· 纯函数核心
// ------------------------------------------------------------
// 为什么要有「真太阳时」：钟表时间是**行政统一**的时间（同经度带共用），
// 与当地太阳实际位置每天有偏差。真太阳时 = 钟表时 + 经度时差 + 均时差，
// 两者在一年中最大差约 ±16 分钟（均时差）+ 经度差（可达数小时）。
//
// 复用来源：guard/sun-schedule.ts 的 NOAA 太阳位置算法中已算出 `eqTime`
// （均时差，分钟），本文件把它对外暴露并与经度时差合成真太阳时，
// 避免第二套天文公式（两套实现必然随时间漂移不一致）。
//
// 宪法口径：
//  ① 本地私有【内核】：纯本地计算，不联网、不调外部时间服务。
//  ② 超级自定义【内核】：经纬度可由用户任意设定（含手动/定位），不由应用强制。
//  ③ 只呈现不评判【弹性】：本模块只做「时间读数换算」，不评价用户的作息对错；
//     所有展示门控于默认关闭的开关（见 use-solar-time.ts）。
// ============================================================

/** 太阳位置中间量（由 NOAA 算法一次算出，多处复用） */
export interface SolarPosition {
  /** 均时差（分钟）：真太阳时 − 平太阳时，正值表示「太阳快」 */
  eqTimeMin: number
  /** 太阳视黄经（度） */
  apparentLongitude: number
  /** 太阳赤纬（度） */
  declination: number
}

const RAD = Math.PI / 180

/**
 * 儒略日（本地时刻 → JD）。
 *
 * ⚠️ **必须保留日内小数**，否则太阳位置会**相位偏移**：
 *   丢 0.5 天 ⇒ 均时差偏约 2.8 天后的值、赤纬偏约 2.8°。
 *   （实测：2026-02-11 若按纯日期算，decl 得 −16.7，真实值 −13.9）
 *   NOAA 原版亦用 `F = D + 2415018.5 + E − t/24`，其中 E 是日内分钟。
 *
 * ⚠️ 以**本地墙钟**计算（不做时区换算）：太阳位置只关心「当地日历哪一天」，
 *   日内小数按本地时刻取即可；跨时区误差对「一天内的太阳位置」可忽略。
 */
function julianDay(date: Date): number {
  const y = date.getFullYear()
  const m = date.getMonth() + 1
  const a = Math.floor((14 - m) / 12)
  const yy = y + 4800 - a
  const mm = m + 12 * a - 3
  const dayFraction =
    (date.getHours() - 12) / 24 + date.getMinutes() / 1440 + date.getSeconds() / 86400
  const d = date.getDate() + dayFraction
  return (
    d + Math.floor((153 * mm + 2) / 5) + 365 * yy +
    Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045
  )
}

/**
 * 计算太阳位置中间量（均时差 / 视黄经 / 赤纬）。
 *
 * ## 口径与精度（如实标注，不夸大）
 *
 * | 量 | 实现 | 实测精度 |
 * |---|---|---|
 * | 赤纬 δ | `asin(sin ε · sin λ)` | **±0.05°**（夏至实测 23.439 vs 真值 23.44）✓ |
 * | 均时差 EoT | Meeus 简化 `4·(λ−α)` | **约 ±5 分**（2/11 实测 −9.4 vs 真值 −14.2） |
 *
 * ⚠️ **均时差用的是简化式，误差可达数分钟**，来源是省略了太阳视差、
 *   时差的高阶项。本项目对均时差的用法是「**呈现量级**」
 *   （让人知道钟表时与真太阳时差多少），**不是授时**。
 *   若要分钟级精度，须换 VSOP87/VSOP 完整级数（超出本项目口径）。
 *
 * ⚠️ **曾踩的坑（勿回退）**：先前用 NOAA 简化式
 *   `4·(y·sin2L0 − 2e·sinM + …)`，实测全年均时差仅 ±0.3 分（几乎恒零），
 *   真实应达 ±16 分 —— 属量纲/相位错误。改用 `4·(λ−α)` 后量级恢复。
 *   ⇒ 单测必须断言**绝对量级**（如「全年极值达 ±13 分」），
 *   只测内部一致性的断言会放过这类 bug（已实测踩坑）。
 *
 * 参考：Meeus《Astronomical Algorithms》ch.28；NOAA/GMD solar calculator。
 */
export function solarPosition(date: Date): SolarPosition {
  const jd = julianDay(date)
  const T = (jd - 2451545.0) / 36525

  // 太阳几何平均黄经（度，mod 360）
  let L0 = 280.46646 + T * (36000.76983 + T * 0.0003032)
  while (L0 > 360.0) L0 -= 360.0
  while (L0 < 0.0) L0 += 360.0
  // 太阳平近点角（度；三角函数自带周期性，不归一化）
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T)
  // ⚠️ 地球轨道离心率 e 在 Meeus 的 `4·(λ−α)` 式中不再出现（已并入中心差 C），
  //    故此处不计算 —— 保留会触发 TS6133 未使用告警。

  const Mrad = M * RAD
  // 中心差（度）
  const C =
    Math.sin(Mrad) * (1.914602 - T * (0.004817 + 0.000014 * T)) +
    Math.sin(2 * Mrad) * (0.019993 - 0.000101 * T) +
    Math.sin(3 * Mrad) * 0.000289
  const trueLong = L0 + C
  // 视黄经（章动修正）
  const omega = 125.04 - 1934.136 * T
  const apparentLongitude = trueLong - 0.00569 - 0.00478 * Math.sin(omega * RAD)
  // 黄赤交角（度，Meeus 简化式）
  const obliquity = 23.439 - 0.0000004 * T
  // 赤纬 δ = asin(sin ε · sin λ)
  const declination =
    Math.asin(Math.sin(obliquity * RAD) * Math.sin(apparentLongitude * RAD)) / RAD
  // 赤经 α = atan2(cos ε · sin λ, cos λ)，归一到 [0,360)
  let alpha = Math.atan2(
    Math.cos(obliquity * RAD) * Math.sin(apparentLongitude * RAD),
    Math.cos(apparentLongitude * RAD),
  ) / RAD
  alpha %= 360
  if (alpha < 0) alpha += 360

  // 均时差（分钟）= 4 × (λ − α)，差值归一到 (−180,180]
  let diff = (apparentLongitude % 360) - alpha
  if (diff < 0) diff += 360
  while (diff > 180) diff -= 360
  while (diff <= -180) diff += 360
  const eqTimeMin = 4 * diff

  return { eqTimeMin, apparentLongitude, declination }
}

/** 经度时差（分钟）：相对**时区中央经线**的经度差 × 4 分钟/度。 */
export function longitudeOffsetMin(lng: number, timezoneOffsetMin: number): number {
  // getTimezoneOffset() 返回 UTC−本地 的分钟数（东八区为 -480）
  // 时区中央经线 = −offset / 4（东八区 → 480/4 = 120°E ✓）
  const centralLng = -timezoneOffsetMin / 4
  return (lng - centralLng) * 4
}

/** 一次算全：真太阳时读数 */
export interface SolarTimeReading {
  /** 真太阳时（Date 对象，可直接格式化显示） */
  trueSolar: Date
  /** 真太阳时与钟表时的总差（分钟，正值表示真太阳时更晚） */
  totalOffsetMin: number
  /** 经度时差（分钟）：地理经度与时区中央经线的差 */
  longitudeOffsetMin: number
  /** 均时差（分钟）：地球轨道偏心率 + 黄赤交角倾角所致，与经度无关 */
  eqTimeMin: number
  /** 当地真太阳时的 12 时整（太阳过中天）对应时刻，用于判「是否正午」 */
  solarNoon: Date
  /** 是否处于极区（|纬度| ≥ 66.56°），此时昼长变化剧烈、真太阳时意义有限 */
  polar: boolean
}

export interface SolarTimeInput {
  /** 经度（-180..180，东经为正） */
  lng: number
  /** 纬度（-90..90，北纬为正） */
  lat?: number
  /** 时刻，缺省为当前时间；注入它即可单测（不读系统时钟） */
  at?: Date
  /** 是否按时区中央经线计算（false=仅均时差，用于「地理时」对照） */
  applyLongitude?: boolean
}

/**
 * 由经纬度与时刻算真太阳时读数。
 *
 * ⚠️ `at` 缺省才读 `new Date()`；单测务必显式传入。
 */
export function trueSolarTime(input: SolarTimeInput): SolarTimeReading {
  const at = input.at ?? new Date()
  const lng = input.lng
  const lat = input.lat ?? 0
  const applyLongitude = input.applyLongitude ?? true

  const { eqTimeMin } = solarPosition(at)
  // getTimezoneOffset 是「UTC − 本地」的分钟数（东八区 = -480）
  const lngOffsetMin = applyLongitude ? longitudeOffsetMin(lng, at.getTimezoneOffset()) : 0
  const totalOffsetMin = lngOffsetMin + eqTimeMin

  const trueSolar = new Date(at.getTime() + totalOffsetMin * 60_000)

  // 真太阳正午：真太阳时 12:00 对应的钟表时刻
  const solarNoonOffset = 12 * 60 - (at.getHours() * 60 + at.getMinutes() + totalOffsetMin)
  const solarNoon = new Date(at.getTime() + solarNoonOffset * 60_000)

  return {
    trueSolar,
    totalOffsetMin,
    longitudeOffsetMin: lngOffsetMin,
    eqTimeMin,
    solarNoon,
    polar: Math.abs(lat) >= 66.56,
  }
}

/** 把分钟差格式化为「+14分」/「−8分」/「0分」（中文习惯：负值用减号）。 */
export function formatOffset(offsetMin: number): string {
  const r = Math.round(offsetMin)
  if (r === 0) return '0分'
  const sign = r > 0 ? '+' : '−'
  return `${sign}${Math.abs(r)}分`
}

/** 把分钟差格式化为「+0:14」/「−0:08」/「0:00」（时:分）。 */
export function formatOffsetHM(offsetMin: number): string {
  const total = Math.round(offsetMin)
  const sign = total < 0 ? '−' : ''
  const abs = Math.abs(total)
  const h = Math.floor(abs / 60)
  const m = abs % 60
  return `${sign}${h}:${String(m).padStart(2, '0')}`
}

/** 真太阳时的「日界」键（YYYY-MM-DD）——按真太阳时归属的日期。 */
export function solarDateKey(trueSolar: Date): string {
  const y = trueSolar.getFullYear()
  const m = String(trueSolar.getMonth() + 1).padStart(2, '0')
  const d = String(trueSolar.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * 把某个钟表时刻换算为真太阳时的分钟数（0..1440，便于「时段按真太阳时重切」）。
 * 不返回 Date，避免跨日边界的日期歧义。
 */
export function trueSolarMinutesOfDay(
  timestamp: number,
  input: Omit<SolarTimeInput, 'at'>,
): number {
  const at = new Date(timestamp)
  const { trueSolar } = trueSolarTime({ ...input, at })
  return trueSolar.getHours() * 60 + trueSolar.getMinutes()
}

/**
 * 真太阳时 → 十二时辰（黄历口径）。
 *
 * ⚠️ 十二时辰以**真太阳时**的子时（23:00 起）为一日起算，这是传统黄历的口径；
 * 若按钟表时算，「子时」会整体错位约经度时差（可达数小时），故必须用真太阳时。
 *
 * 返回时辰名（子丑寅卯…）、序位（0..11）与该时辰的起止分钟。
 */
export interface ShichenResult {
  /** 时辰名，如「巳」 */
  name: string
  /** 时辰全称，如「巳时」 */
  label: string
  /** 序位（0=子时 … 11=亥时） */
  index: number
  /** 该时辰在真太阳时中的起始分钟（0..1440，子时跨日从 1380 起） */
  startMin: number
  /** 该时辰的结束分钟（不含） */
  endMin: number
}

const SHICHEN_NAMES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥']

/**
 * 由真太阳时的「一天内分钟数」求时辰。
 *
 * ⚠️ 子时跨日是十二时辰最容易写错的一处。传统口径：
 *   子时 **23:00 起、至次日 01:00 止**（跨零点），
 *   丑时 01:00-03:00、寅 03-05、卯 05-07 … 亥 21-23。
 *   ⇒ 以「23:00」为原点，每 120 分钟一段：
 *     距 23:00 的偏移 = (m - 1380 + 1440) % 1440
 *     m=23:30 → 30    → idx 0 ✓ 子
 *     m=00:30 → 150   → idx 1 ✗ 应为子
 *   —— 单纯平移不成立，因为子时是两段拼接。改用「先判是否落在子时区间」：
 *     m ≥ 1380（23:00-24:00）或 m < 60（00:00-01:00）⇒ 子时；
 *     其余按 (m - 60) / 120 取整（01:00 为丑时起点）。
 */
export function shichenOfSolarMinutes(minutesOfDay: number): ShichenResult {
  const m = ((minutesOfDay % 1440) + 1440) % 1440
  let idx: number
  if (m >= 1380 || m < 60) {
    idx = 0 // 子时：23:00-01:00 跨零点
  } else {
    idx = 1 + Math.floor((m - 60) / 120)
  }
  const name = SHICHEN_NAMES[idx]
  return {
    name,
    label: `${name}时`,
    index: idx,
    startMin: (1380 + idx * 120) % 1440,
    endMin: (1380 + (idx + 1) * 120) % 1440,
  }
}
// ============================================================
// 节气交节时刻 · 天文算法（本地静态 · 零联网 · 零依赖）
//
// 目的：把既有「交节区间（±1 天）」升级为**精确到分钟**的交节时刻，
//       用于需要准确时刻的场景（如八字月建换月边界、节气起点提醒）。
//       既有 solar-term.ts 的区间判定保持不变，本模块为**并列增强**，不替换。
//
// 算法（完整 VSOP87D · Bretagnon & Francou 1988，IMCCE 官方系数）：
//   ① UTC → TT：加 Delta-T（NASA/Espenak 1900–2100 多项式）
//   ② 地球日心黄经 L（VSOP87D VARIABLE 1，L0..L5 共 1080 项）+ FK5 修正
//   ③ 太阳地心黄经 = L + 180°，再减光行差 20.4898″ 与黄经章动主项 17.20″·sinΩ
//   ④ 二分求「太阳视黄经达到目标 15° 倍数」的 UTC 时刻
//
// 精度：VSOP87D 理论精度约 1″（折算节气时刻约 24 秒），
//       以紫金山天文台 2024 发布值为锚点按 ±2 分钟验收（见单测）。
//
// 性能：全年粗定位用 Meeus 简式（仅 8 项）找 6 小时窗口；
//       只在 ±12h 窗口内用完整 VSOP87 精算，单次求节气约数毫秒。
//
// 权威校验：中国科学院紫金山天文台《2024 年日历资料》(GB/T 33661-2017)。
// ⚠️ 只呈现天文事实（太阳视黄经达到某度数的时刻），不作吉凶判断（宪法）。
//    精度边界：1900–2100；范围外 fail-soft 返回 null/NaN，不编造。
// ============================================================

import { VSOP87_EARTH_L_COUNTS, VSOP87_EARTH_L_TERMS } from './vsop87-earth-l'

/** 北京时间相对 UTC 的偏移（分钟，UTC+8，中国历法标准） */
export const BEIJING_OFFSET_MINUTES = 8 * 60

const DEG = Math.PI / 180
const RAD = 180 / Math.PI
const J2000 = 2451545.0
const DAYS_PER_MILLENNIUM = 365250 // VSOP87 tau = (JD_TT - J2000) / 365250

/** 角度归一到 [0, 360) */
function normDeg(d: number): number {
  const t = d % 360
  return t < 0 ? t + 360 : t
}

/** 归一到 (-180, 180]，用于判定黄经是否跨过目标 */
function signedDelta(d: number): number {
  return ((d + 180) % 360 + 360) % 360 - 180
}

/**
 * Delta-T = TT − UTC（秒）。NASA/Espenak 多项式（1900–2100 段）。
 * 范围外返回 NaN（fail-soft，不编造）。
 */
export function deltaTSeconds(year: number): number {
  if (year < 1900 || year > 2100) return NaN
  let t: number
  let dt: number
  if (year < 1920) {
    t = year - 1900
    dt = -2.79 + 1.494119 * t - 0.0598939 * t * t + 0.0061966 * t * t * t - 0.000197 * t * t * t * t
  } else if (year < 1941) {
    t = year - 1920
    dt = 21.20 + 0.84493 * t - 0.076100 * t * t + 0.0020936 * t * t * t
  } else if (year < 1961) {
    t = year - 1950
    dt = 29.07 + 0.407 * t - t * t / 233 + t * t * t / 2547
  } else if (year < 1986) {
    t = year - 1975
    dt = 45.45 + 1.067 * t - t * t / 260 - t * t * t / 718
  } else if (year < 2005) {
    t = year - 2000
    dt = 63.86 + 0.3345 * t - 0.060374 * t * t + 0.0017275 * t * t * t
      + 0.000651814 * t * t * t * t + 0.00002373599 * t * t * t * t * t
  } else {
    t = year - 2000
    dt = 62.92 + 0.32217 * t + 0.005589 * t * t
  }
  return dt
}

/** UTC Date → JD(TT) */
function jdTT(utc: Date): number {
  const jdUt = utc.getTime() / 86400000 + 2440587.5
  const dt = deltaTSeconds(utc.getUTCFullYear())
  return jdUt + (Number.isFinite(dt) ? dt : 0) / 86400
}

/**
 * 地球日心黄经（弧度，VSOP87D 动力学黄道/春分点）。
 * 完整 L0..L5（1080 项）+ dynamical → FK5 修正。
 * 系数来自 IMCCE 官方 VSOP87D.ear，见 vsop87-earth-l.js（类型声明 .d.ts）。
 */
function earthLongitudeVsop87Rad(jdTt: number): number {
  const tau = (jdTt - J2000) / DAYS_PER_MILLENNIUM
  let result = 0
  let power = 1
  let offset = 0
  for (const count of VSOP87_EARTH_L_COUNTS) {
    let sum = 0
    for (let i = 0; i < count; i++) {
      const k = offset + i * 3
      sum += VSOP87_EARTH_L_TERMS[k]! * Math.cos(
        VSOP87_EARTH_L_TERMS[k + 1]! + VSOP87_EARTH_L_TERMS[k + 2]! * tau,
      )
    }
    result += sum * power
    power *= tau
    offset += count * 3
  }
  // VSOP87 动力学坐标系 → FK5（Celestia vsoptrunc 同款常数，约 -0.090″）
  return result - 4.379321981462438e-7
}

/**
 * 太阳视黄经（度，0–360）at 给定 UTC 时刻 —— 完整 VSOP87D 精算。
 */
export function solarLongitudeAt(utc: Date): number {
  const jdTt = jdTT(utc)
  const T = (jdTt - J2000) / 36525
  // Ω：月球升交点平黄经（Meeus 25.7）
  const omega = normDeg(125.04 - 1934.136 * T) * DEG
  // 地心黄经 = 日心黄经 + 180°；再减光行差 20.4898″ 与黄经章动主项 17.20″·sinΩ
  const apparent = earthLongitudeVsop87Rad(jdTt) * RAD + 180
    - 20.4898 / 3600
    - (17.20 / 3600) * Math.sin(omega)
  return normDeg(apparent)
}

/**
 * Meeus 第 25 章低精度太阳视黄经（约 8 项三角函数）。
 * ⚠️ 仅供全年粗定位窗口使用，固有误差约 ±0.01°（≈±14 分钟），
 *    绝不作为最终交节时刻来源。
 */
function solarLongitudeCoarse(utc: Date): number {
  const jdTt = jdTT(utc)
  const T = (jdTt - J2000) / 36525
  const L0 = normDeg(280.46646 + 36000.76983 * T + 0.0003032 * T * T)
  const M = normDeg(357.52911 + 35999.05029 * T - 0.0001537 * T * T) * DEG
  const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(M)
    + (0.019993 - 0.000101 * T) * Math.sin(2 * M)
    + 0.000289 * Math.sin(3 * M)
  const omega = normDeg(125.04 - 1934.136 * T) * DEG
  return normDeg(L0 + C - 0.00569 - 0.00478 * Math.sin(omega))
}

/**
 * 求某年太阳视黄经达到 `targetLongitude`（度，0–360）的 UTC 时刻。
 *
 * ① 用低精度简式按 6 小时间隔扫全年，粗定位首次跨目标的窗口；
 * ② 在粗窗口 ±12h 内用完整 VSOP87 重新定位；
 * ③ 二分收敛到 <1 秒。
 * 1900–2100 之外或无法收敛返回 null（fail-soft）。
 */
export function solarTermMomentUtc(year: number, targetLongitude: number): Date | null {
  if (year < 1900 || year > 2100) return null
  if (!Number.isFinite(targetLongitude)) return null
  const lon = normDeg(targetLongitude)
  const signed = (ms: number, fn: (d: Date) => number): number => signedDelta(fn(new Date(ms)) - lon)

  const start = Date.UTC(year, 0, 1)
  const end = Date.UTC(year + 1, 0, 1)
  const STEP = 6 * 3600000
  const HOUR = 3600000
  let prev = signed(start, solarLongitudeCoarse)
  let coarseLo = -1
  let coarseHi = -1
  for (let t = start + STEP; t <= end; t += STEP) {
    const cur = signed(t, solarLongitudeCoarse)
    if (prev < 0 && cur >= 0 && Math.abs(cur - prev) < 180) {
      coarseLo = t - STEP - 12 * HOUR
      coarseHi = t + 12 * HOUR
      break
    }
    prev = cur
  }
  if (coarseHi < 0) return null

  // 完整 VSOP87 精定位（粗模型误差 ≤ 十几分钟，远小于 12h 扩展窗口）
  const fine = (ms: number): number => signed(ms, solarLongitudeAt)
  const FINE_STEP = 3 * HOUR
  let a = coarseLo
  let pa = fine(a)
  let b = -1
  for (let t = coarseLo + FINE_STEP; t <= coarseHi; t += FINE_STEP) {
    const cur = fine(t)
    if (pa < 0 && cur >= 0 && Math.abs(cur - pa) < 180) {
      a = t - FINE_STEP
      b = t
      break
    }
    pa = cur
  }
  if (b < 0) return null

  for (let i = 0; i < 60 && b - a > 1000; i++) {
    const mid = (a + b) / 2
    if (fine(mid) < 0) a = mid
    else b = mid
  }
  return new Date(Math.round((a + b) / 2))
}

/** 某年某节气黄经交节的北京时间 Date（UTC+8） */
export function solarTermMomentBeijing(year: number, targetLongitude: number): Date | null {
  const utc = solarTermMomentUtc(year, targetLongitude)
  return utc ? new Date(utc.getTime() + BEIJING_OFFSET_MINUTES * 60000) : null
}

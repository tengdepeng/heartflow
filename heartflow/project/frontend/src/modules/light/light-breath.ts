/**
 * INCR-660 · 呼吸节奏引擎
 * 对标 Calm Breathing Animation
 * 纯函数，零 DOM/Web Audio/RAF 依赖
 * 视图层负责驱动计时（requestAnimationFrame 或 setInterval）
 */

/** 呼吸阶段 */
export type BreathPhase = 'inhale' | 'hold' | 'exhale' | 'idle'

/** 呼吸节奏配置（秒） */
export interface BreathPattern {
  /** 吸气时长（秒） */
  inhaleSec: number
  /** 屏息时长（秒） */
  holdSec: number
  /** 呼气时长（秒） */
  exhaleSec: number
  /** 名称（可选，预设自带） */
  name?: string
  /** 显示标签（中文） */
  label?: string
}

/** 预设节奏 */
export const BREATH_PATTERNS: Record<string, BreathPattern> = {
  /** 4-7-8 呼吸法（吸气 4s / 屏息 7s / 呼气 8s） */
  '4-7-8': { inhaleSec: 4, holdSec: 7, exhaleSec: 8, name: '4-7-8', label: '4-7-8 呼吸法' },
  /** 等长呼吸（5-5-5） */
  equal: { inhaleSec: 5, holdSec: 5, exhaleSec: 5, name: 'equal', label: '等长呼吸 5-5-5' },
  /** 自然呼吸（4-2-6，吸气稍短呼气稍长） */
  natural: { inhaleSec: 4, holdSec: 2, exhaleSec: 6, name: 'natural', label: '自然呼吸 4-2-6' },
}

/** 周期总时长（秒） */
export function patternTotalSec(pattern: BreathPattern): number {
  return pattern.inhaleSec + pattern.holdSec + pattern.exhaleSec
}

/**
 * 根据已流逝的秒数计算当前呼吸阶段 + 强度
 *
 * @param elapsedSec 已流逝的秒数（从呼吸动画开始计时）
 * @param pattern 呼吸节奏配置
 * @returns
 *   phase       — 当前阶段（inhale/hold/exhale）
 *   intensity   — 当前"充满"程度 0~1（用于 SVG scale，吸气 0→1，屏息 1，呼气 1→0）
 *   phaseProgress — 当前阶段内的进度 0~1
 *   phaseSec    — 当前阶段已持续秒数
 *   cycleSec    — 当前周期内总秒数（模运算后）
 */
export interface BreathPhaseResult {
  phase: BreathPhase
  intensity: number
  phaseProgress: number
  phaseSec: number
  cycleSec: number
}

export function computeBreathPhase(
  elapsedSec: number,
  pattern: BreathPattern,
): BreathPhaseResult {
  // 防御：负数 → idle
  if (!Number.isFinite(elapsedSec) || elapsedSec < 0) {
    return { phase: 'idle', intensity: 0, phaseProgress: 0, phaseSec: 0, cycleSec: 0 }
  }

  const total = patternTotalSec(pattern)
  const cycleSec = elapsedSec % total

  if (cycleSec < pattern.inhaleSec) {
    const phaseSec = cycleSec
    const phaseProgress = pattern.inhaleSec > 0 ? phaseSec / pattern.inhaleSec : 0
    return {
      phase: 'inhale',
      intensity: phaseProgress, // 0 → 1
      phaseProgress,
      phaseSec,
      cycleSec,
    }
  }

  if (cycleSec < pattern.inhaleSec + pattern.holdSec) {
    const phaseSec = cycleSec - pattern.inhaleSec
    const phaseProgress = pattern.holdSec > 0 ? phaseSec / pattern.holdSec : 1
    return {
      phase: 'hold',
      intensity: 1, // 保持充满
      phaseProgress,
      phaseSec,
      cycleSec,
    }
  }

  // exhale
  const phaseSec = cycleSec - pattern.inhaleSec - pattern.holdSec
  const phaseProgress = pattern.exhaleSec > 0 ? phaseSec / pattern.exhaleSec : 1
  return {
    phase: 'exhale',
    intensity: 1 - phaseProgress, // 1 → 0
    phaseProgress,
    phaseSec,
    cycleSec,
  }
}

/** 阶段 → 中文标签 */
export const BREATH_PHASE_LABEL: Record<Exclude<BreathPhase, 'idle'>, string> = {
  inhale: '吸气',
  hold: '屏息',
  exhale: '呼气',
}

/**
 * 工厂：返回指定预设名称的 pattern（容错——未知名称返回 natural）
 */
export function getBreathPatternByName(name: string): BreathPattern {
  return BREATH_PATTERNS[name] ?? BREATH_PATTERNS.natural
}

// ============================================================
// INCR-556：情绪急救包（对标 How We Feel 即时策略）
// 把「应对策略 + 快乐盒子 + 环境音景」合成一键「此刻做点什么」。
// 低情绪（连续负面）时温和浮现，复用既有安全岛光路/关怀提示，不弹窗不推送。
// 纯函数组装引擎，跨模块数据由调用方以 deps 注入，避免循环依赖。
// ============================================================
import type { EmotionType } from './types'
import { suggestCoping } from './emotion-coping'

export interface FirstAidDeps {
  /** 快乐盒子条目文本（从中随机取 2 条） */
  happyBoxItems: string[]
  /** 可选环境音景（从中随机取 1 套） */
  soundscapes: { id: string; name: string }[]
  /** 安全岛路由与文案（兜底出口） */
  sanctuaryRoute: string
  sanctuaryLabel: string
}

export interface FirstAid {
  type: EmotionType
  coping: string[]
  happyBox: string[]
  soundscape: { id: string; name: string } | null
  sanctuary: { route: string; label: string }
}

/** 从数组中无放回随机取 n 条 */
export function pickRandom<T>(arr: T[], n: number): T[] {
  if (!Array.isArray(arr) || arr.length === 0) return []
  const pool = [...arr]
  const out: T[] = []
  while (out.length < n && pool.length) {
    const i = Math.floor(Math.random() * pool.length)
    out.push(pool.splice(i, 1)[0])
  }
  return out
}

/** 合成情绪急救包 */
export function buildFirstAid(type: EmotionType, deps: FirstAidDeps): FirstAid {
  const coping = suggestCoping(type).slice(0, 3)
  const happyBox = pickRandom(deps.happyBoxItems ?? [], 2)
  const soundscape =
    deps.soundscapes && deps.soundscapes.length
      ? deps.soundscapes[Math.floor(Math.random() * deps.soundscapes.length)]
      : null
  return {
    type,
    coping,
    happyBox,
    soundscape,
    sanctuary: { route: deps.sanctuaryRoute, label: deps.sanctuaryLabel },
  }
}

/** 是否为低情绪（负面类型且强度≥3，或未给强度时负面类型即算） */
export function isLowMood(type: EmotionType, intensity?: number): boolean {
  const negative = type === 'sad' || type === 'anxious' || type === 'angry'
  if (!negative) return false
  if (intensity !== undefined) return intensity >= 3
  return true
}

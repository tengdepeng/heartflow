// ============================================================
// INCR-555：应对策略建议（对标 How We Feel 应对策略）
// 纯本地规则库：按情绪类型给循证小策略，把觉察推向行动。
// 不引入联网 AI；严守宪法第 4 条「只呈现不评判」。
// ============================================================
import type { EmotionType } from './types'

/** 每种情绪的本地应对策略库（4-6 条，循证、温和、不自称治疗） */
export const COPING_STRATEGIES: Record<EmotionType, string[]> = {
  happy: ['把这份好状态记进快乐盒子，留住它', '和在意的人分享此刻', '做一件一直想做的小事'],
  calm: ['保持此刻的呼吸节奏，不必急着改变', '泡一杯茶，专注地喝完', '写几句此刻的安心'],
  sad: ['允许自己慢慢来，不需要立刻好起来', '给一位信任的人发条消息', '去窗边站一会儿，看看外面'],
  anxious: [
    '做一次 4-7-8 呼吸：吸气 4 秒、屏息 7 秒、呼气 8 秒',
    '把担心的事逐条写下来，分一分能控制与不能控制',
    '用冷水洗脸，回到身体的感觉',
  ],
  angry: [
    '先离开引发情绪的情境几分钟',
    '用力握拳再慢慢松开，重复几次',
    '把想说的话先写在纸上，不急着发出',
  ],
}

/** 温和引导类策略（高强度时优先）：回到身体与呼吸 */
const GROUNDING = /呼吸|身体|冷水|握拳/

/**
 * 按情绪（与可选强度）给应对策略。
 * 高强度（≥4）时把「回到身体/呼吸」类落到最前，温和优先。
 */
export function suggestCoping(type: EmotionType, intensity?: number): string[] {
  const base = COPING_STRATEGIES[type] ?? []
  if (intensity !== undefined && intensity >= 4) {
    const grounding = base.filter(s => GROUNDING.test(s))
    const rest = base.filter(s => !GROUNDING.test(s))
    return [...grounding, ...rest]
  }
  return [...base]
}

// 幕僚球 · 气质（性格）参数表
// 四种动效参数取自真机实测原型（60 FPS / 0 掉帧），另加黏人/毒舌两档沿用同公式不同参数。
// 只动 transform / opacity，勿随意改数值。

import type { CompanionTemperament } from '../../types/advisor'

export type CompanionMood = CompanionTemperament

export interface CompanionMoodParams {
  amp: number
  speed: number
  tilt: number
  breath: number
  filter: string
  line: string
}

const SHADOW = 'drop-shadow(0 18px 30px rgba(0,0,0,.55))'

export const COMPANION_MOODS: Record<CompanionMood, CompanionMoodParams> = {
  gentle: { amp: 1.0, speed: 1.0, tilt: 0, breath: 1.0, filter: SHADOW, line: '嗯，我在。今天想聊点什么？' },
  clingy: { amp: 1.2, speed: 1.2, tilt: -1, breath: 1.2, filter: `${SHADOW} saturate(1.05)`, line: '别走嘛……再陪我一会儿。' },
  lively: { amp: 1.8, speed: 1.6, tilt: 1, breath: 1.4, filter: `${SHADOW} saturate(1.12)`, line: '嘿！你终于来找我了！' },
  cool: { amp: 0.5, speed: 0.75, tilt: -2, breath: 0.7, filter: `${SHADOW} saturate(.8) brightness(.92)`, line: '……叫我干嘛。' },
  snarky: { amp: 1.1, speed: 1.3, tilt: -3, breath: 1.0, filter: `${SHADOW} contrast(1.08) saturate(.95)`, line: '哦，你终于想起来看我了？' },
  sleepy: { amp: 0.35, speed: 0.5, tilt: 3, breath: 0.55, filter: `${SHADOW} brightness(.85) sepia(.12)`, line: '唔……好困，陪我坐会儿……' },
}

/** 面板气质选择器：六档，顺序即展示顺序 */
export const COMPANION_TEMPERAMENTS: { id: CompanionMood; label: string; emoji: string }[] = [
  { id: 'gentle', label: '温柔', emoji: '🌿' },
  { id: 'clingy', label: '黏人', emoji: '🫶' },
  { id: 'lively', label: '活泼', emoji: '✨' },
  { id: 'cool', label: '高冷', emoji: '❄️' },
  { id: 'snarky', label: '毒舌', emoji: '😏' },
  { id: 'sleepy', label: '困倦', emoji: '🌙' },
]

/** 照顾状态（joy/calm/bored/sad）→ 视觉情绪；用户显式设置的气质优先于它。 */
export function moodFromCare(care: string | undefined): CompanionMood {
  switch (care) {
    case 'joy': return 'lively'
    case 'calm': return 'gentle'
    case 'bored':
    case 'sad': return 'sleepy'
    default: return 'gentle'
  }
}

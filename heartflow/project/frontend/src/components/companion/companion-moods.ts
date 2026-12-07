// 幕僚球 · 情绪（性格）参数表
// 取自真机实测原型（规划文档/幕僚球形象/prototype/index.html，60 FPS / 0 掉帧）。
// 只动 transform / opacity 的参数，勿随意改数值。

export type CompanionMood = 'gentle' | 'cool' | 'lively' | 'sleepy'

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
  cool: { amp: 0.5, speed: 0.75, tilt: -2, breath: 0.7, filter: `${SHADOW} saturate(.8) brightness(.92)`, line: '……叫我干嘛。' },
  lively: { amp: 1.8, speed: 1.6, tilt: 1, breath: 1.4, filter: `${SHADOW} saturate(1.12)`, line: '嘿！你终于来找我了！' },
  sleepy: { amp: 0.35, speed: 0.5, tilt: 3, breath: 0.55, filter: `${SHADOW} brightness(.85) sepia(.12)`, line: '唔……好困，陪我坐会儿……' },
}

/** 养成状态（joy/calm/bored/sad）→ 视觉情绪；性格本身仍由用户可调参数决定。 */
export function moodFromCare(care: string | undefined): CompanionMood {
  switch (care) {
    case 'joy': return 'lively'
    case 'calm': return 'gentle'
    case 'bored':
    case 'sad': return 'sleepy'
    default: return 'gentle'
  }
}

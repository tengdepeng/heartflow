// 幕僚小人 · 轻点反馈文案与一次性反应
// 市面深调结论（docs/reviews/幕僚点击反馈-市面深调与落地-2026-12-10.md）：
//   Duolingo 官方把「常驻循环态」与「用户触发的一次性反应」分开；
//   桌宠类普遍给「表情/抖动 + 气泡文字」的即时回应；
//   本产品定性是自我觉察工具，文案不得走情感依赖/愧疚话术。
// 纯函数模块：不读写 KV、不碰 DOM、不引入副作用；默认行为不需要任何开关。

import type { CompanionTemperament } from '../../types/advisor'

export type TTapFeedbackMood = CompanionTemperament

/** 六档气质各三句：会话内顺序轮换，避免连点复读；重启后从头开始，不新增存储。 */
export const TAP_LINES: Record<TTapFeedbackMood, readonly string[]> = {
  gentle: ['嗯，我在。慢慢来。', '先把念头放这儿，不急。', '想从哪件小事开始？'],
  clingy: ['我在这儿，你忙完再叫我。', '不用特意哄我，先照顾自己。', '看到你就挺好，先做你的事。'],
  lively: ['嘿，正好！有什么想整理？', '今天想先点亮哪一件？', '来，先把念头放出来看看。'],
  cool: ['……说吧。', '我在。不催你。', '嗯，听着呢。'],
  snarky: ['哦，你来啦。先说正事。', '别紧张，我只是嘴硬。', '行，我听着，别跑题。'],
  sleepy: ['唔……小声点，我在。', '这么晚啦，先歇会儿也好。', '我在这儿，不催你。'],
}

export const TAP_FEEDBACK_ARIA = '幕僚：轻点获得回应并展开功能，按住拖动，再点收起功能菜单'
export const TAP_FEEDBACK_HINT = '轻点回应 · 再点收起 · 按住拖动重定位 · 点流星触发功能'

/** 依恋/愧疚/游戏化话术守门：只做本地断言，不参与运行时分支。 */
const COERCIVE_PATTERN = /别走|错过我|等我|等你|惩罚|分数|积分|连胜|失败|欠我|不听话|生气|离开我/
export function isNonCoerciveTapCopy(text: string): boolean {
  return !COERCIVE_PATTERN.test(text)
}

/** 用户显式选择的气质优先；未选时按时段态（与 orbState 同口径）回落。 */
export function resolveTapMood(
  preferred: CompanionTemperament | undefined,
  orbState: string,
): TTapFeedbackMood {
  if (preferred && preferred in TAP_LINES) return preferred
  if (orbState === 'orb-night') return 'sleepy'
  if (orbState === 'orb-dusk') return 'lively'
  return 'gentle'
}

/** seq 为会话内点击序号；取模支持负数，保证任意调用都落在有效下标。 */
export function pickTapLine(mood: TTapFeedbackMood, seq: number): string {
  const lines = TAP_LINES[mood] ?? TAP_LINES.gentle
  const i = ((Math.trunc(seq) % lines.length) + lines.length) % lines.length
  return lines[i]
}

/** 一次性动作类：由 MirrorSelf 在轻点后挂到珠体按钮，约 460ms 后移除。 */
export function tapReactionClass(mood: TTapFeedbackMood): string {
  return `ms-tap-react ms-tap-react--${mood}`
}

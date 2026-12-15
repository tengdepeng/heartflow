// ============================================================
// 沉浸阅读器 · 翻页增强（纯函数，借鉴静读天下翻页设置）
// ------------------------------------------------------------
// 在既有「滑动翻页动画 + paperTurn 纸页阴影」之上补三件真正缺的东西：
//   1) 翻页效果档位：curl（仿真纸页）/ slide（滑动）/ fade（淡入）/ none（无动画）
//   2) 动画速度档位：越慢越接近纸书，0 由系统动效决定
//   3) 硬件键位映射：音量上/下 → 上一页/下一页（桌面用 Tauri global-shortcut，
//      无插件环境 fail-soft，不抛错）
//
// 全部默认关 / 默认档位沿用现状，零行为变化；零 DOM、零 IO，便于单测。
// 样式只产出 CSS 变量片段，动画关键帧仍由组件提供，避免 JS 搬运动画。
// ============================================================

/** 翻页效果档位 */
export type TTurnEffect = 'curl' | 'slide' | 'fade' | 'none'

export const TURN_EFFECTS: { id: TTurnEffect; label: string; hint: string }[] = [
  { id: 'curl', label: '仿真', hint: '纸页翻动，带透视与阴影' },
  { id: 'slide', label: '滑动', hint: '左右轻滑进入下一页（现状）' },
  { id: 'fade', label: '淡入', hint: '无位移，仅透明度过渡' },
  { id: 'none', label: '无动画', hint: '瞬间换页，最省资源' },
]

/** 动画时长档位（毫秒）；0 表示交给系统默认动效 */
export const TURN_SPEEDS = [0, 120, 220, 360, 520] as const
export type TTurnSpeed = (typeof TURN_SPEEDS)[number]

export function normalizeTurnEffect(raw: unknown): TTurnEffect {
  return TURN_EFFECTS.some(e => e.id === raw) ? (raw as TTurnEffect) : 'slide'
}

export function normalizeTurnSpeed(raw: unknown): TTurnSpeed {
  return TURN_SPEEDS.includes(raw as TTurnSpeed) ? (raw as TTurnSpeed) : 220
}

/** 翻页效果 → CSS 变量片段；none 返回空对象（走系统默认动画，不改现状） */
export function turnEffectVars(effect: TTurnEffect, speed: TTurnSpeed): Record<string, string> {
  if (effect === 'none') return {}
  return {
    '--ird-turn-duration': `${speed || 220}ms`,
    '--ird-turn-effect': effect,
  }
}

/** 是否禁用翻页动画（无动画档 = 走 prefers-reduced-motion 同一路径） */
export function turnAnimationDisabled(effect: TTurnEffect): boolean {
  return effect === 'none'
}

/** 硬件键动作 */
export type THardwareKeyAction = 'prev' | 'next' | 'none'

export interface IHardwareKeyMap {
  volumeUp: THardwareKeyAction
  volumeDown: THardwareKeyAction
}

export const DEFAULT_HARDWARE_KEYS: IHardwareKeyMap = {
  volumeUp: 'prev',
  volumeDown: 'next',
}

const HARDWARE_KEY_ACTIONS: THardwareKeyAction[] = ['prev', 'next', 'none']

export function normalizeHardwareKeys(raw: unknown): IHardwareKeyMap {
  const o = raw && typeof raw === 'object' ? (raw as Partial<IHardwareKeyMap>) : {}
  return {
    volumeUp: HARDWARE_KEY_ACTIONS.includes(o.volumeUp as THardwareKeyAction)
      ? (o.volumeUp as THardwareKeyAction) : DEFAULT_HARDWARE_KEYS.volumeUp,
    volumeDown: HARDWARE_KEY_ACTIONS.includes(o.volumeDown as THardwareKeyAction)
      ? (o.volumeDown as THardwareKeyAction) : DEFAULT_HARDWARE_KEYS.volumeDown,
  }
}

/** 硬件键映射 → 文档化键位串（供 UI 提示 / Tauri 注册清单，fail-soft 不触 IO） */
export function hardwareKeyBindings(enabled: boolean, keys: IHardwareKeyMap): Record<string, THardwareKeyAction> {
  if (!enabled) return {}
  const out: Record<string, THardwareKeyAction> = {}
  if (keys.volumeUp !== 'none') out.VolumeUp = keys.volumeUp
  if (keys.volumeDown !== 'none') out.VolumeDown = keys.volumeDown
  return out
}

// ============================================================
// 卡片叠堆（StackDeck）纯函数
// 用于底部浮层/设置卡「堆叠 · 旋转 · 滑动切换」的手势与层深计算：
//  · stackDepth       当前卡在叠堆中的层深（0 = 最前，n-1 = 最底）
//  · resolveStackSwipe 一次拖动松手后应执行的动作（换下一张 / 上一张 / 收起 / 回弹）
//  · stackCardTransform 每张卡的静态变换（层深 → 上移 / 缩小 / 旋转 / 透明度）
// 纯函数、零 DOM 依赖，便于单测与复用（听书浮层先用，后续设置卡可直接接）。
// ============================================================

export interface IStackCardMeta {
  /** 稳定键：同时作为插槽名（#<key>） */
  key: string
  /** 卡片（后卡露出条上）显示的标题 */
  title: string
  /** 可选副标题/提示 */
  hint?: string
}

export type TStackSwipeAction = 'next' | 'prev' | 'dismiss' | null

export interface IStackSwipeInput {
  dx: number
  dy: number
  /** 卡片总数（<=1 时不能左右切卡） */
  total: number
  /** 是否允许下滑收起 */
  dismissible: boolean
  /** 当前是否为第一张（下滑收起只在第一张生效，避免误触） */
  atFirst?: boolean
}

export const STACK_SWITCH_PX = 56
export const STACK_DISMISS_PX = 72

/** 当前卡（front）与第 index 张卡的层深：0 = 最前，1..n-1 = 依次压在后面 */
export function stackDepth(index: number, front: number, total: number): number {
  if (total <= 0) return 0
  const d = (index - front + total) % total
  return d < 0 ? d + total : d
}

/** 拖动松手后的动作判定：横向优先切卡（左滑下一张 / 右滑上一张），纵向下滑过大则收起 */
export function resolveStackSwipe(input: IStackSwipeInput): TStackSwipeAction {
  const { dx, dy, total, dismissible, atFirst = true } = input
  const adx = Math.abs(dx)
  const ady = Math.abs(dy)
  if (ady > adx) {
    if (dismissible && atFirst && dy >= STACK_DISMISS_PX) return 'dismiss'
    return null
  }
  if (total <= 1) return null
  if (dx <= -STACK_SWITCH_PX) return 'next'
  if (dx >= STACK_SWITCH_PX) return 'prev'
  return null
}

export interface IStackCardTransform {
  /** 层深（0 = 最前） */
  depth: number
  /** 上移距离（px，正值向上） */
  liftPx: number
  scale: number
  rotateDeg: number
  opacity: number
}

/** 层深 → 叠堆静态变换：后卡逐层上移一点、缩小、左右交替微旋，像一叠卡片 */
export function stackCardTransform(depth: number): IStackCardTransform {
  const d = Math.max(0, Math.floor(depth))
  if (d === 0) return { depth: 0, liftPx: 0, scale: 1, rotateDeg: 0, opacity: 1 }
  return {
    depth: d,
    liftPx: 40 * d,
    scale: Math.max(0.7, 1 - 0.045 * d),
    rotateDeg: d % 2 === 1 ? -1.4 * d : 1.1 * d,
    opacity: Math.max(0.55, 1 - 0.12 * d),
  }
}

/** 换卡后的索引（next / prev 循环） */
export function nextStackIndex(front: number, total: number, action: TStackSwipeAction): number {
  if (total <= 0) return 0
  if (action === 'next') return (front + 1) % total
  if (action === 'prev') return (front - 1 + total) % total
  return front
}

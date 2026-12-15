// ============================================================
// 阅览殿 · 护眼增强（纯函数，零 DOM / 零 storage）
// ------------------------------------------------------------
// 借鉴静读天下的蓝光过滤 / 阅读尺 / 视力保护提醒，但按项目宪法改造：
//   - 全部默认关（fail-closed），用户主动开才生效，零行为变化；
//   - 只陈述事实、不制造焦虑："读了一会儿，抬眼看看远处" 而非强制中断；
//   - 计算纯函数化，UI 只消费结果，便于单测。
// 亮度边缘滑动需系统 API（Web 无权调），归原生边界，见评估清单。
// ============================================================

/** 蓝光过滤强度 0~95（静读天下口径），0 = 关闭 */
export const BLUE_LIGHT_MIN = 0
export const BLUE_LIGHT_MAX = 95

/** 阅读尺样式：0 = 关闭，1~6 对应六种遮罩形态 */
export const RULER_STYLES = [0, 1, 2, 3, 4, 5, 6] as const
export type RulerStyle = (typeof RULER_STYLES)[number]

/** 视力保护提醒间隔选项（分钟）：0 = 关闭 */
export const EYE_REST_OPTIONS = [0, 20, 30, 45] as const
export type EyeRestMinutes = (typeof EYE_REST_OPTIONS)[number]

export function clampBlueLight(v: number): number {
  if (!Number.isFinite(v)) return 0
  return Math.max(BLUE_LIGHT_MIN, Math.min(BLUE_LIGHT_MAX, Math.round(v)))
}

export function normalizeRulerStyle(v: unknown): RulerStyle {
  return typeof v === 'number' && RULER_STYLES.includes(v as RulerStyle) ? v as RulerStyle : 0
}

export function normalizeEyeRest(v: unknown): EyeRestMinutes {
  return typeof v === 'number' && EYE_REST_OPTIONS.includes(v as EyeRestMinutes)
    ? v as EyeRestMinutes
    : 0
}

/**
 * 蓝光过滤的 CSS overlay 参数：用暖色遮罩（sepia + 透明度）近似，
 * 不引 Canvas/WebGL 滤镜，保持低端设备流畅。
 * 返回 null 表示未开启，UI 不渲染遮罩层。
 */
export function blueLightOverlay(strength: number): { background: string; opacity: number } | null {
  const s = clampBlueLight(strength)
  if (s <= 0) return null
  return { background: '#ffb86b', opacity: Math.round((s / BLUE_LIGHT_MAX) * 55) / 100 }
}

/**
 * 阅读尺遮罩的 CSS 几何：只保留中央一条阅读带，其余压暗。
 * style 1~6 是带高/位置差异，0 返回 null（不渲染）。
 * 用 linear-gradient 在上下生成暗带，中间透明。
 */
export function rulerMask(style: RulerStyle): { background: string } | null {
  if (style === 0) return null
  const bandPct = [0, 34, 42, 50, 40, 46, 55][style]
  const top = Math.round((100 - bandPct) / 2)
  const bottom = 100 - top - bandPct
  return {
    background: `linear-gradient(to bottom,
      rgba(0,0,0,.42) 0%,
      rgba(0,0,0,.42) ${top}%,
      rgba(0,0,0,0) ${top}%,
      rgba(0,0,0,0) ${top + bandPct}%,
      rgba(0,0,0,.42) ${top + bandPct}%,
      rgba(0,0,0,.42) ${100 - bottom}%)`,
  }
}

/** 视力保护提醒文案：非强制、不评判、给一个温和动作 */
export function eyeRestCopy(): { title: string; action: string } {
  return { title: '读了一会儿了，抬眼看看远处吧。', action: '知道了' }
}

/**
 * 是否该提醒：给定已连续阅读分钟数与间隔，达到即返回 true。
 * 间隔 0（关闭）恒 false —— 零行为变化保证。
 */
export function shouldRemindEyeRest(elapsedMinutes: number, interval: EyeRestMinutes): boolean {
  if (interval <= 0) return false
  return Number.isFinite(elapsedMinutes) && elapsedMinutes >= interval
}

/** 纸张翻页仿真强度 → CSS 样式片段；off 返回 null */
export function paperTurnStyle(enabled: boolean): { transformOrigin: string; boxShadow: string } | null {
  if (!enabled) return null
  return { transformOrigin: 'left center', boxShadow: '2px 0 12px rgba(0,0,0,.18)' }
}

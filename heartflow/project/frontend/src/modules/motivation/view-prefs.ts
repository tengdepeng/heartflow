// ============================================================
// 动机图谱 · 四视图呈现偏好（宪法第 2 条 · 超级自定义）
// ============================================================
// 四视图的「顺序 / 显隐 / 默认视图 / 密度 / 强调色」由用户自定义并持久化；
// 视图内容仍只读（守第 1 条 neutral「不提供结论」）——仅界面与交互可自定。
// 不碰 query.ts 的投影语义、不碰 propagation/metrics/reflection。
//
// 存储口径：KV 直接存对象（不是 JSON 字符串），用 getKV(key, null) 中性读，
// 绕开「getKV(key, []) 把真实 JSON 字符串吞成 []」的历史坑；读后一律 sanitize。

import { storage } from '../../engine/storage'

/** 四视图固定 id 集——顺序可自定，但集合本身封闭（投影种类不可增，守只读语义）。 */
export const MOTIVATION_VIEW_IDS = ['value', 'plan', 'growth', 'conflict'] as const
export type MotivationViewId = (typeof MOTIVATION_VIEW_IDS)[number]

/** 密度：紧凑 / 舒适（仅样式类，零语义差异）。 */
export type ViewDensity = 'compact' | 'comfortable'

/** 强调色：复用主题令牌名，不引入新色值（超级自定义之配色）。 */
export const VIEW_ACCENTS = ['accent', 'mint', 'rose', 'violet'] as const
export type ViewAccent = (typeof VIEW_ACCENTS)[number]

export interface MotivationViewPrefsState {
  /** 四视图的展示顺序（缺省补齐、重复去重） */
  order: MotivationViewId[]
  /** 隐藏的视图 id 集（不能全隐藏，见 sanitize） */
  hidden: MotivationViewId[]
  /** 进入页面时默认落在的视图 */
  defaultView: MotivationViewId
  /** 卡片密度 */
  density: ViewDensity
  /** 强调色令牌名 */
  accent: ViewAccent
}

/** 默认偏好 = 当前四视图顺序全开、首视图为默认——老用户零行为变化。 */
export const DEFAULT_MOTIVATION_VIEW_PREFS: MotivationViewPrefsState = {
  order: [...MOTIVATION_VIEW_IDS],
  hidden: [],
  defaultView: 'value',
  density: 'comfortable',
  accent: 'accent',
}

const PREFS_KV_KEY = 'hf:motivation:view-prefs'

function isViewId(v: unknown): v is MotivationViewId {
  return typeof v === 'string' && (MOTIVATION_VIEW_IDS as readonly string[]).includes(v)
}

/**
 * 形状归位：任何脏值都回落成可安全消费的偏好。
 * 规则：
 *  - 非对象 → 默认；
 *  - order 只留合法 id、去重、补齐缺失（保证四视图都在，只顺序可变）；
 *  - defaultView 非法 → 'value'；且强制从 hidden 移除（默认视图必须可见）；
 *  - hidden 只留合法 id、去重；全隐藏时强制保留 defaultView（不留空页）；
 *  - density / accent 白名单外 → 默认。
 */
export function sanitizeMotivationViewPrefs(raw: unknown): MotivationViewPrefsState {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_MOTIVATION_VIEW_PREFS, order: [...MOTIVATION_VIEW_IDS] }
  }
  const input = raw as Record<string, unknown>

  const seen = new Set<MotivationViewId>()
  const order: MotivationViewId[] = []
  if (Array.isArray(input.order)) {
    for (const id of input.order) {
      if (isViewId(id) && !seen.has(id)) {
        seen.add(id)
        order.push(id)
      }
    }
  }
  // 补齐未出现的合法 id（保持固定集末尾顺序）
  for (const id of MOTIVATION_VIEW_IDS) {
    if (!seen.has(id)) {
      seen.add(id)
      order.push(id)
    }
  }

  const defaultView: MotivationViewId = isViewId(input.defaultView) ? input.defaultView : 'value'

  const hiddenSet = new Set<MotivationViewId>()
  if (Array.isArray(input.hidden)) {
    for (const id of input.hidden) {
      if (isViewId(id)) hiddenSet.add(id)
    }
  }
  // 默认视图不可被隐藏；且不能全隐藏（二者实为同一兜底：至少留 defaultView）
  hiddenSet.delete(defaultView)
  if (hiddenSet.size >= MOTIVATION_VIEW_IDS.length) {
    hiddenSet.clear()
    hiddenSet.add(defaultView)
  }

  const density: ViewDensity = input.density === 'compact' ? 'compact' : 'comfortable'
  const accent: ViewAccent = (VIEW_ACCENTS as readonly string[]).includes(input.accent as string)
    ? (input.accent as ViewAccent)
    : 'accent'

  return { order, hidden: [...hiddenSet], defaultView, density, accent }
}

/** 用户当前可见的视图（按 order 排序、剔除 hidden）；恒至少 1 个。 */
export function visibleMotivationViews(prefs: MotivationViewPrefsState): MotivationViewId[] {
  const hidden = new Set(prefs.hidden)
  return prefs.order.filter((id) => !hidden.has(id))
}

/** 读偏好：KV 无值 / 损坏一律回落默认，绝不抛。 */
export function loadMotivationViewPrefs(): MotivationViewPrefsState {
  const raw = storage.getKV<unknown>(PREFS_KV_KEY, null)
  return sanitizeMotivationViewPrefs(raw)
}

/** 写偏好：先归位再写，避免把脏形状固化。 */
export function saveMotivationViewPrefs(prefs: MotivationViewPrefsState): void {
  storage.setKV(PREFS_KV_KEY, sanitizeMotivationViewPrefs(prefs))
}

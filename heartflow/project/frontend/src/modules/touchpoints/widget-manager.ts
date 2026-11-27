// ============================================================
// 殿堂触角 · 桌面小组件管理器
// 管理桌面小组件的创建、布局、启用/禁用
// ============================================================

import { ref, computed } from 'vue'
import type { WidgetInstance, WidgetType, WidgetSize, WidgetTheme, WidgetThemePack } from './types'
import { WIDGET_META, TOUCHPOINTS_STORAGE_KEYS, DEFAULT_WIDGET_THEME } from './types'
import { storage } from '../../engine/storage'

/** 生成唯一 ID */
function generateId(): string {
  return `widget_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}

/** 从存储加载小组件列表 */
function loadWidgets(): WidgetInstance[] {
  try {
    const raw = storage.getKV<string>(TOUCHPOINTS_STORAGE_KEYS.widgets, '[]')
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) return parsed
  } catch {
    // 数据损坏时返回空数组
  }
  return []
}

/** 持久化小组件列表 */
function saveWidgets(widgets: WidgetInstance[]): void {
  storage.setKV(TOUCHPOINTS_STORAGE_KEYS.widgets, JSON.stringify(widgets))
}

/** 自定义主题包 fail-soft 归一化：颜色仅接受 #RRGGBB 或空，数值夹到合法区间 */
function normalizePack(raw: unknown): WidgetThemePack | null {
  if (!raw || typeof raw !== 'object') return null
  const p = raw as Record<string, unknown>
  if (typeof p.id !== 'string' || typeof p.name !== 'string') return null
  const t = (p.theme && typeof p.theme === 'object') ? p.theme as Record<string, unknown> : {}
  const hex = (v: unknown, fallback: string) =>
    typeof v === 'string' && (/^#[0-9a-fA-F]{6}$/.test(v) || v === '') ? v : fallback
  const num = (v: unknown, fallback: number, min: number, max: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback
  return {
    id: p.id.slice(0, 60),
    name: p.name.slice(0, 40),
    builtin: false,
    theme: {
      accent: hex(t.accent, DEFAULT_WIDGET_THEME.accent) || DEFAULT_WIDGET_THEME.accent,
      bg: hex(t.bg, ''),
      radius: num(t.radius, DEFAULT_WIDGET_THEME.radius, 0, 40),
      alpha: num(t.alpha, DEFAULT_WIDGET_THEME.alpha, 0.4, 1),
    },
  }
}

/** 读取用户自定义主题包（内置包不落盘，只从常量取） */
function loadCustomPacks(): WidgetThemePack[] {
  try {
    const raw = storage.getKV<unknown>(TOUCHPOINTS_STORAGE_KEYS.themePacks, [])
    if (Array.isArray(raw)) {
      return raw.map(normalizePack).filter((p): p is WidgetThemePack => !!p)
    }
  } catch {
    /* 脏数据忽略 */
  }
  return []
}

function saveCustomPacks(packs: WidgetThemePack[]): void {
  storage.setKV(TOUCHPOINTS_STORAGE_KEYS.themePacks, packs)
}

/** 响应式小组件列表 */
const widgets = ref<WidgetInstance[]>(loadWidgets())

/** 自定义主题包（响应式） */
const customThemePacks = ref<WidgetThemePack[]>(loadCustomPacks())

/** 已启用的小组件 */
const enabledWidgets = computed(() => widgets.value.filter(w => w.enabled))

/** 按类型分组的小组件 */
const widgetsByType = computed(() => {
  const map = new Map<WidgetType, WidgetInstance[]>()
  for (const w of widgets.value) {
    const list = map.get(w.type) || []
    list.push(w)
    map.set(w.type, list)
  }
  return map
})

export function useWidgetManager() {
  /** 添加小组件 */
  function addWidget(
    type: WidgetType,
    options?: Partial<Pick<WidgetInstance, 'x' | 'y' | 'size' | 'customTitle'>>,
  ): WidgetInstance {
    const meta = WIDGET_META[type]
    const instance: WidgetInstance = {
      id: generateId(),
      type,
      x: options?.x ?? 68,
      y: options?.y ?? 10,
      size: options?.size ?? meta.defaultSize,
      enabled: true,
      createdAt: Date.now(),
      customTitle: options?.customTitle,
    }
    widgets.value = [...widgets.value, instance]
    saveWidgets(widgets.value)
    return instance
  }

  /** 移除小组件 */
  function removeWidget(id: string): boolean {
    const index = widgets.value.findIndex(w => w.id === id)
    if (index === -1) return false
    widgets.value = widgets.value.filter(w => w.id !== id)
    saveWidgets(widgets.value)
    return true
  }

  /** 更新小组件位置 */
  function updatePosition(id: string, x: number, y: number): boolean {
    const widget = widgets.value.find(w => w.id === id)
    if (!widget) return false
    widget.x = Math.max(0, Math.min(100, x))
    widget.y = Math.max(0, Math.min(100, y))
    widgets.value = [...widgets.value]
    saveWidgets(widgets.value)
    return true
  }

  /** 更新小组件尺寸 */
  function updateSize(id: string, size: WidgetSize): boolean {
    const widget = widgets.value.find(w => w.id === id)
    if (!widget) return false
    widget.size = size
    widgets.value = [...widgets.value]
    saveWidgets(widgets.value)
    return true
  }

  /** 切换小组件启用状态 */
  function toggleWidget(id: string): boolean {
    const widget = widgets.value.find(w => w.id === id)
    if (!widget) return false
    widget.enabled = !widget.enabled
    widgets.value = [...widgets.value]
    saveWidgets(widgets.value)
    return widget.enabled
  }

  /** 启用/禁用小组件 */
  function setWidgetEnabled(id: string, enabled: boolean): boolean {
    const widget = widgets.value.find(w => w.id === id)
    if (!widget) return false
    widget.enabled = enabled
    widgets.value = [...widgets.value]
    saveWidgets(widgets.value)
    return true
  }

  /** 批量显示/隐藏全部小组件（一次持久化），返回受影响数量 */
  function setAllEnabled(enabled: boolean): number {
    widgets.value = widgets.value.map(w => ({ ...w, enabled }))
    saveWidgets(widgets.value)
    return widgets.value.length
  }

  /** 更新单个小组件 */
  function getWidget(id: string): WidgetInstance | undefined {
    return widgets.value.find(w => w.id === id)
  }

  /** 更新小组件外观主题（部分更新，合并写回并持久化） */
  function setWidgetTheme(id: string, patch: Partial<WidgetTheme>): boolean {
    const widget = widgets.value.find(w => w.id === id)
    if (!widget) return false
    widget.theme = { ...(widget.theme || {}), ...patch }
    widgets.value = [...widgets.value]
    saveWidgets(widgets.value)
    return true
  }

  /** 获取指定类型的小组件 */
  function getWidgetsByType(type: WidgetType): WidgetInstance[] {
    return widgets.value.filter(w => w.type === type)
  }

  /** 一键套用主题包到全部小组件（含禁用中的），返回受影响数量 */
  function applyThemePackToAll(theme: WidgetTheme): number {
    const full: Required<WidgetTheme> = {
      accent: theme.accent || DEFAULT_WIDGET_THEME.accent,
      radius: theme.radius ?? DEFAULT_WIDGET_THEME.radius,
      alpha: theme.alpha ?? DEFAULT_WIDGET_THEME.alpha,
      bg: theme.bg ?? DEFAULT_WIDGET_THEME.bg,
    }
    widgets.value = widgets.value.map(w => ({ ...w, theme: { ...full } }))
    saveWidgets(widgets.value)
    return widgets.value.length
  }

  /** 把当前所有小组件的共同外观存为自定义主题包（取首卡样式；无卡则用默认） */
  function saveCurrentAsThemePack(name: string): WidgetThemePack | null {
    const clean = String(name ?? '').trim().slice(0, 40)
    if (!clean) return null
    const first = widgets.value[0]
    const theme: Required<WidgetTheme> = first
      ? {
          accent: first.theme?.accent || DEFAULT_WIDGET_THEME.accent,
          radius: first.theme?.radius ?? DEFAULT_WIDGET_THEME.radius,
          alpha: first.theme?.alpha ?? DEFAULT_WIDGET_THEME.alpha,
          bg: first.theme?.bg ?? DEFAULT_WIDGET_THEME.bg,
        }
      : { ...DEFAULT_WIDGET_THEME }
    const pack: WidgetThemePack = {
      id: `pack_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: clean,
      theme,
      builtin: false,
    }
    customThemePacks.value = [...customThemePacks.value, pack]
    saveCustomPacks(customThemePacks.value)
    return pack
  }

  /** 删除自定义主题包（内置包不可删） */
  function removeThemePack(id: string): boolean {
    const next = customThemePacks.value.filter(p => p.id !== id)
    if (next.length === customThemePacks.value.length) return false
    customThemePacks.value = next
    saveCustomPacks(next)
    return true
  }

  /** 重置所有小组件为默认布局 */
  function resetToDefault(): WidgetInstance[] {
    const defaults: WidgetInstance[] = [
      {
        id: generateId(),
        type: 'pomodoro',
        x: 68, y: 10,
        size: 'small',
        enabled: true,
        createdAt: Date.now(),
      },
      {
        id: generateId(),
        type: 'daily-anchor',
        x: 68, y: 30,
        size: 'medium',
        enabled: true,
        createdAt: Date.now(),
      },
      {
        id: generateId(),
        type: 'emotion-check',
        x: 68, y: 55,
        size: 'small',
        enabled: true,
        createdAt: Date.now(),
      },
      {
        id: generateId(),
        type: 'quote',
        x: 68, y: 68,
        size: 'small',
        enabled: true,
        createdAt: Date.now(),
      },
    ]
    widgets.value = defaults
    saveWidgets(widgets.value)
    return defaults
  }

  /** 获取网格布局建议 */
  function suggestLayout(): { x: number; y: number } {
    const taken = widgets.value.map(w => ({ x: w.x, y: w.y }))
    // 尝试在右侧列从上到下找空位
    const rightColumn = [
      { x: 68, y: 10 },
      { x: 68, y: 30 },
      { x: 68, y: 50 },
      { x: 68, y: 70 },
    ]
    for (const pos of rightColumn) {
      const occupied = taken.some(
        t => Math.abs(t.x - pos.x) < 5 && Math.abs(t.y - pos.y) < 5,
      )
      if (!occupied) return pos
    }
    // 默认放在右下角
    return { x: 68, y: 85 }
  }

  return {
    widgets,
    enabledWidgets,
    widgetsByType,
    customThemePacks,
    addWidget,
    removeWidget,
    updatePosition,
    updateSize,
    toggleWidget,
    setWidgetEnabled,
    setAllEnabled,
    getWidget,
    getWidgetsByType,
    setWidgetTheme,
    applyThemePackToAll,
    saveCurrentAsThemePack,
    removeThemePack,
    resetToDefault,
    suggestLayout,
  }
}
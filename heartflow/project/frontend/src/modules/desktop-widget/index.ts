// ============================================================
// 系统桌面小组件（desktop-widget）
// 三端路线：Tauri 无边框透明置顶小窗（label = 'desktop-widget'），
// 本组合式负责窗口识别 + 固定/取消固定 + 持久化偏好。
// 移动端路线：Android 桌面小组件（AppWidgetProvider）读取
// app_data_dir/widget_data.json，由 pushSystemWidgetSnapshot 写入。
//
// 持久化键：
//   desktop-widget:pinned   是否已固定到系统桌面（重启后由用户重新唤起）
// ============================================================

import { ref } from 'vue'
import { invoke } from '@tauri-apps/api/core'
import { storage } from '../../engine/storage'

const PINNED_KEY = 'desktop-widget:pinned'

/** 当前窗口是否为系统桌面小组件窗（仅 Tauri 桌面端成立） */
const isDesktopWidgetWindow = ref<boolean>(false)

/** 用户偏好：是否固定到系统桌面 */
const pinned = ref<boolean>(storage.getKV<boolean>(PINNED_KEY, false))

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

/**
 * 探测是否处于桌面小组件窗。命中时给 <html> 加 .desktop-widget-window
 * （透明背景 + 隐藏壳层滚动），并标记 isDesktopWidgetWindow。
 * web / 移动端静默失败。
 */
async function detectDesktopWidgetWindow(): Promise<void> {
  try {
    const mod = await import('@tauri-apps/api/window')
    const w = mod.getCurrentWindow()
    if (w.label === 'desktop-widget') {
      isDesktopWidgetWindow.value = true
      if (typeof document !== 'undefined') {
        document.documentElement.classList.add('desktop-widget-window')
      }
    }
  } catch {
    isDesktopWidgetWindow.value = false
  }
}

/** 固定到系统桌面：唤起（或创建）小组件窗。web/移动端返回 false。 */
async function pinToDesktop(): Promise<boolean> {
  if (!isTauriRuntime()) return false
  try {
    await invoke('show_desktop_widget')
    pinned.value = true
    storage.setKV(PINNED_KEY, true)
    return true
  } catch {
    return false
  }
}

/** 取消固定：隐藏小组件窗。 */
async function unpinFromDesktop(): Promise<void> {
  if (!isTauriRuntime()) return
  try {
    await invoke('hide_desktop_widget')
  } catch {
    /* 窗未创建，静默忽略 */
  }
  pinned.value = false
  storage.setKV(PINNED_KEY, false)
}

/** 切换固定状态，返回切换后的固定态。 */
async function togglePinned(): Promise<boolean> {
  if (pinned.value) {
    await unpinFromDesktop()
    return false
  }
  return pinToDesktop()
}

/** 小组件窗内的「关闭」按钮：隐藏窗口（Rust 侧 CloseRequested 亦转为隐藏）。 */
async function dismissWindow(): Promise<void> {
  if (!isTauriRuntime()) return
  try {
    const mod = await import('@tauri-apps/api/window')
    await mod.getCurrentWindow().hide()
  } catch {
    /* 静默忽略 */
  }
}

/** 心锚明细（清单卡 + 倒数日卡数据源） */
export interface SystemWidgetAnchor {
  title: string
  daysLeft: number
}

/** 系统小组件配色（三级级联：全局主题色 → 部件强调色 → 小组件独立配色） */
export interface SystemWidgetTheme {
  /** 卡片背景色 #RRGGBB */
  bg: string
  /** 正文色 #RRGGBB（未独立指定时按背景亮度自动推导，保证可读） */
  text: string
  /** 强调色 #RRGGBB */
  accent: string
  /** 卡片背景透明度 0..1；缺省 0.74，透出桌面壁纸（原生 Kotlin 侧合成 alpha） */
  alpha?: number
  /**
   * 柔光玻璃（超级自定义 ui:soft-glass-on，默认关）。对齐 App 内 soft-glass.ts：
   * 环境色=房间 accent 的 RGB，自适应通透度=按环境明度算出的 sheen（0.25..0.75）。
   * 原生侧据此渲染环境色径向高光覆盖层；absence/enabled=false 时旧包体零行为变化。
   */
  softGlass?: { enabled: boolean; tint: [number, number, number]; sheen: number }
}

/** 同步给 Android 系统小组件的快照结构（与各 HeartflowWidgetProvider 读取字段一一对应） */
export interface SystemWidgetSnapshot {
  quoteText: string
  quoteAuthor: string
  /** 时段智能轮换开启时显示的时段标签（如「🌅 晨间」），关闭时为空 */
  periodLabel: string
  seasonLabel: string
  seasonIcon: string
  /** 心锚标题列表（兼容旧字段，一言卡用） */
  anchorTop: string[]
  /** 心锚明细（清单卡/倒数日卡用，至多 6 条） */
  anchors: SystemWidgetAnchor[]
  /** 番茄状态文案（兼容旧字段） */
  timerStatus: string
  /** 番茄钟明细（专注卡用）；running 决定原生卡播放/暂停图标 */
  timer: { status: string; clock: string; progress: number; running: boolean }
  /** 情绪速记（情绪卡用） */
  emotion: { todayCount: number; lastMood: string }
  /** 速记便签（便签卡用） */
  note: { text: string }
  /** 四象限概览（四象限卡用，与自律工坊同一任务池） */
  quadrant: { total: number; cols: { label: string; active: number }[] }
  /** 日历热力图活跃度（42 日：6 周 × 7 天，周序在前；安卓热力图卡用，缺失时全 0） */
  activityHeatmap: number[]
  /** 原生小组件配色（缺省时 Kotlin 回落到硬编码深底冷灰，保证旧包体兼容） */
  theme?: SystemWidgetTheme
  /**
   * 桌面幕僚悬浮球形象（与 App 内镜我球同一份 carrier 投射，默认关不影响任何既有卡）。
   * form=image 时带 imageData（已降采样 dataURL）；几何形态只带 tint/glow/size/glass。
   * 原生 absence 时维持旧版「流」字圆球，旧包体零兼容负担。
   */
  companion?: {
    form: 'orb' | 'crystal' | 'flame' | 'seed' | 'image' | 'portrait'
    imageData?: string
    tint?: string
    glow?: number
    size?: number
    glass?: number
    /**
     * 气质（性格）：gentle/clingy/lively/cool/snarky/sleepy，源自 preset-jingwo
     * 的 care.temperament。原生悬浮球据此套用 HANDOFF.md 的 amp/speed/tilt/breath
     * 动效参数与色彩滤镜；缺省时原生维持默认 gentle，旧包体零兼容负担。
     */
    mood?: string
  }
  /**
   * 常驻状态条三行（超级自定义，默认关；由 ui:persistent-hud-on 门控下发）。
   * 桌面 widget 窗与 Android 悬浮球共用同一份文案：专注 / 心锚 / 情绪。
   * 原生 absence 时维持旧版单行 timer.status，零兼容负担。
   */
  /** verdict 为可选第四行；老包体只读前三行，忽略该字段 */
  hud?: { focus: string; anchor: string; emotion: string; verdict?: string }
  /**
   * 书架卡（静读天下借鉴清单 P3，默认关；由 ui:widget-shelf-on 门控下发）。
   * 至多 3 本最近在读：书名 + 进度百分比。原生 absence 时不注册该卡，
   * 旧包体零兼容负担；开关关闭时不下发本字段。
   */
  shelf?: { title: string; progress: number }[]
  updatedAt: number
}

/**
 * 推送小组件快照给系统层（Android AppWidgetProvider 读取渲染）。
 * 桌面端写入 app_data_dir 无害；web 端静默跳过。
 */
async function pushSystemWidgetSnapshot(snapshot: SystemWidgetSnapshot): Promise<void> {
  if (!isTauriRuntime()) return
  try {
    await invoke('sync_widget_data', { payload: JSON.stringify(snapshot) })
  } catch {
    /* 命令未注册（旧包体），静默忽略 */
  }
}

export function useDesktopWidget() {
  return {
    isDesktopWidgetWindow,
    pinned,
    detectDesktopWidgetWindow,
    pinToDesktop,
    unpinFromDesktop,
    togglePinned,
    dismissWindow,
    pushSystemWidgetSnapshot,
  }
}

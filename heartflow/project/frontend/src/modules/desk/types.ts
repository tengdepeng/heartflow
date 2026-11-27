// ============================================================
// 桌面收纳空间（Desk Spaces）· 类型
// 形态对齐安卓桌面文件夹 / 「游戏空间」：桌面上一个收纳图标，
// 点开是一个只装着指定房间的独立空间，进来不必在全量侧栏里翻找。
// 收纳项 = 房间图（engine/room-graph）里的房间，与应用内导航同源。
// ============================================================

/** 收纳项类型：房间（应用内导航）或系统应用（PC/安卓已装 App） */
export type DeskItemKind = 'room' | 'app'

/** 空间内单项配置（游戏空间式「常用置顶 + 备注 + 专属色」） */
export interface DeskItemConfig {
  /** 置顶：在空间内排到最前 */
  pinned?: boolean
  /** 备注：仅本空间内可见，显示在项名下方 */
  note?: string
  /** 专属色：覆盖房间/应用自带的图标色 */
  color?: string
}

/** 空间外观装扮：主色沿用 accent，壁纸用本地 CSS 渐变（零外链） */
export interface DeskSpaceLook {
  /** CSS background 值；空 = 无壁纸 */
  wallpaper?: string
  /** 宫格 / 列表 / 紧凑 */
  layout?: 'grid' | 'list' | 'compact'
}

/** 一个桌面收纳空间 */
export interface DeskSpace {
  id: string
  name: string
  /** 空间图标（emoji 字形，零资源依赖） */
  icon: string
  /** 空间强调色：进入空间后的氛围主色 */
  accent: string
  /** 收纳的房间 ID 列表（对应 RoomNode.id） */
  roomIds: string[]
  /** 收纳的系统应用 ID 列表（对应 SystemApp.id，如 `sys:<exec|package>`） */
  appIds: string[]
  /** 外观装扮（缺省 = 无壁纸 + 宫格，零行为变化） */
  look?: DeskSpaceLook
  /** 单项配置表：键 `room:<id>` / `app:<id>`（只存覆盖，不复制房间数据） */
  itemConfigs?: Record<string, DeskItemConfig>
  createdAt: number
}

/** 空间内的一个收纳项（RoomNode + 用户自定义覆盖解析后的结果，或系统应用映射） */
export interface DeskItem {
  id: string
  name: string
  icon: string
  /**
   * 超级自定义 · 图标可定制：用户在房间管理器里为该房间选定的图标（字形）。
   * 仅 kind==='room' 有值；渲染时优先于内置矢量字形。
   */
  customIcon?: string | null
  color: string
  /** 房间路由路径；系统应用无此项 */
  path?: string
  /** 项类型：决定点击行为是「跳转房间」还是「启动应用」 */
  kind: DeskItemKind
  /** 系统应用的启动目标（.lnk/.app 路径或安卓包名）；仅 kind==='app' 有值 */
  launch?: string
  /** 当前空间内的单项配置（itemsOf 注入，不是房间原数据） */
  config?: DeskItemConfig
}

/** 单项配置键：房间与系统应用 ID 可能重名，必须带类型前缀 */
export function deskItemKey(kind: DeskItemKind, id: string): string {
  return `${kind}:${id}`
}

/** 持久化键 */
export const DESK_SPACES_STORAGE_KEY = 'hf:desk:spaces'

/** 空间图标预设 */
export const DESK_ICON_PRESETS = [
  '🗂️', '🎮', '🌙', '☀️', '📚', '🍵',
  '🎧', '🧭', '🌿', '🔥', '💤', '🪐',
]

/** 空间强调色预设（沿用房间色板口径，保暗色暖琥珀） */
export const DESK_ACCENT_PRESETS = [
  '#c49a6a', '#7a9a5a', '#6a8ab0', '#b8788a', '#8aacb8', '#a0806a',
]

/** 空间壁纸预设：全部本地 CSS 渐变，零外链（宪法第 1 条本地私有） */
export const DESK_WALLPAPER_PRESETS = [
  { id: 'none', label: '无', value: '' },
  { id: 'aurora', label: '极光', value: 'radial-gradient(circle at 18% 12%, rgba(124,108,240,0.28), transparent 58%), linear-gradient(135deg, rgba(20,18,32,0.9), rgba(32,26,52,0.65))' },
  { id: 'ink', label: '墨云', value: 'radial-gradient(circle at 78% 20%, rgba(212,161,90,0.22), transparent 60%), linear-gradient(140deg, rgba(16,14,12,0.92), rgba(38,30,22,0.7))' },
  { id: 'jade', label: '青岚', value: 'radial-gradient(circle at 25% 75%, rgba(90,184,160,0.24), transparent 62%), linear-gradient(130deg, rgba(12,28,26,0.92), rgba(22,48,42,0.68))' },
  { id: 'dawn', label: '晨曦', value: 'radial-gradient(circle at 70% 80%, rgba(196,106,90,0.24), transparent 60%), linear-gradient(140deg, rgba(30,18,16,0.92), rgba(52,30,26,0.68))' },
]

/** 空间布局：宫格（默认）/ 列表 / 紧凑 */
export const DESK_LAYOUTS = [
  { id: 'grid', label: '宫格' },
  { id: 'list', label: '列表' },
  { id: 'compact', label: '紧凑' },
] as const

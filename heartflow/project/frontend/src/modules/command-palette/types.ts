// 命令面板 · 命令项类型
// 房间 / 页面 / 动作 三类统一抽象，供 CommandPalette.vue 渲染与模糊检索。

export type CommandKind = 'room' | 'page' | 'action' | 'search' | 'bookmark'

export interface CommandItem {
  /** 全局唯一 id（用于 listbox option 的 id 与 aria） */
  id: string
  kind: CommandKind
  /** 主展示名（房间名 / 页面标题 / 动作名） */
  label: string
  /** 检索用关键词（id、path、别名等），不参与展示 */
  keywords?: string
  /** 右侧辅助信息（如路由 path、快捷键），可选 */
  hint?: string
  /**
   * 房间类命令对应的房间 id（超级自定义 · 图标可定制）。
   * 传入后命令面板可在该条目前渲染 RoomGlyph（矢量字形 / 原 emoji 兜底），
   * 与星盘、侧栏树保持统一图标渲染入口。仅 room 类需要。
   */
  roomId?: string
  /** 房间原 emoji 兜底（无内置矢量字形时显示），可选 */
  icon?: string
  /**
   * 超级自定义 · 图标可定制：用户在房间管理器里为该房间选定的图标（字形）。
   * 传入后命令面板优先显示它，而非内置矢量字形 / 默认 emoji。
   */
  customIcon?: string
  /** 选中并回车 / 点击时执行 */
  run: () => void
  /** 可选：路由跳转提示（search kind 由 CommandPalette 动态注入，App.vue 统一处理） */
  routeName?: string
  routeParams?: Record<string, string>
}

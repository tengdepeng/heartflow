// 桌面收纳空间（安卓桌面文件夹 / 游戏空间式）
export { useDeskSpaces, resetDeskSpaces } from './useDeskSpaces'
export { useSystemApps } from './system-apps'
export type { SystemApp } from './system-apps'
export type {
  DeskSpace, DeskItem, DeskItemKind, DeskItemConfig, DeskSpaceLook,
} from './types'
export {
  DESK_SPACES_STORAGE_KEY,
  DESK_ICON_PRESETS,
  DESK_ACCENT_PRESETS,
  DESK_WALLPAPER_PRESETS,
  DESK_LAYOUTS,
  deskItemKey,
} from './types'
export {
  exportSpaceShare, parseSpaceShare, shareToSpaceFields,
  downloadSpaceShare, copySpaceShare, readClipboardText,
} from './share'
export type { DeskSpaceShareFormat } from './share'

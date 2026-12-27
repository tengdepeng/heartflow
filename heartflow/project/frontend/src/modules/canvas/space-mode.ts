// 4D 主体验 / 2D 屏风（旧完整工作台）模式开关。
// 设计约定（2026-12-27）：
// - 默认仍是 4D 主体验（未设置时按 four-d 处理），保证新装用户从主路由进入 4D；
// - 用户一旦从 4D 明确退出到旧版工作台 / 屏风，就持久化 legacy，
//   此后点击房间、底栏返回、系统返回都不再把用户自动拽回 4D；
// - 只有用户明确重新进入 3D 院落 / 地图 2D 时，才切回 four-d。
// 该键与 reading-3d.html 内的全局出口拦截共用同一 localStorage 键名。
export type SpaceMode = 'four-d' | 'legacy'

export const SPACE_MODE_KEY = 'heartflow:space-mode'

export function getSpaceMode(): SpaceMode {
  try {
    return window.localStorage.getItem(SPACE_MODE_KEY) === 'legacy' ? 'legacy' : 'four-d'
  } catch {
    return 'four-d'
  }
}

export function setSpaceMode(mode: SpaceMode): void {
  try {
    window.localStorage.setItem(SPACE_MODE_KEY, mode)
  } catch {
    // 存储不可用时仅本次会话不持久化，不影响导航
  }
}

export function isLegacySpaceMode(): boolean {
  return getSpaceMode() === 'legacy'
}

/** 用户明确进入 3D 院落 / 2D 地图：恢复 4D 主体验入口 */
export function rememberFourDSpaceMode(): void {
  setSpaceMode('four-d')
}

/** 用户明确退出 3D（回到屏风 / 旧版工作台）：主路由不再自动重定向 4D */
export function rememberLegacySpaceMode(): void {
  setSpaceMode('legacy')
}
// ============================================================
// 世界壳 · 导出入口
// ============================================================

export type {
  WorldShellRenderer,
  ShellContext,
  ShellRoomAnchor,
  ShellSlot,
} from './types'

export {
  registerShell,
  createShell,
  isShellRegistered,
} from './types'
export { buildShellRoomAnchors } from './rooms'

export { CourtyardShell } from './courtyard'
export { StarsShell } from './stars'
export { SolidShell } from './solid'

// 注册所有 2D 壳（各壳在自身文件中自注册；
// ocean/home-scan/video/custom 中 video/custom 为占位渐变，ocean/home-scan 待实现）
import './courtyard'
import './stars'
import './solid'
import './placeholder'

// ★ 3D 壳（courtyard-3d / stars-3d）**不再静态引入**（2026-11-25 移动端性能收口）。
//
//   动机：3D 壳依赖 three.js（three.module.js 1304KB raw / 258KB gzip）。
//   本桶被 SurfaceStage → App.vue 静态链引入首屏 ⇒ 静态 import 3D 壳会把整包 three.js
//   打进**首屏入口 chunk**（实测入口 chunk 1829KB raw / 569KB gzip，内含 three 核心符号）。
//   而 3D 壳的真实运行时入口只有 Hall3DSurface（surfaceState='hall-3d'），
//   默认态 surfaceState='screen' 时根本不渲染 ⇒ 首屏付 three.js 的钱是纯浪费。
//
//   改为：按需动态 import（Vite 自动切分为独立 chunk），首次进入 3D 面时才下载。
//   注意：动态 import 会执行 3D 壳文件末尾的 registerShell 自注册副作用。
//
//   需要直接拿 3D 壳**类**的调用方请从 './three' 导入（该入口会静态拉入 three.js）。
import { isShellRegistered } from './types'
import type { WorldShellType } from '../../types'

/**
 * 确保指定壳已注册（3D 壳按需动态加载）。
 *
 * @returns 该壳是否可用（true = 已注册，可 createShell）
 */
export async function ensureShellRegistered(kind: WorldShellType): Promise<boolean> {
  if (isShellRegistered(kind)) return true
  switch (kind) {
    case 'courtyard-3d':
      await import('./courtyard-3d')
      return true
    case 'stars-3d':
      await import('./stars-3d')
      return true
    default:
      return false
  }
}

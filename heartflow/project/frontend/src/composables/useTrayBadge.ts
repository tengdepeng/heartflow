// ============================================================
// useTrayBadge · 桌面角标显示连续学习天数
//
// 借鉴来源：多邻国 READ_APP_BADGE（Android 桌面角标连续学习天数）
// Tauri v2 Window/WebviewWindow API：
//   - Linux/macOS/iOS → window.setBadgeCount(count) 原生角标
//   - Windows        → window.setOverlayIcon(PngBytes) 覆盖小图标
//     生成红底白字的 24x24 PNG 作为 overlay，叠加在任务栏图标上
//
// 纯本地零联网。每日凌晨或学习完成时刷新。
// ============================================================

import { getCurrentWindow } from '@tauri-apps/api/window'

/** 懒加载窗口实例（全局单例） */
let _win: any = null

function getWindow(): any | null {
  if (_win) return _win
  try {
    // getCurrentWindow 是 Tauri 内置 API，无需额外 feature
    // 但纯 Web 构建（非 Tauri 运行时）会抛错，捕获之
    _win = getCurrentWindow()
    return _win
  } catch {
    return null
  }
}

/**
 * 把数字绘制到 24x24 PNG buffer（Canvas 2D → base64 → Uint8Array）。
 * 仅依赖浏览器 Canvas，零外部包。
 */
function generateBadgePng(days: number, size = 24): Uint8Array | null {
  try {
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) return null

    const label = days > 99 ? '99+' : String(days)

    // 红底圆形徽章（右上角）
    ctx.fillStyle = '#E74C3C'
    const radius = size * 0.32
    const cx = size - radius - 2
    const cy = radius + 2
    ctx.beginPath()
    ctx.arc(cx, cy, radius, 0, Math.PI * 2)
    ctx.fill()

    // 白色数字
    ctx.fillStyle = '#FFFFFF'
    const fontSize = label.length > 2 ? size * 0.28 : size * 0.38
    ctx.font = `bold ${fontSize}px system-ui, -apple-system, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, cx, cy)

    // Canvas → PNG → Uint8Array
    const png = canvas.toDataURL('image/png')
    const base64 = png.split(',')[1]
    const bin = atob(base64)
    const arr = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i)
    return arr
  } catch {
    return null
  }
}

/** 设置应用角标（跨平台封装） */
export async function setStudyStreakBadge(days: number): Promise<boolean> {
  if (!days || days <= 0) return clearBadge()

  const win = getWindow()
  if (!win) return false

  try {
    // macOS/Linux/iOS：原生角标（Tauri 2.x 官方支持）
    if (typeof (win as any).setBadgeCount === 'function') {
      await (win as any).setBadgeCount(days)
    }
    // Windows：overlay icon（setBadgeCount Windows 不支持）
    const png = generateBadgePng(days)
    if (png && typeof (win as any).setOverlayIcon === 'function') {
      await (win as any).setOverlayIcon(png)
    }
    return true
  } catch {
    return false
  }
}

/** 清除角标 */
export async function clearBadge(): Promise<boolean> {
  const win = getWindow()
  if (!win) return false
  try {
    if (typeof (win as any).setBadgeCount === 'function') {
      await (win as any).setBadgeCount(0)
    }
    if (typeof (win as any).setOverlayIcon === 'function') {
      await (win as any).setOverlayIcon(null)
    }
    return true
  } catch {
    return false
  }
}

/** 刷新角标：传入连续学习天数 */
export async function refreshStreakBadge(days: number): Promise<boolean> {
  return setStudyStreakBadge(days)
}

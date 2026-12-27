// ============================================================
// 下拉快捷开关（Android Quick Settings Tile）· 前端入口
//
// 借鉴源：DeepSeek Android Tile（台账 H1 全局快捷唤起在安卓端的补全）。
// 仅 Android WebView 生效；调用原生 `requestAddQuickTile` 弹出系统添加确认
// （Android 13+）。低版本回落为「请手动在控制中心编辑」文案，零副作用。
// ============================================================

import { safeInvoke } from '../../engine/tauri-bridge'

export interface IAddQuickTileResult {
  ok?: boolean
  alreadyAdded?: boolean
  message?: string
}

function isAndroidRuntime(): boolean {
  return typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)
}

/** 请求系统把「心流」加入下拉控制中心；返回可展示的结果文案。 */
export async function addQuickTile(): Promise<IAddQuickTileResult> {
  if (!isAndroidRuntime()) {
    return { ok: false, message: '下拉快捷开关仅安卓端可用' }
  }
  const res = await safeInvoke<IAddQuickTileResult>('plugin:heartflowWidgets|requestAddQuickTile')
  if (!res.success) {
    return { ok: false, message: '当前版本暂不支持一键添加，请下拉控制中心点「编辑」手动添加「心流」' }
  }
  return res.data ?? { ok: false }
}

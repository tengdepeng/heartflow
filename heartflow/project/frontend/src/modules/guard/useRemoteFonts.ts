// ============================================================
// 远程 webfont 出口闸（宪法第1条 本地私有 · fail-closed）
// ------------------------------------------------------------
// 背景：index.html 曾以静态 <link> 硬编码 Google Fonts
//   （fonts.googleapis.com / fonts.gstatic.com），导致**开箱即出网**——
//   每次启动请求 2 个 CSS + 数十个 woff2，离线/内网/桌面 Tauri 打包后
//   全部 ERR_NETWORK_ACCESS_DENIED，字体回落系统字体（品牌观感丢失）。
//   这违反宪法第1条「本地私有」，且真机探针已实测（见 2026-10-13 记忆）。
//
// 处置：静态 HTML 内零外链（浏览器不开箱发请求），改由本模块在运行时
//   **按用户显式授权**动态注入 <link>。与 allowExternalAI 同构但相互独立：
//   允许远程 AI ≠ 允许出网拉字体。
//
// 与 external-gate.ts 的差异：AI 闸门拦「主动发起请求」，本模块管
//   「资源加载注入」——注入发生在 <head>，故用 DOM 标记幂等，重复调用安全。
// ============================================================

import { computed, type ComputedRef } from 'vue'
import { loadSchema, storageVersion } from '@/engine/storage/core'

/** 注入到 <head> 的 link 标记（用于幂等去重与撤回） */
const LINK_MARKER = 'data-hf-remote-fonts'

/**
 * 远程字体清单（Anthropic 品牌字体 + 中文品牌字体）。
 * - Poppins / Lora：标题与正文英文
 * - Noto Serif SC：中文标题衬线（品牌灵魂）
 * - Noto Sans SC：中文正文无衬线
 */
const REMOTE_FONT_LINKS: ReadonlyArray<{ href: string; rel: 'preconnect' | 'stylesheet'; crossorigin?: boolean }> = [
  { href: 'https://fonts.googleapis.com', rel: 'preconnect' },
  { href: 'https://fonts.gstatic.com', rel: 'preconnect', crossorigin: true },
  {
    href: 'https://fonts.googleapis.com/css2?family=Lora:ital,wght@0,400;0,500;0,600;1,400&family=Playfair+Display:ital,wght@0,400;0,600;1,400&family=Poppins:wght@300;400;500;600;700&display=swap',
    rel: 'stylesheet',
  },
  {
    href: 'https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@500;600;700&family=Noto+Sans+SC:wght@400;500&display=swap',
    rel: 'stylesheet',
  },
]

/**
 * 用户是否已显式同意加载远程字体。
 * 任何异常（存储不可用等）一律回落 false（fail-closed）。
 */
export function isRemoteFontConsented(): boolean {
  try {
    const co = loadSchema().config.complianceOverride
    return co?.allowRemoteFonts === true
  } catch {
    return false
  }
}

/**
 * 授权状态的**响应式**读法（UI 层必须用这个）。
 *
 * ⚠️ 依赖读取必须写在 getter 回调体内：loadSchema() 只读普通变量
 * _schemaCache、不触碰任何 ref，Vue 依赖收集器追踪不到 → computed 首次
 * 求值后被永久缓存，storageVersion 递增也不重算，用户在宪法页改了开关
 * UI 却毫无反应。同 external-gate.ts 的既有教训（已实测踩过一次）。
 */
export function useRemoteFontConsent(): ComputedRef<boolean> {
  return computed(() => {
    void storageVersion.value // 依赖边：saveSchema 递增 → 授权变更立即反映
    return isRemoteFontConsented()
  })
}

/** 移除已注入的远程字体 link（收回外链，页面即时回落系统字体栈） */
export function removeRemoteFonts(): void {
  if (typeof document === 'undefined') return
  for (const el of Array.from(document.querySelectorAll(`link[${LINK_MARKER}]`))) {
    el.remove()
  }
}

/**
 * 按当前授权状态同步远程字体注入。
 * 幂等：重复调用不会产生重复 <link>；关闭时收回。
 *
 * @param consentedOverride 可选的授权真值。**UI 切换路径必须传入**——store 的
 *        `updateComplianceOverride` 只改内存 Pinia state、不立即落盘，此时读盘
 *        (`loadSchema`) 仍是旧值；只有调用方持有最新内存态时才能拿到真值。
 *        省略该参数时回退读盘（适用于启动路径：此时内存与磁盘一致）。
 * @returns 是否处于「已注入」状态
 */
export function syncRemoteFonts(consentedOverride?: boolean): boolean {
  if (typeof document === 'undefined') return false
  const consented = consentedOverride ?? isRemoteFontConsented()
  if (!consented) {
    removeRemoteFonts()
    return false
  }
  const head = document.head
  for (const { href, rel, crossorigin } of REMOTE_FONT_LINKS) {
    if (document.querySelector(`link[${LINK_MARKER}][href="${href}"]`)) continue
    const link = document.createElement('link')
    link.rel = rel
    link.href = href
    if (crossorigin) link.crossOrigin = 'anonymous'
    link.setAttribute(LINK_MARKER, '')
    head.appendChild(link)
  }
  return true
}
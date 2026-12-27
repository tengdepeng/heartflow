// ============================================================
// 平台抽象层
// 统一检测当前运行环境：Tauri 桌面端 / 浏览器 Web / PWA / 移动端
// ============================================================

/** 平台类型 */
export type PlatformType = 'tauri' | 'web' | 'pwa'

/** 操作系统 */
export type OSPlatform = 'windows' | 'macos' | 'linux' | 'ios' | 'android' | 'unknown'

/** 设备类型 */
export type DeviceType = 'desktop' | 'tablet' | 'mobile'

/** 平台能力接口（各端实现按需覆盖） */
export interface PlatformCapabilities {
  /** 文件系统：持久化读写 */
  fileSystem: boolean
  /** 原生文件对话框（打开/保存） */
  nativeFileDialog: boolean
  /** 原生通知 */
  nativeNotification: boolean
  /** 后台计时（页面不可见时继续运行） */
  backgroundTimer: boolean
  /** 触觉反馈 */
  hapticFeedback: boolean
  /** 原生剪贴板 */
  nativeClipboard: boolean
  /** 全局键盘快捷键 */
  globalShortcut: boolean
  /** 多窗口 */
  multiWindow: boolean
  /** 菜单栏 */
  menuBar: boolean
  /** 屏幕常亮 */
  screenKeepAwake: boolean
  /** 本地 AI 推理 */
  localAI: boolean
  /** Tauri 桥接能力：任何 @tauri-apps/* 调用前先判此，避免 Web/移动端 import 白屏 */
  tauriApi: boolean
  /** 右键/长按菜单可用（pointer:fine 设备；触屏为 false） */
  contextMenu: boolean
  /** :hover 稳定可用（hover:hover 设备；触屏为 false） */
  hover: boolean
  /** HTML5 draggable 稳定可用（pointer:fine；触屏不可靠为 false） */
  nativeDrag: boolean
}

/** 平台信息 */
export interface PlatformInfo {
  type: PlatformType
  os: OSPlatform
  device: DeviceType
  capabilities: PlatformCapabilities
  /** Tauri 版本号（仅 tauri 平台有） */
  tauriVersion?: string
  /** 是否为开发模式 */
  isDev: boolean
}

// ---- 内部检测缓存 ----
let _cached: PlatformInfo | null = null

// ---- Tauri 导入标记（动态 import，避免 web 端报错） ----
let _isTauri: boolean | null = null

/** 检测是否运行在 Tauri 环境 */
async function detectTauri(): Promise<boolean> {
  if (_isTauri !== null) return _isTauri
  // ★ 先看 Tauri v2 runtime 注入的 __TAURI_INTERNALS__：
  //   @tauri-apps/api 2.12 的 isTauri() 只读 globalThis.isTauri，未开 withGlobalTauri
  //   的 release WebView 里恒为 false ⇒ 曾把桌面端整体误判为 web（存储回落 localStorage）。
  if (isTauriRuntime()) {
    _isTauri = true
    return true
  }
  try {
    // Tauri v2 通过 @tauri-apps/api 的 check 方式
    const { isTauri } = await import('@tauri-apps/api/core')
    _isTauri = typeof isTauri === 'function' ? isTauri() : !!isTauri
    return _isTauri
  } catch {
    _isTauri = false
    return false
  }
}

/** 检测是否在独立窗口的 PWA 模式下运行 */
function detectPWA(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(display-mode: standalone)').matches
    || (window.navigator as any)?.standalone === true
}

/** 检测 OS */
function detectOS(): OSPlatform {
  if (typeof navigator === 'undefined') return 'unknown'
  const ua = navigator.userAgent
  if (ua.includes('Windows')) return 'windows'
  if (ua.includes('Mac OS')) return 'macos'
  if (ua.includes('Linux')) return 'linux'
  if (/iPhone|iPad|iPod/.test(ua)) return 'ios'
  if (/Android/.test(ua)) return 'android'
  return 'unknown'
}

/** 检测设备类型 */
function detectDevice(): DeviceType {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') return 'desktop'
  const ua = navigator.userAgent
  if (/Mobi|Android|iPhone|iPad|iPod/.test(ua)) {
    // iPadOS 13+ 不再包含 "iPad" 字样，用触摸点数和屏幕尺寸判断
    if ('maxTouchPoints' in navigator && navigator.maxTouchPoints > 1) {
      if (window.innerWidth >= 768 && window.innerHeight >= 768) {
        return 'tablet'
      }
    }
    return 'mobile'
  }
  return 'desktop'
}

/** 检测是否为精确指针 + 可悬停设备（鼠标/触控板）；触屏设备返回 false */
function detectFinePointer(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches
}

/** 获取平台能力集 */
function getCapabilities(type: PlatformType, os: OSPlatform): PlatformCapabilities {
  // 非浏览器环境（测试/SSR）统一返回最小能力集
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      fileSystem: false,
      nativeFileDialog: false,
      nativeNotification: false,
      backgroundTimer: false,
      hapticFeedback: false,
      nativeClipboard: false,
      globalShortcut: false,
      multiWindow: false,
      menuBar: false,
      screenKeepAwake: false,
      localAI: false,
      tauriApi: false,
      contextMenu: false,
      hover: false,
      nativeDrag: false,
    }
  }

  // 基础能力：所有平台都有的
  const fine = detectFinePointer()
  const base: PlatformCapabilities = {
    fileSystem: false,
    nativeFileDialog: false,
    nativeNotification: 'Notification' in window,
    backgroundTimer: false,
    hapticFeedback: false,
    nativeClipboard: false,
    globalShortcut: false,
    multiWindow: false,
    menuBar: false,
    screenKeepAwake: false,
    localAI: false,
    tauriApi: false,
    contextMenu: fine,
    hover: fine,
    nativeDrag: fine,
  }

  if (type === 'tauri') {
    return {
      ...base,
      fileSystem: true,
      nativeFileDialog: true,
      nativeNotification: true,
      backgroundTimer: true,
      hapticFeedback: os === 'ios' || os === 'android',
      nativeClipboard: true,
      globalShortcut: true,
      multiWindow: true,
      menuBar: true,
      screenKeepAwake: true,
      localAI: os === 'macos', // Apple Intelligence
      tauriApi: true,
    }
  }

  const navigatorWithStorage = navigator as Navigator & {
    storage?: { getDirectory?: () => Promise<FileSystemDirectoryHandle> }
  }
  const hasOpfs = typeof navigatorWithStorage.storage?.getDirectory === 'function'

  if (type === 'pwa') {
    return {
      ...base,
      // 沙箱文件系统：FS Access 目录授权或 OPFS 大书分块存储任一可用
      fileSystem: 'showDirectoryPicker' in window || hasOpfs,
      nativeNotification: 'Notification' in window && 'serviceWorker' in navigator,
      backgroundTimer: 'serviceWorker' in navigator,
      hapticFeedback: os === 'ios' || os === 'android',
      nativeClipboard: 'clipboard' in navigator,
      screenKeepAwake: 'wakeLock' in navigator,
    }
  }

  // web (browser)：不伪装原生能力；OPFS 可用时开放沙箱文件系统（大书分块正文）
  return {
    ...base,
    fileSystem: hasOpfs,
    nativeClipboard: 'clipboard' in navigator,
    hapticFeedback: os === 'ios' || os === 'android',
  }
}

/** 是否为开发模式 */
function detectDev(): boolean {
  if (typeof window === 'undefined') return false
  // Vite 开发服务器注入
  return import.meta.env?.DEV === true
    || window.location.hostname === 'localhost'
    || window.location.hostname === '127.0.0.1'
}

/**
 * 初始化并获取平台信息
 * 应在应用启动时调用一次，后续通过 getPlatform() 获取缓存
 */
export async function initPlatform(): Promise<PlatformInfo> {
  if (_cached) return _cached

  const isTauri = await detectTauri()
  const isPWA = !isTauri && detectPWA()
  const type: PlatformType = isTauri ? 'tauri' : isPWA ? 'pwa' : 'web'
  const os = detectOS()
  const device = detectDevice()

  _cached = {
    type,
    os,
    device,
    capabilities: getCapabilities(type, os),
    isDev: detectDev(),
  }

  return _cached
}

/** 获取已缓存平台信息（必须在 initPlatform 之后调用） */
export function getPlatform(): PlatformInfo {
  if (!_cached) {
    // 兜底：同步构造一个基础检测；Tauri runtime 已存在时直接判为 tauri，
    // 避免模块初始化顺序早于 initPlatform() 时把缓存固定成 web。
    const os = detectOS()
    const device = detectDevice()
    const type: PlatformType = isTauriRuntime() ? 'tauri' : detectPWA() ? 'pwa' : 'web'
    _cached = {
      type,
      os,
      device,
      capabilities: getCapabilities(type, os),
      isDev: detectDev(),
    }
  }
  return _cached
}

/** 便捷方法：当前是否为 Tauri 桌面端 */
export function isTauri(): boolean {
  return getPlatform().type === 'tauri'
}

/**
 * Tauri runtime 是否真的存在（确定性判定）。
 *
 * ⚠️ 不要用上面的 isTauri() 代替：它是基于 UA 的「设备形态」判断，
 * 在真实 Tauri WebView 下也可能返回 false；且 getPlatform() 依赖
 * initPlatform() 异步初始化，未 await 前可能是 web 默认值。
 * 任何「要不要调 Tauri 专属 API」的判断都应用本函数
 * （与 launcher/spaceMedia.ts 的 isTauriRuntime() 同口径）。
 */
export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

/**
 * 授权 fs 插件访问指定路径 —— **release 构建下必需**。
 *
 * ⚠️ Tauri v2 fs 插件的两层校验：capabilities 里的 `fs:allow-*` 只声明
 * 「命令可被调用」，路径是否放行由**运行时 scope** 决定。未授权路径在
 * **release 构建**下会被 `PathForbidden` 拒绝（plugin 源码中该错误分支带
 * `#[cfg(not(debug_assertions))]`）⇒ **debug 一切正常、打包后静默失败**。
 *
 * ⚠️ **dialog 选出的路径不会自动解锁 scope**（仅 macOS 的 security-scoped
 * resource 会自动解锁；Windows/Linux 必须显式 allow_directory）。因此凡是
 * 「dialog 选路径 → plugin-fs 读写」的链路，读写前必须先调本函数。
 *
 * @returns 授权成功返回 true；非 Tauri / 空路径 / 授权失败返回 false
 *          （失败不抛错：调用方应自行处理后续读写失败）
 */
export async function grantFsPath(path: string): Promise<boolean> {
  // ⚠️ 这里**不能**用上面的 isTauri()：它是基于 UA 的「设备形态」判断，
  // 在真实 Tauri WebView 下也可能返回 false。授权与否只看 Tauri runtime 是否真的
  // 存在 —— 与 launcher/spaceMedia.ts 的 isTauriRuntime() 同口径。
  if (typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window)) return false
  if (!path) return false
  try {
    const { invoke } = await import('@tauri-apps/api/core')
    await invoke('cmd_fs_grant_path', { path })
    return true
  } catch {
    return false
  }
}

/**
 * @deprecated 此函数仅表征「设备形态」（基于 UA），不参与布局决策。
 * 布局断点请用 useBreakpoint()（视口 640/1024 真源）。
 */
export function isDeviceMobile(): boolean {
  return getPlatform().device === 'mobile'
}

/**
 * @deprecated 此函数仅表征「设备形态」（基于 UA），不参与布局决策。
 * 布局断点请用 useBreakpoint()（视口 640/1024 真源）。
 */
export function isDeviceTablet(): boolean {
  return getPlatform().device === 'tablet'
}

/**
 * @deprecated 此函数仅表征「设备形态」（基于 UA），不参与布局决策。
 * 布局断点请用 useBreakpoint()（视口 640/1024 真源）。
 */
export function isDeviceDesktop(): boolean {
  return getPlatform().device === 'desktop'
}

/** 便捷方法：当前平台是否支持某能力 */
export function hasCapability(cap: keyof PlatformCapabilities): boolean {
  return getPlatform().capabilities[cap]
}

/**
 * 触发触觉反馈（振动）
 * 受宪法合规覆盖 control：当 complianceOverride.hapticFeedbackOverwrite = true 时启用。
 * 为避免 utils 层反向依赖 engine（storage），由调用方传入 enabled 标志。
 * 强度：'light' = 15ms, 'medium' = 30ms
 */
export function triggerHaptic(
  intensity: 'light' | 'medium' = 'light',
  enabled: boolean = true,
) {
  try {
    if (!enabled) return
    if (navigator.vibrate) {
      const duration = intensity === 'light' ? 15 : 30
      navigator.vibrate(duration)
    }
  } catch {
    // 静默失败：不影响用户体验
  }
}

// ============================================================
// 性能自适应 · 设备分级检测（M2）
// ============================================================
// 纯函数 + 浏览器探测分离：classifyTier 不依赖全局，便于测试注入；
// detectDeviceTier 仅在浏览器运行，SSR/测试/jsdom 安全降级。
//
// ★ 性能（2026-11-25 移动端真机实测，89 路由生产构建 + 移动端仿真）：
//   GPU 渲染器探测必须创建 WebGL 上下文，在软件渲染环境（SwiftShader /
//   无独显的虚拟机）单次实测 1092.5ms，且恰好落在首屏长任务里
//   （start=131ms dur=2069ms）⇒ 表现为「一打开就卡」。
//   两处优化，均为**可证明的等价变换**（输出值不变）：
//   ① 探测结果记忆化 —— 全进程只建一次上下文（此前每次 useAdaptiveQuality()
//      调用都新建一个，而该组合式有 3 处调用点）。
//   ② 结论不可能被探测改变时跳过探测 —— 见下方「基础档已为 low」的证明。
// ============================================================

export type DeviceTier = 'low' | 'mid' | 'high'

export interface DeviceTierInput {
  hardwareConcurrency?: number
  deviceMemory?: number
  webglRenderer?: string | null
}

/**
 * 纯函数：根据设备指标推断性能档。
 * 评分：核心数(≥8:+2 / ≥4:+1) + 内存(≥8GB:+2 / ≥4GB:+1)；
 * 软件渲染(GPU 线索)扣 2。≥4→high，≥2→mid，否则→low。
 */
export function classifyTier(input: DeviceTierInput): DeviceTier {
  const cores = input.hardwareConcurrency ?? 4
  const mem = input.deviceMemory ?? 4
  let score = 0
  if (cores >= 8) score += 2
  else if (cores >= 4) score += 1
  if (mem >= 8) score += 2
  else if (mem >= 4) score += 1

  const renderer = (input.webglRenderer ?? '').toLowerCase()
  if (renderer.includes('swiftshader') || renderer.includes('software')) score -= 2

  if (score >= 4) return 'high'
  if (score >= 2) return 'mid'
  return 'low'
}

/**
 * GPU 渲染器探测结果缓存（模块级）。
 * undefined = 尚未探测；null = 探测过但无 WebGL / 探测失败。
 */
let _gpuRendererCache: string | null | undefined = undefined

/**
 * 重置 GPU 探测缓存（供测试隔离「冷启动」场景）。
 * 生产中探测应只发生一次；测试需要验证首次探测行为时显式调用。
 */
export function resetGpuProbeCache(): void {
  _gpuRendererCache = undefined
}

/**
 * 探测 GPU 渲染器名（用于识别软件渲染）。
 *
 * 记忆化：WebGL 上下文创建代价高（软件渲染下 ~1.1s），全进程只探一次。
 * 探测完立即 loseContext 释放 GPU 资源 —— 我们只需要渲染器名这一个字符串，
 * 不留着占用移动端本就紧张的 GPU 上下文配额。
 */
function probeGpuRenderer(): string | null {
  if (_gpuRendererCache !== undefined) return _gpuRendererCache

  let webgl: string | null = null
  try {
    const canvas = document.createElement('canvas')
    const gl =
      (canvas.getContext('webgl') as WebGLRenderingContext | null) ??
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null)
    if (gl) {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info')
      webgl = dbg ? (gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) as string) : 'webgl'
    }
    // 只取渲染器名 ⇒ 立即释放上下文（失败不影响已取到的值）
    try {
      gl?.getExtension('WEBGL_lose_context')?.loseContext()
    } catch { /* 忽略 */ }
  } catch {
    webgl = null
  }

  _gpuRendererCache = webgl
  return webgl
}

/** 读取当前运行环境的设备指标（浏览器内；非浏览器降级为 mid） */
export function detectDeviceTier(): DeviceTier {
  if (typeof navigator === 'undefined' || typeof document === 'undefined') return 'mid'

  const cores = navigator.hardwareConcurrency
  const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory

  // 基础档（不含 GPU 线索）。
  const base = classifyTier({ hardwareConcurrency: cores, deviceMemory: mem })
  // ★ 等价性证明：GPU 线索只会**扣**分（软件渲染 −2），永不加分。
  //   故基础档已是 'low'（score ≤ 1）时，扣 2 后仍 ≤ −1 ⇒ 结果恒为 'low'，
  //   探测**不可能改变结论** ⇒ 跳过 WebGL 上下文创建，输出值完全不变。
  if (base === 'low') return 'low'

  const webgl = probeGpuRenderer()
  return classifyTier({ hardwareConcurrency: cores, deviceMemory: mem, webglRenderer: webgl })
}

// ============================================================
// AI 图像增强 · 可选离线模型包 manifest 契约 + 状态机（P0 · 本地私有）
// ------------------------------------------------------------
// 对应实施方案 `规划文档/未完成外部依赖功能-实施方案-2026-12-05.md` §2.3 P0：
//   manifest（模型名/版本/文件列表/校验和/支持功能）+ UI 状态机
//   （未安装 → 提示；已安装 → 可用；校验失败 → 拒绝加载）。
//
// 宪法纪律：
// - 模型文件由用户一次性放入 public/models/，应用**不内置、不联网下载**（第1条）。
// - 默认关闭：能力未就绪时三个生成类按钮禁用，三种端侧卷积不受影响。
// - 校验失败 / 推理失败一律拒绝加载，保留原图、零写入。
// - 本模块是纯数据与纯函数，零 DOM / 零 IO / 零网络，可单测。
// ============================================================

/** 生成类能力（与端侧卷积 sharpen/denoise/deblur 区分） */
export type GenerativeCapability = 'inpaint' | 'outpaint' | 'deglare'

export const GENERATIVE_CAPABILITIES: readonly GenerativeCapability[] = ['inpaint', 'outpaint', 'deglare'] as const

export function isGenerativeCapability(raw: unknown): raw is GenerativeCapability {
  return typeof raw === 'string' && (GENERATIVE_CAPABILITIES as readonly string[]).includes(raw)
}

/** manifest 里的单个模型文件条目 */
export interface ModelFileEntry {
  /** 相对模型包根目录的路径 */
  path: string
  /** 字节数（校验用，可选） */
  bytes?: number
  /** SHA-256 校验和（hex，小写） */
  sha256: string
}

/** 可选离线模型包 manifest（public/models/manifest.json 的内容契约） */
export interface AiEnhanceManifest {
  /** 契约版本，当前 1 */
  schema: 1
  /** 模型包名称 */
  name: string
  /** 模型包版本（用于升级提示） */
  version: string
  /** 推理运行时标识，仅接受白名单（不执行任意脚本） */
  runtime: 'onnxruntime-web' | 'wasm-custom'
  /** 该包支持的能力 */
  capabilities: GenerativeCapability[]
  /** 模型文件列表 */
  files: ModelFileEntry[]
  /** 模型许可说明（如实展示，不隐藏） */
  license: string
}

/** 状态机：从"未安装"到"可用"的可判定阶段 */
export type ModelReadyState =
  | 'not-installed'      // manifest.json 不存在 ⇒ 未安装
  | 'manifest-invalid'   // manifest 结构非法 / runtime 不在白名单
  | 'file-missing'       // manifest 声明的文件缺失
  | 'checksum-mismatch'  // 文件 SHA-256 不符 ⇒ 拒绝加载
  | 'ready'              // 校验通过，可用

/** 给定能力是否被该 manifest 支持 */
export function supportsCapability(m: AiEnhanceManifest | null, cap: GenerativeCapability): boolean {
  return !!m && m.capabilities.includes(cap)
}

/**
 * 校验 manifest 结构。fail-closed：任何字段缺失/类型错/未知 runtime/未知能力 ⇒ null。
 * 不信任磁盘内容——这是拒绝加载的第一道门。
 */
export function parseManifest(raw: unknown): AiEnhanceManifest | null {
  if (!raw || typeof raw !== 'object') return null
  const m = raw as Record<string, unknown>
  if (m.schema !== 1) return null
  if (typeof m.name !== 'string' || !m.name.trim()) return null
  if (typeof m.version !== 'string' || !m.version.trim()) return null
  if (m.runtime !== 'onnxruntime-web' && m.runtime !== 'wasm-custom') return null
  if (typeof m.license !== 'string' || !m.license.trim()) return null
  if (!Array.isArray(m.capabilities) || m.capabilities.length === 0) return null
  if (!m.capabilities.every(isGenerativeCapability)) return null
  if (!Array.isArray(m.files) || m.files.length === 0) return null
  const files: ModelFileEntry[] = []
  for (const f of m.files) {
    if (!f || typeof f !== 'object') return null
    const e = f as Record<string, unknown>
    if (typeof e.path !== 'string' || !e.path.trim()) return null
    if (typeof e.sha256 !== 'string' || !/^[0-9a-f]{64}$/i.test(e.sha256)) return null
    if (e.bytes !== undefined && (typeof e.bytes !== 'number' || e.bytes < 0)) return null
    files.push({ path: e.path, sha256: e.sha256.toLowerCase(), ...(e.bytes !== undefined ? { bytes: e.bytes as number } : {}) })
  }
  return {
    schema: 1, name: m.name, version: m.version, runtime: m.runtime,
    capabilities: m.capabilities as GenerativeCapability[], files, license: m.license,
  }
}

/**
 * 由磁盘实况推导就绪状态（纯函数，校验和由调用方算出传入）。
 * @param rawManifest manifest.json 原始文本；null/undefined ⇒ 未安装
 * @param checksums 由调用方按 files[].path 读取文件算出的 SHA-256（不在此模块做 IO）
 */
export function resolveReadyState(
  rawManifest: string | null | undefined,
  checksums: Record<string, string | null> = {},
): ModelReadyState {
  if (rawManifest == null || rawManifest.trim() === '') return 'not-installed'
  let parsed: AiEnhanceManifest | null
  try {
    parsed = parseManifest(JSON.parse(rawManifest))
  } catch {
    return 'manifest-invalid'
  }
  if (!parsed) return 'manifest-invalid'
  for (const f of parsed.files) {
    const actual = checksums[f.path]
    if (actual == null) return 'file-missing'
    if (actual.toLowerCase() !== f.sha256) return 'checksum-mismatch'
  }
  return 'ready'
}

/** 状态机是否允许使用该能力（只有 ready + manifest 声明支持才行） */
export function canUse(state: ModelReadyState, manifest: AiEnhanceManifest | null, cap: GenerativeCapability): boolean {
  return state === 'ready' && supportsCapability(manifest, cap)
}

/** 面向 UI 的状态说明（不暴露内部细节，不发号施令式医疗表述） */
export function stateMessage(state: ModelReadyState): string {
  switch (state) {
    case 'not-installed': return 'AI 消除/扩图/去反光需离线模型包，当前未安装（可选用三种端侧卷积增强）。'
    case 'manifest-invalid': return '模型包描述文件不合法，已拒绝加载；原图未改动。'
    case 'file-missing': return '模型包文件缺失，已拒绝加载；原图未改动。'
    case 'checksum-mismatch': return '模型包校验失败，已拒绝加载；原图未改动。'
    case 'ready': return '离线模型包已就绪（本地推理，不联网）。'
  }
}

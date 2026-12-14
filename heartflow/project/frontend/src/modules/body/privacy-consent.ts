// ============================================================
// 身体温室 · 敏感字段显式授权（#117）
// ------------------------------------------------------------
// 默认全关：不授权就不能导入，也不能导出。
// 每个字段、每个方向（import/export）独立开关；撤销即时生效。
// 全程本地 KV，不外发、不接账号。
// ============================================================

import { storage } from '../../engine/storage'
import { storageVersion } from '../../engine/storage/core'
import { PRIVACY_CONSENT_KEY } from './storage-keys'

export type SensitiveField =
  | 'weight'
  | 'bloodPressure'
  | 'cgm'
  | 'sleep'
  | 'medication'
  | 'cycle'

export type DataAction = 'import' | 'export'

export const SENSITIVE_FIELDS: readonly SensitiveField[] = [
  'weight',
  'bloodPressure',
  'cgm',
  'sleep',
  'medication',
  'cycle',
]

export const SENSITIVE_FIELD_META: Record<SensitiveField, { label: string; detail: string }> = {
  weight: { label: '体重 / 体成分', detail: '体重、体脂率等体征测量' },
  bloodPressure: { label: '血压', detail: '收缩压 / 舒张压记录' },
  cgm: { label: '持续血糖（CGM）', detail: '连续血糖监测读数' },
  sleep: { label: '睡眠', detail: '睡眠时长与分期' },
  medication: { label: '用药 / 副作用', detail: '服药记录与身体反应' },
  cycle: { label: '生理周期', detail: '周期与症状记录' },
}

export interface ConsentState {
  version: 1
  import: Record<SensitiveField, boolean>
  export: Record<SensitiveField, boolean>
  /** 最近一次授权变更时刻；null = 从未主动授权 */
  updatedAt: string | null
}

function emptyGrants(): Record<SensitiveField, boolean> {
  const out = {} as Record<SensitiveField, boolean>
  for (const field of SENSITIVE_FIELDS) out[field] = false
  return out
}

function blankConsent(): ConsentState {
  return { version: 1, import: emptyGrants(), export: emptyGrants(), updatedAt: null }
}

function normalizeGrants(raw: unknown): Record<SensitiveField, boolean> {
  const out = emptyGrants()
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  const src = raw as Record<string, unknown>
  for (const field of SENSITIVE_FIELDS) out[field] = src[field] === true
  return out
}

/** 容错归一：脏数据一律回落「未授权」，绝不因字段缺失而默认放行。 */
export function normalizeConsent(raw: unknown): ConsentState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return blankConsent()
  const s = raw as Partial<ConsentState>
  return {
    version: 1,
    import: normalizeGrants(s.import),
    export: normalizeGrants(s.export),
    updatedAt: typeof s.updatedAt === 'string' ? s.updatedAt : null,
  }
}

export function readConsent(): ConsentState {
  // 建立 Vue 响应式依赖：授权面板勾选后 setKV 会递增 storageVersion，
  // 导入面板的 computed 才能立刻解锁按钮，而不是等到页面刷新。
  void storageVersion.value
  return normalizeConsent(storage.getKV<unknown>(PRIVACY_CONSENT_KEY, null))
}

function writeConsent(next: ConsentState): ConsentState {
  storage.setKV(PRIVACY_CONSENT_KEY, next)
  return normalizeConsent(next)
}

/** 单字段开关；关闭即时生效，不影响其他字段与方向。 */
export function setFieldConsent(
  action: DataAction,
  field: SensitiveField,
  enabled: boolean,
  now = new Date().toISOString(),
): ConsentState {
  const next = readConsent()
  next[action][field] = enabled === true
  next.updatedAt = now
  return writeConsent(next)
}

/** 一键撤销；scope='all' 同时撤销导入与导出。 */
export function revokeAllConsent(
  scope: DataAction | 'all' = 'all',
  now = new Date().toISOString(),
): ConsentState {
  const next = readConsent()
  const actions: DataAction[] = scope === 'all' ? ['import', 'export'] : [scope]
  for (const action of actions) next[action] = emptyGrants()
  next.updatedAt = now
  return writeConsent(next)
}

export function hasConsent(action: DataAction, fields: readonly SensitiveField[]): boolean {
  if (fields.length === 0) return true
  const state = readConsent()
  return fields.every((field) => state[action][field] === true)
}

export class ConsentRequiredError extends Error {
  readonly action: DataAction
  readonly missing: SensitiveField[]

  constructor(action: DataAction, missing: readonly SensitiveField[]) {
    const labels = missing.map((f) => SENSITIVE_FIELD_META[f].label).join('、')
    super(`${action === 'import' ? '导入' : '导出'}身体数据前需显式授权：${labels}`)
    this.name = 'ConsentRequiredError'
    this.action = action
    this.missing = [...missing]
  }
}

/** 导入/导出的硬门禁：任一字段未授权即抛错，调用方不得绕过。 */
export function requireConsent(action: DataAction, fields: readonly SensitiveField[]): void {
  const state = readConsent()
  const missing = fields.filter((field) => state[action][field] !== true)
  if (missing.length) throw new ConsentRequiredError(action, missing)
}

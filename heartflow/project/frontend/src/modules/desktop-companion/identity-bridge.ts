// ============================================================
// 幕僚球身份桥 · 两颗球合为一颗
//
// 真源：preset-jingwo 的 AdvisorProfile（storage.advisors）。
// 旧的 `hf:desktop_companion` 只作为一次性迁移来源与兼容回退，不再是身份真源。
// 形态只存 profile.carrier —— 皮肤可无限替换，不做 sprite/beast/wisp → 几何体的
// 固定映射（那种映射会把「无边界形态」重新钉死）。
//
// 所有访问都 fail-soft：storage 不完整 / 幕僚子系统未就绪时静默退化到旧 KV，
// 绝不阻断面板渲染（与项目其他桥接器同口径）。
// ============================================================

import { storage } from '../../engine/storage'
import type { AdvisorCareState, AdvisorProfile } from '../../types/advisor'

export const COMPANION_ID = 'preset-jingwo'
const LEGACY_KEY = 'hf:desktop_companion'
const MIGRATED_KEY = 'hf:companion_care_migrated'

const DEFAULT_CARE: AdvisorCareState = {
  adopted: false,
  name: '',
  level: 1,
  xp: 0,
  satiety: 60,
  affection: 60,
  energy: 60,
  homeLevel: 0,
  lastFedDate: '',
  lastPlayDate: '',
  createdAt: '',
}

function getProfile(): AdvisorProfile | undefined {
  try {
    return storage.getAdvisors()?.find((a) => a?.id === COMPANION_ID)
  } catch {
    return undefined
  }
}

function normalize(raw: Partial<AdvisorCareState> | null | undefined): AdvisorCareState {
  return { ...DEFAULT_CARE, ...(raw ?? {}) }
}

/**
 * 读照顾状态：优先 profile.care；否则一次性迁移旧 KV 到 profile.care。
 * 旧 KV 不删除（零丢失，可随时回退），但之后一律以 profile 为准。
 */
export function readCare(): AdvisorCareState | null {
  const profile = getProfile()
  if (!profile) return null
  if (profile.care) return normalize(profile.care)

  try {
    const legacy = storage.getKV<Partial<AdvisorCareState> | null>(LEGACY_KEY, null)
    if (!legacy?.adopted) return null
    const migrated = normalize(legacy)
    profile.care = migrated
    profile.name = migrated.name || profile.name
    const advisors = storage.getAdvisors()
    const idx = advisors.findIndex((a) => a?.id === COMPANION_ID)
    if (idx >= 0) {
      advisors[idx] = profile
      storage.setAdvisors(advisors)
      storage.setKV(MIGRATED_KEY, true)
    }
    return migrated
  } catch {
    return null
  }
}

/** 写照顾状态到 preset-jingwo；称呼同步到 profile.name，形态不在此处写。 */
export function writeCare(care: AdvisorCareState): void {
  try {
    const advisors = storage.getAdvisors()
    const idx = advisors.findIndex((a) => a?.id === COMPANION_ID)
    if (idx < 0) return
    const profile = { ...advisors[idx], care: { ...care } }
    if (care.adopted && care.name.trim()) profile.name = care.name.trim()
    advisors[idx] = profile
    storage.setAdvisors(advisors)
  } catch {
    /* 幕僚存储不可用时静默降级；旧 KV 仍由调用方写入，数据不丢 */
  }
}

/** 读 preset-jingwo 的好感与互动次数，供等级派生；storage 不完整时返回 null。 */
export function readAffinity(): { affinity: number; interactions: number } | null {
  const profile = getProfile()
  if (!profile) return null
  return {
    affinity: profile.affinity ?? 0,
    interactions: profile.totalInteractions ?? 0,
  }
}

/**
 * 把一次照顾互动登记到幕僚好感（同一份 affinity）。
 * 走 store 的 recordInteraction 正规路径，保证 affinityMap 与落库一致；
 * 动态 import 避免顶层循环依赖，非应用上下文（单测）静默跳过。
 */
export function recordCareInteraction(onDone?: () => void): void {
  void import('../../stores/advisor')
    .then(({ useAdvisorStore }) => {
      useAdvisorStore().recordInteraction(COMPANION_ID, 'interact')
    })
    .catch(() => { /* 幕僚子系统不可用时静默跳过，不影响照顾玩法 */ })
    .finally(() => { onDone?.() })
}

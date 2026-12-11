// ============================================================
// 首次体验引导（超级自定义 · 沉默默认）
//
// 目的：解决「功能都在但用户找不到 = 感觉不到体验感」。
// 用户在设置里主动开启引导后，首次进首页弹出一条轻引导，
// 一次性能把最能提升体验的增强打开；跳过则只记展示、不再打扰。
//
// 纪律（宪法第二条）：
// - 总开关 ui:home-onboarding-on 默认关：旧安装用户升级零行为变化。
// - 展示标记 ui:home-onboarding-shown 持久化：只看一次，可重置。
// - 零强制：所有推荐项默认关，用户可逐项选择；跳过不开启任何东西。
// - 纯函数归一 + 模块单例 ref：可单测，组件只呈现。
// ============================================================

import { ref, type Ref } from 'vue'
import { storage } from '../../engine/storage'

export const HOME_ONBOARDING_ON_KEY = 'ui:home-onboarding-on'
export const HOME_ONBOARDING_SHOWN_KEY = 'ui:home-onboarding-shown'

/** 引导推荐的增强项：全部默认关，用户勾选才开 */
export interface OnboardingItem {
  key: string
  label: string
  hint: string
  /** 用户勾选后要写入的 KV 及值 */
  kv: { key: string; value: unknown }
}

export const ONBOARDING_ITEMS: OnboardingItem[] = [
  {
    key: 'garden',
    label: '心流花园 · 换品种',
    hint: '三株已默认展示；开启后可换品种与水墨画风',
    kv: { key: 'ui:focus-garden-plant-custom', value: true },
  },
  {
    key: 'seed-cycle',
    label: '种子库闭环',
    hint: '播种 → 专注 → 收成真流转',
    kv: { key: 'ui:garden-seed-cycle-on', value: true },
  },
  {
    key: 'positive-feedback',
    label: '正向反馈',
    hint: '完成专注后给一句鼓励',
    kv: { key: 'ui:positive-feedback', value: true },
  },
]

const enabled = ref<boolean>(storage.getKV<boolean>(HOME_ONBOARDING_ON_KEY, false) === true)
const shown = ref<boolean>(storage.getKV<boolean>(HOME_ONBOARDING_SHOWN_KEY, false) === true)

export interface IHomeOnboardingControls {
  enabled: Ref<boolean>
  shown: Ref<boolean>
  setEnabled: (on: boolean) => void
  resetShown: () => void
}

export function useHomeOnboarding(): IHomeOnboardingControls {
  function setEnabled(on: boolean): void {
    enabled.value = on === true
    storage.setKV(HOME_ONBOARDING_ON_KEY, enabled.value)
    // 重新开启时重置展示标记，让用户能再看一次（与 immersiveHint 同口径）
    if (enabled.value) {
      shown.value = false
      storage.setKV(HOME_ONBOARDING_SHOWN_KEY, false)
    }
  }
  function resetShown(): void {
    shown.value = false
    storage.setKV(HOME_ONBOARDING_SHOWN_KEY, false)
  }
  return { enabled, shown, setEnabled, resetShown }
}

/** 是否应当展示引导：开关开 + 没展示过 */
export function shouldShowOnboarding(on: boolean, hasShown: boolean): boolean {
  return on === true && hasShown !== true
}

/** 一次性消费：标记已展示并持久化 */
export function markOnboardingShown(): void {
  shown.value = true
  storage.setKV(HOME_ONBOARDING_SHOWN_KEY, true)
}

/** 应用用户勾选的增强项：逐项写 KV，返回实际开启的项 key */
export function applyOnboardingChoices(keys: string[]): string[] {
  const applied: string[] = []
  for (const item of ONBOARDING_ITEMS) {
    if (!keys.includes(item.key)) continue
    storage.setKV(item.kv.key, item.kv.value)
    applied.push(item.key)
  }
  return applied
}

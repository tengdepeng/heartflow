/**
 * 专注成功 · 水墨庆祝层开关与持久化（宪法第二条）
 *
 * - 总开关 ui:focus-celebration 默认 false：关闭时组件零 DOM、零监听副作用。
 * - 强度 ui:focus-celebration-intensity ∈ {calm, normal, vivid}，默认 normal。
 * - 模块级单例 ref：设置面板与 Home 组件共享同一份状态。
 * - 脏 KV fail-soft：非法值一律回落默认，不让组件崩。
 */

import { ref } from 'vue'
import { storage } from '../../engine/storage'

/** 总开关 KV：默认关 */
export const FOCUS_CELEBRATION_KEY = 'ui:focus-celebration'
/** 强度 KV */
export const FOCUS_CELEBRATION_INTENSITY_KEY = 'ui:focus-celebration-intensity'

export type TCelebrationIntensity = 'calm' | 'normal' | 'vivid'
export const CELEBRATION_INTENSITIES: TCelebrationIntensity[] = ['calm', 'normal', 'vivid']

function normalizeIntensity(raw: unknown): TCelebrationIntensity {
  return CELEBRATION_INTENSITIES.includes(raw as TCelebrationIntensity)
    ? raw as TCelebrationIntensity
    : 'normal'
}

function readEnabled(): boolean {
  try {
    return storage.getKV<boolean>(FOCUS_CELEBRATION_KEY, false) === true
  } catch {
    return false
  }
}

function readIntensity(): TCelebrationIntensity {
  try {
    return normalizeIntensity(storage.getKV<unknown>(FOCUS_CELEBRATION_INTENSITY_KEY, 'normal'))
  } catch {
    return 'normal'
  }
}

const enabledState = ref<boolean>(readEnabled())
const intensityState = ref<TCelebrationIntensity>(readIntensity())

/** 从 KV 重载（设置面板外部改值时调用） */
export function reloadFocusCelebration(): void {
  enabledState.value = readEnabled()
  intensityState.value = readIntensity()
}

export function setFocusCelebration(value: boolean): void {
  enabledState.value = value === true
  try {
    storage.setKV(FOCUS_CELEBRATION_KEY, enabledState.value)
  } catch {
    // fail-soft：存储不可用时保持内存态
  }
}

export function setCelebrationIntensity(value: TCelebrationIntensity): void {
  intensityState.value = normalizeIntensity(value)
  try {
    storage.setKV(FOCUS_CELEBRATION_INTENSITY_KEY, intensityState.value)
  } catch {
    // fail-soft
  }
}

/** 供组件只读消费 */
export function useFocusCelebrationSettings() {
  return {
    enabled: enabledState,
    intensity: intensityState,
    setEnabled: setFocusCelebration,
    setIntensity: setCelebrationIntensity,
    reload: reloadFocusCelebration,
  }
}

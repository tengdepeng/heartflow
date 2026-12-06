/**
 * 故事束状态层（宪法第二条：总开关默认关、零行为变化）
 *
 * - 总开关 ui:story-bundle 默认 false：关闭时面板不出现，现有房间零变化。
 * - 束数据独立 KV hf:story:bundles，与开关解耦（关掉不丢数据）。
 * - 模块级单例 ref：面板、回望、测试共享同一份状态。
 * - 脏 KV fail-soft：逐条 normalize，非法束丢弃。
 */

import { ref, type Ref } from 'vue'
import { storage } from '../../engine/storage'
import {
  normalizeBundle, removeAtomFromAll, removeBundle,
  type IStoryBundle,
} from './story-bundle'

/** 总开关 KV：默认关 */
export const STORY_BUNDLE_KEY = 'ui:story-bundle'
/** 束数据 KV：独立于开关，关闭不丢数据 */
export const STORY_BUNDLES_DATA_KEY = 'hf:story:bundles'

function readEnabled(): boolean {
  try {
    return storage.getKV<boolean>(STORY_BUNDLE_KEY, false) === true
  } catch {
    return false
  }
}

function readBundles(): IStoryBundle[] {
  let raw: unknown
  try {
    raw = storage.getKV<unknown>(STORY_BUNDLES_DATA_KEY, [])
  } catch {
    raw = []
  }
  if (!Array.isArray(raw)) return []
  return raw.map(normalizeBundle).filter((b): b is IStoryBundle => b !== null)
}

const enabledState = ref<boolean>(readEnabled())
const bundlesState = ref<IStoryBundle[]>(readBundles())

function persistBundles(): void {
  try {
    storage.setKV(STORY_BUNDLES_DATA_KEY, bundlesState.value)
  } catch {
    // 存储不可用时保持内存态，不影响本次会话
  }
}

export interface IUseStoryBundle {
  enabled: Ref<boolean>
  bundles: Ref<IStoryBundle[]>
  setEnabled: (v: boolean) => void
  addBundle: (b: IStoryBundle) => void
  updateBundle: (id: string, patch: Partial<IStoryBundle>) => void
  deleteBundle: (id: string) => void
  detachAtom: (atomId: string) => void
  reload: () => void
}

const api: IUseStoryBundle = {
  enabled: enabledState,
  bundles: bundlesState,
  setEnabled(v) {
    enabledState.value = v === true
    try { storage.setKV(STORY_BUNDLE_KEY, enabledState.value) } catch { /* 保持内存态 */ }
  },
  addBundle(b) {
    bundlesState.value = [...bundlesState.value, b]
    persistBundles()
  },
  updateBundle(id, patch) {
    const at = new Date().toISOString()
    bundlesState.value = bundlesState.value.map(b =>
      b.id === id ? { ...b, ...patch, id: b.id, updatedAt: at } : b,
    )
    persistBundles()
  },
  deleteBundle(id) {
    // 软分组铁律：只删束，原子本体不动
    bundlesState.value = removeBundle(bundlesState.value, id)
    persistBundles()
  },
  detachAtom(atomId) {
    bundlesState.value = removeAtomFromAll(bundlesState.value, atomId)
    persistBundles()
  },
  reload() {
    enabledState.value = readEnabled()
    bundlesState.value = readBundles()
  },
}

export function useStoryBundle(): IUseStoryBundle {
  return api
}

/** 测试/重置用：清空内存态与 KV */
export function resetStoryBundle(): void {
  enabledState.value = false
  bundlesState.value = []
  try {
    storage.setKV(STORY_BUNDLE_KEY, false)
    storage.setKV(STORY_BUNDLES_DATA_KEY, [])
  } catch { /* 存储不可用忽略 */ }
}

export function reloadStoryBundle(): void {
  api.reload()
}

/**
 * 「迹」总开关（宪法第二条：默认关、可关、持久化、零强制）
 *
 * 打散融合策略：迹的三件能力（故事束 / 候捕栏 / 同期回望）分散挂在现有房间，
 * 但共享这一个总开关——用户一键即可全部关闭，避免散落三个开关。
 * 各模块自己的开关仍保留（细粒度控制），此总开关是「一键总闸」。
 */

import { ref, type Ref } from 'vue'
import { storage } from '../../engine/storage'

export const TRACE_MODE_KEY = 'ui:trace-mode'

function readEnabled(): boolean {
  try {
    return storage.getKV<boolean>(TRACE_MODE_KEY, false) === true
  } catch {
    return false
  }
}

const enabledState = ref<boolean>(readEnabled())

export interface IUseTraceMode {
  enabled: Ref<boolean>
  setEnabled: (v: boolean) => void
  reload: () => void
}

const api: IUseTraceMode = {
  enabled: enabledState,
  setEnabled(v) {
    enabledState.value = v === true
    try { storage.setKV(TRACE_MODE_KEY, enabledState.value) } catch { /* 内存态保底 */ }
  },
  reload() {
    enabledState.value = readEnabled()
  },
}

export function useTraceMode(): IUseTraceMode {
  return api
}

export function resetTraceMode(): void {
  enabledState.value = false
  try { storage.setKV(TRACE_MODE_KEY, false) } catch { /* 忽略 */ }
}

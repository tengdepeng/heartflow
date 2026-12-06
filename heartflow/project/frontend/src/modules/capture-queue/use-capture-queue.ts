/**
 * 候捕栏状态层（宪法第二条：总开关默认关、零行为变化）
 *
 * - 总开关 ui:capture-queue 默认 false：关闭时候捕栏不出现，现有 /anchor 零变化。
 * - 候选数据独立 KV hf:capture:queue，关掉不丢候选。
 * - 模块级单例 ref：面板、Dock、测试共享一份队列。
 */

import { ref, type Ref } from 'vue'
import { storage } from '../../engine/storage'
import {
  dequeue, enqueue, enqueueAll, normalizeCapture, reorder,
  type ICaptureItem,
} from './capture-queue'

export const CAPTURE_QUEUE_KEY = 'ui:capture-queue'
export const CAPTURE_QUEUE_DATA_KEY = 'hf:capture:queue'

function readEnabled(): boolean {
  try {
    return storage.getKV<boolean>(CAPTURE_QUEUE_KEY, false) === true
  } catch {
    return false
  }
}

function readQueue(): ICaptureItem[] {
  let raw: unknown
  try {
    raw = storage.getKV<unknown>(CAPTURE_QUEUE_DATA_KEY, [])
  } catch {
    raw = []
  }
  if (!Array.isArray(raw)) return []
  return raw.map(normalizeCapture).filter((x): x is ICaptureItem => x !== null)
}

const enabledState = ref<boolean>(readEnabled())
const queueState = ref<ICaptureItem[]>(readQueue())

function persist(): void {
  try { storage.setKV(CAPTURE_QUEUE_DATA_KEY, queueState.value) } catch { /* 内存态保底 */ }
}

export interface IUseCaptureQueue {
  enabled: Ref<boolean>
  queue: Ref<ICaptureItem[]>
  setEnabled: (v: boolean) => void
  capture: (item: ICaptureItem) => void
  captureMany: (items: ICaptureItem[]) => void
  /** 消费：入库或丢弃都由调用方决定，这里只负责移出队列 */
  consume: (ids: string[]) => void
  move: (from: number, to: number) => void
  clear: () => void
  reload: () => void
}

const api: IUseCaptureQueue = {
  enabled: enabledState,
  queue: queueState,
  setEnabled(v) {
    enabledState.value = v === true
    try { storage.setKV(CAPTURE_QUEUE_KEY, enabledState.value) } catch { /* 内存态保底 */ }
  },
  capture(item) {
    queueState.value = enqueue(queueState.value, item)
    persist()
  },
  captureMany(items) {
    queueState.value = enqueueAll(queueState.value, items)
    persist()
  },
  consume(ids) {
    queueState.value = dequeue(queueState.value, ids)
    persist()
  },
  move(from, to) {
    queueState.value = reorder(queueState.value, from, to)
    persist()
  },
  clear() {
    queueState.value = []
    persist()
  },
  reload() {
    enabledState.value = readEnabled()
    queueState.value = readQueue()
  },
}

export function useCaptureQueue(): IUseCaptureQueue {
  return api
}

export function resetCaptureQueue(): void {
  enabledState.value = false
  queueState.value = []
  try {
    storage.setKV(CAPTURE_QUEUE_KEY, false)
    storage.setKV(CAPTURE_QUEUE_DATA_KEY, [])
  } catch { /* 存储不可用忽略 */ }
}

export function reloadCaptureQueue(): void {
  api.reload()
}

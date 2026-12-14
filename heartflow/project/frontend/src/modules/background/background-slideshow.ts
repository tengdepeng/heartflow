// ============================================================
// 背景随机轮播（宪法第一条：本地私有 · 零云端上报）
// ------------------------------------------------------------
// 在既有「单张自定义背景」之上叠加一组媒体清单：
//   - 媒体本体复用 media-blob-store（IndexedDB），本层只存 `idb:<key>` 轻量引用；
//   - 清单存 KV，与 AppConfig.background 解耦——单张背景逻辑零行为变化；
//   - 随机轮播用 Fisher-Yates 洗牌，播完一轮重洗，避免连续重复；
//   - 图片按 intervalMs 定时切换；视频走 ended 事件（渲染层驱动）。
// 纯数据层：零 DOM/IO 依赖可单测（KV / blob 后端均可注入）。
// ============================================================

import { computed, ref, watch } from 'vue'
import { storage } from '../../engine/storage'
import { IDB_PREFIX, resolveMediaSrc, setMediaBlobBackend, putMediaBlob, deleteMediaBlob, type IMediaBlobBackend } from '../settings/media-blob-store'

export const SLIDESHOW_KV = 'ui:background-slideshow'

/** 播放模式：随机洗牌 / 按清单顺序 / 按用户自定义顺序（顺序存在 slides 数组里） */
export type BackgroundPlaybackMode = 'shuffle' | 'sequential' | 'custom'

export interface BackgroundSlide {
  /** IndexedDB 媒体引用 `idb:<key>`（或旧 dataUrl 直通） */
  ref: string
  type: 'image' | 'video'
  mimeType: string
  fileName: string
  addedAt: string
}

export interface BackgroundSlideshowConfig {
  enabled: boolean
  slides: BackgroundSlide[]
  /** 图片停留时长（ms） */
  intervalMs: number
  /** 当前播放模式 */
  mode: BackgroundPlaybackMode
  /** @deprecated 兼容旧 KV；始终由 mode 派生，供历史调用方读取 */
  shuffle: boolean
  /** 视频是否静音 */
  muted: boolean
}

export const DEFAULT_SLIDESHOW: BackgroundSlideshowConfig = {
  enabled: false,
  slides: [],
  intervalMs: 8000,
  mode: 'shuffle',
  shuffle: true,
  muted: true,
}

function normalize(raw: unknown): BackgroundSlideshowConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SLIDESHOW, slides: [] }
  const c = raw as Partial<BackgroundSlideshowConfig>
  const slides = Array.isArray(c.slides)
    ? c.slides.filter((s): s is BackgroundSlide =>
        !!s && typeof s.ref === 'string' && (s.type === 'image' || s.type === 'video'))
    : []
  // 旧配置只有 shuffle：false→顺序，true→随机；新配置以 mode 为准。
  const mode: BackgroundPlaybackMode =
    c.mode === 'shuffle' || c.mode === 'sequential' || c.mode === 'custom'
      ? c.mode
      : (c.shuffle === false ? 'sequential' : 'shuffle')
  return {
    enabled: c.enabled === true,
    slides,
    intervalMs: typeof c.intervalMs === 'number' && c.intervalMs >= 2000 ? c.intervalMs : DEFAULT_SLIDESHOW.intervalMs,
    mode,
    shuffle: mode === 'shuffle',
    muted: c.muted !== false,
  }
}

let singleton: ReturnType<typeof createSlideshow> | null = null

function createSlideshow() {
  const config = ref<BackgroundSlideshowConfig>(normalize(storage.getKV(SLIDESHOW_KV, null)))
  // 播放指针不持久化：每次打开从新的一轮开始
  const index = ref(0)
  const order = ref<number[]>([])
  let persisted = true

  function persist() { persisted = false; storage.setKV(SLIDESHOW_KV, config.value) }
  watch(config, persist, { deep: true })

  const count = computed(() => config.value.slides.length)
  const active = computed(() => config.value.enabled && count.value > 0)

  /** 当前应播放的清单下标；仅 shuffle 模式走洗牌顺序 */
  const currentIndex = computed(() => {
    if (!count.value) return -1
    if (config.value.mode !== 'shuffle') return index.value % count.value
    if (order.value.length !== count.value) rebuildOrder()
    return order.value[index.value % count.value] ?? index.value % count.value
  })

  const currentSlide = computed<BackgroundSlide | null>(() => {
    const i = currentIndex.value
    return i >= 0 ? config.value.slides[i] ?? null : null
  })

  function rebuildOrder() {
    const n = count.value
    const arr = Array.from({ length: n }, (_, i) => i)
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[arr[i], arr[j]] = [arr[j], arr[i]]
    }
    order.value = arr
  }

  /** 非随机模式清空洗牌缓存，避免旧顺序残留 */
  function syncOrder() {
    if (config.value.mode === 'shuffle') rebuildOrder()
    else order.value = []
  }

  function next() {
    if (!count.value) return
    index.value += 1
    // 一轮播完：重新洗牌，避免上一轮末尾与下一轮开头相邻重复
    if (config.value.mode === 'shuffle' && index.value % count.value === 0) rebuildOrder()
  }

  function setEnabled(v: boolean) { config.value.enabled = v; syncOrder() }
  function setMode(mode: BackgroundPlaybackMode) {
    config.value.mode = mode
    config.value.shuffle = mode === 'shuffle'
    index.value = 0
    syncOrder()
  }
  /** 兼容旧调用：true→随机，false→顺序 */
  function setShuffle(v: boolean) { setMode(v ? 'shuffle' : 'sequential') }
  function setMuted(v: boolean) { config.value.muted = v }
  function setInterval(ms: number) {
    config.value.intervalMs = Math.max(2000, Math.min(60000, Math.round(ms)))
  }

  /** 自定义排序：移动清单项；当前正在播放的项移动后仍保持播放，不跳片 */
  function moveItem(from: number, to: number) {
    const slides = config.value.slides
    if (from < 0 || from >= slides.length || to < 0 || to >= slides.length || from === to) return
    const currentRef = currentSlide.value?.ref ?? null
    const [item] = slides.splice(from, 1)
    slides.splice(to, 0, item)
    const nextIdx = currentRef ? slides.findIndex((s) => s.ref === currentRef) : -1
    index.value = nextIdx >= 0 ? nextIdx : 0
    syncOrder()
  }
  function moveUp(i: number) { moveItem(i, i - 1) }
  function moveDown(i: number) { moveItem(i, i + 1) }

  async function addFiles(files: File[]): Promise<number> {
    let added = 0
    for (const file of files) {
      const type = file.type.startsWith('video/') ? 'video' : file.type.startsWith('image/') ? 'image' : null
      if (!type) continue
      const ref = await putMediaBlob(file)
      config.value.slides.push({
        ref,
        type,
        mimeType: file.type,
        fileName: file.name,
        addedAt: new Date().toISOString(),
      })
      added++
    }
    if (added) {
      syncOrder()
      index.value = 0
    }
    return added
  }

  async function removeAt(i: number) {
    const slide = config.value.slides[i]
    if (!slide) return
    config.value.slides.splice(i, 1)
    if (slide.ref.startsWith(IDB_PREFIX)) {
      try { await deleteMediaBlob(slide.ref) } catch { /* 删除失败不影响清单一致性 */ }
    }
    syncOrder()
    index.value = 0
    if (!count.value) config.value.enabled = false
  }

  async function clear() {
    const refs = config.value.slides.map(s => s.ref)
    config.value.slides = []
    config.value.enabled = false
    order.value = []
    index.value = 0
    for (const ref of refs) {
      if (!ref.startsWith(IDB_PREFIX)) continue
      try { await deleteMediaBlob(ref) } catch { /* ignore */ }
    }
  }

  /** 渲染层：把当前 slide 的 idb 引用解析成可播放 src */
  async function resolveCurrent(): Promise<{ type: 'image' | 'video'; src: string; slide: BackgroundSlide } | null> {
    const slide = currentSlide.value
    if (!slide) return null
    const src = await resolveMediaSrc(slide.ref)
    return src ? { type: slide.type, src, slide } : null
  }

  return {
    config, count, active, currentIndex, currentSlide, index,
    next, setEnabled, setMode, setShuffle, setMuted, setInterval,
    addFiles, removeAt, clear, resolveCurrent, moveItem, moveUp, moveDown, rebuildOrder,
    /** 测试用：注入内存后端 */
    _setBackend: setMediaBlobBackend,
    _isPersisted: () => persisted,
  }
}

export function useBackgroundSlideshow() {
  if (!singleton) singleton = createSlideshow()
  return singleton
}

/** 测试用重置单例 */
export function resetBackgroundSlideshowForTest() { singleton = null }

export type BackgroundSlideshowStore = ReturnType<typeof useBackgroundSlideshow>
export type { IMediaBlobBackend }

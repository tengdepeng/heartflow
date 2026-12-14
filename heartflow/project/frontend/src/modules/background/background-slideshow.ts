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
  /** 随机顺序；关闭则按清单顺序 */
  shuffle: boolean
  /** 视频是否静音 */
  muted: boolean
}

export const DEFAULT_SLIDESHOW: BackgroundSlideshowConfig = {
  enabled: false,
  slides: [],
  intervalMs: 8000,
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
  return {
    enabled: c.enabled === true,
    slides,
    intervalMs: typeof c.intervalMs === 'number' && c.intervalMs >= 2000 ? c.intervalMs : DEFAULT_SLIDESHOW.intervalMs,
    shuffle: c.shuffle !== false,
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

  /** 当前应播放的清单下标；洗牌顺序优先 */
  const currentIndex = computed(() => {
    if (!count.value) return -1
    if (!config.value.shuffle) return index.value % count.value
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

  function next() {
    if (!count.value) return
    index.value += 1
    // 一轮播完：重新洗牌，避免上一轮末尾与下一轮开头相邻重复
    if (config.value.shuffle && index.value % count.value === 0) rebuildOrder()
  }

  function setEnabled(v: boolean) { config.value.enabled = v; if (v) rebuildOrder() }
  function setShuffle(v: boolean) { config.value.shuffle = v; rebuildOrder(); index.value = 0 }
  function setMuted(v: boolean) { config.value.muted = v }
  function setInterval(ms: number) {
    config.value.intervalMs = Math.max(2000, Math.min(60000, Math.round(ms)))
  }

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
      rebuildOrder()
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
    rebuildOrder()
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
    next, setEnabled, setShuffle, setMuted, setInterval,
    addFiles, removeAt, clear, resolveCurrent, rebuildOrder,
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

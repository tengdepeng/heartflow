import { ref, watch, onMounted, onUnmounted, type Ref } from 'vue'
import { useBackgroundPreviewAudio, useBackgroundVideoSync } from '../background'
import { useVideoRateGuard } from '../background/useVideoRateGuard'
import { IDB_PREFIX, resolveMediaSrc } from './media-blob-store'

export interface PreviewBackgroundLike {
  type?: string
  dataUrl?: string | null
}

export function useSettingsVideoPreview(
  bgVideoRate: Ref<number>,
  background?: { readonly value: PreviewBackgroundLike | null | undefined } | (() => PreviewBackgroundLike | null | undefined),
) {
  // 背景音频互斥路由：进入殿堂设置时，全局背景让出声音，改由预览出声
  const { previewOwnsAudio, setPreviewOwnsAudio } = useBackgroundPreviewAudio()
  // 预览与全局背景视频实时同步（同帧进度 + 播放速度）
  const { previewFollowsGlobal, setPreviewFollows, setPreviewActive, bindPreview, unbindPreview } = useBackgroundVideoSync()
  const previewVideoRef = ref<HTMLVideoElement | null>(null)
  /** 设置页预览实际可用的资源地址：字符串直通，idb: 本地引用异步解析为 objectURL */
  const previewSrc = ref<string | null>(null)
  let resolveSeq = 0

  async function resolvePreviewSrc(): Promise<void> {
    const bg = typeof background === 'function' ? background() : background?.value
    const raw = bg && (bg.type === 'image' || bg.type === 'video') ? bg.dataUrl || '' : ''
    const seq = ++resolveSeq
    if (!raw) {
      previewSrc.value = null
      return
    }
    if (!raw.startsWith(IDB_PREFIX)) {
      previewSrc.value = raw
      return
    }
    const src = await resolveMediaSrc(raw)
    // 异步解析期间用户可能已换背景/清空：只接受最后一次请求的结果
    if (seq === resolveSeq) previewSrc.value = src
  }

  watch(
    () => {
      const bg = typeof background === 'function' ? background() : background?.value
      return bg ? `${bg.type ?? ''}|${bg.dataUrl ?? ''}` : ''
    },
    () => { void resolvePreviewSrc() },
    { immediate: true },
  )

  // 背景视频播放速度实时应用到设置页预览。
  // 此前仅 HomeBackgroundMedia 内的全局视频消费 bgVideoRate，设置页预览 <video> 无绑定，
  // 且独立播放时全局被暂停，导致拖动速度滑块毫无可见效果（「控不住」）。
  // 此处补全预览这一路：滑块变化立即生效；预览元素挂载时也写入当前速率。
  // 健壮性：部分浏览器在缓冲停顿 / seek / loop 续播后会把 playbackRate 静默复位为 1，
  // 于是「拖到多少只坚持一会又恢复正常」。故在 play/playing/canplay/loadeddata/seeked
  // 时再次强制写入，确保速度始终等于滑块设定值。
  function applyPreviewRate() {
    const v = previewVideoRef.value
    if (v && v.playbackRate !== bgVideoRate.value) {
      try { v.playbackRate = bgVideoRate.value } catch { /* 个别环境不支持 playbackRate 写入，忽略 */ }
    }
  }
  watch(bgVideoRate, applyPreviewRate)
  watch(previewVideoRef, applyPreviewRate)
  // 预览视频挂上倍速守卫（对抗 loop 续播/缓冲后浏览器静默复位 playbackRate，已抽为共享 composable）
  useVideoRateGuard(previewVideoRef, bgVideoRate)

  // 预览与全局背景视频实时同步开关
  function togglePreviewFollowsGlobal() {
    setPreviewFollows(!previewFollowsGlobal.value)
  }

  onMounted(() => {
    setPreviewOwnsAudio(true)
    bindPreview(() => previewVideoRef.value)
    // 设置页在前台时，若预览独立播放则暂停全局背景视频（藏在背后无需解码），消除双路软解卡顿
    setPreviewActive(true)
    // 入口即应用已持久化的播放速度到预览（全局视频由 HomeBackgroundMedia 同步）
    applyPreviewRate()
  })
  onUnmounted(() => {
    resolveSeq++
    setPreviewOwnsAudio(false)
    setPreviewActive(false)
    unbindPreview()
  })

  return {
    previewVideoRef,
    previewSrc,
    previewOwnsAudio,
    previewFollowsGlobal,
    togglePreviewFollowsGlobal,
  }
}

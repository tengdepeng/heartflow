// 阅读层 TTS：朗读文本、跟读高亮、进度写回、播放控制。
// tts 实例由外部注入（useReadingTts），避免 composable 内隐式依赖。
import { ref, watch, type Ref } from 'vue'
import { clearLiveHighlight, locateText, applyLiveHighlight } from '../../../engine/library/highlight'

const RATES = [0.8, 1, 1.2, 1.5] as const

export interface IReaderTtsDeps {
  article: () => { id: string }
  tts: {
    supported: { value: boolean }
    state: { value: string }
    progress: { value: { index: number; total: number } }
    sentences: { value: string[] }
    rate: { value: number }
    speak: (text: string) => void
    pause: () => void
    resume: () => void
    stop: () => void
    setRate: (rate: number) => void
  }
  api: typeof import('../../../engine/library/api')
  contentEl: Ref<HTMLElement | null>
  plainText: Ref<string>
  renderedText: Ref<string>
}

export function useArticleReaderTts(deps: IReaderTtsDeps) {
  const { tts } = deps
  /** 上次写回进度的句块下标（避免每块都写库） */
  let lastSavedChunk = -1
  /** 跟读游标：记录已朗读到的文本位置，避免重复定位同一句 */
  const liveCursor = ref(0)
  const ttsSupported = tts.supported

  /** 朗读文本：优先渲染文本（与画面一致），无正文时退回纯文本 */
  function readAloudText(): string {
    return deps.renderedText.value.trim() || deps.plainText.value.trim()
  }

  /** 跟读高亮：把当前朗读句块在正文里标出来并滚动到视野中央 */
  function syncLiveHighlight(): void {
    const el = deps.contentEl.value
    if (!el) return
    if (tts.state.value === 'idle') {
      clearLiveHighlight(el)
      liveCursor.value = 0
      return
    }
    if (tts.state.value !== 'playing') return
    const idx = tts.progress.value.index
    const chunk = tts.sentences.value[idx]
    if (!chunk) return
    const found = locateText(el, chunk, liveCursor.value)
    if (!found) return
    if (!applyLiveHighlight(el, found.start, found.end)) return
    liveCursor.value = found.end
    const mark = el.querySelector('mark[data-live="1"]') as HTMLElement | null
    if (mark && typeof mark.scrollIntoView === 'function') {
      mark.scrollIntoView({ block: 'center', behavior: 'smooth' })
    }
  }

  watch(
    () => tts.progress.value.index,
    (idx) => {
      const total = tts.progress.value.total
      if (!total) return
      if (idx - lastSavedChunk >= 10 || idx >= total) {
        lastSavedChunk = idx
        void deps.api.updateArticle(deps.article().id, {
          progress: Math.min(1, idx / total),
          readStatus: 'reading',
        })
      }
      syncLiveHighlight()
    },
  )

  watch(
    () => tts.state.value,
    () => {
      if (tts.state.value === 'idle') liveCursor.value = 0
      syncLiveHighlight()
    },
  )

  function toggleSpeak(): void {
    if (tts.state.value === 'playing') {
      tts.pause()
      return
    }
    if (tts.state.value === 'paused') {
      tts.resume()
      return
    }
    const text = readAloudText()
    if (!text) return
    liveCursor.value = 0
    tts.speak(text)
  }

  function stopSpeak(): void {
    tts.stop()
    lastSavedChunk = -1
    void deps.api.updateArticle(deps.article().id, { readStatus: 'read', progress: 1 })
  }

  function cycleRate(): void {
    const cur = tts.rate.value
    const i = RATES.indexOf(cur as (typeof RATES)[number])
    tts.setRate(RATES[(i + 1) % RATES.length])
  }

  return {
    tts,
    ttsSupported,
    RATES,
    liveCursor,
    readAloudText,
    syncLiveHighlight,
    toggleSpeak,
    stopSpeak,
    cycleRate,
  }
}

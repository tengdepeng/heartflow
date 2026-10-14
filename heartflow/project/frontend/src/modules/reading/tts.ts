// ============================================================
// 听书 · 本地 TTS 引擎（蓝图 APK 2.209 微信读书 → 阅览殿「听书」）
// 基于 Web Speech API（speechSynthesis），全程本地、无云端依赖：
//   - 长文按句切分排队朗读（规避单条 utterance 长度限制）
//   - 支持 0.5x ~ 2.0x 倍速
//   - 暂停 / 续播 / 停止
// 环境不支持（或 WebView2 无语音包）时 supported=false，UI 优雅降级。
// ============================================================

import { computed, ref } from 'vue'

export type TtsState = 'idle' | 'playing' | 'paused'

/** 朗读音色参数（INCR-504 音色库）：叠加在用户倍速之上 */
export interface TtsVoiceOptions {
  /** 音高 0.5 ~ 1.5 */
  pitch?: number
  /** 语速系数，实际 rate = 倍速 × rateScale */
  rateScale?: number
  /** 指定系统音色 URI（来自 speechSynthesis.getVoices） */
  voiceURI?: string
}

/** 单句最大长度（超出再按逗号/空格二次切分） */
const MAX_CHUNK = 180

/** 按 URI 从系统音色表里取音色（环境不支持时返回 null） */
export function resolveSystemVoice(voiceURI: string): SpeechSynthesisVoice | null {
  if (!voiceURI || typeof window === 'undefined' || !('speechSynthesis' in window)) return null
  const synth = window.speechSynthesis as SpeechSynthesis | undefined
  if (!synth || typeof synth.getVoices !== 'function') return null
  return synth.getVoices().find((v) => v.voiceURI === voiceURI) ?? null
}

/** 把整篇文本按空行切成非空段落（与沉浸阅读器同一分段口径，供读↔听定位对齐） */
export function splitParagraphs(text: string): string[] {
  return text.split(/\n+/).filter(p => p.trim())
}

/** 把单段文本切成句块：先按句末标点，再按长度二次切分 */
function splitSentences(text: string): string[] {
  const sentences = text
    .split(/(?<=[。！？!?；;.\n])/)
    .map(s => s.trim())
    .filter(Boolean)
  const chunks: string[] = []
  for (const s of sentences) {
    if (s.length <= MAX_CHUNK) {
      chunks.push(s)
      continue
    }
    // 超长句：按逗号/空格再切，仍超长则硬切
    const parts = s.split(/(?<=[，,、\s])/).filter(Boolean)
    let buf = ''
    for (const p of parts) {
      if ((buf + p).length > MAX_CHUNK && buf) {
        chunks.push(buf)
        buf = p
      } else {
        buf += p
      }
      while (buf.length > MAX_CHUNK) {
        chunks.push(buf.slice(0, MAX_CHUNK))
        buf = buf.slice(MAX_CHUNK)
      }
    }
    if (buf) chunks.push(buf)
  }
  return chunks
}

/** 段落 → 句块切分结果：chunks 与 paraOfChunk 等长，后者记录每块所属段落下标 */
export interface ChunkedText {
  chunks: string[]
  paraOfChunk: number[]
}

/** 把段落列表切成朗读句块，并记录每块所属段落（读↔听续接的定位基础） */
export function chunkParagraphs(paragraphs: string[]): ChunkedText {
  const chunks: string[] = []
  const paraOfChunk: number[] = []
  paragraphs.forEach((para, pi) => {
    for (const c of splitSentences(para)) {
      chunks.push(c)
      paraOfChunk.push(pi)
    }
  })
  return { chunks, paraOfChunk }
}

/** 把长文切成适合朗读的句块：先按句末标点，再按长度二次切分 */
export function chunkText(text: string): string[] {
  return chunkParagraphs(splitParagraphs(text)).chunks
}

/** 段落下标 → 起读句块下标（越界回落 0，从头读） */
export function chunkIndexForParagraph(paraOfChunk: number[], paraIndex: number): number {
  if (paraOfChunk.length === 0) return 0
  const target = Math.max(0, Math.floor(paraIndex))
  const i = paraOfChunk.findIndex(p => p >= target)
  return i >= 0 ? i : 0
}

/** 句块下标 → 段落下标（听→读续接，越界夹取到末段） */
export function paragraphIndexForChunk(paraOfChunk: number[], chunkIndex: number): number {
  if (paraOfChunk.length === 0) return 0
  const i = Math.max(0, Math.min(paraOfChunk.length - 1, Math.floor(chunkIndex)))
  return paraOfChunk[i] ?? 0
}

/** 段落下标 → 该段句块区间 [start, end]（含端点）；该段无句块时 end = start - 1 */
function chunkRangeForParagraph(paraOfChunk: number[], paraIndex: number): { start: number; end: number } {
  const start = chunkIndexForParagraph(paraOfChunk, paraIndex)
  if (paraOfChunk[start] !== Math.max(0, Math.floor(paraIndex))) return { start, end: start - 1 }
  let end = start
  while (end + 1 < paraOfChunk.length && paraOfChunk[end + 1] === paraOfChunk[start]) end++
  return { start, end }
}

/**
 * 段落 + 段内句块偏移 → 起读句块下标（INCR-526 句块级续接）。
 * 偏移夹取到该段末块，避免越段；该段无句块时忽略偏移，落到下一段首块。
 */
export function resolveStartChunk(paraOfChunk: number[], paraIndex: number, chunkOffset = 0): number {
  if (paraOfChunk.length === 0) return 0
  const { start, end } = chunkRangeForParagraph(paraOfChunk, paraIndex)
  if (end < start) return start
  const offset = Math.max(0, Math.floor(chunkOffset))
  return Math.min(start + offset, end)
}

/** 句块下标 → 段内偏移（该块是所属段的第几块，0 基） */
export function chunkOffsetForChunk(paraOfChunk: number[], chunkIndex: number): number {
  if (paraOfChunk.length === 0) return 0
  const i = Math.max(0, Math.min(paraOfChunk.length - 1, Math.floor(chunkIndex)))
  const para = paraOfChunk[i] ?? 0
  let start = i
  while (start - 1 >= 0 && paraOfChunk[start - 1] === para) start--
  return i - start
}

/**
 * 按句内进度裁掉已读前缀，从字符边界起读（INCR-526 词级续读，对齐 Kindle Whispersync）。
 * ratio 夹取到 [0, 0.95]；剩余不足 2 字时退回整句，避免只念残字。
 */
export function sliceFromRatio(text: string, ratio: number): string {
  const r = Math.min(0.95, Math.max(0, ratio))
  if (r <= 0 || !text) return text
  const i = Math.floor(text.length * r)
  if (text.length - i < 2) return text
  return text.slice(i)
}

/** 当前环境是否支持本地 TTS */
export function isTtsSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'
}

/**
 * 朗读单句（不排队、不管理播放状态），用于听音辨义等单点朗读。
 * 复用 isTtsSupported / resolveSystemVoice；会打断上一条 utterance，避免叠加。
 * 环境不支持或文本为空返回 false（调用方据此优雅降级）。
 */
export function speakOnce(text: string, lang = 'zh-CN', opts?: TtsVoiceOptions): boolean {
  if (!isTtsSupported() || !text.trim()) return false
  const synth = window.speechSynthesis
  synth.cancel()
  const utter = new SpeechSynthesisUtterance(text)
  utter.lang = lang
  utter.rate = opts?.rateScale ?? 1
  utter.pitch = opts?.pitch ?? 1
  const voice = opts?.voiceURI ? resolveSystemVoice(opts.voiceURI) : null
  if (voice) utter.voice = voice
  synth.speak(utter)
  return true
}

export function useReadingTts() {
  const state = ref<TtsState>('idle')
  const rate = ref(1)
  /** 当前朗读进度：第几块 / 共几块（供 UI 展示） */
  const progress = ref({ index: 0, total: 0 })
  /** 当前朗读文本切分出的句块列表（供逐句滚动跟读高亮，INCR-515） */
  const sentences = ref<string[]>([])
  /** 与 sentences 等长：每块所属段落下标（INCR-526 读↔听续接：听→读回写段落位置） */
  const paraOfChunk = ref<number[]>([])
  /** 当前句块的句内播放进度 0~1（词边界驱动，INCR-526 词级续读） */
  const chunkRatio = ref(0)

  const supported = computed(isTtsSupported)

  let chunks: string[] = []
  /** 原始句块（显示用 + 句内进度基数；首块可能被裁剪，故与实际朗读文本分开） */
  let originals: string[] = []
  let cursor = 0
  let stopped = true
  /** 被词级续读裁剪的块下标与其前缀长度（-1 表示未裁剪） */
  let trimChunk = -1
  let leadTrim = 0
  /** 当前音色参数（INCR-504）：跨句块沿用，切音色即时生效 */
  let voiceOpts: TtsVoiceOptions = {}

  function speakCurrent(): void {
    if (stopped || cursor >= chunks.length) {
      state.value = 'idle'
      progress.value = { index: chunks.length, total: chunks.length }
      return
    }
    // 从当前块（可能被词级续读裁剪）起读时，句内进度回落到该块起点
    const orig = originals[cursor]
    chunkRatio.value = cursor === trimChunk && orig?.length ? Math.min(1, leadTrim / orig.length) : 0
    const utter = new SpeechSynthesisUtterance(chunks[cursor])
    const scale = voiceOpts.rateScale ?? 1
    utter.rate = Math.min(10, Math.max(0.1, rate.value * scale))
    utter.pitch = voiceOpts.pitch ?? 1
    utter.lang = 'zh-CN'
    const voice = voiceOpts.voiceURI ? resolveSystemVoice(voiceOpts.voiceURI) : null
    if (voice) utter.voice = voice
    // 词边界 → 记录句内进度（INCR-526 词级续读；引擎不回调时保持 0，优雅降级）
    utter.onboundary = (e: SpeechSynthesisEvent) => {
      if (stopped) return
      const orig = originals[cursor] ?? ''
      if (!orig.length) return
      const base = cursor === trimChunk ? leadTrim : 0
      const pos = base + (typeof e.charIndex === 'number' ? e.charIndex : 0)
      chunkRatio.value = Math.min(1, Math.max(0, pos / orig.length))
    }
    utter.onend = () => {
      if (stopped) return
      cursor++
      progress.value = { index: cursor, total: chunks.length }
      speakCurrent()
    }
    utter.onerror = () => {
      if (stopped) return
      // 单句失败跳过，不中断整篇
      cursor++
      speakCurrent()
    }
    window.speechSynthesis.speak(utter)
  }

  /**
   * 朗读文本。可传入音色参数（INCR-504）、起读句块下标与句内进度（INCR-526 读↔听续接）。
   * startRatio > 0 时按词边界裁掉首块已读前缀，实现句内（词级）续读。
   * 空文本或不支持时返回 false。
   */
  function speak(text: string, opts?: TtsVoiceOptions, startChunk = 0, startRatio = 0): boolean {
    if (!supported.value) return false
    const { chunks: list, paraOfChunk: paras } = chunkParagraphs(splitParagraphs(text))
    if (list.length === 0) return false
    if (opts) voiceOpts = { ...voiceOpts, ...opts }
    stop()
    originals = list
    chunks = list.slice()
    paraOfChunk.value = paras
    cursor = Math.max(0, Math.min(list.length - 1, Math.floor(startChunk)))
    trimChunk = -1
    leadTrim = 0
    const r = Math.min(1, Math.max(0, startRatio))
    if (r > 0) {
      const trimmed = sliceFromRatio(list[cursor], r)
      if (trimmed !== list[cursor]) {
        leadTrim = list[cursor].length - trimmed.length
        trimChunk = cursor
        chunks[cursor] = trimmed
      }
    }
    stopped = false
    sentences.value = list
    state.value = 'playing'
    progress.value = { index: cursor, total: chunks.length }
    speakCurrent()
    return true
  }

  function pause(): void {
    if (!supported.value || state.value !== 'playing') return
    window.speechSynthesis.pause()
    state.value = 'paused'
  }

  function resume(): void {
    if (!supported.value || state.value !== 'paused') return
    window.speechSynthesis.resume()
    state.value = 'playing'
  }

  function stop(): void {
    if (!supported.value) return
    stopped = true
    window.speechSynthesis.cancel()
    state.value = 'idle'
  }

  /** 调整倍速（0.5 ~ 2.0）。播放中即时生效：从当前句块重读。 */
  function setRate(r: number): void {
    rate.value = Math.min(2, Math.max(0.5, r))
    if (state.value === 'playing' && supported.value) {
      window.speechSynthesis.cancel()
      speakCurrent()
    }
  }

  /** 切换音色（INCR-504）。播放中即时生效：从当前句块重读。 */
  function setVoice(opts: TtsVoiceOptions): void {
    voiceOpts = { ...voiceOpts, ...opts }
    if (state.value === 'playing' && supported.value) {
      window.speechSynthesis.cancel()
      speakCurrent()
    }
  }

  return { state, rate, progress, sentences, paraOfChunk, chunkRatio, supported, speak, pause, resume, stop, setRate, setVoice }
}

<template>
  <section class="srp">
    <div class="srp-head">
      <span class="srp-title">🎙 跟读评分</span>
      <span class="srp-privacy" :title="privacyNote">本地 · 不上传不落盘</span>
    </div>

    <div class="srp-target">
      <span class="srp-target-label">跟读</span>
      <q class="srp-quote" :title="shownTarget">{{ shownTarget }}</q>
      <button
        v-if="extras.length"
        type="button"
        class="srp-swap"
        aria-label="换一句跟读"
        @click="swap"
      >换一句</button>
    </div>

    <p v-if="!recSupported" class="srp-warn">当前环境不支持本地录音（需麦克风能力）。</p>

    <template v-else>
      <div class="srp-actions">
        <button
          type="button"
          class="hf-btn hf-btn--primary srp-btn"
          :class="{ 'is-recording': status === 'recording' }"
          :disabled="status === 'scoring'"
          @click="toggle"
        >{{ btnLabel }}</button>
        <span v-if="status === 'recording'" class="srp-elapsed">{{ elapsedSec }}s</span>
        <span v-if="status === 'scoring'" class="srp-scoring">正在本地评分…</span>
      </div>

      <p v-if="msg" class="srp-msg">{{ msg }}</p>

      <div v-if="result" class="srp-result" aria-live="polite">
        <div class="srp-score">
          <span class="srp-score-num">{{ result.overall }}</span>
          <span class="srp-score-grade">{{ result.grade }}</span>
        </div>

        <div class="srp-subs">
          <div v-for="s in result.subs" :key="s.key" class="srp-sub">
            <span class="srp-sub-label">{{ s.label }}</span>
            <div class="srp-sub-bar"><div class="srp-sub-fill" :style="{ width: s.score + '%' }"></div></div>
            <span class="srp-sub-num">{{ s.score }}</span>
          </div>
        </div>

        <p class="srp-metrics">
          目标 {{ result.metrics.expectedSyllables }} 音节 · 听出 {{ result.metrics.syllablePeaks }} 段
          · 发声 {{ (result.metrics.speechMs / 1000).toFixed(1) }}s
          · {{ result.metrics.meanLevelDb }} dB
        </p>

        <ul class="srp-hints">
          <li v-for="(h, i) in result.hints" :key="i">{{ h }}</li>
        </ul>
      </div>

      <p class="srp-foot">只估计节律/时长/音量，不做音素级识别；分数仅供参考。</p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { usePanelGate } from '../modules/constitution/panel-gate'
import { isRecordingSupported } from '../modules/audio-note/recorder'
import { scoreShadow, mixDownChannels } from '../modules/reading/shadow-score'
import type { IShadowScoreResult } from '../modules/reading/shadow-score'

const props = withDefaults(
  defineProps<{
    /** 目标文本（当前跟读的那一句） */
    target: string
    /** 可轮换的候选句（「换一句」用；首项通常即 target，重复会被过滤） */
    alternatives?: string[]
  }>(),
  { alternatives: () => [] },
)

// 用户点了「换一句」后选中的目标句；target 变化（开始朗读/换书）即复位
const picked = ref<string | null>(null)
watch(
  () => props.target,
  () => {
    picked.value = null
  },
)
const extras = computed(() => props.alternatives.filter((a) => a && a !== props.target))
const shownTarget = computed(() => picked.value ?? props.target)
function swap(): void {
  if (!extras.value.length) return
  const cur = picked.value ?? props.target
  const idx = extras.value.indexOf(cur)
  picked.value = extras.value[(idx + 1) % extras.value.length]
}

// 宪法第 1 条（本地私有）：录音只在 WebView 本机采集、解码、算分，零网络、零落盘。
const panelGate = usePanelGate('components/ShadowReadingPanel.vue')
const privacyNote = computed(() => panelGate.guaranteeOf(1))

const recSupported = computed(() => isRecordingSupported())

type RecPhase = 'idle' | 'recording' | 'scoring'
const status = ref<RecPhase>('idle')
const elapsedMs = ref(0)
const result = ref<IShadowScoreResult | null>(null)
const msg = ref('')

let stream: MediaStream | null = null
let recorder: MediaRecorder | null = null
let chunks: BlobPart[] = []
let startedAt = 0
let timer: ReturnType<typeof setInterval> | null = null

const elapsedSec = computed(() => (elapsedMs.value / 1000).toFixed(1))
const btnLabel = computed(() => {
  if (status.value === 'recording') return '⏹ 停止并评分'
  if (status.value === 'scoring') return '评分中…'
  return '🎙 开始跟读'
})

function pickMime(): string {
  const MR = (window as unknown as { MediaRecorder?: { isTypeSupported?: (m: string) => boolean } }).MediaRecorder
  if (typeof MR?.isTypeSupported !== 'function') return ''
  for (const m of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']) {
    try {
      if (MR.isTypeSupported(m)) return m
    } catch {
      /* 某些实现遇非法 mime 抛错，跳过 */
    }
  }
  return ''
}

function clearTimer(): void {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
}

/** 释放麦克风，避免录音结束后系统仍显示占用 */
function releaseStream(): void {
  try {
    stream?.getTracks().forEach((t) => t.stop())
  } catch {
    /* 忽略 */
  }
  stream = null
}

function toggle(): void {
  if (status.value === 'recording') void stopAndScore()
  else if (status.value === 'idle') void start()
}

async function start(): Promise<void> {
  // 内核条款门控：第 1 条恒开，这里显式校验留痕（面板门控绑定表可审）
  if (panelGate.blocked(1)) {
    msg.value = '宪法第 1 条（本地私有）门控未放行，录音未启动。'
    return
  }
  if (!recSupported.value) return
  msg.value = ''
  result.value = null
  elapsedMs.value = 0
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    const mime = pickMime()
    recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream)
    chunks = []
    recorder.ondataavailable = (e: BlobEvent) => {
      if (e.data && e.data.size > 0) chunks.push(e.data)
    }
    recorder.start()
    startedAt = Date.now()
    status.value = 'recording'
    clearTimer()
    timer = setInterval(() => {
      elapsedMs.value = Date.now() - startedAt
    }, 100)
  } catch {
    releaseStream()
    status.value = 'idle'
    msg.value = '麦克风不可用或未授权（请在系统设置里允许录音权限）'
  }
}

async function stopAndScore(): Promise<void> {
  if (!recorder || status.value !== 'recording') return
  const rec = recorder
  const blob = await new Promise<Blob>((resolve) => {
    rec.onstop = () => resolve(new Blob(chunks, { type: rec.mimeType || 'audio/webm' }))
    rec.stop()
  })
  clearTimer()
  releaseStream()
  recorder = null
  status.value = 'scoring'

  try {
    if (blob.size === 0) {
      msg.value = '没录到音频，再试一次。'
      status.value = 'idle'
      return
    }
    const AC =
      (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext })
        .AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) {
      msg.value = '当前环境无法解析音频。'
      status.value = 'idle'
      return
    }
    const ctx = new AC()
    const ab = await blob.arrayBuffer()
    const audio = await ctx.decodeAudioData(ab)
    const chans: Float32Array[] = []
    for (let c = 0; c < audio.numberOfChannels; c++) chans.push(audio.getChannelData(c))
    const mono = mixDownChannels(chans, audio.length)
    result.value = scoreShadow(shownTarget.value, mono, audio.sampleRate)
    try {
      await ctx.close()
    } catch {
      /* 忽略关闭失败 */
    }
  } catch {
    msg.value = '音频解析失败，再读一次试试。'
  }
  status.value = 'idle'
}

onBeforeUnmount(() => {
  clearTimer()
  try {
    if (recorder && status.value === 'recording') recorder.stop()
  } catch {
    /* 忽略 */
  }
  releaseStream()
})
</script>

<style scoped>
.srp {
  margin-top: var(--hf-s-sm, 8px);
  padding: 10px 12px;
  border-radius: 14px;
  background: rgba(47, 42, 36, 0.035);
  border: 1px solid rgba(47, 42, 36, 0.08);
}
.srp-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
  margin-bottom: 6px;
}
.srp-title { font-size: var(--hf-f-xs); color: #332d26; letter-spacing: 0.04em; font-weight: 600; }
.srp-privacy { font-size: var(--hf-f-micro); color: rgba(47, 42, 36, 0.5); }
.srp-target {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 0 0 8px;
}
.srp-target-label {
  flex: 0 0 auto;
  padding-top: 5px;
  font-size: 11px;
  color: rgba(47, 42, 36, 0.5);
  line-height: 1.4;
}
.srp-quote {
  flex: 1 1 auto;
  min-width: 0;
  margin: 0;
  padding: 5px 10px;
  border-radius: 10px;
  background: rgba(196, 106, 90, 0.08);
  color: #2f2a24;
  font-size: 12px;
  line-height: 1.55;
  quotes: none;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}
.srp-quote::before,
.srp-quote::after { content: none; }
.srp-swap {
  flex: 0 0 auto;
  padding: 5px 8px;
  border: 1px solid rgba(47, 42, 36, 0.14);
  border-radius: 8px;
  background: transparent;
  color: #6b5f52;
  font: inherit;
  font-size: 11px;
  cursor: pointer;
  white-space: nowrap;
}
.srp-swap:hover { background: rgba(47, 42, 36, 0.06); color: #2f2a24; }
.srp-warn { margin: 0; font-size: var(--hf-f-xs); color: rgba(47, 42, 36, 0.55); }
.srp-actions { display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap; }
.srp-btn { min-height: 36px; padding: 8px 14px; }
.srp-btn.is-recording { background: rgba(var(--danger-rgb), 0.16); }
.srp-elapsed { font-size: var(--hf-f-xs); color: rgba(47, 42, 36, 0.62); font-variant-numeric: tabular-nums; }
.srp-scoring { font-size: var(--hf-f-xs); color: rgba(47, 42, 36, 0.52); }
.srp-msg { margin: var(--hf-s-xs) 0 0; font-size: var(--hf-f-xs); color: #8a5a00; }
.srp-result { margin-top: var(--hf-s-sm); }
.srp-score { display: flex; align-items: baseline; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-xs); }
.srp-score-num { font-size: 26px; line-height: 1; color: #a34c3e; font-variant-numeric: tabular-nums; }
.srp-score-grade { font-size: var(--hf-f-xs); color: rgba(47, 42, 36, 0.62); }
.srp-subs { display: flex; flex-direction: column; gap: 4px; margin-bottom: var(--hf-s-xs); }
.srp-sub { display: flex; align-items: center; gap: var(--hf-s-xs); }
.srp-sub-label { flex: 0 0 32px; font-size: var(--hf-f-micro); color: rgba(47, 42, 36, 0.52); }
.srp-sub-bar { flex: 1; height: 6px; border-radius: 3px; background: rgba(47, 42, 36, 0.1); overflow: hidden; }
.srp-sub-fill { height: 100%; border-radius: 3px; background: rgba(196, 106, 90, 0.8); }
.srp-sub-num { flex: 0 0 28px; text-align: right; font-size: var(--hf-f-micro); color: rgba(47, 42, 36, 0.62); font-variant-numeric: tabular-nums; }
.srp-metrics { margin: 0 0 var(--hf-s-xs); font-size: var(--hf-f-micro); color: rgba(47, 42, 36, 0.52); }
.srp-hints { margin: 0; padding-left: var(--hf-s-md); }
.srp-hints li { font-size: var(--hf-f-xs); color: rgba(47, 42, 36, 0.7); line-height: 1.7; }
.srp-foot { margin: var(--hf-s-xs) 0 0; font-size: var(--hf-f-micro); color: rgba(47, 42, 36, 0.46); }
</style>

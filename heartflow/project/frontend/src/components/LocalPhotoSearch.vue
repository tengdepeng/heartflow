<template>
  <div class="ls-panel" data-test="ls-panel">
    <div class="fg-head">
      <span class="pd-block-label">本地检索</span>
      <label class="fg-toggle">
        <input type="checkbox" data-test="ls-toggle" :checked="data.enabled" @change="onToggle" />
        启用多字段检索
      </label>
    </div>
    <p class="fg-note">索引只存本机；关闭时不影响原有筛选。命中理由逐字段列出，可核对。</p>

    <template v-if="data.enabled">
      <div class="ls-controls">
        <input v-model="query" class="pd-input pd-caption" data-test="ls-query"
          placeholder="搜说明、标签、图内文字、地点…" @keyup.enter="onSearch" />
        <button
          class="pd-btn pd-mini"
          type="button"
          data-test="ls-voice-toggle"
          :disabled="!voiceGate.allowed"
          :title="voiceGateText"
          @click="onVoiceToggle"
        >{{ voiceListening ? '停止语音' : '语音输入' }}</button>
        <button class="pd-btn pd-mini" data-test="ls-search" @click="onSearch">搜索</button>
        <button class="pd-btn pd-mini" data-test="ls-rebuild" @click="onRebuild">重建索引</button>
        <button class="pd-btn pd-mini" data-test="ls-ocr" :disabled="ocrRunning" @click="onOcr">
          {{ ocrRunning ? '识别中…' : '识别图中文字' }}
        </button>
      </div>
      <!-- C4：属性多选（勾选后作为检索硬条件；不勾选时行为完全不变） -->
      <div class="ls-attrs" data-test="ls-attr">
        <div v-for="g in attrGroups" :key="g.key" class="ls-attr-group">
          <span class="ls-attr-label">{{ attrLabels[g.key] }}</span>
          <label v-for="value in g.values" :key="value" class="ls-attr-chip">
            <input
              type="checkbox"
              :data-test="`ls-attr-${value}`"
              :checked="selectedAttrs.includes(value)"
              @change="toggleAttr(value)"
            />
            {{ value }}
          </label>
        </div>
      </div>
      <p class="fg-note" data-test="ls-voice-status">{{ voiceStatus }}</p>
      <p v-if="!voiceGate.allowed" class="fg-note" data-test="ls-voice-gate">{{ voiceGateText }}</p>
      <p class="fg-note">图内文字需在设置中开启本地 OCR（默认关）；识别只在机器上进行。</p>
      <p v-if="report" class="fg-report" data-test="ls-report">{{ report }}</p>
      <p v-if="!results.length" class="fg-empty" data-test="ls-empty">
        {{ query.trim() ? '没有命中。' : `索引 ${data.docs.length} 张照片，输入关键词开始搜索。` }}
      </p>
      <div v-for="hit in results" :key="hit.key" class="ls-hit" data-test="ls-hit">
        <img :src="thumbOf(hit.key)" :alt="hit.key" />
        <div class="ls-hit-body">
          <div class="ls-hit-top">
            <b>{{ hit.key }}</b><span>评分 {{ hit.score }}</span>
          </div>
          <div class="ls-reasons" data-test="ls-reasons">
            <span v-for="(r, i) in hit.reasons" :key="i" class="ls-reason">{{ r }}</span>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  loadPhotoSearch,
  setPhotoSearchEnabled,
  rebuildFromEntries,
  searchPhotoIndex,
  type PhotoSearchData,
  type PhotoSearchHit,
} from '../modules/anchor/photo-search-index'
import { recognizePhotosIntoIndex } from '../modules/anchor/photo-ocr'
import {
  ATTR_GROUPS,
  ATTR_GROUP_LABELS,
  type AttrGroup,
} from '../modules/anchor/photo-attributes'
import { storageVersion } from '../engine/storage/core'
import { useExternalAIConsent } from '../engine/ai/external-gate'
import { useVoiceInput, VOICE_GATE_MESSAGE } from '../modules/mirror/voice-input'
import {
  loadPhotoVoiceSearch,
  transcriptToQuery,
  voiceSearchGate,
  type PhotoVoiceSearchData,
} from '../modules/anchor/photo-voice-search'

const props = defineProps<{
  entries: Array<{
    date: string
    captions: string[]
    tags?: string[][]
    caption?: string
    albumId?: string
    images: string[]
    thumbs: string[]
  }>
  albums: Array<{ id: string; name: string }>
}>()

const data = ref<PhotoSearchData>(loadPhotoSearch())
const query = ref('')
const results = ref<PhotoSearchHit[]>([])
const report = ref('')
const ocrRunning = ref(false)
const selectedAttrs = ref<string[]>([])
const attrGroups = (Object.keys(ATTR_GROUPS) as AttrGroup[]).map(key => ({
  key,
  values: ATTR_GROUPS[key],
}))
const attrLabels = ATTR_GROUP_LABELS

function toggleAttr(value: string): void {
  selectedAttrs.value = selectedAttrs.value.includes(value)
    ? selectedAttrs.value.filter(a => a !== value)
    : [...selectedAttrs.value, value]
}

// ---- C5 语音搜索：默认关 + 出口闸 fail-closed；转写只回填 query，不自动搜索 ----
const voicePrefs = ref<PhotoVoiceSearchData>(loadPhotoVoiceSearch())
const consented = useExternalAIConsent()
const voice = useVoiceInput()
const voiceStatus = ref('')
const voiceListening = computed(() => voice.isListening.value === true)
const voiceGate = computed(() => voiceSearchGate({
  enabled: voicePrefs.value.enabled === true,
  consented: consented.value === true,
  supported: voice.isSupported.value === true,
}))
const voiceGateText = computed(() => {
  if (voiceGate.value.reason === 'off') return '语音搜索默认关闭，请在照片日记里开启后再使用。'
  if (voiceGate.value.reason === 'no-consent') return VOICE_GATE_MESSAGE
  if (voiceGate.value.reason === 'unsupported') return '浏览器不支持语音识别，请用文本输入。'
  return '语音识别可用（需出口闸同意，识别服务由浏览器提供）'
})

watch(storageVersion, () => { voicePrefs.value = loadPhotoVoiceSearch() })
watch(consented, (value) => {
  if (value === true || !voiceListening.value) return
  const text = voice.stop()
  query.value = transcriptToQuery(text)
  voiceStatus.value = '出口闸已关闭，语音识别已停止；请确认检索词后手动搜索。'
})
watch(() => voicePrefs.value.enabled, (enabled) => {
  if (enabled || !voiceListening.value) return
  const text = voice.stop()
  query.value = transcriptToQuery(text)
  voiceStatus.value = '语音搜索已关闭；请确认检索词后手动搜索。'
})

function onVoiceToggle(): void {
  if (!voiceGate.value.allowed) {
    voiceStatus.value = voiceGateText.value
    return
  }
  if (voiceListening.value) {
    const text = voice.stop()
    query.value = transcriptToQuery(text)
    voiceStatus.value = query.value ? '已回填检索词，请确认后点搜索。' : '未识别到有效内容，请用文本输入。'
    return
  }
  voiceStatus.value = voice.start() ? '正在聆听…再次点击停止。' : '语音启动失败，请用文本输入。'
}

const thumbs = computed(() => {
  const m = new Map<string, string>()
  for (const e of props.entries) {
    for (let i = 0; i < e.images.length; i++) m.set(`${e.date}#${i}`, e.thumbs[i] || e.images[i])
  }
  return m
})
function thumbOf(key: string) { return thumbs.value.get(key) ?? '' }

function onToggle(e: Event) {
  data.value = setPhotoSearchEnabled((e.target as HTMLInputElement).checked)
  results.value = []
  report.value = ''
  if (data.value.enabled) onRebuild()
}

function onRebuild() {
  data.value = rebuildFromEntries(props.entries, props.albums)
  report.value = `索引已更新：${data.value.docs.length} 张照片。`
}

function onSearch() {
  if (!data.value.enabled) return
  results.value = searchPhotoIndex(query.value, data.value, selectedAttrs.value)
  report.value = `命中 ${results.value.length} 张。`
}

async function onOcr() {
  if (!data.value.enabled) return
  ocrRunning.value = true
  report.value = ''
  try {
    const items = props.entries.flatMap(e =>
      e.images.map((dataUrl, i) => ({ key: `${e.date}#${i}`, dataUrl })),
    )
    const r = await recognizePhotosIntoIndex(items)
    data.value = loadPhotoSearch()
    report.value = `OCR 完成：成功 ${r.ok}、失败 ${r.failed}${r.errors.length ? `（${r.errors[0]}）` : ''}。`
  } finally {
    ocrRunning.value = false
  }
}
</script>

<style scoped>
.ls-panel { margin-top: 12px; padding: var(--hf-s-sm) var(--hf-s-md); border: 1px solid var(--hf-border, rgba(255,255,255,0.12)); border-radius: var(--hf-r-md); }
.ls-controls { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-top: 10px; }
.ls-attrs { display: grid; gap: 6px; margin-top: 10px; }
.ls-attr-group { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.ls-attr-label { font-size: 0.72rem; color: var(--text-secondary, #bbb); min-width: 30px; }
.ls-attr-chip { display: inline-flex; align-items: center; gap: 3px; font-size: 0.7rem; color: var(--text-secondary, #bbb); }
.ls-attr-chip input { accent-color: var(--accent, #7dd3c0); }
.ls-hit { display: flex; gap: 10px; align-items: center; margin-top: 8px; padding: 6px; border: 1px solid var(--hf-border, rgba(255,255,255,0.1)); border-radius: 8px; }
.ls-hit img { width: 44px; height: 44px; object-fit: cover; border-radius: 6px; }
.ls-hit-body { flex: 1; min-width: 0; }
.ls-hit-top { display: flex; justify-content: space-between; font-size: 0.74rem; color: var(--text-primary, #eee); gap: 8px; }
.ls-hit-top span { color: var(--hf-text-muted, #9a9a9a); }
.ls-reasons { display: flex; gap: 4px; flex-wrap: wrap; margin-top: 4px; }
.ls-reason { font-size: var(--hf-f-micro); padding: 1px 5px; border-radius: 4px; background: var(--bg-surface, rgba(255,255,255,0.06)); color: var(--text-secondary, #bbb); }
</style>

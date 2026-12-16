<template>
  <div class="se" data-test="se-panel">
    <label class="se-toggle">
      <input type="checkbox" data-test="se-toggle" :checked="settings.enabled" @change="onToggle" />
      回忆故事页 / 影片导出（默认关）
    </label>

    <p v-if="!settings.enabled" class="se-hint" data-test="se-hint">
      默认关闭。开启前不产生任何导出文件，也不写入本功能的配置。
    </p>

    <template v-else>
      <p class="se-hint" data-test="se-hint">
        全部在本机完成：HTML 故事页为自包含单文件（照片内嵌、零外链）；WebM 为静默影片，配乐请用 HTML 故事页。
      </p>

      <div class="se-section">
        <span class="se-label">照片来源</span>
        <div class="se-row">
          <button v-for="s in sources" :key="s.id" class="se-filter"
            :class="{ active: source === s.id }" :data-test="`se-source-${s.id}`"
            @click="source = s.id">{{ s.label }}</button>
        </div>
      </div>

      <div class="se-section">
        <span class="se-label">标题</span>
        <input type="text" class="se-input" data-test="se-title" placeholder="我的回忆"
          :value="settings.title" @input="onTitle" />
      </div>

      <div class="se-section">
        <span class="se-label">音乐</span>
        <div class="se-row">
          <button v-for="m in musics" :key="m.id" class="se-filter"
            :class="{ active: settings.music === m.id }" :data-test="`se-music-${m.id}`"
            @click="onMusic(m.id)">{{ m.label }}</button>
        </div>
        <template v-if="settings.music === 'custom'">
          <input type="file" accept="audio/*" class="se-upload" data-test="se-audio-upload"
            @change="onAudioUpload" />
          <p class="se-hint">音频本体只存本机库，配置里只有引用；导出故事页时才内嵌进 HTML。</p>
        </template>
        <p v-else-if="settings.music === 'synth'" class="se-hint">
          端侧 Web Audio 实时合成柔和和弦，不内嵌音频文件、不联网。浏览器需用户点「播放配乐」后才会出声。
        </p>
      </div>

      <div class="se-section se-actions">
        <button class="hf-btn" data-test="se-export-html" :disabled="!slideCount" @click="onExportHtml">导出 HTML 故事页</button>
        <button class="hf-btn" data-test="se-export-webm" :disabled="!slideCount || !webm.supported || recording"
          @click="onExportWebM">导出静默 WebM</button>
      </div>
      <p class="se-hint" data-test="se-webm-hint">{{ webm.supported ? 'WebM 为静默影片；配乐请用 HTML 故事页。' : webm.reason }}</p>
      <p v-if="status" class="se-status" data-test="se-status">{{ status }}</p>
      <p v-if="error" class="se-error" data-test="se-error">{{ error }}</p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { trackStorage } from '../engine/storage'
import type { PhotoEntry } from '../modules/anchor/photo-diary'
import { buildSlideshowPlaylist, type TPhotoSlideSource } from '../modules/anchor/photo-diary-analytics'
import { IDB_PREFIX, putMediaBlob } from '../modules/settings/media-blob-store'
import type { StoryMusic } from '../modules/anchor/photo-story-export'
import {
  loadStoryConfig,
  setStoryEnabled,
  setStoryTitle,
  setStoryMusic,
  setStoryAudioRef,
  slidesFromPlaylist,
  probeWebMCapability,
  exportStoryHtmlFromConfig,
  recordStoryWebM,
  downloadWebM,
} from '../modules/anchor/photo-story-export-browser'

const props = defineProps<{ entries: PhotoEntry[] }>()

// computed getter 内建 storageVersion 依赖边，保证配置写入后 UI 刷新
const settings = computed(() => { trackStorage(); return loadStoryConfig() })

type TSource = 'corridor' | 'favorites' | 'daily'
const sources: Array<{ id: TSource; label: string }> = [
  { id: 'corridor', label: '长廊' },
  { id: 'favorites', label: '收藏' },
  { id: 'daily', label: '每日一瞬' },
]
const musics: Array<{ id: StoryMusic; label: string }> = [
  { id: 'none', label: '静默' },
  { id: 'synth', label: '端侧合成' },
  { id: 'custom', label: '我的音乐' },
]
const source = ref<TSource>('corridor')
const status = ref('')
const error = ref('')
const recording = ref(false)

/** 复用幻灯片 playlist 数据源，与 PhotoSlideshowOverlay 看到的图一致 */
const slides = computed(() => {
  const playlist = buildSlideshowPlaylist(props.entries ?? [], source.value as TPhotoSlideSource)
  return slidesFromPlaylist(playlist, 4)
})
const slideCount = computed(() => slides.value.length)

const webm = ref(probeWebMCapability())
onMounted(() => { webm.value = probeWebMCapability() })

function onToggle(e: Event): void {
  setStoryEnabled((e.target as HTMLInputElement).checked)
  status.value = ''
  error.value = ''
}
function onTitle(e: Event): void {
  setStoryTitle((e.target as HTMLInputElement).value)
}
function onMusic(m: StoryMusic): void {
  setStoryMusic(m)
  error.value = ''
}
async function onAudioUpload(e: Event): Promise<void> {
  error.value = ''
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file || !file.type.startsWith('audio/')) {
    error.value = '请选择音频文件'
    return
  }
  try {
    const ref = await putMediaBlob(file)
    if (!ref.startsWith(IDB_PREFIX)) throw new Error('bad ref')
    setStoryAudioRef(ref)
    status.value = '音频已存入本机库（仅存引用）。'
  } catch {
    error.value = '音频保存失败，请重试'
  } finally {
    input.value = ''
  }
}
async function onExportHtml(): Promise<void> {
  status.value = ''
  error.value = ''
  if (!slideCount.value) { error.value = '当前来源没有可导出的照片。'; return }
  const ok = await exportStoryHtmlFromConfig(slides.value, settings.value, 'heartflow-story.html')
  if (ok) status.value = `已生成 HTML 故事页（${slideCount.value} 张照片，自包含单文件）。`
  else error.value = '导出失败：没有可用照片。'
}
async function onExportWebM(): Promise<void> {
  status.value = ''
  error.value = ''
  if (!webm.value.supported) { error.value = webm.value.reason; return }
  if (!slideCount.value) { error.value = '当前来源没有可导出的照片。'; return }
  recording.value = true
  try {
    const result = await recordStoryWebM(slides.value, (done, total) => {
      status.value = `正在录制：${done} / ${total}`
    })
    if (!result.ok) { error.value = result.reason; return }
    downloadWebM(result, 'heartflow-story.webm')
    status.value = '已导出静默 WebM 影片。'
  } finally {
    recording.value = false
  }
}
</script>

<style scoped>
.se { margin-bottom: var(--hf-s-md); }
.se-toggle { font-size: var(--hf-f-sm); color: rgb(var(--hf-ink-azure-220-228-240-rgb)); cursor: pointer; }
.se-hint { font-size: var(--hf-f-xs); color: var(--text-secondary, #8a97ad); margin: 4px 0; }
.se-section { margin-top: var(--hf-s-sm); display: flex; flex-direction: column; gap: 4px; }
.se-label { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-azure-170-182-201-rgb)); }
.se-row { display: flex; gap: var(--hf-s-xs); flex-wrap: wrap; }
.se-filter {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.25);
  background: transparent;
  color: rgb(var(--hf-ink-azure-170-182-201-rgb));
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.se-filter.active { background: rgba(120, 150, 200, 0.22); border-color: rgba(140, 170, 220, 0.5); color: rgb(var(--hf-ink-azure-220-228-240-rgb)); }
.se-input {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.25);
  background: rgba(8, 10, 14, 0.5);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
  font-size: var(--hf-f-xs);
}
.se-upload { font-size: var(--hf-f-xs); color: var(--text-secondary, #8a97ad); max-width: 100%; }
.se-actions { flex-direction: row; flex-wrap: wrap; gap: var(--hf-s-xs); }
.se-status { font-size: var(--hf-f-xs); color: #8fd3a0; margin: 4px 0; }
.se-error { font-size: var(--hf-f-xs); color: #e08a8a; margin: 4px 0; }
</style>

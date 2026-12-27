<!--
  INCR-651 · 冥想音频库面板

  核心：Web Audio 纯合成声场（零外部音频文件）
  - 复用 sound-scene.SOURCE_LIBRARY 11 种声场素材索引
  - MeditationType → 声场自动推荐（breath→ocean, body_scan→rain...）
  - 单例 useLightAudio：isLoading 互斥防连点 + AudioContext.resume 后再 start
-->
<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useLightAudio, recommendSoundForMeditation } from '../modules/light/light-audio'
import { SOURCE_LIBRARY, SOUND_CATEGORY_META } from '../modules/sound-scene/sound-scene'
import {
  CUSTOM_AUDIO_MAX_BYTES,
  formatFileSize,
  getCustomAudioBlob,
  getCustomAudios,
  isIndexedDBAvailable,
  removeCustomAudio,
  saveCustomAudio,
  validateCustomAudio,
} from '../modules/light/light-audio-custom'
import type { MeditationType } from '../modules/light/types'
import type { CustomAudio } from '../modules/light/light-audio-custom'

// ---- Props：当前冥想类型（TimerPanel 选了哪个类型 → 自动推荐对应声场）----
const props = defineProps<{
  meditationType?: MeditationType
}>()

// ---- useLightAudio 单例 ----
const audio = useLightAudio()

// ---- 推荐声场 ----
const recommendedId = computed(() =>
  props.meditationType ? recommendSoundForMeditation(props.meditationType) : null,
)

const recommendedMeta = computed(() =>
  recommendedId.value
    ? SOURCE_LIBRARY.find(s => s.id === recommendedId.value)
    : null,
)

// ---- 分类 tab（INCR-662 扩展 custom）----
type CategoryTab = 'all' | 'white' | 'rain' | 'nature' | 'ambient' | 'tone' | 'custom'
const category = ref<CategoryTab>('all')

const filtered = computed(() =>
  category.value === 'all' || category.value === 'custom'
    ? SOURCE_LIBRARY
    : SOURCE_LIBRARY.filter(s => s.category === category.value),
)

// ---- INCR-662 · 自定义音频 ----
const customList = ref<CustomAudio[]>([])
const isDB = isIndexedDBAvailable()
const uploadError = ref<string>('')
const uploading = ref(false)
let currentCustomAudio: HTMLAudioElement | null = null
let currentCustomUrl: string | null = null
const playingCustomId = ref<string | null>(null)

async function loadCustomList() {
  if (!isDB) return
  try { customList.value = await getCustomAudios() } catch { /* 忽略 */ }
}

onMounted(loadCustomList)

onBeforeUnmount(() => {
  stopCustomAudio()
})

function stopCustomAudio() {
  if (currentCustomAudio) {
    currentCustomAudio.pause()
    currentCustomAudio.src = ''
    currentCustomAudio = null
  }
  if (currentCustomUrl) {
    URL.revokeObjectURL(currentCustomUrl)
    currentCustomUrl = null
  }
  playingCustomId.value = null
}

async function toggleCustom(id: string) {
  // 已经在播放 → 停止
  if (playingCustomId.value === id) {
    stopCustomAudio()
    return
  }
  // 先停掉正在播的
  stopCustomAudio()
  try {
    const blob = await getCustomAudioBlob(id)
    if (!blob) return
    const url = URL.createObjectURL(blob)
    currentCustomUrl = url
    const el = new Audio(url)
    el.onended = stopCustomAudio
    await el.play()
    currentCustomAudio = el
    playingCustomId.value = id
  } catch {
    stopCustomAudio()
  }
}

async function uploadFile(e: Event) {
  uploadError.value = ''
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  const v = validateCustomAudio(file)
  if (!v.ok) { uploadError.value = v.reason ?? '上传失败'; input.value = ''; return }
  uploading.value = true
  try {
    await saveCustomAudio(file)
    await loadCustomList()
    input.value = ''
  } catch (err) {
    uploadError.value = err instanceof Error ? err.message : '上传失败'
  } finally {
    uploading.value = false
  }
}

async function deleteCustom(id: string) {
  stopCustomAudio()
  try {
    await removeCustomAudio(id)
    customList.value = customList.value.filter(c => c.id !== id)
  } catch { /* 忽略 */ }
}

// ---- 播放控制 ----
async function toggle(soundId: string) {
  if (audio.state.value.isPlaying && audio.state.value.currentSoundId === soundId) {
    await audio.stop()
  } else {
    await audio.play(soundId)
  }
}

// ---- 监听 meditationType 变化 → 自动切换到推荐声场 ----
watch(recommendedId, (id) => {
  if (id && audio.state.value.isPlaying && audio.state.value.currentSoundId !== id) {
    // 不自动切换——避免打断用户主动选择。但可以高亮提示
  }
})
</script>

<template>
  <section data-enter class="panel audio-panel">
    <header class="panel-header">
      <h2 class="panel-title">冥想声场</h2>
      <p class="panel-subtitle">Web Audio 纯合成 · 零外部文件 · 根据冥想类型自动推荐</p>
    </header>

    <!-- 推荐提示 -->
    <div v-if="recommendedMeta" class="recommend-bar">
      <span class="recommend-label">当前冥想推荐</span>
      <button class="recommend-chip" @click="toggle(recommendedMeta.id)">
        <span class="recommend-icon">{{ recommendedMeta.icon }}</span>
        <span>{{ recommendedMeta.name }}</span>
        <span v-if="audio.state.value.currentSoundId === recommendedMeta.id && audio.state.value.isPlaying" class="playing-dot">●</span>
      </button>
    </div>

    <!-- 分类 tab -->
    <div class="cat-tabs">
      <button
        v-for="c in (['all', 'white', 'rain', 'nature', 'ambient', 'tone', 'custom'] as const)"
        :key="c"
        class="cat-tab"
        :class="{ active: category === c }"
        @click="category = c"
      >{{ c === 'all' ? '全部' : c === 'custom' ? '🎵 我的音频' : SOUND_CATEGORY_META[c].icon + ' ' + SOUND_CATEGORY_META[c].label }}</button>
    </div>

    <!-- 声场列表（INCR-651） -->
    <div v-if="category !== 'custom'" class="sound-grid">
      <button
        v-for="s in filtered"
        :key="s.id"
        class="sound-item"
        :class="{
          active: audio.state.value.currentSoundId === s.id,
          playing: audio.state.value.isPlaying && audio.state.value.currentSoundId === s.id,
          recommended: s.id === recommendedId,
        }"
        @click="toggle(s.id)"
        :disabled="audio.state.value.isLoading"
      >
        <span class="sound-icon">{{ s.icon }}</span>
        <div class="sound-body">
          <span class="sound-name">{{ s.name }}</span>
          <span class="sound-note">{{ s.note }}</span>
        </div>
        <span v-if="s.id === recommendedId" class="sound-rec-badge">推荐</span>
        <span v-if="audio.state.value.isLoading" class="sound-load">加载中…</span>
        <span v-else-if="audio.state.value.isPlaying && audio.state.value.currentSoundId === s.id" class="sound-playing">● 播放中</span>
      </button>
    </div>

    <!-- INCR-662 · 自定义音频面板 -->
    <div v-if="category === 'custom'" class="custom-audio-section">
      <!-- 环境探测降级 -->
      <p v-if="!isDB" class="custom-hint">当前环境不支持本地音频存储（IndexedDB）。</p>

      <!-- 上传按钮 -->
      <label v-else class="custom-upload-btn" :class="{ disabled: uploading }">
        <input
          type="file"
          accept="audio/*"
          class="custom-file-input"
          @change="uploadFile"
          :disabled="uploading"
        />
        <span class="custom-upload-text">
          {{ uploading ? '上传中…' : '＋ 添加音频' }}
        </span>
        <span class="custom-upload-meta">支持 audio/* · ≤ {{ Math.round(CUSTOM_AUDIO_MAX_BYTES / 1024 / 1024) }}MB</span>
      </label>
      <p v-if="uploadError" class="custom-error">{{ uploadError }}</p>

      <!-- 列表 -->
      <div v-if="customList.length > 0" class="custom-list">
        <div
          v-for="item in customList"
          :key="item.id"
          class="custom-item"
          :class="{ playing: playingCustomId === item.id }"
        >
          <button class="custom-play-btn" @click="toggleCustom(item.id)">
            {{ playingCustomId === item.id ? '⏸' : '▶' }}
          </button>
          <div class="custom-item-body">
            <span class="custom-item-name">{{ item.name }}</span>
            <span class="custom-item-meta">{{ formatFileSize(item.size) }} · {{ new Date(item.createdAt).toLocaleDateString() }}</span>
          </div>
          <button class="custom-del-btn" @click="deleteCustom(item.id)" title="删除"><UiIcon name="close" /></button>
        </div>
      </div>
      <p v-else-if="isDB" class="custom-empty">还没有音频。点上面的按钮添加一个吧。</p>
    </div>

    <!-- 音量控制（仅播放时显示） -->
    <div v-if="audio.state.value.isPlaying" class="volume-row">
      <span class="vol-label">音量</span>
      <input
        type="range"
        :value="audio.state.value.volume"
        min="0"
        max="100"
        class="vol-range"
        @input="(e) => audio.setVolume(Number((e.target as HTMLInputElement).value))"
      />
      <span class="vol-val">{{ audio.state.value.volume }}%</span>
    </div>
  </section>
</template>

<style scoped>
.audio-panel {
  background: var(--glass-bg, rgba(var(--hf-white-rgb), 0.65));
  backdrop-filter: blur(12px);
  border: 1px solid var(--glass-border, var(--hf-overlay-white-10));
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg);
}

.panel-header { margin-bottom: var(--hf-s-md); }
.panel-title { font-size: var(--hf-f-md); font-weight: var(--hf-fw-medium); margin: 0 0 var(--hf-s-xs);  color: rgba(var(--hf-white-rgb), 0.92);
}
/* W2：.audio-panel 用 var(--glass-bg)（popover-unify.css :root 覆写为暖琥珀深色
   rgba(36,30,23,.86)，浅底主题下不翻转）——panel-header 位于这块恒深玻璃之内。
   实测 #6b7280 深底 3.52:1 / 浅底 2.26:1（探针 v3），统一收敛为 MeditationCheckinPanel
   先例的恒亮范式 rgba(var(--hf-white-rgb),0.72)（浅底实测 10.93:1）。 */
.panel-subtitle { font-size: var(--hf-f-xs); color: var(--w2-panel-subtitle-fg, rgba(var(--hf-white-rgb), 0.72)); margin: 0; }

.recommend-bar {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  background: rgba(16, 185, 129, 0.1);
  border-radius: var(--hf-r-md);
  margin-bottom: var(--hf-s-md);
}
.recommend-label { font-size: var(--hf-f-xs); color: #047857; font-weight: var(--hf-fw-medium); }
.recommend-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-lg);
  background: rgba(16, 185, 129, 0.15);
  border: 1px solid rgba(16, 185, 129, 0.3);
  font-size: var(--hf-f-sm);
  color: #065f46;
  cursor: pointer;
}
.recommend-icon { font-size: var(--hf-icon-micro); }
.playing-dot { color: #10b981; animation: pulse 1.5s infinite; }
@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.3; }
}

.cat-tabs {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
  margin-bottom: var(--hf-s-md);
}
.cat-tab {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-lg);
  font-size: var(--hf-f-xs);
  border: 1px solid var(--hf-overlay-black-1);
  background: rgba(var(--hf-white-rgb), 0.6);
  color: var(--w2-cat-tab-fg, #6b7280);
  cursor: pointer;
}
.cat-tab.active {
  background: rgba(99, 102, 241, 0.15);
  border-color: rgba(99,102,241,0.3);
  color: rgba(var(--hf-white-rgb), 0.95);
}

.sound-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--hf-s-sm);
}
@media (max-width: 640px) {
  .sound-grid { grid-template-columns: 1fr; }
}

.sound-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid var(--hf-overlay-black-1);
  background: var(--hf-overlay-white-12);
  cursor: pointer;
  text-align: left;
  position: relative;
  transition: all var(--hf-motion-sm);
}
.sound-item:hover { background: rgba(99, 102, 241, 0.08); }
.sound-item.active { background: rgba(99, 102, 241, 0.15); border-color: rgba(99,102,241,0.4); }
.sound-item.playing { background: rgba(99, 102, 241, 0.2); border-color: #6366f1; }
.sound-item.recommended { border-left: 3px solid #10b981; }
.sound-item:disabled { opacity: 0.5; cursor: not-allowed; }

.sound-icon { font-size: var(--hf-icon-sm); width: 24px; text-align: center; color: rgba(43, 38, 32, 0.92); }
.sound-body { flex: 1; min-width: 0; }
/* W2：.sound-item 是恒浅卡（--hf-overlay-white-12 覆盖，探针实测深底 rgb(188,187,185)/
   浅底 rgb(198,196,194) 双态皆浅），同卡 .sound-name 用固定深墨 #1f2937 亦循此范式。
   原 #9ca3af 实测双底 1.32 / 1.47（探针 v3）→ 收敛为 gray-700 #334155（双态 ≥5.7）。
   注意：此处不可用主题令牌（--text-muted 等在深底会翻亮），浅卡必须固定深字。 */
.sound-name { font-size: var(--hf-f-sm); color: #1f2937; display: block; }
.sound-note { font-size: var(--hf-f-micro); color: #334155; display: block; margin-top: var(--hf-s-xxs); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.sound-rec-badge {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-sm);
  background: #10b981;
  color: white;
  font-weight: var(--hf-fw-medium);
  flex-shrink: 0;
}
.sound-playing {
  font-size: var(--hf-f-micro);
  color: #6366f1;
  flex-shrink: 0;
}
.sound-load {
  font-size: var(--hf-f-micro);
  color: #9ca3af;
  flex-shrink: 0;
}

/* ============================================================
   INCR-662 · 自定义音频面板
   ============================================================ */
.custom-audio-section {
  padding: var(--hf-s-sm) 0;
}
.custom-hint {
  padding: var(--hf-s-md);
  background: rgba(255, 200, 100, 0.08);
  border-radius: var(--hf-r-sm);
  font-size: 0.78rem;
  color: rgba(255, 200, 100, 0.75);
  text-align: center;
}
.custom-upload-btn {
  display: block;
  padding: var(--hf-s-md) var(--hf-s-lg);
  background: rgba(var(--accent-rgb), .06);
  border: 1px dashed rgba(var(--accent-rgb), .25);
  border-radius: var(--hf-r-md);
  cursor: pointer;
  transition: background var(--hf-motion-md), border-color var(--hf-motion-md);
  text-align: center;
}
.custom-upload-btn:hover {
  background: rgba(var(--accent-rgb), .1);
  border-color: rgba(var(--accent-rgb), .45);
}
.custom-upload-btn.disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.custom-file-input { display: none; }
.custom-upload-text {
  display: block;
  font-size: 0.85rem;
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.custom-upload-meta {
  display: block;
  font-size: var(--hf-f-micro);
  color: var(--text-muted, var(--hf-ink-strong-1));
  margin-top: var(--hf-s-xs);
}
.custom-error {
  margin-top: var(--hf-s-xs);
  font-size: 0.75rem;
  color: #e88;
}
.custom-list {
  margin-top: var(--hf-s-md);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.custom-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  background: var(--bg-surface);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-5);
  transition: background var(--hf-motion-sm), border-color var(--hf-motion-sm);
}
.custom-item.playing {
  background: rgba(200, 200, 255, 0.08);
  border-color: rgba(200, 200, 255, 0.35);
}
.custom-play-btn {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: none;
  background: var(--hf-overlay-white-6);
  color: var(--text-primary);
  font-size: 0.72rem;
  cursor: pointer;
  flex-shrink: 0;
  transition: background var(--hf-motion-sm);
}
.custom-play-btn:hover { background: rgba(var(--hf-white-rgb), 0.15); }
.custom-item-body { flex: 1; min-width: 0; }
.custom-item-name {
  display: block;
  font-size: 0.8rem;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.custom-item-meta {
  display: block;
  font-size: var(--hf-f-micro);
  color: var(--text-muted, rgba(var(--hf-ink-white-rgb), 0.38));
}
.custom-del-btn {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: var(--text-muted, var(--hf-ink-strong-1));
  font-size: 1rem;
  cursor: pointer;
  flex-shrink: 0;
  transition: color var(--hf-motion-sm);
}
.custom-del-btn:hover { color: var(--danger); }
.custom-empty {
  margin-top: var(--hf-s-md);
  padding: var(--hf-s-lg);
  text-align: center;
  font-size: 0.78rem;
  color: var(--text-muted, var(--hf-ink-strong-1));
}

.volume-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-md);
  padding-top: var(--hf-s-md);
  border-top: 1px solid var(--hf-overlay-black-1);
}
.vol-label { font-size: var(--hf-f-xs); color: #6b7280; width: 32px; }
.vol-range { flex: 1; accent-color: #6366f1; }
.vol-val { font-size: var(--hf-f-xs); color: #6b7280; width: 36px; text-align: right; }


/* W2 第十批-D：浅底提亮/加深（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5 且底色 lum<0.6（深底深字/中灰底深字），
   改用组件级令牌 + 浅底后代选择器调整文字；fallback 取原值 ⇒ 深底渲染不变；
   覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
/* 第59批 A4 恒深玻璃：标题/副标题位于 --glass-bg 恒深面板内 ⇒ 恒亮白 alpha；
   非 active cat-tab 位于 rgba(white,.6) 恒浅标签底 ⇒ 保持深墨（浅底实测 6.37）。 */
[data-bg="light"] .panel-title { color: rgba(var(--hf-white-rgb), 0.92); }
/* 深底限定：非 active cat-tab 恒浅标签底 rgb(166)，#6b7280 实测 1.94 ⇒ 翻深墨；浅底块在后、零变化。 */
html:not([data-bg="light"]) .cat-tab:not(.active) { --w2-cat-tab-fg: rgba(43, 38, 32, 0.92); }
[data-bg="light"] .cat-tab { --w2-cat-tab-fg: rgb(45,45,55); }
[data-bg="light"] .panel-subtitle { color: rgba(var(--hf-white-rgb), 0.72); }
</style>

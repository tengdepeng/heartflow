<!--
  INCR-651 · 冥想音频库面板

  核心：Web Audio 纯合成声场（零外部音频文件）
  - 复用 sound-scene.SOURCE_LIBRARY 11 种声场素材索引
  - MeditationType → 声场自动推荐（breath→ocean, body_scan→rain...）
  - 单例 useLightAudio：isLoading 互斥防连点 + AudioContext.resume 后再 start
-->
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useLightAudio, recommendSoundForMeditation } from '../modules/light/light-audio'
import { SOURCE_LIBRARY, SOUND_CATEGORY_META } from '../modules/sound-scene/sound-scene'
import type { MeditationType } from '../modules/light/types'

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

// ---- 分类 tab ----
type CategoryTab = 'all' | 'white' | 'rain' | 'nature' | 'ambient' | 'tone'
const category = ref<CategoryTab>('all')

const filtered = computed(() =>
  category.value === 'all'
    ? SOURCE_LIBRARY
    : SOURCE_LIBRARY.filter(s => s.category === category.value),
)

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
        v-for="c in (['all', 'white', 'rain', 'nature', 'ambient', 'tone'] as const)"
        :key="c"
        class="cat-tab"
        :class="{ active: category === c }"
        @click="category = c"
      >{{ c === 'all' ? '全部' : SOUND_CATEGORY_META[c].icon + ' ' + SOUND_CATEGORY_META[c].label }}</button>
    </div>

    <!-- 声场列表 -->
    <div class="sound-grid">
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
  background: var(--glass-bg, rgba(255, 255, 255, 0.65));
  backdrop-filter: blur(12px);
  border: 1px solid var(--glass-border, rgba(255, 255, 255, 0.4));
  border-radius: 16px;
  padding: 18px;
}

.panel-header { margin-bottom: 14px; }
.panel-title { font-size: 16px; font-weight: 500; margin: 0 0 4px; }
.panel-subtitle { font-size: 12px; color: #6b7280; margin: 0; }

.recommend-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  background: rgba(16, 185, 129, 0.1);
  border-radius: 10px;
  margin-bottom: 12px;
}
.recommend-label { font-size: 11px; color: #047857; font-weight: 500; }
.recommend-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px;
  border-radius: 16px;
  background: rgba(16, 185, 129, 0.15);
  border: 1px solid rgba(16, 185, 129, 0.3);
  font-size: 13px;
  color: #065f46;
  cursor: pointer;
}
.recommend-icon { font-size: 14px; }
.playing-dot { color: #10b981; animation: pulse 1.5s infinite; }
@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.3; }
}

.cat-tabs {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}
.cat-tab {
  padding: 4px 12px;
  border-radius: 14px;
  font-size: 11px;
  border: 1px solid rgba(0,0,0,0.06);
  background: rgba(255,255,255,0.6);
  color: #6b7280;
  cursor: pointer;
}
.cat-tab.active {
  background: rgba(99, 102, 241, 0.15);
  border-color: rgba(99,102,241,0.3);
  color: #4f46e5;
}

.sound-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
@media (max-width: 640px) {
  .sound-grid { grid-template-columns: 1fr; }
}

.sound-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid rgba(0,0,0,0.06);
  background: rgba(255,255,255,0.7);
  cursor: pointer;
  text-align: left;
  position: relative;
  transition: all 0.15s;
}
.sound-item:hover { background: rgba(99, 102, 241, 0.08); }
.sound-item.active { background: rgba(99, 102, 241, 0.15); border-color: rgba(99,102,241,0.4); }
.sound-item.playing { background: rgba(99, 102, 241, 0.2); border-color: #6366f1; }
.sound-item.recommended { border-left: 3px solid #10b981; }
.sound-item:disabled { opacity: 0.5; cursor: not-allowed; }

.sound-icon { font-size: 18px; width: 24px; text-align: center; }
.sound-body { flex: 1; min-width: 0; }
.sound-name { font-size: 13px; color: #1f2937; display: block; }
.sound-note { font-size: 10px; color: #9ca3af; display: block; margin-top: 2px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.sound-rec-badge {
  font-size: 9px;
  padding: 2px 6px;
  border-radius: 8px;
  background: #10b981;
  color: white;
  font-weight: 500;
  flex-shrink: 0;
}
.sound-playing {
  font-size: 10px;
  color: #6366f1;
  flex-shrink: 0;
}
.sound-load {
  font-size: 10px;
  color: #9ca3af;
  flex-shrink: 0;
}

.volume-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid rgba(0,0,0,0.06);
}
.vol-label { font-size: 12px; color: #6b7280; width: 32px; }
.vol-range { flex: 1; accent-color: #6366f1; }
.vol-val { font-size: 11px; color: #6b7280; width: 36px; text-align: right; }
</style>

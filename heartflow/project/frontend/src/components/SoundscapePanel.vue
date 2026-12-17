<template>
  <section class="scp" aria-label="环境音景">
    <div class="hf-panel-head scp-head">
      <span class="hf-panel-title scp-title">🔊 环境音景</span>
      <span class="hf-panel-sub scp-sub">音景 · 环境 · 氛围</span>
    </div>

    <!-- 音景选择 -->
    <div v-if="soundscapes.length" class="scp-list">
      <button
        v-for="s in soundscapes"
        :key="s.id"
        class="scp-item"
        :class="{ active: s.id === activeId }"
        @click="switchSoundscape(s.id)"
      >
        <span class="scp-item-name">{{ s.name }}</span>
        <span class="scp-item-ambient">{{ s.ambient }}</span>
      </button>
    </div>
    <p v-else class="scp-empty">暂无音景。</p>

    <!-- 活跃音景详情 -->
    <div v-if="active" class="scp-detail">
      <div class="scp-detail-head">
        <span class="scp-detail-name">{{ active.name }} · {{ active.ambient }}</span>
      </div>

      <!-- 冥想引导：本地引导语 + 静谧呼吸光球（无音频、无付费墙） -->
      <div v-if="active?.kind === 'meditation'" class="scp-guide">
        <span class="scp-guide-orb" aria-hidden="true"></span>
        <p class="scp-guide-text">{{ active.guide }}</p>
      </div>

      <!-- 呼吸引导：跟随光球胀缩，周期 = breathMs（复用宪法节奏基调） -->
      <div v-else-if="active?.kind === 'breathing'" class="scp-breath">
        <span
          class="scp-breath-orb"
          :style="{ animationDuration: `${active.breathMs ?? 8000}ms` }"
          aria-hidden="true"
        ></span>
        <p class="scp-breath-text">{{ breathHint }}</p>
      </div>

      <div class="scp-section">
        <span class="scp-section-label">情绪旋律</span>
        <div class="scp-tags">
          <span v-for="(melody, emo) in active.emotionMelodies" :key="emo" class="scp-tag">
            {{ EMOTION_LABELS[emo] }} · {{ melody }}
          </span>
        </div>
      </div>

      <div class="scp-section">
        <span class="scp-section-label">季节变奏</span>
        <div class="scp-tags">
          <span v-for="(variation, se) in active.seasonalVariations" :key="se" class="scp-tag">
            {{ SEASON_LABELS[se] }} · {{ variation }}
          </span>
        </div>
      </div>
    </div>

    <!-- 音量控制 -->
    <div class="scp-volume">
      <div class="scp-volume-row">
        <span class="scp-volume-label">音量</span>
        <span class="scp-volume-value">{{ Math.round(masterVolume * 100) }}%</span>
      </div>
      <div class="scp-volume-bar" aria-label="音量">
        <div class="scp-volume-fill" :style="{ width: `${Math.round(masterVolume * 100)}%` }"></div>
      </div>
      <div class="scp-volume-btns">
        <button class="hf-btn" @click="setVolume(masterVolume - 0.1)" aria-label="减小音量"><UiIcon name="minus" /></button>
        <button class="hf-btn" @click="setVolume(0)">静音</button>
        <button class="hf-btn" @click="setVolume(1)">最大</button>
        <button class="hf-btn" @click="setVolume(masterVolume + 0.1)" aria-label="增大音量"><UiIcon name="plus" /></button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, onMounted } from 'vue'
import { useSoundscape } from '../modules/emotion/flower-season'
import type { Soundscape, Season } from '../modules/emotion/flower-season'
import type { EmotionType } from '../modules/emotion/types'

const {
  soundscapes,
  activeSoundscapeId,
  masterVolume,
  initSoundscapes,
  switchSoundscape,
  getActiveSoundscape,
  setVolume,
} = useSoundscape()

onMounted(() => {
  initSoundscapes()
})

const active = computed<Soundscape | undefined>(() => getActiveSoundscape())
const activeId = computed<string | null>(() => activeSoundscapeId.value)

const EMOTION_LABELS: Record<EmotionType, string> = {
  happy: '愉悦', calm: '平静', sad: '悲伤', angry: '愤怒', anxious: '焦虑',
}

const SEASON_LABELS: Record<Season, string> = {
  spring: '春', summer: '夏', autumn: '秋', winter: '冬',
}

/** 呼吸引导文案（与光球动画同步：胀大吸气、缩小呼气） */
const breathHint = '跟随光球：胀大时缓缓吸气，缩小时慢慢呼气。'
</script>

<style scoped>
.scp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-md);
  border: 1px solid var(--border-color, var(--hf-overlay-white-6));
  border-radius: var(--hf-r-md);
  background: var(--bg-panel, #1a1612);
}
.scp-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
}
.scp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.scp-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.scp-list {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.scp-item {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border: 1px solid var(--border-color, var(--hf-overlay-white-7));
  border-radius: var(--hf-r-md);
  background: transparent;
  cursor: pointer;
  transition: all var(--hf-motion-md);
  text-align: left;
}
.scp-item.active {
  border-color: var(--warning);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08);
}
.scp-item-name {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
/* W2 第七批：active 项名原用 --warning（#f0c040 不随浅底翻转），浅态实测 1.59。
   改暖金 ink 通道 rgb(var(--hf-ink-warm-240-192-64-rgb))：深态 = #f0c040 逐字节值守恒，
   浅态翻为保色相深版 rgb(132,105,31)（实测 4.88）。 */
.scp-item.active .scp-item-name {
  color: rgb(var(--hf-ink-warm-240-192-64-rgb));
}
.scp-item-ambient {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.scp-empty {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.scp-detail {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.08);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2);
}
.scp-detail-head {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.scp-section {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.scp-section-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}

/* 冥想引导 */
.scp-guide {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(138, 154, 168, 0.07);
  border: 1px solid rgba(138, 154, 168, 0.18);
}
.scp-guide-orb {
  width: 46px;
  height: 46px;
  border-radius: 50%;
  background: radial-gradient(circle at 50% 40%, rgba(216, 230, 240, 0.55), rgba(138, 154, 168, 0.15));
  box-shadow: 0 0 24px rgba(138, 154, 168, 0.35);
  animation: scp-meditation 6s var(--hf-ease-in-out) infinite;
}
@keyframes scp-meditation {
  0%, 100% { transform: scale(1); opacity: 0.7; }
  50% { transform: scale(1.18); opacity: 1; }
}
.scp-guide-text {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.7;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  text-align: center;
}

/* 呼吸引导 */
.scp-breath {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-md);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(128, 184, 208, 0.07);
  border: 1px solid rgba(128, 184, 208, 0.18);
}
.scp-breath-orb {
  width: 84px;
  height: 84px;
  border-radius: 50%;
  background: radial-gradient(circle at 50% 40%, rgba(200, 230, 245, 0.6), rgba(128, 184, 208, 0.2));
  box-shadow: 0 0 36px rgba(128, 184, 208, 0.4);
  /* animationDuration 由 active.breathMs 注入（必带单位，避免裸数字退回 0s） */
  animation-name: scp-breath;
  animation-timing-function: var(--hf-ease-in-out);
  animation-iteration-count: infinite;
}
@keyframes scp-breath {
  0%, 100% { transform: scale(0.78); opacity: 0.6; }
  50% { transform: scale(1.25); opacity: 1; }
}
.scp-breath-text {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.7;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  text-align: center;
}
.scp-tags {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.scp-tag {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  font-size: var(--hf-f-xs);
  /* --text-secondary 深底实测 4.43（差 0.07）⇒ 提亮到主通道 0.7（深底 5.70；
     浅底 --text-primary-rgb 翻深墨，只降不升，无退步风险） */
  color: rgba(var(--text-primary-rgb), 0.7);
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--border-color, var(--hf-overlay-white-5));
}
.scp-volume {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-1);
  border: 1px solid var(--border-color, var(--hf-overlay-white-4));
}
.scp-volume-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.scp-volume-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
/* W2 第七批：同 scp-item-name——--warning 不随浅底翻转（浅态实测 1.59）。
   改暖金 ink 通道：深态逐字节值守恒，浅态 rgb(132,105,31) 实测 4.95。 */
.scp-volume-value {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-warm-240-192-64-rgb));
}
.scp-volume-bar {
  height: 6px;
  border-radius: var(--hf-r-hair);
  background: var(--hf-overlay-white-6);
  overflow: hidden;
}
.scp-volume-fill {
  height: 100%;
  border-radius: var(--hf-r-hair);
  background: var(--warning);
  transition: width var(--hf-motion-md);
}
.scp-volume-btns {
  display: flex;
  gap: var(--hf-s-xs);
}
.scp-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid var(--border-color, var(--hf-overlay-white-7));
  border-radius: var(--hf-r-md);
  background: transparent;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.scp-btn:hover {
  border-color: var(--warning);
  color: var(--warning);
}
</style>
<!--
  SnapshotInputs · 冥想前/后情绪快照表单（INCR-654 子组件）
  通过 :snap prop 接收快照，emit 事件让父组件更新
-->
<script setup lang="ts">
import type { MeditationSnapshot } from '../modules/light/light-checkin'
import { emotionLabel, BODY_SENSATION_OPTIONS } from '../modules/light/light-checkin'
import type { EmotionType } from '../modules/emotion/types'

defineProps<{
  snap: MeditationSnapshot
}>()

const emit = defineEmits<{
  toggleTag: [tag: string]
  setEmotion: [t: EmotionType | null]
  setSlider: [key: 'energy' | 'pleasantness' | 'intensity', value: number]
}>()

const EMOTION_TYPES: EmotionType[] = ['happy', 'calm', 'sad', 'anxious', 'angry']
const SLIDER_KEYS = ['energy', 'pleasantness', 'intensity'] as const
const SLIDER_LABELS = ['能量', '愉悦', '强度'] as const

function toggleEmotion(snap: MeditationSnapshot, t: EmotionType) {
  if (snap.emotionType === t) emit('setEmotion', null as unknown as EmotionType)
  else emit('setEmotion', t)
}
</script>

<template>
  <div class="snapshot-form">
    <!-- 能量 / 愉悦 / 强度 三滑块 -->
    <div v-for="(label, idx) in SLIDER_LABELS" :key="label" class="slider-row">
      <span class="slider-label">{{ label }}</span>
      <div class="slider-track">
        <button
          v-for="n in 5"
          :key="n"
          class="slider-dot"
          :class="{ active: n <= snap[SLIDER_KEYS[idx]], current: n === snap[SLIDER_KEYS[idx]] }"
          @click="emit('setSlider', SLIDER_KEYS[idx], n)"
        >{{ n }}</button>
      </div>
    </div>

    <!-- EmotionType -->
    <div class="field">
      <label class="field-label">情绪基调</label>
      <div class="emotion-picker">
        <button
          v-for="t in EMOTION_TYPES"
          :key="t"
          class="emo-chip"
          :class="{ active: snap.emotionType === t }"
          @click="toggleEmotion(snap, t)"
        >{{ emotionLabel(t) }}</button>
      </div>
    </div>

    <!-- bodyTags 多选 -->
    <div class="field">
      <label class="field-label">身体感受（可选）</label>
      <div class="body-tags">
        <button
          v-for="tag in BODY_SENSATION_OPTIONS"
          :key="tag"
          class="body-chip"
          :class="{ active: snap.bodyTags.includes(tag) }"
          @click="emit('toggleTag', tag)"
        >{{ tag }}</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* W2：本组件被包在 .snapshot-card 内，该卡片背景是 --hf-overlay-white-12
   （= rgba(255,255,255,.7)）叠在深色玻璃面板上，实测底色 rgb(188,187,185) —— 是浅底，
   且因叠加比例固定而跨主题恒浅，所以这里**不能**用随主题翻转的 --text-* 令牌
   （深底主题下令牌是浅色，落在这张浅卡片上只有 2.2:1）。
   原先这套 Tailwind 灰虽是按浅底选的，但选得过浅：#9ca3af 仅 1.34:1、
   #6b7280 2.56:1、#4b5563 3.98:1，全都不达正文 4.5:1。
   收敛为在该底色上实测达标的两档：#1f2937 主文字（7.73:1）、#334155 次要（5.42:1）。
   注意：只有 .snapshot-card 内部是浅底；.panel-subtitle / .btn-ghost 在卡片之外的
   深色玻璃上，是另一套口径（见 MeditationCheckinPanel.vue），勿混用。 */
.snapshot-form .field { margin-top: var(--hf-s-md); }
.field-label { font-size: var(--hf-f-xs); color: #334155; display: block; margin-bottom: var(--hf-s-xs); }

.slider-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.slider-label { font-size: var(--hf-f-xs); color: #334155; width: 32px; flex-shrink: 0; }
.slider-track { display: flex; gap: var(--hf-s-xs); flex: 1; }
.slider-dot {
  width: 24px; height: 24px;
  border-radius: 50%;
  border: 1px solid rgba(var(--hf-black-rgb), 0.1);
  background: rgba(var(--hf-white-rgb), 0.6);
  font-size: var(--hf-f-xs);
  color: #334155;
  cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  transition: all var(--hf-motion-sm);
}
/* .active 底为 rgba(99,102,241,.25) 叠加（约 rgb(166,165,199)），#6366f1 在上仅 1.89:1；
   #312e81 → 4.80:1。.current 是反色（白字），须压深底色：#6366f1 的白字仅 4.48:1
   （差 0.02 不达标），#4f46e5 → 6.29:1。 */
.slider-dot.active { background: rgba(99, 102, 241, 0.25); color: #312e81; border-color: rgba(99,102,241,0.3); }
.slider-dot.current { background: #4f46e5; color: white; border-color: #4f46e5; }

.emotion-picker { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); }
.emo-chip {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  font-size: var(--hf-f-xs);
  border: 1px solid var(--hf-overlay-black-2);
  background: var(--hf-overlay-white-12);
  color: #334155;
  cursor: pointer;
}
.emo-chip.active {
  background: rgba(99, 102, 241, 0.2);
  border-color: rgba(99,102,241,0.4);
  color: #312e81;
}

.body-tags { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); }
.body-chip {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  font-size: var(--hf-f-xs);
  border: 1px solid var(--hf-overlay-black-1);
  background: rgba(var(--hf-white-rgb), 0.6);
  color: #334155;
  cursor: pointer;
}
/* .active 底为 rgba(16,185,129,.15) 叠加（约 rgb(196,222,212)），#047857 仅 3.85:1；
   #065f46 → 5.40:1。 */
.body-chip.active {
  background: rgba(16, 185, 129, 0.15);
  border-color: rgba(16,185,129,0.4);
  color: #065f46;
}
</style>
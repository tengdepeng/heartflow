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
.snapshot-form .field { margin-top: 12px; }
.field-label { font-size: 11px; color: #9ca3af; display: block; margin-bottom: 6px; }

.slider-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}
.slider-label { font-size: 12px; color: #4b5563; width: 32px; flex-shrink: 0; }
.slider-track { display: flex; gap: 4px; flex: 1; }
.slider-dot {
  width: 24px; height: 24px;
  border-radius: 50%;
  border: 1px solid rgba(0,0,0,0.1);
  background: rgba(255,255,255,0.6);
  font-size: 11px;
  color: #9ca3af;
  cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  transition: all 0.15s;
}
.slider-dot.active { background: rgba(99, 102, 241, 0.25); color: #6366f1; border-color: rgba(99,102,241,0.3); }
.slider-dot.current { background: #6366f1; color: white; border-color: #6366f1; }

.emotion-picker { display: flex; flex-wrap: wrap; gap: 6px; }
.emo-chip {
  padding: 4px 10px;
  border-radius: 12px;
  font-size: 12px;
  border: 1px solid rgba(0,0,0,0.08);
  background: rgba(255,255,255,0.7);
  color: #4b5563;
  cursor: pointer;
}
.emo-chip.active {
  background: rgba(99, 102, 241, 0.2);
  border-color: rgba(99,102,241,0.4);
  color: #4f46e5;
}

.body-tags { display: flex; flex-wrap: wrap; gap: 6px; }
.body-chip {
  padding: 3px 9px;
  border-radius: 10px;
  font-size: 11px;
  border: 1px solid rgba(0,0,0,0.06);
  background: rgba(255,255,255,0.6);
  color: #6b7280;
  cursor: pointer;
}
.body-chip.active {
  background: rgba(16, 185, 129, 0.15);
  border-color: rgba(16,185,129,0.4);
  color: #047857;
}
</style>
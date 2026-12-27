<script setup lang="ts">
/**
 * 专注成功 · 水墨庆祝层设置面板（宪法第二条）
 * 自包含：总开关默认关、强度三档、持久化、实时生效。
 */
import { useFocusCelebrationSettings, CELEBRATION_INTENSITIES, type TCelebrationIntensity } from '../modules/focus/use-focus-celebration'

const settings = useFocusCelebrationSettings()

const INTENSITY_LABELS: Record<TCelebrationIntensity, string> = {
  calm: '淡',
  normal: '中',
  vivid: '浓',
}
</script>

<template>
  <section class="celeb-panel">
    <header class="celeb-head">
      <h3>专注圆满 · 水墨庆祝</h3>
      <label class="celeb-toggle">
        <input
          type="checkbox"
          :checked="settings.enabled.value"
          @change="settings.setEnabled(($event.target as HTMLInputElement).checked)"
        />
        <span>{{ settings.enabled.value ? '已开启' : '已关闭' }}</span>
      </label>
    </header>

    <div v-if="settings.enabled.value" class="celeb-body">
      <p class="celeb-note">专注完成时出现宣纸水墨「专注圆满」画面；今日里程碑自动切换加强版。</p>
      <div class="celeb-row" role="group" aria-label="庆祝强度">
        <span class="celeb-label">浓淡</span>
        <button
          v-for="level in CELEBRATION_INTENSITIES"
          :key="level"
          type="button"
          class="celeb-level"
          :class="{ active: settings.intensity.value === level }"
          :aria-pressed="settings.intensity.value === level"
          @click="settings.setIntensity(level)"
        >{{ INTENSITY_LABELS[level] }}</button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.celeb-panel {
  margin: var(--hf-s-md, 12px) 0;
  padding: var(--hf-s-md, 12px) var(--hf-s-lg, 16px);
  border: 1px solid var(--border-light);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.03);
}
.celeb-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.celeb-head h3 { margin: 0; font-size: var(--hf-f-md, 15px); font-weight: 600; }
.celeb-toggle { display: inline-flex; align-items: center; gap: 6px; font-size: var(--hf-f-sm, 13px); color: var(--text-secondary); cursor: pointer; }
.celeb-body { margin-top: 10px; }
.celeb-note { margin: 0 0 10px; font-size: var(--hf-f-xs, 12px); color: var(--text-secondary); line-height: 1.6; }
.celeb-row { display: flex; align-items: center; gap: 8px; }
.celeb-label { font-size: var(--hf-f-xs, 12px); color: var(--text-secondary); }
.celeb-level {
  min-width: 44px; min-height: 32px;
  border: 1px solid var(--border-light);
  border-radius: 8px;
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
  font-size: var(--hf-f-sm, 13px);
}
.celeb-level.active { border-color: var(--accent); color: var(--accent); background: rgba(var(--accent-rgb), 0.12); }
.celeb-level:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
</style>

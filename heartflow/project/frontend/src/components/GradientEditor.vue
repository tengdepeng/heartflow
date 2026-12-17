<template>
  <div class="gradient-editor">
    <div class="ge-preview" :style="previewStyle" aria-hidden="true">
      <span class="ge-preview__badge">预览</span>
    </div>

    <div class="ge-row">
      <label class="ge-label">
        <span>角度</span>
        <span class="ge-value">{{ modelValue.angle }}°</span>
      </label>
      <input
        class="ge-range"
        type="range"
        min="0"
        max="360"
        step="1"
        :value="modelValue.angle"
        @input="onAngle"
      />
    </div>

    <div class="ge-stops">
      <div v-for="(stop, i) in modelValue.stops" :key="i" class="ge-stop">
        <input
          class="ge-color"
          type="color"
          :value="stop.color"
          @input="onStopColor(i, $event)"
        />
        <input
          class="ge-range ge-range--stop"
          type="range"
          min="0"
          max="100"
          step="1"
          :value="stop.at"
          @input="onStopAt(i, $event)"
        />
        <span class="ge-stop__pos">{{ stop.at }}%</span>
        <button
          class="ge-stop__remove"
          type="button"
          :disabled="modelValue.stops.length <= 2"
          :title="modelValue.stops.length <= 2 ? '至少保留两个色标' : '移除该色标'"
          @click="removeStop(i)"
        >
          <UiIcon name="close" />
        </button>
      </div>
    </div>

    <button class="ge-add" type="button" :disabled="modelValue.stops.length >= 6" @click="addStop">
      + 添加色标
    </button>
  </div>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed } from 'vue'
import type { GradientConfig } from '../types'

const props = defineProps<{
  modelValue: GradientConfig
}>()

const emit = defineEmits<{
  'update:modelValue': [GradientConfig]
}>()

const previewStyle = computed(() => {
  const stops = props.modelValue.stops
    .map((s) => `${s.color} ${Math.max(0, Math.min(100, s.at))}%`)
    .join(', ')
  return { background: `linear-gradient(${props.modelValue.angle}deg, ${stops})` }
})

function clone(): GradientConfig {
  return {
    angle: props.modelValue.angle,
    stops: props.modelValue.stops.map((s) => ({ ...s })),
  }
}

function onAngle(e: Event) {
  const g = clone()
  g.angle = Number((e.target as HTMLInputElement).value)
  emit('update:modelValue', g)
}

function onStopColor(i: number, e: Event) {
  const g = clone()
  g.stops[i].color = (e.target as HTMLInputElement).value
  emit('update:modelValue', g)
}

function onStopAt(i: number, e: Event) {
  const g = clone()
  g.stops[i].at = Number((e.target as HTMLInputElement).value)
  emit('update:modelValue', g)
}

function removeStop(i: number) {
  if (props.modelValue.stops.length <= 2) return
  const g = clone()
  g.stops.splice(i, 1)
  emit('update:modelValue', g)
}

function addStop() {
  if (props.modelValue.stops.length >= 6) return
  const g = clone()
  // 新色标插在中点，取一个与末色对比明显的色相
  const last = g.stops[g.stops.length - 1]?.color ?? '#000000'
  g.stops.push({ color: last === '#000000' ? '#d4a574' : '#7c6cf0', at: 50 })
  emit('update:modelValue', g)
}
</script>

<style scoped>
.gradient-editor {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}

.ge-preview {
  position: relative;
  height: 64px;
  border-radius: var(--hf-r-md);
  overflow: hidden;
  border: 1px solid var(--hf-overlay-white-6);
}

.ge-preview__badge {
  position: absolute;
  left: var(--hf-s-sm);
  bottom: 6px;
  font-size: var(--hf-f-xs);
  letter-spacing: 0.08em;
  color: var(--hf-ink-strong-3);
  text-shadow: 0 1px 3px var(--hf-overlay-black-13);
}

.ge-row {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.ge-label {
  display: flex;
  justify-content: space-between;
  font-size: var(--hf-f-sm);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}

.ge-value {
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}

.ge-range {
  width: 100%;
  accent-color: var(--accent);
}

.ge-stops {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.ge-stop {
  display: grid;
  grid-template-columns: 32px 1fr auto 28px;
  align-items: center;
  gap: var(--hf-s-sm);
}

.ge-color {
  width: 32px;
  height: 32px;
  padding: 0;
  border: 1px solid var(--hf-overlay-white-8);
  border-radius: var(--hf-r-sm);
  background: transparent;
  cursor: pointer;
}

.ge-stop__pos {
  font-size: var(--hf-f-xs);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  font-variant-numeric: tabular-nums;
}

.ge-stop__remove {
  width: 28px;
  height: 28px;
  border: 1px solid var(--hf-overlay-white-7);
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  cursor: pointer;
  font-size: var(--hf-f-md);
  line-height: 1;
  transition: all calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base);
}

.ge-stop__remove:hover:not(:disabled) {
  border-color: var(--accent);
  color: var(--accent-text, var(--accent));
}

.ge-stop__remove:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.ge-add {
  align-self: flex-start;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border: 1px dashed rgba(var(--hf-white-rgb), 0.18);
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  font-size: var(--hf-f-sm);
  cursor: pointer;
  transition: all calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base);
}

.ge-add:hover:not(:disabled) {
  border-color: var(--accent);
  color: var(--accent-text, var(--accent));
}

.ge-add:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
</style>

<template>
  <!-- 三株展示关 → 零 DOM；信息条只陈述事实，可随时关闭，绝不催促/比较/内疚 -->
  <div
    v-if="showcase && showing"
    class="hf-harvest-feedback"
    role="status"
    aria-live="polite"
    data-testid="hf-harvest-feedback"
  >
    <span class="hf-harvest-feedback__mark" aria-hidden="true">✦</span>
    <span class="hf-harvest-feedback__text">{{ copy }}</span>
    <button
      class="hf-harvest-feedback__close"
      type="button"
      data-testid="hf-harvest-feedback-close"
      aria-label="关闭收成提示"
      @click="dismiss"
    >✕</button>
  </div>
</template>

<script setup lang="ts">
// 专注完成 · 收成反馈条：完成边沿出现一次，可关闭；开新一轮复位。
// 门控三株展示（默认开）：直接读花园长期生长档案，只有当前照料的那株真的满一轮
// 可收成时才提示收成，否则只说这一株又长了一寸（不再看旧种子库开关）。
// 只陈述事实，不评价人格、不比较、不制造损失焦虑（留存方案行为红线）。
import { ref, computed, watch } from 'vue'
import { useGardenPlantCustom } from '../modules/emotion/use-garden-plant-custom'
import { buildHarvestFeedbackCopy } from '../modules/garden/harvest-feedback'
import {
  gardenSlotLabel,
  gardenSlotReady,
  useGardenPlantGrowth,
} from '../modules/garden/plant-growth'

const props = withDefaults(defineProps<{
  active: boolean
  count?: number
}>(), { count: 1 })

const { showcase } = useGardenPlantCustom()
const { growth, activeSlot } = useGardenPlantGrowth()
const showing = ref(false)
const activeEntry = computed(() => growth.value[activeSlot.value])
const activeReady = computed(() => gardenSlotReady(activeEntry.value))
const activeLabel = computed(() => gardenSlotLabel(activeSlot.value))
const copy = computed(() => buildHarvestFeedbackCopy(props.count, activeReady.value, activeLabel.value))

// 完成边沿（false→true）出现；新一轮（true→false）复位，可再提示下一次。
watch(() => props.active, (now, was) => {
  if (now && !was) showing.value = true
  else if (!now) showing.value = false
})

function dismiss(): void {
  showing.value = false
}
</script>

<style scoped>
.hf-harvest-feedback {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  width: min(560px, 100%);
  margin: var(--hf-s-xs) auto 0;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.4);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--text-primary);
  text-align: left;
}
.hf-harvest-feedback__mark {
  flex: none;
  color: var(--accent-text, var(--accent));
  font-size: var(--hf-f-sm);
}
.hf-harvest-feedback__text {
  flex: 1;
  min-width: 0;
  font-size: var(--hf-f-sm);
  line-height: 1.5;
}
.hf-harvest-feedback__close {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 36px;
  min-height: 36px;
  appearance: none;
  border: none;
  background: transparent;
  color: rgba(var(--text-primary-rgb), 0.6);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
}
.hf-harvest-feedback__close:hover { color: var(--text-primary); background: rgba(var(--accent-rgb), 0.12); }
.hf-harvest-feedback__close:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

[data-bg="light"] .hf-harvest-feedback { --harvest-fg: rgba(31, 27, 22, 0.92); color: var(--harvest-fg); }
</style>
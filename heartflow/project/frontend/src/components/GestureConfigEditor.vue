<template>
  <section class="gesture-config-card">
    <!-- 标题与描述已由「殿堂设置」子分组头部提供，此处不再重复；仅保留变更提示徽标 -->
    <div v-if="recentlyChangedGesture" class="gesture-config-head">
      <span class="gesture-updated">已更新</span>
    </div>

    <div class="gesture-config-list">
      <label v-for="gesture in visibleGestureTypes" :key="gesture" class="gesture-config-row">
        <div class="gesture-copy">
          <span class="gesture-name">{{ gestureLabels[gesture] }}</span>
        </div>
        <select
          class="gesture-select"
          :value="bindings[gesture]"
          @change="onChange(gesture, ($event.target as HTMLSelectElement).value as GestureAction)"
        >
          <option v-for="option in actionOptions" :key="option.value" :value="option.value">
            {{ option.label }}
          </option>
        </select>
      </label>
    </div>

    <button
      class="gesture-toggle"
      type="button"
      :aria-expanded="expanded"
      :aria-label="expanded ? '收起更多手势' : '展开更多手势'"
      @click="expanded = !expanded"
    >
      <span aria-hidden="true">{{ expanded ? '▼' : '▶' }}</span>
      <span class="gesture-toggle__text">{{ expanded ? '收起' : '展开更多' }}</span>
    </button>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { GestureAction, GestureBindings } from '../modules/gesture/contracts'
import type { GestureType } from '../modules/gesture/types'

defineProps<{
  bindings: GestureBindings
}>()

const emit = defineEmits<{
  change: [gesture: GestureType, action: GestureAction]
}>()

const gestureTypes: GestureType[] = [
  'tap',
  'long-press',
  'circle-cw',
  'circle-ccw',
  'cross',
  'wave',
  'horizontal-swipe-left',
  'horizontal-swipe-right',
]

const gestureLabels: Record<GestureType, string> = {
  tap: '轻点',
  'long-press': '长按',
  'circle-cw': '顺时针画圈',
  'circle-ccw': '逆时针画圈',
  cross: '画叉',
  wave: '波浪线',
  'horizontal-swipe-left': '向左横划',
  'horizontal-swipe-right': '向右横划',
}

const actionOptions: { value: GestureAction; label: string }[] = [
  { value: 'doNothing', label: '不执行任何操作' },
  { value: 'toggleFocusTimer', label: '开始 / 暂停计时' },
  { value: 'finishFocusSession', label: '结束当前专注' },
  { value: 'enterSafeIsland', label: '进入安全岛' },
  { value: 'exitSafeIsland', label: '退出安全岛' },
]

const expanded = ref(false)
const recentlyChangedGesture = ref<GestureType | null>(null)

const visibleGestureTypes = computed(() => {
  return expanded.value ? gestureTypes : gestureTypes.slice(0, 4)
})

function onChange(gesture: GestureType, action: GestureAction) {
  recentlyChangedGesture.value = gesture
  window.setTimeout(() => {
    if (recentlyChangedGesture.value === gesture) {
      recentlyChangedGesture.value = null
    }
  }, 1200)
  emit('change', gesture, action)
}
</script>

<style scoped>
.gesture-config-card {
  width: 100%;
  max-width: 420px;
}

.gesture-config-head {
  display: flex;
  align-items: flex-start;
  justify-content: flex-end;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-sm);
}

.gesture-updated {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 28px;
  padding: 0 var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(124, 108, 240, 0.14);
  border: 1px solid rgba(124, 108, 240, 0.24);
  font-size: var(--hf-f-xs);
  color: rgba(240, 243, 255, 0.86);
  white-space: nowrap;
}

.gesture-config-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.gesture-config-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-lg);
  background: transparent;
  border: 1px solid var(--hf-overlay-white-2);
  transition: border-color var(--hf-motion-md) var(--hf-ease-base), background var(--hf-motion-md) var(--hf-ease-base), transform var(--hf-motion-md) var(--hf-ease-base);
}

.gesture-config-row:hover {
  transform: translateY(-1px);
  border-color: rgba(124, 108, 240, 0.18);
  background: var(--bg-surface);
}

.gesture-copy {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.gesture-name {
  font-size: var(--hf-f-sm);
  color: rgba(var(--hf-ink-white-rgb), 0.76);
}

.gesture-select {
  min-width: 170px;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  border: 1px solid var(--hf-overlay-white-7);
  background: rgba(17, 19, 28, 0.35);
  backdrop-filter: blur(6px);
  color: #eef0ff;
  font-size: var(--hf-f-xs);
  transition: border-color var(--hf-motion-md) var(--hf-ease-base), box-shadow var(--hf-motion-md) var(--hf-ease-base), background var(--hf-motion-md) var(--hf-ease-base);
}

.gesture-select:hover,
.gesture-select:focus {
  border-color: rgba(124, 108, 240, 0.4);
  box-shadow: 0 0 0 3px rgba(124, 108, 240, 0.12);
  outline: none;
}

.gesture-toggle {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  margin: var(--hf-s-sm) 0 0 auto;
  width: 44px !important;
  min-width: 44px !important;
  max-width: 44px !important;
  height: 24px !important;
  min-height: 24px !important;
  max-height: 24px !important;
  padding: 0;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--hf-accent, #9cc4ff) 30%, transparent);
  background: var(--hf-accent-soft, rgba(120, 160, 220, 0.18));
  color: var(--hf-accent, #9cc4ff);
  font-size: 10px;
  line-height: 1;
  font-family: inherit;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}
.gesture-toggle::after { content: ''; position: absolute; inset: -10px -4px; }
.gesture-toggle__text {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
}

.gesture-toggle:hover {
  background: color-mix(in srgb, var(--hf-accent, #9cc4ff) 22%, transparent);
}
</style>

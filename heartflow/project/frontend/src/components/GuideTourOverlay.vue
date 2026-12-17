<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
// ============================================================
// 全局 UI · 分步引导蒙层 · 覆盖层（INCR-500）
// 逐目标高亮（聚光挖洞）+ 气泡说明，支持上/下一步、跳过、完成。
// 落点：触角页挂载一次，气泡位置由 computeTooltip 纯函数计算。
// ============================================================
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useGuideTour, computeTooltip } from '../modules/guide-tour/guide-tour'
import type { Rect } from '../modules/guide-tour/guide-tour'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'
import { useBodyScrollLock } from '../composables/useBodyScrollLock'

const { isActive, activeStep, index, total, isLast, next, prev, skip } = useGuideTour()
// 引导蒙层：Esc 跳过 + 背景滚动锁（覆盖层打开期间底页不滚动）
useEscapeDismiss(() => isActive.value && !!activeStep.value, skip)
useBodyScrollLock(() => isActive.value && !!activeStep.value)

const targetRect = ref<Rect>({ left: 0, top: 0, width: 0, height: 0 })
const tooltipStyle = ref<Record<string, string>>({})
const found = ref(false)
const bubbleRef = ref<HTMLElement | null>(null)

function viewport() {
  return { width: window.innerWidth, height: window.innerHeight }
}

function positionBubble(): void {
  const step = activeStep.value
  if (!step) return
  const size = bubbleRef.value
    ? { width: bubbleRef.value.offsetWidth, height: bubbleRef.value.offsetHeight }
    : { width: 280, height: 150 }
  const p = computeTooltip(targetRect.value, size, viewport(), step.placement)
  tooltipStyle.value = { left: `${p.left}px`, top: `${p.top}px` }
}

function measure(): void {
  const step = activeStep.value
  if (!step) return
  const el = typeof document !== 'undefined' ? document.querySelector(step.target) : null
  if (el) {
    const r = el.getBoundingClientRect()
    targetRect.value = { left: r.left, top: r.top, width: r.width, height: r.height }
    found.value = true
  } else {
    targetRect.value = { left: 0, top: 0, width: 0, height: 0 }
    found.value = false
  }
  positionBubble()
}

async function refresh(): Promise<void> {
  await nextTick()
  measure()
}

watch(() => activeStep.value?.id, () => { void refresh() })
watch(isActive, (v) => { if (v) void refresh() })

onMounted(() => {
  window.addEventListener('resize', refresh)
  window.addEventListener('scroll', refresh, true)
  if (isActive.value) void refresh()
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', refresh)
  window.removeEventListener('scroll', refresh, true)
})

const spotStyle = computed<Record<string, string>>(() => {
  const r = targetRect.value
  const style: Record<string, string> = {}
  if (found.value) {
    style.left = `${r.left - 6}px`
    style.top = `${r.top - 6}px`
    style.width = `${r.width + 12}px`
    style.height = `${r.height + 12}px`
  }
  return style
})
</script>

<template>
  <Teleport to="body">
    <div v-if="isActive && activeStep" class="gt-root" role="dialog" aria-modal="true" aria-label="分步引导">
      <div class="gt-block" :class="{ 'gt-block--dim': !found }" />
      <div v-if="found" class="gt-spot" :style="spotStyle" />
      <div ref="bubbleRef" class="gt-bubble" :style="tooltipStyle">
        <div class="gt-bubble-head">
          <span class="gt-count">{{ index + 1 }} / {{ total }}</span>
          <button class="gt-close" type="button" aria-label="关闭引导" @click="skip"><UiIcon name="close" /></button>
        </div>
        <h4 class="hf-panel-title gt-title">{{ activeStep.title }}</h4>
        <p class="gt-content">{{ activeStep.content }}</p>
        <div class="gt-actions">
          <button v-if="index > 0" class="hf-btn" type="button" @click="prev">上一步</button>
          <button class="hf-btn hf-btn--ghost" type="button" @click="skip">跳过</button>
          <button class="hf-btn hf-btn--primary" type="button" @click="next">
            {{ isLast ? '完成' : '下一步' }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.gt-root {
  position: fixed;
  inset: 0;
  z-index: var(--z-modal, 9999);
}

/* 透明点击拦截层：阻断底层页面交互 */
.gt-block {
  position: fixed;
  inset: 0;
  z-index: var(--hf-z-raised);
}
.gt-block--dim {
  background: rgba(6, 5, 4, 0.74);
}

/* 聚光挖洞：巨大外阴影把目标以外的区域压暗 */
.gt-spot {
  position: fixed;
  z-index: calc(var(--hf-z-local) - 8);
  pointer-events: none;
  border-radius: var(--hf-r-md);
  box-shadow:
    0 0 0 9999px rgba(6, 5, 4, 0.74),
    inset 0 0 0 1px rgba(var(--accent-rgb), 0.55);
  transition: left var(--hf-motion-lg) var(--hf-ease-base), top var(--hf-motion-lg) var(--hf-ease-base), width var(--hf-motion-lg) var(--hf-ease-base), height var(--hf-motion-lg) var(--hf-ease-base);
}

.gt-bubble {
  position: fixed;
  z-index: calc(var(--hf-z-local) - 7);
  width: min(300px, calc(100vw - 32px));
  padding: var(--hf-s-md) var(--hf-s-lg) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  background: var(--bg-panel, #1a1612);
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.55);
  transition: left var(--hf-motion-lg) var(--hf-ease-base), top var(--hf-motion-lg) var(--hf-ease-base);
}

.gt-bubble-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--hf-s-xs);
}

.gt-count {
  font-size: var(--hf-f-xs);
  letter-spacing: 0.1em;
  color: rgba(var(--accent-text-rgb), 0.85);
}

.gt-close {
  border: none;
  background: transparent;
  color: rgba(var(--text-primary-rgb), 0.5);
  font-size: var(--hf-f-sm);
  line-height: 1;
  cursor: pointer;
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
}
.gt-close:hover { color: var(--text-primary); background: rgba(var(--accent-rgb), 0.12); }

.gt-title {
  margin: 0 0 var(--hf-s-xs);
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--accent-text);
  letter-spacing: 0.5px;
}

.gt-content {
  margin: 0 0 var(--hf-s-md);
  font-size: var(--hf-f-sm);
  line-height: 1.6;
  color: rgba(var(--text-primary-rgb), 0.8);
}

.gt-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--hf-s-sm);
}

.gt-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.06);
  color: rgba(var(--text-primary-rgb), 0.82);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.gt-btn:hover { border-color: rgba(var(--accent-rgb), 0.85); }

.gt-btn--ghost {
  margin-right: auto;
  border-color: transparent;
  background: transparent;
  color: rgba(var(--text-primary-rgb), 0.5);
}
.gt-btn--ghost:hover { color: rgba(var(--text-primary-rgb), 0.8); background: rgba(var(--accent-rgb), 0.08); }

.gt-btn--primary {
  border-color: rgba(var(--accent-rgb), 0.85);
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-text);
  font-weight: var(--hf-fw-semibold);
}
</style>

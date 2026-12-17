<script setup lang="ts">
import UiIcon from './UiIcon.vue'
import type { UiIconName } from './hfIcons'
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    tone?: 'info' | 'success' | 'warning' | 'error'
    closable?: boolean
    /** 默认自动隐藏：设毫秒数；0 不自动隐藏 */
    autoHideMs?: number
    /** 左侧图标：emoji 或文字符号；空则用语义默认 */
    icon?: string
  }>(),
  {
    tone: 'info',
    closable: false,
    autoHideMs: 0,
  },
)

const emit = defineEmits<{
  (e: 'close'): void
}>()

const defaultIcon = computed<UiIconName>(() => {
  switch (props.tone) {
    case 'info': return 'info'
    case 'success': return 'check'
    case 'warning': return 'warning'
    case 'error': return 'close'
  }
})

// auto-hide
let hideTimer: ReturnType<typeof setTimeout> | null = null
import { onMounted, onBeforeUnmount } from 'vue'
onMounted(() => {
  if (props.autoHideMs > 0 && props.closable) {
    hideTimer = setTimeout(() => emit('close'), props.autoHideMs)
  }
})
onBeforeUnmount(() => {
  if (hideTimer) clearTimeout(hideTimer)
})

function onClose() {
  if (hideTimer) clearTimeout(hideTimer)
  emit('close')
}
</script>

<template>
  <div
    class="hf-alert"
    :class="`hf-alert--${tone}`"
    role="alert"
    :aria-live="tone === 'error' ? 'assertive' : 'polite'"
  >
    <span class="hf-alert__icon" aria-hidden="true">
    <template v-if="icon">{{ icon }}</template>
    <UiIcon v-else :name="defaultIcon" />
  </span>
    <div class="hf-alert__content">
      <slot />
    </div>
    <button
      v-if="closable"
      type="button"
      class="hf-alert__close"
      aria-label="关闭"
      @click="onClose"
    ><UiIcon name="close" /></button>
  </div>
</template>

<style scoped>
.hf-alert {
  display: flex;
  align-items: flex-start;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--radius-md, 10px);
  border: 1px solid transparent;
  font-family: var(--font-body-zh);
  font-size: var(--hf-f-sm);
  line-height: 1.55;
  transition:
    border-color calc(var(--hf-motion-md) / var(--hf-animate-speed, 1)) var(--hf-ease-base),
    background-color calc(var(--hf-motion-md) / var(--hf-animate-speed, 1)) var(--hf-ease-base);
}
.hf-alert__icon {
  flex: none;
  width: 20px;
  height: 20px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-bold);
  border-radius: 50%;
  line-height: 1;
}
.hf-alert__content {
  flex: 1;
  color: var(--text-bright);
  /* 允许 Alert 内嵌套段落/链接；默认不加粗，避免视觉过重 */
}
.hf-alert__content :deep(p) { margin: 0; }
.hf-alert__content :deep(p + p) { margin-top: var(--hf-s-xs); }
.hf-alert__content :deep(a) {
  color: inherit;
  text-decoration: underline;
  text-underline-offset: 2px;
}

/* 关闭按钮 */
.hf-alert__close {
  flex: none;
  width: 22px;
  height: 22px;
  padding: 0;
  border: none;
  border-radius: var(--hf-r-xs);
  background: transparent;
  color: var(--text-medium);
  font-size: var(--hf-f-base);
  line-height: 1;
  cursor: pointer;
  transition:
    background-color calc(var(--hf-motion-sm) / var(--hf-animate-speed, 1)) var(--hf-ease-base),
    color calc(var(--hf-motion-sm) / var(--hf-animate-speed, 1)) var(--hf-ease-base);
}
@media (hover: hover) {
  .hf-alert__close:hover {
    background: var(--hf-overlay-white-7);
    color: var(--text-primary);
  }
}
.hf-alert__close:focus-visible {
  outline: none;
  box-shadow:
    0 0 0 2px var(--bg-primary),
    0 0 0 4px rgba(var(--accent-rgb), 0.5);
}

/* === 四种语义色调 === */
/* info：蓝紫中性 */
.hf-alert--info {
  background: rgba(110, 160, 220, 0.08);
  border-color: rgba(110, 160, 220, 0.25);
}
.hf-alert--info .hf-alert__icon {
  background: rgba(110, 160, 220, 0.22);
  color: #8ab4e0;
}

/* success：绿 */
.hf-alert--success {
  background: rgba(88, 174, 112, 0.08);
  border-color: rgba(88, 174, 112, 0.28);
}
.hf-alert--success .hf-alert__icon {
  background: rgba(88, 174, 112, 0.22);
  color: #97d7a8;
}

/* warning：黄橙 */
.hf-alert--warning {
  background: rgba(224, 170, 71, 0.08);
  border-color: rgba(224, 170, 71, 0.28);
}
.hf-alert--warning .hf-alert__icon {
  background: rgba(224, 170, 71, 0.22);
  color: #f1c062;
}

/* error：红 */
.hf-alert--error {
  background: rgba(var(--danger-rgb, 210, 82, 82), 0.08);
  border-color: rgba(var(--danger-rgb, 210, 82, 82), 0.3);
}
.hf-alert--error .hf-alert__icon {
  background: rgba(var(--danger-rgb, 210, 82, 82), 0.22);
  color: var(--danger);
}

/* 减少动态 */
@media (prefers-reduced-motion: reduce) {
  .hf-alert,
  .hf-alert__close { transition: none; }
}

/* 窄屏：内边距收一档 */
@media (max-width: 639px) {
  .hf-alert {
    padding: var(--hf-s-sm) var(--hf-s-md);
    gap: var(--hf-s-sm);
    font-size: var(--hf-f-xs);
  }
}
</style>

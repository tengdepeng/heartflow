<script setup lang="ts">
import UiIcon from './UiIcon.vue'
withDefaults(
  defineProps<{
    /** pill（胶囊）| square（方角）| dot（小圆点） */
    variant?: 'pill' | 'square' | 'dot'
    /** 语义色：neutral | accent | success | warning | danger | info */
    tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info'
    /** 是否为选中态（可交互徽章的 active 状态） */
    active?: boolean
    /** 是否可关闭：右侧显 ✕ 按钮，close 事件在关闭时触发 */
    closable?: boolean
    disabled?: boolean
    /** aria-label 仅在 closable + 无子 slot 文本时需要 */
    ariaLabel?: string
  }>(),
  {
    variant: 'pill',
    tone: 'neutral',
    active: false,
    closable: false,
    disabled: false,
  },
)

const emit = defineEmits<{
  /** 点击交互（鼠标或 Enter/Space 键触发） */
  (e: 'click', ev: Event): void
  /** 关闭按钮点击 */
  (e: 'close', ev: MouseEvent): void
}>()

function onClose(e: MouseEvent) {
  e.stopPropagation()
  emit('close', e)
}
</script>

<template>
  <span
    class="hf-badge"
    :class="[
      `hf-badge--${variant}`,
      `hf-badge--${tone}`,
      { 'is-active': active, 'is-disabled': disabled },
    ]"
    role="button"
    tabindex="0"
    :aria-label="ariaLabel || undefined"
    :aria-pressed="active || undefined"
    :aria-disabled="disabled || undefined"
    @click="emit('click', $event)"
    @keydown.enter="emit('click', $event)"
  >
    <slot />
    <button
      v-if="closable"
      type="button"
      class="hf-badge__close"
      aria-label="关闭"
      @click="onClose"
    >
      <UiIcon name="close" />
    </button>
  </span>
</template>

<style scoped>
.hf-badge {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  font-family: var(--font-body-zh);
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  line-height: 1.4;
  cursor: pointer;
  user-select: none;
  border: 1px solid transparent;
  transition:
    background-color calc(calc(var(--hf-motion-md) - 20ms) / var(--hf-animate-speed, 1)) var(--hf-ease-base),
    border-color calc(calc(var(--hf-motion-md) - 20ms) / var(--hf-animate-speed, 1)) var(--hf-ease-base),
    color calc(calc(var(--hf-motion-md) - 20ms) / var(--hf-animate-speed, 1)) var(--hf-ease-base),
    box-shadow calc(calc(var(--hf-motion-md) - 20ms) / var(--hf-animate-speed, 1)) var(--hf-ease-base);
  -webkit-tap-highlight-color: transparent;
}

/* 变体形状 */
.hf-badge--pill { border-radius: var(--hf-r-pill); }
.hf-badge--square { border-radius: var(--radius-md, 10px); padding: var(--hf-s-xs) var(--hf-s-sm); }
.hf-badge--dot {
  padding: var(--hf-s-xxs) var(--hf-s-sm) var(--hf-s-xxs) var(--hf-s-xs);
  gap: var(--hf-s-xs);
}
.hf-badge--dot::before {
  content: '';
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
  flex: none;
  opacity: 0.7;
}

/* === 语义色调 === */
/* neutral：默认中性灰 */
.hf-badge--neutral {
  background: var(--hf-overlay-white-3);
  border-color: var(--border-light);
  color: var(--text-medium);
}
.hf-badge--neutral.is-active {
  background: var(--hf-overlay-white-7);
  border-color: var(--border-color);
  color: var(--text-primary);
}

/* accent：琥珀主色 */
.hf-badge--accent {
  background: rgba(var(--accent-rgb), 0.08);
  border-color: rgba(var(--accent-rgb), 0.25);
  color: var(--accent-text);
}
.hf-badge--accent.is-active {
  background: rgba(var(--accent-rgb), 0.2);
  border-color: rgba(var(--accent-rgb), 0.85);
  color: var(--accent-text);
  box-shadow: 0 0 0 1px rgba(var(--accent-rgb), 0.3);
}

/* success：绿 */
.hf-badge--success {
  background: rgba(88, 174, 112, 0.1);
  border-color: rgba(88, 174, 112, 0.3);
  color: #7ec793;
}
.hf-badge--success.is-active {
  background: rgba(88, 174, 112, 0.2);
  border-color: rgba(88, 174, 112, 0.5);
  color: #97d7a8;
}

/* warning：黄橙 */
.hf-badge--warning {
  background: rgba(224, 170, 71, 0.1);
  border-color: rgba(224, 170, 71, 0.3);
  color: #e0aa47;
}
.hf-badge--warning.is-active {
  background: rgba(224, 170, 71, 0.2);
  border-color: rgba(224, 170, 71, 0.5);
}

/* danger：红 */
.hf-badge--danger {
  background: rgba(var(--danger-rgb, 210, 82, 82), 0.1);
  border-color: rgba(var(--danger-rgb, 210, 82, 82), 0.3);
  color: var(--danger);
}
.hf-badge--danger.is-active {
  background: rgba(var(--danger-rgb, 210, 82, 82), 0.2);
  border-color: rgba(var(--danger-rgb, 210, 82, 82), 0.5);
}

/* info：蓝 */
.hf-badge--info {
  background: rgba(110, 160, 220, 0.1);
  border-color: rgba(110, 160, 220, 0.3);
  color: #8ab4e0;
}
.hf-badge--info.is-active {
  background: rgba(110, 160, 220, 0.2);
  border-color: rgba(110, 160, 220, 0.5);
}

/* === 交互态 === */
@media (hover: hover) {
  .hf-badge:hover:not(.is-disabled) {
    border-color: var(--accent-dim);
    transform: translateY(-1px);
  }
}
.hf-badge:active:not(.is-disabled) {
  transform: translateY(0) scale(0.97);
}

/* focus-visible：双层环 */
.hf-badge:focus-visible {
  outline: none;
  box-shadow:
    0 0 0 2px var(--bg-primary),
    0 0 0 4px rgba(var(--accent-rgb), 0.55);
}

/* 禁用 */
.hf-badge.is-disabled {
  opacity: 0.4;
  cursor: not-allowed;
  pointer-events: none;
  transform: none;
}

/* 关闭按钮 */
.hf-badge__close {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  padding: 0;
  margin-left: var(--hf-s-xxs);
  border: none;
  border-radius: 50%;
  background: transparent;
  color: inherit;
  font-size: var(--hf-f-xs);
  line-height: 1;
  cursor: pointer;
  opacity: 0.6;
  transition:
    background-color calc(var(--hf-motion-sm) / var(--hf-animate-speed, 1)) var(--hf-ease-base),
    opacity calc(var(--hf-motion-sm) / var(--hf-animate-speed, 1)) var(--hf-ease-base);
}
@media (hover: hover) {
  .hf-badge__close:hover {
    opacity: 1;
    background: var(--hf-overlay-white-8);
  }
}

/* 减少动态 */
@media (prefers-reduced-motion: reduce) {
  .hf-badge,
  .hf-badge__close { transition: none; }
}
</style>

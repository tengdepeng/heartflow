<script setup lang="ts">
withDefaults(
  defineProps<{
    variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
    size?: 'sm' | 'md'
    type?: 'button' | 'submit' | 'reset'
    disabled?: boolean
    block?: boolean
  }>(),
  {
    variant: 'primary',
    size: 'md',
    type: 'button',
    disabled: false,
    block: false,
  },
)

defineEmits<{ (e: 'click', ev: MouseEvent): void }>()
</script>

<template>
  <button
    class="hf-btn"
    :class="[
      `hf-btn--${variant}`,
      size === 'sm' ? 'hf-btn--sm' : '',
      { 'hf-btn--block': block },
    ]"
    :type="type"
    :disabled="disabled"
    @click="$emit('click', $event)"
  >
    <slot />
  </button>
</template>

<style scoped>
.hf-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-sm, 8px);
  min-height: var(--hf-ctrl-btn, 40px);
  padding: var(--hf-s-md, 12px) var(--hf-s-xl, 20px);
  border: 1px solid transparent;
  border-radius: var(--hf-r-md, 10px);
  font-family: var(--font-body-zh);
  font-size: var(--hf-f-base, 14px);
  font-weight: var(--hf-fw-semibold);
  line-height: 1.2;
  cursor: pointer;
  user-select: none;
  position: relative;
  overflow: hidden;
  isolation: isolate;
  transition:
    background-color calc(calc(var(--hf-motion-md) - 20ms) / var(--hf-animate-speed, 1)) var(--hf-ease-base),
    border-color calc(calc(var(--hf-motion-md) - 20ms) / var(--hf-animate-speed, 1)) var(--hf-ease-base),
    color calc(calc(var(--hf-motion-md) - 20ms) / var(--hf-animate-speed, 1)) var(--hf-ease-base),
    box-shadow calc(calc(var(--hf-motion-md) - 20ms) / var(--hf-animate-speed, 1)) var(--hf-ease-base),
    transform calc(calc(var(--hf-motion-md) - 20ms) / var(--hf-animate-speed, 1)) var(--hf-ease-base);
  -webkit-tap-highlight-color: transparent;
}
.hf-btn--block { width: 100%; }

/* ---- 小尺寸（sm）变体 ---- */
.hf-btn--sm {
  min-height: 28px;
  padding: var(--hf-s-xs, 4px) var(--hf-s-sm, 8px);
  font-size: var(--hf-f-xs, 12px);
  font-weight: var(--hf-fw-medium);
  border-radius: var(--hf-r-xs, 4px);
}
.hf-btn--sm::before { display: none; } /* 小尺寸光泽扫过太密集 */

/* 光泽扫过 */
.hf-btn::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: linear-gradient(115deg, transparent 32%, rgba(var(--hf-white-rgb), 0.22) 50%, transparent 68%);
  transform: translateX(-130%);
  transition: transform calc(var(--hf-motion-3xl) - 50ms) var(--hf-ease-smooth);
  pointer-events: none;
}
@media (hover: hover) {
  .hf-btn--primary:hover::before,
  .hf-btn--secondary:hover::before { transform: translateX(130%); }
}

/* Primary */
.hf-btn--primary {
  background: var(--accent);
  color: #1a1208;
}
.hf-btn--primary:active:not(:disabled) { transform: translateY(1px) scale(0.975); }

/* Secondary */
.hf-btn--secondary {
  background: transparent;
  color: var(--accent-text);
  border-color: var(--border-color);
}
.hf-btn--secondary:active:not(:disabled) {
  transform: translateY(1px) scale(0.975);
  background: var(--accent-glow);
  border-color: var(--accent-dim);
}

/* Ghost */
.hf-btn--ghost {
  background: transparent;
  color: var(--text-medium);
}
.hf-btn--ghost:active:not(:disabled) {
  transform: translateY(1px) scale(0.975);
  background: var(--bg-surface);
  color: var(--text-primary);
}

/* Danger */
.hf-btn--danger {
  background: var(--danger);
  color: #1a0a0a;
}
.hf-btn--danger:active:not(:disabled) { transform: translateY(1px) scale(0.975); }

/* Hover 族——收进 (hover:hover) 防触屏粘滞 */
@media (hover: hover) {
  .hf-btn--primary:hover:not(:disabled) {
    filter: brightness(1.08);
    box-shadow: var(--shadow-glow);
    transform: translateY(-1px);
  }
  .hf-btn--secondary:hover:not(:disabled) {
    background: var(--bg-surface);
    border-color: var(--accent-dim);
  }
  .hf-btn--ghost:hover:not(:disabled) {
    background: var(--bg-surface);
    color: var(--text-primary);
  }
  .hf-btn--danger:hover:not(:disabled) {
    filter: brightness(1.06);
    transform: translateY(-1px);
  }
}

/* Disabled：褪色 + 轻度去饱和，保留变体身份 */
.hf-btn:disabled {
  opacity: 0.45;
  filter: grayscale(0.25);
  cursor: not-allowed;
  box-shadow: none;
  transform: none;
}

/* A11y focus ring */
.hf-btn:focus-visible {
  outline: none;
  box-shadow: var(--hf-ring-focus);
}

@media (max-width: 639px) {
  .hf-btn {
    min-height: 38px;
    padding: var(--hf-s-sm) var(--hf-s-lg);
    font-size: var(--hf-f-sm);
  }
}

@media (prefers-reduced-motion: reduce) {
  .hf-btn::before { transition: none; }
  .hf-btn--primary:hover::before,
  .hf-btn--secondary:hover::before { transform: none; }
}
</style>

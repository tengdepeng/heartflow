<script setup lang="ts">
import UiIcon from './UiIcon.vue'
import { useEscapeDismiss } from '../../composables/useEscapeDismiss'
import { useBodyScrollLock } from '../../composables/useBodyScrollLock'

const props = withDefaults(
  defineProps<{
    modelValue?: boolean
    title?: string
  }>(),
  { modelValue: false, title: '' },
)

const emit = defineEmits<{ (e: 'update:modelValue', value: boolean): void }>()

function close() {
  emit('update:modelValue', false)
}

// Esc 关闭：走全站浮层统一契约。
// 修掉了原实现的缺陷：此前无论浮层开合都会在 Esc 时 emit('update:modelValue', false)，
// 关闭态也在劫持全局 Esc；现由契约层判定「仅打开时响应」。
useEscapeDismiss(() => props.modelValue, close)
// 打开期间锁住背景滚动，关闭/卸载自动还原
useBodyScrollLock(() => props.modelValue)
</script>

<template>
  <Teleport to="body">
    <Transition name="hf-modal">
      <div v-if="modelValue" class="hf-modal-mask" @click.self="close">
        <div class="hf-modal" role="dialog" aria-modal="true" :aria-label="title || '对话框'">
          <header v-if="title || $slots.header" class="hf-modal__head">
            <slot name="header">
              <h3 class="hf-modal__title">{{ title }}</h3>
            </slot>
            <button class="hf-modal__close" aria-label="关闭" type="button" @click="close">
              <UiIcon name="close" />
            </button>
          </header>
          <div class="hf-modal__body">
            <slot />
          </div>
          <footer v-if="$slots.footer" class="hf-modal__foot">
            <slot name="footer" />
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.hf-modal-mask {
  position: fixed;
  inset: 0;
  /* 遮罩色 token 化：原 rgba(10,8,6,.6) 是离网手写值，改由 --bg-primary-rgb 派生，
     全局调色（含浅底模式）时遮罩随之统一 */
  background: rgba(var(--bg-primary-rgb), 0.62);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  display: grid;
  place-items: center;
  /* NOTE: 裸 z-index 待收敛（宪法要求消费 --z-*）。此处维持 1000 不变，
     因为改用 --z-modal(9999) 会抬到 Aura(1500)/安全岛(1999) 之上、并与
     Toast 同层，属于堆叠行为变更，需另行确认后再动。 */
  z-index: var(--hf-z-dialog);
}
.hf-modal {
  background: var(--bg-elevated);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-lg, 16px);
  padding: var(--spacing-lg);
  box-shadow: var(--shadow);
  /* 窄屏不溢出：360px 屏上 min(320px,92vw) 自动收窄 */
  min-width: min(320px, 92vw);
  max-width: 90vw;
  max-height: 85vh;
  overflow: auto;
  overscroll-behavior: contain;
}
.hf-modal__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--spacing-md);
  margin-bottom: var(--spacing-md);
}
.hf-modal__title {
  font-family: var(--font-heading-zh);
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
  margin: 0;
}
/* 关闭键：命中区 ≥30×30（满足 WCAG 2.2 SC 2.5.8 的 24×24），
   补 hover / active / focus-visible 三态 */
.hf-modal__close {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 30px;
  min-height: 30px;
  padding: 0;
  background: transparent;
  border: none;
  color: var(--text-medium);
  font-size: var(--hf-f-xl);
  line-height: 1;
  cursor: pointer;
  border-radius: var(--radius-md, 10px);
  transition:
    background-color calc(calc(var(--hf-motion-md) - 20ms) / var(--hf-animate-speed, 1)) var(--hf-ease-base),
    color calc(calc(var(--hf-motion-md) - 20ms) / var(--hf-animate-speed, 1)) var(--hf-ease-base),
    transform calc(calc(var(--hf-motion-md) - 20ms) / var(--hf-animate-speed, 1)) var(--hf-ease-base);
}
@media (hover: hover) {
  .hf-modal__close:hover {
    background: var(--bg-surface);
    color: var(--text-primary);
  }
}
.hf-modal__close:active {
  transform: scale(0.94);
}
.hf-modal__close:focus-visible {
  outline: none;
  background: var(--bg-surface);
  color: var(--text-primary);
  box-shadow:
    var(--hf-ring-focus);
}
.hf-modal__body {
  /* 正文对比度：原 --text-medium（α0.5）偏弱，提到 --text-bright（α0.7） */
  color: var(--text-bright);
}
.hf-modal__foot {
  margin-top: var(--spacing-lg);
  display: flex;
  gap: var(--hf-s-md);
  justify-content: flex-end;
}

/* 遮罩淡入淡出（不再整屏 scale，避免模糊背景发飘）；
   内层面板用 modal-pop 弹入，终态 transform:none（不为后代创建 containing block） */
.hf-modal-enter-active,
.hf-modal-leave-active {
  transition: opacity calc(calc(var(--hf-motion-lg) + 10ms) / var(--hf-animate-speed, 1)) var(--hf-ease-base);
}
.hf-modal-enter-from,
.hf-modal-leave-to {
  opacity: 0;
}
.hf-modal-enter-active .hf-modal {
  animation: modal-pop calc(0.34s / var(--hf-animate-speed, 1)) var(--hf-ease-smooth);
}
.hf-modal-leave-active .hf-modal {
  animation: modal-pop calc(0.2s / var(--hf-animate-speed, 1)) var(--hf-ease-smooth) reverse;
}
@keyframes modal-pop {
  from { opacity: 0; transform: translateY(12px) scale(0.96); }
  to { opacity: 1; transform: none; }
}
/* 减少动态：仅淡入淡出，取消缩放 */
@media (prefers-reduced-motion: reduce) {
  .hf-modal-enter-active,
  .hf-modal-leave-active { transition: opacity var(--hf-motion-md) var(--hf-ease-base); }
  .hf-modal-enter-active .hf-modal,
  .hf-modal-leave-active .hf-modal { animation: none; }
}

/* 窄屏：内边距与标题收敛一档 */
@media (max-width: 639px) {
  .hf-modal {
    padding: var(--spacing-md);
  }
  .hf-modal__title {
    font-size: var(--hf-f-lg);
  }
}
</style>

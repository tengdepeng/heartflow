<template>
  <!-- 总开关关闭 / 已展示过 → 零 DOM。引导只在用户主动开启后首次进首页出现一次。 -->
  <Teleport to="body">
    <div
      v-if="visible"
      class="hf-onboard"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hf-onboard-title"
      data-testid="hf-onboard"
    >
      <div class="hf-onboard__backdrop" />
      <section ref="cardRef" class="hf-onboard__card">
        <h2 id="hf-onboard-title" class="hf-onboard__title">先把顺手的东西打开</h2>
        <p class="hf-onboard__desc">
          下面几项默认都是关的。想用哪个就勾哪个，跳过也不会打开任何东西；
          之后随时能在「设置 → 首次引导」里重看。全部只在这台设备上生效。
        </p>
        <ul class="hf-onboard__list">
          <li v-for="item in items" :key="item.key" class="hf-onboard__item">
            <label class="hf-onboard__label">
              <input
                type="checkbox"
                class="hf-onboard__check"
                :checked="picked.has(item.key)"
                :data-testid="`hf-onboard-check-${item.key}`"
                @change="toggle(item.key, ($event.target as HTMLInputElement).checked)"
              />
              <span class="hf-onboard__text">
                <strong class="hf-onboard__name">{{ item.label }}</strong>
                <span class="hf-onboard__hint">{{ item.hint }}</span>
              </span>
            </label>
          </li>
        </ul>
        <div class="hf-onboard__actions">
          <button class="hf-onboard__btn hf-onboard__btn--ghost" type="button" data-testid="hf-onboard-skip" @click="skip">跳过</button>
          <button class="hf-onboard__btn hf-onboard__btn--primary" type="button" data-testid="hf-onboard-apply" @click="apply">
            开启所选{{ picked.size ? `（${picked.size}）` : '' }}
          </button>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
// 首次体验引导 · 呈现层：纯逻辑在 modules/customization/home-onboarding.ts。
// 宪法第二条：总开关默认关、一次展示持久化、勾选才写 KV、跳过零强制。
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { useBodyScrollLock } from '../composables/useBodyScrollLock'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'
import {
  ONBOARDING_ITEMS,
  useHomeOnboarding,
  shouldShowOnboarding,
  markOnboardingShown,
  applyOnboardingChoices,
} from '../modules/customization/home-onboarding'

const { enabled, shown } = useHomeOnboarding()
const items = ONBOARDING_ITEMS
const picked = ref<Set<string>>(new Set())
const visible = computed(() => shouldShowOnboarding(enabled.value, shown.value))
useBodyScrollLock(visible)
const cardRef = ref<HTMLElement | null>(null)

function toggle(key: string, checked: boolean): void {
  const next = new Set(picked.value)
  if (checked) next.add(key)
  else next.delete(key)
  picked.value = next
}

/** 消费一次：无论勾选或跳过，都标记已展示，绝不二次打扰。 */
function close(): void {
  markOnboardingShown()
  picked.value = new Set()
  restoreFocus()
}

function apply(): void {
  applyOnboardingChoices([...picked.value])
  close()
}

function skip(): void {
  // 零强制：跳过不写任何增强项 KV，只记本次已展示。
  close()
}

// 模态三件套：进入时焦点移入，退出时归还触发点；Esc 关闭（同跳过）。
let previousFocus: HTMLElement | null = null
function rememberFocus(): void {
  previousFocus = typeof document !== 'undefined'
    ? (document.activeElement as HTMLElement | null)
    : null
}
function restoreFocus(): void {
  previousFocus?.focus?.()
  previousFocus = null
}
function onKey(e: KeyboardEvent): void {
  if (!visible.value) return
  if (e.key !== 'Tab') return
  // 简易焦点围栏：只在本卡片内循环，避免 tab 落到被遮挡的首页控件。
  const card = cardRef.value
  if (!card) return
  const focusables = Array.from(card.querySelectorAll<HTMLElement>(
    'button:not([disabled]), input:not([disabled])',
  ))
  if (!focusables.length) return
  const first = focusables[0]
  const last = focusables[focusables.length - 1]
  const active = document.activeElement as HTMLElement | null
  if (e.shiftKey && active === first) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && active === last) {
    e.preventDefault()
    first.focus()
  }
}

watch(visible, async (on) => {
  if (on) {
    rememberFocus()
    await nextTick()
    const first = cardRef.value?.querySelector<HTMLElement>('input, button')
    first?.focus?.()
  }
}, { immediate: true })

// Esc 走全站浮层栈（同跳过），只关最上层
useEscapeDismiss(() => visible.value, skip)

onMounted(() => { window.addEventListener('keydown', onKey) })
onUnmounted(() => { window.removeEventListener('keydown', onKey) })
</script>

<style scoped>
.hf-onboard {
  position: fixed;
  inset: 0;
  z-index: var(--z-modal, 9999);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--hf-s-lg);
}
.hf-onboard__backdrop {
  position: absolute;
  inset: 0;
  background: rgba(6, 5, 4, 0.7);
}
.hf-onboard__card {
  position: relative;
  width: min(480px, 100%);
  max-height: calc(100dvh - 2 * var(--hf-s-lg));
  overflow-y: auto;
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  border: 1px solid rgba(var(--accent-rgb), 0.34);
  background: var(--bg-panel, #1a1612);
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.6);
  color: var(--text-primary);
}
.hf-onboard__title {
  margin: 0 0 var(--hf-s-sm);
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  color: var(--accent-text, var(--accent));
}
.hf-onboard__desc {
  margin: 0 0 var(--hf-s-md);
  font-size: var(--hf-f-sm);
  line-height: 1.65;
  color: rgba(var(--text-primary-rgb), 0.78);
}
.hf-onboard__list {
  list-style: none;
  margin: 0 0 var(--hf-s-md);
  padding: 0;
  display: grid;
  gap: var(--hf-s-xs);
}
.hf-onboard__item {
  border: 1px solid var(--hf-overlay-white-10, rgba(255, 255, 255, 0.1));
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
}
.hf-onboard__label {
  display: flex;
  align-items: flex-start;
  gap: var(--hf-s-sm);
  cursor: pointer;
}
.hf-onboard__check {
  margin-top: 2px;
  accent-color: var(--accent, #d4a15a);
  width: 16px;
  height: 16px;
  flex: none;
}
.hf-onboard__text { display: grid; gap: 2px; }
.hf-onboard__name { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); }
.hf-onboard__hint {
  font-size: var(--hf-f-xs);
  line-height: 1.5;
  color: rgba(var(--text-primary-rgb), 0.66);
}
.hf-onboard__actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--hf-s-sm);
}
.hf-onboard__btn {
  min-height: 36px;
  padding: 0 var(--hf-s-lg);
  border-radius: var(--hf-r-pill, 8px);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
}
.hf-onboard__btn--ghost {
  border: 1px solid var(--hf-overlay-white-10, rgba(255, 255, 255, 0.1));
  background: transparent;
  color: rgba(var(--text-primary-rgb), 0.72);
}
.hf-onboard__btn--primary {
  border: 1px solid var(--accent, #d4a15a);
  background: rgba(var(--accent-rgb), 0.2);
  color: var(--accent-text, var(--accent));
  font-weight: var(--hf-fw-semibold);
}
.hf-onboard__btn:focus-visible,
.hf-onboard__check:focus-visible {
  outline: 2px solid var(--accent, #d4a15a);
  outline-offset: 2px;
}
</style>

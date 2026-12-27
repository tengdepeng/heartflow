<template>
  <!-- 今日小笺：点击计时球弹出的半透明浮层，Apple 风格（系统字体 / 分段控件 / 克制的蓝与灰）。
       统计 / 今日 / 计时三个 Tab 复用现有组件，功能保持不变；不再保留右上角朱印入口。 -->
  <Teleport to="body">
    <Transition name="pocket-fade">
      <section
        v-if="open"
        id="pocket-card-dialog"
        ref="cardRef"
        class="pocket-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pocket-card-title"
        tabindex="-1"
        data-test="pocket-card"
      >
        <header class="pocket-card__head">
          <span id="pocket-card-title" class="pocket-card__title">今日小笺</span>
          <button
            class="pocket-card__close"
            type="button"
            aria-label="收起小笺"
            data-test="pocket-close"
            @click="close"
          >
            <svg viewBox="0 0 14 14" width="11" height="11" aria-hidden="true">
              <path d="M2 2 L12 12 M12 2 L2 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none" />
            </svg>
          </button>
        </header>

        <nav class="pocket-tabs" role="tablist" aria-label="小笺分区">
          <button
            v-for="(t, idx) in tabs"
            :key="t.key"
            :id="`pocket-tab-${t.key}`"
            type="button"
            role="tab"
            :class="['pocket-tab', { active: tab === t.key }]"
            :aria-selected="tab === t.key"
            :aria-controls="`pocket-pane-${t.key}`"
            :tabindex="tab === t.key ? 0 : -1"
            :data-test="`pocket-tab-${t.key}`"
            @click="pick(t.key)"
            @keydown="onTabKeydown($event, idx)"
          >{{ t.label }}</button>
        </nav>

        <div
          :id="`pocket-pane-${tab}`"
          class="pocket-card__body"
          role="tabpanel"
          :aria-labelledby="`pocket-tab-${tab}`"
          tabindex="0"
          :data-test="`pocket-pane-${tab}`"
        >
          <slot :name="tab" />
        </div>
      </section>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { ref, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'
import { useBodyScrollLock } from '../composables/useBodyScrollLock'

type PocketTab = 'stat' | 'today' | 'timer'

const props = defineProps<{
  open: boolean
  tab?: PocketTab
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  'update:tab': [value: PocketTab]
}>()

const tabs: { key: PocketTab; label: string }[] = [
  { key: 'stat', label: '统计' },
  { key: 'today', label: '今日' },
  { key: 'timer', label: '计时' },
]

const cardRef = ref<HTMLElement | null>(null)
let lastFocus: HTMLElement | null = null

function close() { emit('update:open', false) }
function pick(key: PocketTab) { emit('update:tab', key) }

function focusableInCard(): HTMLElement[] {
  if (!cardRef.value) return []
  const list = cardRef.value.querySelectorAll<HTMLElement>(
    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
  )
  return Array.from(list).filter(el => el.getClientRects().length > 0 || el === document.activeElement)
}

function onWindowKeydown(e: KeyboardEvent) {
  if (!props.open) return
  if (e.key !== 'Tab') return
  const items = focusableInCard()
  if (!items.length) {
    e.preventDefault()
    cardRef.value?.focus()
    return
  }
  const first = items[0]
  const last = items[items.length - 1]
  const active = document.activeElement as HTMLElement | null
  if (!active || !items.includes(active)) {
    e.preventDefault()
    ;(e.shiftKey ? last : first).focus()
    return
  }
  if (e.shiftKey && active === first) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && active === last) {
    e.preventDefault()
    first.focus()
  }
}

function onDocPointerDown(e: Event) {
  if (!props.open) return
  const target = e.target as Node | null
  if (!target) return
  if (cardRef.value?.contains(target)) return
  // 计时球自身是快捷入口（点击会切到计时 Tab），不当成「点外关闭」
  if (target instanceof Element && target.closest('.focus-orb')) return
  close()
}

function onTabKeydown(e: KeyboardEvent, idx: number) {
  const keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End']
  if (!keys.includes(e.key)) return
  e.preventDefault()
  const count = tabs.length
  let next = idx
  if (e.key === 'ArrowRight') next = (idx + 1) % count
  else if (e.key === 'ArrowLeft') next = (idx - 1 + count) % count
  else if (e.key === 'Home') next = 0
  else if (e.key === 'End') next = count - 1
  const key = tabs[next].key
  emit('update:tab', key)
  nextTick(() => {
    cardRef.value?.querySelector<HTMLElement>(`[data-test="pocket-tab-${key}"]`)?.focus()
  })
}

watch(() => props.open, async (open, wasOpen) => {
  if (open) {
    lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    await nextTick()
    cardRef.value?.querySelector<HTMLElement>('[data-test="pocket-close"]')?.focus()
  } else if (wasOpen) {
    await nextTick()
    const target = lastFocus
    lastFocus = null
    if (target && target.isConnected) target.focus()
    else document.querySelector<HTMLElement>('.focus-orb .mirror-self')?.focus()
  }
})

useEscapeDismiss(() => props.open, close)
useBodyScrollLock(() => props.open)

onMounted(() => {
  window.addEventListener('keydown', onWindowKeydown)
  document.addEventListener('pointerdown', onDocPointerDown, true)
})
onUnmounted(() => {
  window.removeEventListener('keydown', onWindowKeydown)
  document.removeEventListener('pointerdown', onDocPointerDown, true)
})
</script>

<style scoped>
/* 暗夜墨金材质（2026-12-21）：深墨玻璃 + 金发丝线 + 象牙白层级，替代原先与主屏割裂的 Apple 浅色卡片。
   结构/信息层级保持不变：统计 / 今日 / 计时 三 Tab 复用已有组件。 */
.pocket-card {
  position: fixed;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: min(356px, calc(100vw - 32px));
  max-height: min(82dvh, 620px);
  display: flex;
  flex-direction: column;
  border-radius: var(--hf-r-device);
  border: 1px solid rgba(212, 165, 116, 0.24);
  background: linear-gradient(168deg, rgba(35, 30, 25, 0.95) 0%, rgba(18, 16, 14, 0.97) 100%);
  -webkit-backdrop-filter: blur(30px) saturate(1.35);
  backdrop-filter: blur(30px) saturate(1.35);
  box-shadow:
    0 34px 80px -24px rgba(0, 0, 0, 0.7),
    0 2px 12px rgba(0, 0, 0, 0.3),
    inset 0 1px 0 rgba(255, 238, 208, 0.08);
  overflow: hidden;
  z-index: 121;
  color: #f0e6d6;
  font-family: inherit;
  animation: pocket-in 240ms cubic-bezier(0.2, 0.9, 0.25, 1);
}
@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .pocket-card { background: rgba(20, 18, 16, 0.98); }
}
.pocket-card:focus { outline: none; }

.pocket-card__head {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 18px 52px 12px;
}
.pocket-card__title {
  font-size: 16px;
  font-weight: 600;
  letter-spacing: 0.12em;
  color: #f2e8d8;
}
.pocket-card__close {
  position: absolute;
  top: 12px;
  right: 14px;
  width: 30px;
  height: 30px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.055);
  color: rgba(240, 230, 214, 0.58);
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease;
}
.pocket-card__close::before {
  content: '';
  position: absolute;
  inset: -7px;
  border-radius: 50%;
}
.pocket-card__close:hover {
  background: rgba(255, 255, 255, 0.11);
  border-color: rgba(212, 165, 116, 0.24);
  color: #f2e8d8;
}
.pocket-card__close:focus-visible { outline: 2px solid #d4a574; outline-offset: 2px; }

/* 纸笺分区：细金线浮起的暗色分段 */
.pocket-tabs {
  display: flex;
  gap: 2px;
  margin: 0 16px 10px;
  padding: 3px;
  border-radius: 11px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.05);
}
.pocket-tab {
  flex: 1;
  min-height: 32px;
  padding: 5px 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: rgba(240, 230, 214, 0.56);
  font-size: 13px;
  font-weight: 500;
  letter-spacing: 0.06em;
  font-family: inherit;
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease, box-shadow 160ms ease;
}
.pocket-tab:focus-visible { outline: 2px solid #d4a574; outline-offset: -2px; }
.pocket-tab.active {
  background: rgba(212, 165, 116, 0.16);
  color: #f3dbb8;
  font-weight: 600;
  box-shadow: inset 0 0 0 1px rgba(212, 165, 116, 0.2);
}

.pocket-card__body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 8px 16px 18px;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
  --hf-panel: #2a241d;
  --hf-panel-2: #1c1814;
  --hf-text: #f0e6d6;
  --hf-text-dim: rgba(240, 230, 214, 0.58);
  --hf-accent: #d4a574;
  font-variant-numeric: tabular-nums;
}
.pocket-card__body::-webkit-scrollbar { display: none; }
.pocket-card__body:focus-visible { outline: 2px solid rgba(212, 165, 116, 0.5); outline-offset: -6px; border-radius: 0 0 26px 26px; }

/* ---- 计时 Tab ---- */
.pocket-card__body :deep(.timer-display),
.pocket-card__body :deep(.progress-ring) { display: none !important; }
.pocket-card__body :deep(.timer-controls) { opacity: 1; }
.pocket-card__body :deep(.timer-controls.reveal .timer-status),
.pocket-card__body :deep(.timer-controls.reveal .timer-panel) {
  margin: 0;
  max-height: none;
  transform: none;
}
.pocket-card__body :deep(.timer-panel) { gap: 10px; }
.pocket-card__body :deep(.timer-status) {
  align-self: center;
  padding: 5px 12px;
  border-radius: 10px;
  border: 0;
  background: rgba(255, 255, 255, 0.055);
  color: rgba(240, 230, 214, 0.58);
  font-size: 12px;
  font-weight: 500;
  box-shadow: none;
  backdrop-filter: none;
}
.pocket-card__body :deep(.timer-status__label) { color: rgba(240, 230, 214, 0.82); font-weight: 600; }
.pocket-card__body :deep(.timer-status__meta) {
  color: rgba(240, 230, 214, 0.48);
  font-size: 11px;
  font-weight: 400;
  opacity: 0.9;
}
.pocket-card__body :deep(.timer-status__dot) { box-shadow: none; }
.pocket-card__body :deep(.mode-tabs) {
  gap: 2px;
  padding: 3px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.05);
  border: 0;
  box-shadow: none;
  backdrop-filter: none;
}
.pocket-card__body :deep(.mode-tab) {
  min-height: 34px;
  padding: 5px 6px;
  border-radius: 8px;
  color: rgba(240, 230, 214, 0.56);
  font-size: 12px;
  font-weight: 500;
  transition: background-color 160ms ease, color 160ms ease, box-shadow 160ms ease;
}
.pocket-card__body :deep(.mode-tab.active) {
  background: rgba(212, 165, 116, 0.16);
  border-color: transparent;
  color: #f3dbb8;
  font-weight: 600;
  box-shadow: inset 0 0 0 1px rgba(212, 165, 116, 0.2);
}
.pocket-card__body :deep(.overflow-toggle) {
  min-height: 38px;
  justify-content: center;
  padding: 6px 12px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.055);
  border: 0;
  color: rgba(240, 230, 214, 0.72);
  font-size: 12px;
  font-weight: 500;
  box-shadow: none;
  backdrop-filter: none;
}
.pocket-card__body :deep(.overflow-toggle.active) {
  background: rgba(212, 165, 116, 0.14);
  color: #e8c592;
}
.pocket-card__body :deep(.overflow-toggle__icon) { opacity: 0.7; }
.pocket-card__body :deep(.action-row) { gap: 8px; }
.pocket-card__body :deep(.btn) {
  min-width: 0;
  min-height: 44px;
  padding: 8px 12px;
  border-radius: 14px;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.04em;
  box-shadow: none;
  backdrop-filter: none;
  transition: transform 150ms ease, filter 150ms ease, background 150ms ease, opacity 150ms ease;
}
.pocket-card__body :deep(.btn-primary) {
  flex: 1;
  background: linear-gradient(180deg, #e2b680 0%, #c99560 100%);
  border-color: transparent;
  color: #1b140c;
}
.pocket-card__body :deep(.btn-primary:hover) { filter: brightness(1.05); }
.pocket-card__body :deep(.btn-finish) {
  background: rgba(var(--danger-rgb), 0.12);
  border-color: transparent;
  color: var(--danger);
}
.pocket-card__body :deep(.btn-secondary),
.pocket-card__body :deep(.countdown-input) {
  background: rgba(255, 255, 255, 0.065);
  border-color: rgba(255, 255, 255, 0.06);
  color: #e7c493;
  box-shadow: none;
  backdrop-filter: none;
}
.pocket-card__body :deep(.countdown-input__field) {
  color: #f0e6d6;
  background: transparent;
  border-color: transparent;
}
.pocket-card__body :deep(.countdown-input__unit) { color: rgba(240, 230, 214, 0.52); }
.pocket-card__body :deep(.pocket-immersive) {
  gap: 6px;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid rgba(240, 230, 214, 0.08);
}
.pocket-card__body :deep(.pocket-mode-chip),
.pocket-card__body :deep(.pocket-immersive-btn) {
  min-height: 34px;
  padding: 5px 12px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.055);
  border: 0;
  color: rgba(240, 230, 214, 0.72);
  font-size: 12px;
  font-weight: 500;
}
.pocket-card__body :deep(.pocket-immersive-btn) { color: #e7c493; font-weight: 600; }
.pocket-card__body :deep(.pocket-mode-chip.active) {
  background: rgba(212, 165, 116, 0.16);
  color: #f3dbb8;
  font-weight: 600;
}

/* ---- 今日 Tab ---- */
.pocket-card__body :deep(.tdb) {
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  backdrop-filter: none;
  color: #f0e6d6;
}
.pocket-card__body :deep(.tdb-head) { align-items: center; gap: 8px; }
.pocket-card__body :deep(.tdb-kicker) {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: rgba(212, 165, 116, 0.8);
}
.pocket-card__body :deep(.tdb-headline) {
  margin-top: 4px;
  font-size: 17px;
  font-weight: 600;
  line-height: 1.32;
  letter-spacing: 0.02em;
  color: #f2e8d8;
}
.pocket-card__body :deep(.tdb-tone) {
  padding: 2px 8px;
  border: 0;
  border-radius: 999px;
  background: rgba(212, 165, 116, 0.13);
  color: #e7c493;
  font-size: 11px;
  font-weight: 600;
}
.pocket-card__body :deep(.tdb-summary) {
  margin: 6px 0 10px;
  font-size: 13px;
  line-height: 1.55;
  color: rgba(240, 230, 214, 0.58);
}
.pocket-card__body :deep(.tdb-review) {
  margin: 0 0 10px;
  padding: 8px 10px;
  border-radius: 12px;
  border: 0;
  background: rgba(255, 255, 255, 0.045);
  color: rgba(240, 230, 214, 0.72);
  font-size: 12px;
  line-height: 1.5;
}
.pocket-card__body :deep(.tdb-dials) { gap: 8px; margin: 4px 0 10px; }
.pocket-card__body :deep(.tdb-dial) {
  padding: 8px 4px 6px;
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.06);
  background: rgba(255, 255, 255, 0.04);
  box-shadow: none;
  backdrop-filter: none;
}
.pocket-card__body :deep(.tdb-dial svg) { width: min(48px, 100%); height: auto; }
.pocket-card__body :deep(.tdb-track) { stroke-width: 6; stroke: rgba(255, 255, 255, 0.1); }
.pocket-card__body :deep(.tdb-value) { stroke-width: 6; }
.pocket-card__body :deep(.tdb-num) { font-size: 14px; fill: #f0e6d6; font-weight: 600; }
.pocket-card__body :deep(.tdb-dial-label) { font-size: 10px; fill: rgba(240, 230, 214, 0.52); }
.pocket-card__body :deep(.tdb-dial-state) { display: none; }
.pocket-card__body :deep(.tdb-actions) {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.pocket-card__body :deep(.tdb-action) {
  min-height: 40px;
  padding: 7px 10px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.055);
  background: rgba(255, 255, 255, 0.045);
  color: rgba(240, 230, 214, 0.82);
  font-size: 12px;
  font-weight: 500;
  line-height: 1.35;
  box-shadow: none;
}
.pocket-card__body :deep(.tdb-action:hover) { background: rgba(255, 255, 255, 0.085); }
.pocket-card__body :deep(.tdb-action.is-picked) {
  background: rgba(212, 165, 116, 0.14);
  border-color: rgba(212, 165, 116, 0.25);
  color: #e7c493;
}
.pocket-card__body :deep(.tdb-missing) { margin-top: 8px; font-size: 11px; color: rgba(240, 230, 214, 0.38); }
.pocket-card__body :deep(.tdb-links) {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-top: 8px;
}
.pocket-card__body :deep(.tdb-link) {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 2px;
  min-height: 42px;
  padding: 7px 20px 7px 10px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.06);
  background: rgba(255, 255, 255, 0.04);
  color: #f0e6d6;
  font-size: 12px;
  font-weight: 500;
  box-shadow: none;
}
.pocket-card__body :deep(.tdb-link::after) {
  content: '›';
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  color: rgba(240, 230, 214, 0.28);
  font-size: 16px;
  font-weight: 600;
  line-height: 1;
}
.pocket-card__body :deep(.tdb-link:hover) { background: rgba(255, 255, 255, 0.075); }
.pocket-card__body :deep(.tdb-link small) { font-size: 10px; line-height: 1.3; color: rgba(240, 230, 214, 0.42); }
.pocket-card__body :deep(.tdb-disclaimer) { margin: 8px 0 0; font-size: 10px; line-height: 1.4; color: rgba(240, 230, 214, 0.36); }

/* 陪伴条：暗色圆角列表块 */
.pocket-card__body :deep(.gnb),
.pocket-card__body :deep(.qrb) {
  min-height: 40px;
  padding: 8px 10px;
  margin-top: 8px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.045);
  border: 1px solid rgba(255, 255, 255, 0.055);
  box-shadow: none;
  backdrop-filter: none;
  font-size: 12px;
  color: #f0e6d6;
}
.pocket-card__body :deep(.gnb) { flex-wrap: nowrap; gap: 8px; }
.pocket-card__body :deep(.gnb-icon) { opacity: 0.6; font-size: 12px; }
.pocket-card__body :deep(.gnb-copy) { min-width: 0; gap: 1px; }
.pocket-card__body :deep(.gnb-headline) { font-size: 12px; line-height: 1.4; color: #f0e6d6; }
.pocket-card__body :deep(.gnb-action) {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  min-height: 30px;
  padding: 3px 10px;
  border-radius: 999px;
  border: 0;
  background: rgba(212, 165, 116, 0.15);
  color: #e7c493;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}
.pocket-card__body :deep(.gnb-detail),
.pocket-card__body :deep(.qrb-harvest),
.pocket-card__body :deep(.qrb-reward) { display: none; }
.pocket-card__body :deep(.qrb-head) { margin-bottom: 4px; gap: 6px; }
.pocket-card__body :deep(.qrb-title) { font-size: 12px; color: #f0e6d6; }
.pocket-card__body :deep(.qrb-title::before) { color: #d4a574; margin-right: 4px; }
.pocket-card__body :deep(.qrb-moments) { gap: 4px; }
.pocket-card__body :deep(.qrb-moment) {
  padding-top: 4px;
  border-top: 1px solid rgba(240, 230, 214, 0.08);
  font-size: 11px;
}
.pocket-card__body :deep(.qrb-empty) { font-size: 11px; color: rgba(240, 230, 214, 0.4); }

/* ---- 统计 Tab ---- */
.pocket-card__body :deep(.poster-stats) {
  border: none;
  box-shadow: none;
  background: transparent;
  backdrop-filter: none;
  padding: 2px 0;
  min-width: 0;
}
.pocket-card__body :deep(.pocket-stat-grid) { gap: 0; }
.pocket-card__body :deep(.pocket-stat-cell) {
  padding: 10px 6px 8px;
  border: 0;
  border-right: 1px solid rgba(240, 230, 214, 0.08);
  border-radius: 0;
  background: transparent;
}
.pocket-card__body :deep(.pocket-stat-cell:first-child) { border-left: 0; }
.pocket-card__body :deep(.pocket-stat-cell:last-of-type) { border-right: 0; }
.pocket-card__body :deep(.pocket-stat-k) {
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.04em;
  color: rgba(240, 230, 214, 0.48);
}
.pocket-card__body :deep(.pocket-stat-v) {
  margin: 3px 0 2px;
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.01em;
  line-height: 1.15;
  color: #f2e8d8;
}
.pocket-card__body :deep(.pocket-stat-v small) { font-size: 11px; font-weight: 600; color: rgba(240, 230, 214, 0.52); }
.pocket-card__body :deep(.pocket-stat-note) { font-size: 10px; line-height: 1.35; color: rgba(240, 230, 214, 0.38); }
.pocket-card__body :deep(.pocket-week) {
  height: 38px;
  gap: 5px;
  margin-top: 12px;
  padding: 8px 4px 0;
  border-top: 1px solid rgba(240, 230, 214, 0.08);
}
.pocket-card__body :deep(.pocket-week-bar) {
  min-height: 2px;
  border-radius: 4px;
  background: rgba(212, 165, 116, 0.22);
}
.pocket-card__body :deep(.pocket-week-bar.is-today) { background: #e2b680; box-shadow: 0 0 10px rgba(212, 165, 116, 0.35); }

@media (pointer: coarse) {
  .pocket-tab { min-height: 40px; }
  .pocket-card__body :deep(.tdb-action),
  .pocket-card__body :deep(.tdb-link),
  .pocket-card__body :deep(.btn) { min-height: 44px; }
  .pocket-card__body :deep(.gnb-action) { min-height: 36px; }
}

@media (orientation: landscape) and (max-height: 500px) {
  .pocket-card { max-height: min(88dvh, 300px); }
}

@media (prefers-reduced-motion: reduce) {
  .pocket-card { animation: none; }
}

@keyframes pocket-in {
  from { opacity: 0; transform: translate(-50%, calc(-50% + 10px)) scale(0.97); }
  to { opacity: 1; transform: translate(-50%, -50%) scale(1); }
}
.pocket-fade-enter-active,
.pocket-fade-leave-active { transition: opacity 180ms ease; }
</style>
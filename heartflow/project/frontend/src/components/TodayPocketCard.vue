<template>
  <!-- 今日小笺：样图构图里的「点击才出现」精致浮层。
       四块旧卡（统计 / 决策台 / 大开始胶囊 / 计时宣纸笺）收进一张宣纸小笺，
       三个 Tab 复用现有组件，功能一条不丢；默认只留一枚朱印入口。
       小笺本体 Teleport 到 body：避免被 .main-content 的 z-index 栈层困住，
       被底部悬浮导航栏盖住（窄屏/矮屏实测过）。 -->
  <Teleport to="body">
    <div class="pocket-root">
      <button
        ref="sealRef"
        class="pocket-seal"
        :class="{ active: open }"
        type="button"
        :aria-expanded="open"
        aria-controls="pocket-card-dialog"
        aria-label="今日小笺"
        title="今日小笺"
        data-test="pocket-trigger"
        @pointerdown.stop
        @click.stop="toggle"
      ><span class="pocket-seal__glyph">笺</span></button>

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
          <span class="pocket-card__brand" aria-hidden="true">◈</span>
          <span id="pocket-card-title" class="pocket-card__title">今日小笺</span>
          <button
            class="pocket-card__close"
            type="button"
            aria-label="收起小笺"
            data-test="pocket-close"
            @click="close"
          >×</button>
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
    </div>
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

const sealRef = ref<HTMLElement | null>(null)
const cardRef = ref<HTMLElement | null>(null)
let lastFocus: HTMLElement | null = null

function toggle() { emit('update:open', !props.open) }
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
  if (sealRef.value?.contains(target)) return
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
    else sealRef.value?.focus()
  }
})

// Esc 走全站浮层栈：只关最上层，避免同一次 Esc 连关小笺和压在上面的弹窗
useEscapeDismiss(() => props.open, close)
// 小笺是模态浮层：打开期间锁住底页滚动，避免手机上滚穿列表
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
.pocket-root { position: relative; }

/* 朱印入口：44px 命中区不变，视觉只留 30px 小印。
   磨砂瓷面 + 双线印边，悬停微抬，像一枚通透的闲章而不是红色按钮。 */
.pocket-seal {
  position: fixed;
  top: calc(30px + env(safe-area-inset-top, 0px));
  right: 14px;
  width: 44px;
  height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  background: transparent;
  box-shadow: none;
  cursor: pointer;
  z-index: 120;
  transition: transform 160ms ease;
}
.pocket-seal__glyph {
  position: relative;
  width: 30px;
  height: 30px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 9px;
  border: 1px solid rgba(156, 63, 46, 0.42);
  background: linear-gradient(145deg, rgba(255, 253, 248, 0.78), rgba(248, 236, 216, 0.62));
  color: #9c3f2e;
  font-family: "Songti SC", "STSong", serif;
  font-size: 0.82rem;
  font-weight: 600;
  line-height: 1;
  -webkit-backdrop-filter: blur(14px) saturate(1.4);
  backdrop-filter: blur(14px) saturate(1.4);
  box-shadow:
    0 6px 16px -6px rgba(70, 42, 16, 0.28),
    inset 0 1px 0 rgba(255, 255, 255, 0.85),
    inset 0 0 0 1px rgba(255, 255, 255, 0.32);
  transition: transform 160ms ease, box-shadow 160ms ease, background 160ms ease;
}
.pocket-seal__glyph::after {
  content: '';
  position: absolute;
  inset: 2px;
  border: 1px solid rgba(156, 63, 46, 0.14);
  border-radius: 6px;
  pointer-events: none;
}
.pocket-seal:hover .pocket-seal__glyph {
  transform: translateY(-1px);
  box-shadow:
    0 8px 20px -7px rgba(70, 42, 16, 0.34),
    inset 0 1px 0 rgba(255, 255, 255, 0.9),
    inset 0 0 0 1px rgba(255, 255, 255, 0.38);
}
.pocket-seal:active .pocket-seal__glyph { transform: translateY(0) scale(0.97); }
.pocket-seal:focus-visible { outline: none; }
.pocket-seal:focus-visible .pocket-seal__glyph {
  outline: 2px solid #9c3f2e;
  outline-offset: 2px;
  transform: translateY(-1px);
}
.pocket-seal.active .pocket-seal__glyph {
  background: linear-gradient(145deg, #a3492f, #873422);
  color: #fff3e2;
  border-color: #6f2a1a;
  box-shadow:
    0 6px 16px -6px rgba(70, 34, 12, 0.42),
    inset 0 1px 0 rgba(255, 255, 255, 0.22);
}
.pocket-seal.active .pocket-seal__glyph::after { border-color: rgba(255, 243, 226, 0.28); }

/* 小笺本体：宣纸 × 琉璃。半透明暖纸底 + 背景高斯模糊，透出景物又不失可读；
   极细外沿高光与朱砂发丝线取代厚边框、重阴影。 */
.pocket-card {
  position: fixed;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: min(318px, calc(100vw - 28px));
  max-height: min(80dvh, 560px);
  display: flex;
  flex-direction: column;
  border-radius: 18px;
  border: 1px solid rgba(255, 255, 255, 0.58);
  background:
    radial-gradient(120% 78% at 12% 0%, rgba(255, 255, 255, 0.42), transparent 58%),
    linear-gradient(155deg, rgba(255, 253, 248, 0.74), rgba(252, 246, 234, 0.58) 52%, rgba(247, 237, 220, 0.66));
  -webkit-backdrop-filter: blur(26px) saturate(1.45);
  backdrop-filter: blur(26px) saturate(1.45);
  box-shadow:
    0 24px 56px -20px rgba(52, 34, 16, 0.34),
    0 2px 8px rgba(52, 34, 16, 0.06),
    inset 0 1px 0 rgba(255, 255, 255, 0.78),
    inset 0 0 0 1px rgba(122, 88, 52, 0.08);
  overflow: hidden;
  z-index: 121;
  animation: pocket-in 200ms cubic-bezier(0.2, 0.8, 0.2, 1);
}
@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .pocket-card {
    background: linear-gradient(155deg, rgba(255, 252, 245, 0.95), rgba(247, 238, 221, 0.94));
  }
}
.pocket-card:focus { outline: none; }
/* 顶部一道渐隐朱砂发丝线，只作点睛，不抢内容 */
.pocket-card::before {
  content: '';
  position: absolute;
  left: 18px;
  right: 18px;
  top: 0;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(156, 63, 46, 0.42) 22%, rgba(156, 63, 46, 0.08) 76%, transparent);
  pointer-events: none;
  z-index: 1;
}
@keyframes pocket-in {
  from { opacity: 0; transform: translate(-50%, calc(-50% + 5px)) scale(0.985); }
  to { opacity: 1; transform: translate(-50%, -50%) scale(1); }
}

.pocket-card__head {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 9px 8px 2px 14px;
}
.pocket-card__brand {
  color: #9c3f2e;
  font-size: 0.68rem;
  opacity: 0.85;
  transform: translateY(-0.5px);
}
.pocket-card__title {
  flex: 1;
  font-family: "Songti SC", "STSong", serif;
  font-size: 0.9rem;
  font-weight: 600;
  letter-spacing: 0.16em;
  color: #3d2b18;
}
.pocket-card__close {
  position: relative;
  width: 32px;
  height: 32px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border-radius: 50%;
  border: 0;
  background: transparent;
  color: rgba(107, 86, 56, 0.72);
  font-size: 1.05rem;
  font-weight: 300;
  line-height: 1;
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease;
}
/* 32px 视觉 + 伪元素外扩到 44px 命中区，保持顶部精巧 */
.pocket-card__close::before {
  content: '';
  position: absolute;
  inset: -6px;
  border-radius: 50%;
}
.pocket-card__close:hover {
  color: #9c3f2e;
  background: rgba(255, 255, 255, 0.42);
}
.pocket-card__close:focus-visible {
  color: #9c3f2e;
  outline: 2px solid #9c3f2e;
  outline-offset: -3px;
}

/* Tab 做成一枚细边玻璃胶囊：浅浮雕选中态，比下划线更细腻，也不显笨重 */
.pocket-tabs {
  display: flex;
  gap: 2px;
  margin: 4px 12px 0;
  padding: 2px;
  border: 1px solid rgba(122, 88, 52, 0.11);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.24);
  box-shadow: inset 0 1px 2px rgba(90, 60, 30, 0.04);
}
.pocket-tab {
  position: relative;
  flex: 1;
  min-height: 32px;
  padding: 5px 8px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: rgba(104, 78, 48, 0.72);
  font-size: 0.74rem;
  letter-spacing: 0.08em;
  cursor: pointer;
  transition: background-color 180ms ease, color 180ms ease, box-shadow 180ms ease;
}
.pocket-tab:hover { color: #5c3d19; }
.pocket-tab:focus-visible {
  color: #3d2b18;
  outline: 2px solid #9c3f2e;
  outline-offset: -2px;
}
.pocket-tab.active {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.8), rgba(255, 250, 240, 0.62));
  color: #3d2b18;
  font-weight: 600;
  box-shadow:
    0 1px 4px rgba(90, 60, 28, 0.1),
    inset 0 1px 0 rgba(255, 255, 255, 0.72);
}

/* 内容可滚，但把滚动条藏起；小笺的边不能被一条系统滚动条破坏 */
.pocket-card__body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 10px 13px 13px;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
}
.pocket-card__body::-webkit-scrollbar { display: none; }
.pocket-card__body:focus-visible {
  outline: 2px solid rgba(156, 63, 46, 0.4);
  outline-offset: -4px;
  border-radius: 0 0 18px 18px;
}

/* 小笺内容统一浅墨令牌：决策台/陪伴条在深主题下用 --hf-panel 深色底，
   浮在宣纸笺上会变成突兀的深灰块。整块覆写成宣纸浅色，文字令牌一并校验。 */
.pocket-card__body {
  --hf-panel: #f6eddb;
  --hf-panel-2: #f0e2c8;
  --hf-text: #3d2b18;
  --hf-text-dim: #6b5638;
  --hf-accent: #8a5a22;
}

/* 计时 Tab：珠子本身已是表盘，控件里的大表盘/进度环重复且撑高卡片，
   隐去这两块展示，保留状态、模式、时长、溢出、开始/归零/完成全部功能 */
.pocket-card__body :deep(.timer-display),
.pocket-card__body :deep(.progress-ring) { display: none !important; }

/* 计时控件压成一张便签：状态、模式、动作三段，间距不靠大块留白 */
.pocket-card__body :deep(.timer-controls) { opacity: 1; }
.pocket-card__body :deep(.timer-controls.reveal .timer-status),
.pocket-card__body :deep(.timer-controls.reveal .timer-panel) {
  margin: 0;
  max-height: none;
  transform: none;
}
.pocket-card__body :deep(.timer-panel) { gap: 8px; }
.pocket-card__body :deep(.timer-status) {
  padding: 4px 11px;
  border-radius: 999px;
  border: 1px solid rgba(122, 88, 52, 0.13);
  background: rgba(255, 255, 255, 0.3);
  color: #6b4a24;
  font-size: 0.72rem;
  box-shadow: none;
  backdrop-filter: none;
}
.pocket-card__body :deep(.timer-status__label) { color: #5c3d19; }
.pocket-card__body :deep(.timer-status__meta) { color: rgba(92, 61, 25, 0.62); }
.pocket-card__body :deep(.mode-tabs) {
  gap: 2px;
  padding: 2px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.24);
  border: 1px solid rgba(122, 88, 52, 0.11);
  box-shadow: inset 0 1px 2px rgba(90, 60, 30, 0.04);
  backdrop-filter: none;
}
.pocket-card__body :deep(.mode-tab) {
  min-height: 36px;
  padding: 5px 6px;
  border-radius: 10px;
  color: rgba(107, 86, 56, 0.82);
  font-size: 0.72rem;
  transition: background-color 160ms ease, color 160ms ease, box-shadow 160ms ease;
}
.pocket-card__body :deep(.mode-tab.active) {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.76), rgba(255, 250, 240, 0.58));
  border-color: transparent;
  color: #4a3118;
  box-shadow: 0 1px 4px rgba(90, 60, 28, 0.09), inset 0 1px 0 rgba(255, 255, 255, 0.68);
}
.pocket-card__body :deep(.overflow-toggle) {
  min-height: 40px;
  padding: 6px 12px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.22);
  border-color: rgba(122, 88, 52, 0.13);
  color: rgba(107, 86, 56, 0.85);
  font-size: 0.7rem;
  box-shadow: none;
  backdrop-filter: none;
}
.pocket-card__body :deep(.action-row) { gap: 7px; }
.pocket-card__body :deep(.btn) {
  min-width: 0;
  min-height: 42px;
  padding: 8px 12px;
  border-radius: 11px;
  font-size: 0.76rem;
  letter-spacing: 0.02em;
  box-shadow: none;
  backdrop-filter: none;
  transition: transform 150ms ease, filter 150ms ease, background 150ms ease, border-color 150ms ease;
}
.pocket-card__body :deep(.btn-primary) {
  flex: 1;
  background: linear-gradient(180deg, #8a5220, #733f14);
  border-color: rgba(90, 48, 14, 0.5);
  color: #fff7ea;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16);
}
.pocket-card__body :deep(.btn-secondary),
.pocket-card__body :deep(.countdown-input) {
  background: rgba(255, 255, 255, 0.28);
  border-color: rgba(122, 88, 52, 0.14);
  color: #6b4216;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.45);
  backdrop-filter: none;
}
.pocket-card__body :deep(.countdown-input__field) { color: #5c3d19; }
.pocket-card__body :deep(.countdown-input__unit) { color: rgba(92, 61, 25, 0.7); }
.pocket-card__body :deep(.pocket-immersive) {
  gap: 6px;
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid rgba(122, 88, 52, 0.1);
}
.pocket-card__body :deep(.pocket-mode-chip),
.pocket-card__body :deep(.pocket-immersive-btn) {
  min-height: 36px;
  padding: 5px 11px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.22);
  border-color: rgba(122, 88, 52, 0.13);
  color: rgba(107, 86, 56, 0.85);
  font-size: 0.7rem;
}
.pocket-card__body :deep(.pocket-mode-chip.active) {
  background: rgba(156, 63, 46, 0.09);
  border-color: rgba(156, 63, 46, 0.24);
  color: #8a3a28;
}

/* 今日 Tab：拆掉决策台自己的卡框，让内容以细线、玻璃薄片直接落在笺纸上 */
.pocket-card__body :deep(.tdb) {
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  backdrop-filter: none;
}
.pocket-card__body :deep(.tdb-head) { align-items: center; gap: 8px; }
.pocket-card__body :deep(.tdb-kicker) {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.68rem;
  color: #9c3f2e;
  letter-spacing: 0.14em;
}
.pocket-card__body :deep(.tdb-kicker::before) {
  content: '';
  width: 12px;
  height: 1px;
  background: rgba(156, 63, 46, 0.42);
}
.pocket-card__body :deep(.tdb-headline) {
  margin-top: 2px;
  font-family: "Songti SC", "STSong", serif;
  font-size: 1.02rem;
  font-weight: 600;
  line-height: 1.32;
  letter-spacing: 0.01em;
  color: #3d2b18;
}
.pocket-card__body :deep(.tdb-tone) {
  padding: 2px 8px;
  border: 1px solid rgba(156, 63, 46, 0.14);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.26);
  color: #9c3f2e;
  font-size: 0.65rem;
  letter-spacing: 0.06em;
}
.pocket-card__body :deep(.tdb-summary) {
  margin: 4px 0 7px;
  font-size: 0.72rem;
  line-height: 1.52;
  color: #6b5638;
}
.pocket-card__body :deep(.tdb-review) {
  margin: 0 0 8px;
  padding: 3px 0 3px 9px;
  border-radius: 0 6px 6px 0;
  border-left: 1.5px solid rgba(156, 63, 46, 0.28);
  background: linear-gradient(90deg, rgba(156, 63, 46, 0.045), transparent 72%);
  color: #7a6140;
  font-size: 0.68rem;
  line-height: 1.5;
}
.pocket-card__body :deep(.tdb-dials) {
  gap: 6px;
  margin: 4px 0 8px;
}
.pocket-card__body :deep(.tdb-dial) {
  padding: 6px 2px 5px;
  border-radius: 11px;
  border: 1px solid rgba(122, 88, 52, 0.11);
  background: rgba(255, 255, 255, 0.28);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.5);
  backdrop-filter: blur(8px);
}
.pocket-card__body :deep(.tdb-dial svg) { width: min(48px, 100%); height: auto; }
.pocket-card__body :deep(.tdb-track) { stroke-width: 6; stroke: rgba(122, 88, 52, 0.14); }
.pocket-card__body :deep(.tdb-value) { stroke-width: 6; }
.pocket-card__body :deep(.tdb-num) { font-size: 14px; fill: #3d2b18; }
.pocket-card__body :deep(.tdb-dial-label) { font-size: 10px; fill: #7a6140; letter-spacing: 0.04em; }
.pocket-card__body :deep(.tdb-dial-state) { display: none; }
.pocket-card__body :deep(.tdb-actions) {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
.pocket-card__body :deep(.tdb-action) {
  min-height: 40px;
  padding: 6px 9px;
  border-radius: 10px;
  border: 1px solid rgba(122, 88, 52, 0.14);
  background: rgba(255, 255, 255, 0.3);
  color: #4f3a22;
  font-size: 0.7rem;
  line-height: 1.35;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.48);
}
.pocket-card__body :deep(.tdb-action:hover) {
  background: rgba(255, 255, 255, 0.5);
  border-color: rgba(156, 63, 46, 0.22);
}
.pocket-card__body :deep(.tdb-action.is-picked) {
  background: rgba(156, 63, 46, 0.09);
  border-color: rgba(156, 63, 46, 0.28);
  color: #8a3a28;
}
.pocket-card__body :deep(.tdb-missing) { margin-top: 7px; font-size: 0.66rem; color: #7a6140; }
.pocket-card__body :deep(.tdb-links) {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  margin-top: 7px;
}
.pocket-card__body :deep(.tdb-link) {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 2px;
  min-height: 42px;
  padding: 6px 18px 6px 9px;
  border-radius: 10px;
  border: 1px solid rgba(122, 88, 52, 0.11);
  background: rgba(255, 255, 255, 0.22);
  color: #4f3a22;
  font-size: 0.68rem;
}
.pocket-card__body :deep(.tdb-link::after) {
  content: '›';
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  color: rgba(156, 63, 46, 0.45);
  font-size: 0.82rem;
  line-height: 1;
}
.pocket-card__body :deep(.tdb-link:hover) {
  background: rgba(255, 255, 255, 0.44);
  border-color: rgba(156, 63, 46, 0.2);
}
.pocket-card__body :deep(.tdb-link small) {
  font-size: 0.62rem;
  line-height: 1.3;
  color: rgba(107, 86, 56, 0.72);
}
.pocket-card__body :deep(.tdb-disclaimer) {
  margin: 7px 0 0;
  font-size: 0.62rem;
  line-height: 1.4;
  color: rgba(107, 86, 56, 0.62);
}

/* 两条陪伴条：薄玻璃纸签，不抢戏 */
.pocket-card__body :deep(.gnb),
.pocket-card__body :deep(.qrb) {
  min-height: 40px;
  padding: 6px 9px;
  margin-top: 6px;
  border-radius: 11px;
  background: rgba(255, 255, 255, 0.24);
  border: 1px solid rgba(122, 88, 52, 0.1);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.45);
  backdrop-filter: blur(8px);
  font-size: 0.68rem;
  color: #5f4830;
}
.pocket-card__body :deep(.gnb) { flex-wrap: nowrap; gap: 7px; }
.pocket-card__body :deep(.gnb-icon) { opacity: 0.78; font-size: 0.72rem; }
.pocket-card__body :deep(.gnb-copy) { min-width: 0; gap: 1px; }
.pocket-card__body :deep(.gnb-headline) {
  font-size: 0.68rem;
  line-height: 1.4;
  color: #4f3a22;
}
.pocket-card__body :deep(.gnb-action) {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  min-height: 30px;
  padding: 3px 10px;
  border-radius: 999px;
  border: 1px solid rgba(156, 63, 46, 0.2);
  background: rgba(255, 250, 242, 0.46);
  color: #8a3a28;
  font-size: 0.65rem;
  white-space: nowrap;
}
.pocket-card__body :deep(.gnb-action:hover) { background: rgba(255, 250, 242, 0.78); }
.pocket-card__body :deep(.gnb-detail),
.pocket-card__body :deep(.qrb-harvest),
.pocket-card__body :deep(.qrb-reward) { display: none; }
.pocket-card__body :deep(.qrb-head) { margin-bottom: 4px; gap: 6px; }
.pocket-card__body :deep(.qrb-title) { font-size: 0.68rem; color: #4f3a22; }
.pocket-card__body :deep(.qrb-title::before) { color: #9c3f2e; margin-right: 4px; }
.pocket-card__body :deep(.qrb-moments) { gap: 4px; }
.pocket-card__body :deep(.qrb-moment) {
  padding-top: 4px;
  border-top: 1px solid rgba(122, 88, 52, 0.09);
  font-size: 0.66rem;
}
.pocket-card__body :deep(.qrb-empty) { font-size: 0.66rem; color: rgba(107, 86, 56, 0.7); }

/* 统计 Tab：三格用细分隔线，不再做三张小卡 + 无标签柱状图 */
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
  padding: 8px 4px 6px;
  border: 0;
  border-right: 1px solid rgba(122, 88, 52, 0.12);
  border-radius: 0;
  background: transparent;
}
.pocket-card__body :deep(.pocket-stat-cell:last-of-type) { border-right: 0; }
.pocket-card__body :deep(.pocket-stat-k) {
  font-size: 0.65rem;
  letter-spacing: 0.1em;
  color: #8a6a44;
}
.pocket-card__body :deep(.pocket-stat-v) {
  margin: 2px 0 1px;
  font-family: "Songti SC", "STSong", serif;
  font-size: 1.34rem;
  font-weight: 600;
  line-height: 1.15;
  color: #3d2b18;
}
.pocket-card__body :deep(.pocket-stat-v small) { font-size: 0.64rem; font-weight: 500; color: #8a6a44; }
.pocket-card__body :deep(.pocket-stat-note) { font-size: 0.62rem; line-height: 1.35; color: rgba(107, 86, 56, 0.7); }
.pocket-card__body :deep(.pocket-week) {
  height: 34px;
  gap: 5px;
  margin-top: 9px;
  padding: 6px 2px 0;
  border-top: 1px solid rgba(122, 88, 52, 0.1);
}
.pocket-card__body :deep(.pocket-week-bar) {
  min-height: 2px;
  border-radius: 3px 3px 1px 1px;
  background: linear-gradient(180deg, rgba(156, 108, 60, 0.32), rgba(156, 108, 60, 0.16));
}
.pocket-card__body :deep(.pocket-week-bar.is-today) {
  background: linear-gradient(180deg, #a3492f, #873422);
  box-shadow: none;
}

@media (pointer: coarse) {
  .pocket-tab { min-height: 40px; }
  .pocket-card__body :deep(.tdb-action),
  .pocket-card__body :deep(.tdb-link),
  .pocket-card__body :deep(.btn) { min-height: 44px; }
  .pocket-card__body :deep(.gnb-action) { min-height: 36px; }
}

@media (orientation: landscape) and (max-height: 500px) {
  .pocket-card { max-height: min(88dvh, 300px); }
  .pocket-seal { top: calc(10px + env(safe-area-inset-top, 0px)); }
}

@media (prefers-reduced-motion: reduce) {
  .pocket-card { animation: none; }
  .pocket-seal,
  .pocket-seal__glyph { transition: none; }
}
</style>
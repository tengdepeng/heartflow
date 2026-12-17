<template>
  <!-- 今日小笺：样图构图里的「点击才出现」精致浮层。
       四块旧卡（统计 / 决策台 / 大开始胶囊 / 计时宣纸笺）收进一张宣纸小笺，
       三个 Tab 复用现有组件，功能一条不丢；默认只留一枚朱印入口。 -->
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

/* 朱印入口：44px 命中区不变，视觉只留 28px 小印，避免像一枚红色 App 按钮 */
.pocket-seal {
  position: fixed;
  top: calc(34px + env(safe-area-inset-top, 0px));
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
  width: 28px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 7px;
  border: 1px solid rgba(156, 63, 46, 0.46);
  background: linear-gradient(145deg, rgba(255, 250, 240, 0.9), rgba(243, 226, 198, 0.82));
  color: #9c3f2e;
  font-family: "Songti SC", "STSong", serif;
  font-size: 0.9rem;
  line-height: 1;
  box-shadow: 0 2px 6px rgba(90, 54, 20, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.8);
  backdrop-filter: blur(4px);
  transition: transform 160ms ease;
}
.pocket-seal:hover .pocket-seal__glyph { transform: translateY(-1px); }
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
}

/* 小笺本体：窄、矮、浅边界；用一道朱砂细线代替厚阴影和重边框 */
.pocket-card {
  position: fixed;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: min(300px, calc(100vw - 32px));
  max-height: min(78dvh, 570px);
  display: flex;
  flex-direction: column;
  border-radius: 14px;
  border: 1px solid rgba(96, 73, 48, 0.18);
  background: linear-gradient(160deg, rgba(255, 252, 244, 0.985), rgba(247, 238, 220, 0.97));
  box-shadow: 0 16px 40px rgba(66, 42, 18, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.92);
  overflow: hidden;
  z-index: 121;
  animation: pocket-in 180ms cubic-bezier(0.2, 0.8, 0.2, 1);
}
.pocket-card:focus { outline: none; }
.pocket-card::before {
  content: '';
  position: absolute;
  left: 16px;
  right: 16px;
  top: 0;
  height: 2px;
  background: linear-gradient(90deg, rgba(156, 63, 46, 0.6), rgba(156, 63, 46, 0));
}
@keyframes pocket-in {
  from { opacity: 0; transform: translate(-50%, calc(-50% + 6px)) scale(0.985); }
  to { opacity: 1; transform: translate(-50%, -50%) scale(1); }
}

.pocket-card__head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 12px 4px;
}
.pocket-card__brand { color: #9c3f2e; font-size: 0.78rem; }
.pocket-card__title {
  flex: 1;
  font-family: "Songti SC", "STSong", serif;
  font-size: 1rem;
  font-weight: 600;
  letter-spacing: 0;
  color: #3d2b18;
}
.pocket-card__close {
  width: 44px;
  height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border-radius: 50%;
  border: 0;
  background: transparent;
  color: #8a6f52;
  font-size: 1.15rem;
  line-height: 1;
  cursor: pointer;
}
.pocket-card__close:hover { color: #9c3f2e; }
.pocket-card__close:focus-visible {
  color: #9c3f2e;
  outline: 2px solid #9c3f2e;
  outline-offset: -4px;
}

/* Tab 回到「笺内小标」：文字 + 朱砂下划线，不再是一排深色药丸 */
.pocket-tabs {
  display: flex;
  gap: 0;
  padding: 0 12px;
  border-bottom: 1px solid rgba(96, 73, 48, 0.12);
}
.pocket-tab {
  position: relative;
  flex: 1;
  min-height: 44px;
  padding: 10px 0 8px;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: #8a6f52;
  font-size: 0.82rem;
  letter-spacing: 0;
  cursor: pointer;
  transition: color 140ms ease;
}
.pocket-tab:hover { color: #5c3d19; }
.pocket-tab:focus-visible {
  color: #3d2b18;
  outline: 2px solid #9c3f2e;
  outline-offset: -3px;
  border-radius: 6px;
}
.pocket-tab.active {
  background: transparent;
  border: 0;
  color: #3d2b18;
  font-weight: 600;
  box-shadow: none;
}
.pocket-tab.active::after {
  content: '';
  position: absolute;
  left: 28%;
  right: 28%;
  bottom: 0;
  height: 2px;
  border-radius: 2px;
  background: #9c3f2e;
}

/* 内容可滚，但把滚动条藏起；小笺的边不能被一条系统滚动条破坏 */
.pocket-card__body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 10px 12px 12px;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
}
.pocket-card__body::-webkit-scrollbar { display: none; }
.pocket-card__body:focus-visible {
  outline: 2px solid rgba(156, 63, 46, 0.45);
  outline-offset: -4px;
  border-radius: 0 0 14px 14px;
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
  padding: 5px 12px;
  border-radius: 999px;
  border: 1px solid rgba(122, 74, 19, 0.14);
  background: rgba(122, 74, 19, 0.06);
  color: #6b4a24;
  font-size: 0.75rem;
  box-shadow: none;
  backdrop-filter: none;
}
.pocket-card__body :deep(.timer-status__label) { color: #5c3d19; }
.pocket-card__body :deep(.timer-status__meta) { color: rgba(92, 61, 25, 0.62); }
.pocket-card__body :deep(.mode-tabs) {
  gap: 3px;
  padding: 3px;
  border-radius: 10px;
  background: rgba(122, 74, 19, 0.06);
  border-color: rgba(122, 74, 19, 0.12);
  box-shadow: none;
  backdrop-filter: none;
}
.pocket-card__body :deep(.mode-tab) {
  min-height: 44px;
  padding: 5px 6px;
  color: #7a5630;
  font-size: 0.74rem;
}
.pocket-card__body :deep(.mode-tab.active) {
  background: rgba(122, 74, 19, 0.12);
  border-color: rgba(122, 74, 19, 0.18);
  color: #4a3118;
  box-shadow: none;
}
.pocket-card__body :deep(.overflow-toggle) {
  min-height: 44px;
  padding: 6px 12px;
  background: transparent;
  border-color: rgba(122, 74, 19, 0.16);
  color: #7a5630;
  font-size: 0.72rem;
  box-shadow: none;
  backdrop-filter: none;
}
.pocket-card__body :deep(.action-row) { gap: 8px; }
.pocket-card__body :deep(.btn) {
  min-width: 0;
  min-height: 44px;
  padding: 8px 12px;
  border-radius: 10px;
  font-size: 0.78rem;
  box-shadow: none;
  backdrop-filter: none;
}
.pocket-card__body :deep(.btn-primary) {
  flex: 1;
  background: #7a4a18;
  border-color: #6b4216;
  color: #fff6e6;
}
.pocket-card__body :deep(.btn-secondary),
.pocket-card__body :deep(.countdown-input) {
  background: rgba(122, 74, 19, 0.06);
  border-color: rgba(122, 74, 19, 0.18);
  color: #6b4216;
  box-shadow: none;
  backdrop-filter: none;
}
.pocket-card__body :deep(.countdown-input__field) { color: #5c3d19; }
.pocket-card__body :deep(.countdown-input__unit) { color: rgba(92, 61, 25, 0.7); }
.pocket-card__body :deep(.pocket-immersive) {
  gap: 6px;
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid rgba(96, 73, 48, 0.1);
}
.pocket-card__body :deep(.pocket-mode-chip),
.pocket-card__body :deep(.pocket-immersive-btn) {
  min-height: 44px;
  padding: 5px 10px;
  background: transparent;
  border-color: rgba(122, 74, 19, 0.16);
  color: #7a5630;
  font-size: 0.72rem;
}
.pocket-card__body :deep(.pocket-mode-chip.active) {
  background: rgba(122, 74, 19, 0.12);
  color: #4a3118;
}

/* 今日 Tab：拆掉决策台自己的卡框，让内容直接落在笺纸上 */
.pocket-card__body :deep(.tdb) {
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  backdrop-filter: none;
}
.pocket-card__body :deep(.tdb-kicker) {
  font-size: var(--hf-f-micro);
  color: #9c3f2e;
  letter-spacing: 0.08em;
}
.pocket-card__body :deep(.tdb-headline) {
  font-family: "Songti SC", "STSong", serif;
  font-size: 1.08rem;
  line-height: 1.3;
  color: #3d2b18;
}
.pocket-card__body :deep(.tdb-tone) {
  padding: 2px 8px;
  border: 0;
  border-radius: 999px;
  background: rgba(156, 63, 46, 0.08);
  color: #9c3f2e;
  font-size: var(--hf-f-micro);
}
.pocket-card__body :deep(.tdb-summary) {
  margin: 3px 0 6px;
  font-size: 0.72rem;
  line-height: 1.4;
  color: #6b5638;
}
.pocket-card__body :deep(.tdb-review) {
  padding: 5px 8px;
  border-radius: 8px;
  background: rgba(122, 74, 19, 0.05);
  font-size: 0.7rem;
}
.pocket-card__body :deep(.tdb-dials) { gap: 6px; margin: 4px 0 6px; }
.pocket-card__body :deep(.tdb-dial) {
  padding: 4px 2px;
  border-radius: 10px;
  border: 1px solid rgba(122, 74, 19, 0.12);
  background: transparent;
}
.pocket-card__body :deep(.tdb-dial svg) { width: min(44px, 100%); height: auto; }
.pocket-card__body :deep(.tdb-num) { font-size: 13px; fill: #3d2b18; }
.pocket-card__body :deep(.tdb-dial-label) { font-size: var(--hf-f-micro); fill: #6b5638; }
.pocket-card__body :deep(.tdb-dial-state) { display: none; }
.pocket-card__body :deep(.tdb-actions) {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
.pocket-card__body :deep(.tdb-action) {
  min-height: 44px;
  padding: 6px 8px;
  border-radius: 8px;
  font-size: 0.72rem;
}
.pocket-card__body :deep(.tdb-missing) { margin-top: 6px; font-size: var(--hf-f-micro); }
.pocket-card__body :deep(.tdb-links) {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  margin-top: 6px;
}
.pocket-card__body :deep(.tdb-link) {
  min-height: 44px;
  padding: 4px 8px;
  border-radius: 8px;
  border-color: rgba(122, 74, 19, 0.14);
  background: rgba(122, 74, 19, 0.05);
  font-size: var(--hf-f-micro);
}
.pocket-card__body :deep(.tdb-link small) { font-size: var(--hf-f-micro); }
.pocket-card__body :deep(.tdb-disclaimer) {
  margin-top: 6px;
  font-size: var(--hf-f-micro);
  line-height: 1.35;
}
.pocket-card__body :deep(.gnb),
.pocket-card__body :deep(.qrb) {
  min-height: 44px;
  padding: 5px 8px;
  margin-top: 6px;
  border-radius: 10px;
  background: rgba(255, 250, 240, 0.72);
  border: 1px solid rgba(122, 74, 19, 0.12);
  box-shadow: none;
  font-size: 0.7rem;
}
.pocket-card__body :deep(.gnb) { flex-wrap: nowrap; gap: 6px; }
.pocket-card__body :deep(.gnb-headline) { font-size: var(--hf-f-micro); line-height: 1.35; }
.pocket-card__body :deep(.gnb-action) {
  min-height: 44px;
  padding: 4px 8px;
  font-size: var(--hf-f-micro);
}
.pocket-card__body :deep(.gnb-detail),
.pocket-card__body :deep(.qrb-harvest),
.pocket-card__body :deep(.qrb-reward) { display: none; }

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
  padding: 6px 4px;
  border: 0;
  border-right: 1px solid rgba(96, 73, 48, 0.12);
  border-radius: 0;
  background: transparent;
}
.pocket-card__body :deep(.pocket-stat-cell:last-of-type) { border-right: 0; }
.pocket-card__body :deep(.pocket-stat-k) { font-size: var(--hf-f-micro); color: #7a5630; }
.pocket-card__body :deep(.pocket-stat-v) {
  font-family: "Songti SC", "STSong", serif;
  font-size: 1.22rem;
  font-weight: 600;
  color: #3d2b18;
}
.pocket-card__body :deep(.pocket-stat-v small) { font-size: var(--hf-f-micro); color: #7a5630; }
.pocket-card__body :deep(.pocket-stat-note) { font-size: var(--hf-f-micro); line-height: 1.3; }
.pocket-card__body :deep(.pocket-week) {
  height: 30px;
  gap: 4px;
  margin-top: 8px;
  padding: 4px 0 0;
  border-top: 1px solid rgba(96, 73, 48, 0.1);
}
.pocket-card__body :deep(.pocket-week-bar) {
  min-height: 2px;
  border-radius: 2px 2px 0 0;
  background: rgba(122, 74, 19, 0.22);
}
.pocket-card__body :deep(.pocket-week-bar.is-today) {
  background: #9c3f2e;
  box-shadow: none;
}

@media (orientation: landscape) and (max-height: 500px) {
  .pocket-card { max-height: min(86dvh, 300px); }
  .pocket-seal { top: calc(12px + env(safe-area-inset-top, 0px)); }
}

@media (prefers-reduced-motion: reduce) {
  .pocket-card { animation: none; }
  .pocket-seal { transition: none; }
}
</style>

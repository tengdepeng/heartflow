<script setup lang="ts">
// ============================================================
// 命令面板 · 全局命令面板（Ctrl/Cmd+K 呼出）
// 纯展示组件：由父级（App.vue）传入 items 与 visible，
// 负责检索过滤、键盘导航、无障碍（combobox/listbox）与玻璃拟态样式。
// ============================================================
import { ref, computed, watch, nextTick, onBeforeUnmount } from 'vue'
import type { CommandItem, CommandKind } from '../modules/command-palette/types'
import { globalSearch, invalidateIndex } from '../engine/search'
import RoomGlyph from './RoomGlyph.vue'
import { isImageIcon } from '../utils/icon'
import { useBodyScrollLock } from '../composables/useBodyScrollLock'

const props = defineProps<{
  visible: boolean
  items: CommandItem[]
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'select', item: CommandItem): void
}>()

// 面板可见期间锁住背景滚动（Esc / 焦点陷阱由下方 window 捕获阶段的键盘处理负责）
useBodyScrollLock(() => props.visible)

const query = ref('')
const selectedIndex = ref(0)
const inputEl = ref<HTMLInputElement | null>(null)
const listEl = ref<HTMLElement | null>(null)
const rootEl = ref<HTMLElement | null>(null)

// 面板是模态对话框：可见期间在 window 捕获阶段收敛 Tab / 处理 Escape，
// 避免焦点从第 2 次 Tab 起逃逸到侧栏（EdgePanel 已有同款契约）。
const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ')
let lastFocused: HTMLElement | null = null

function getFocusable(): HTMLElement[] {
  if (!rootEl.value) return []
  return Array.from(rootEl.value.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
    .filter((el) => el.getClientRects().length > 0)
}

function handleGlobalKeydown(e: KeyboardEvent) {
  if (!props.visible) return
  if (e.key === 'Escape') {
    e.preventDefault()
    emit('close')
    return
  }
  if (e.key !== 'Tab') return
  const panel = rootEl.value
  if (!panel) return
  const focusable = getFocusable()
  if (!focusable.length) {
    e.preventDefault()
    panel.focus()
    return
  }
  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  const active = document.activeElement
  if (e.shiftKey) {
    if (active === first || !panel.contains(active)) {
      e.preventDefault()
      last.focus()
    }
  } else if (active === last || !panel.contains(active)) {
    e.preventDefault()
    first.focus()
  }
}

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleGlobalKeydown, true)
})

const KIND_LABEL: Record<CommandKind, string> = {
  room: '房间',
  page: '页面',
  action: '动作',
  search: '全局',
  bookmark: '书签',
}

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

// 简单评分：前缀匹配 > 词首 > 命中；-1 表示不命中
function score(item: CommandItem, q: string): number {
  const hay = (item.label + ' ' + (item.keywords ?? '')).toLowerCase()
  const i = hay.indexOf(q)
  if (i < 0) return -1
  if (item.label.toLowerCase().startsWith(q)) return 100 - i
  if (i === 0) return 80 - i
  return 40 - i
}

const results = computed<CommandItem[]>(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) {
    // 空查询：动作优先 + 全部房间 + 页面前若干，作为推荐入口。
    // 房间不加截断上限——插件房等运行时追加注册的房间排在静态之后，
    // 若按固定数量截断会恰被隐藏；面板可滚动，全量展示成本可忽略。
    const actions = props.items.filter((i) => i.kind === 'action')
    const rooms = props.items.filter((i) => i.kind === 'room')
    const pages = props.items.filter((i) => i.kind === 'page').slice(0, 8)
    return [...actions, ...rooms, ...pages]
  }
  // 1) 本地匹配（房间/页面/动作的 label + keywords 前缀匹配）
  const localMatches = props.items
    .map((i) => ({ i, s: score(i, q) }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, 30)
    .map((x) => x.i)

  // 2) 全局搜索（跨 10 类数据源倒排索引）
  const seenIds = new Set(localMatches.map((i) => i.id))
  const searchHits = globalSearch(q, { limit: 20 })
  const searchItems: CommandItem[] = searchHits
    .filter((h) => !seenIds.has('search:' + h.id))
    .map((h) => ({
      id: 'search:' + h.id,
      kind: 'search',
      label: h.title,
      keywords: h.source + ' ' + h.tags.join(' '),
      hint: h.source + (h.snippet ? ' · ' + h.snippet.slice(0, 50) : ''),
      run: () => {}, // 实际跳转由 App.vue 根据 routeName 处理
      routeName: h.navigateTo?.name,
    }))

  return [...localMatches, ...searchItems].slice(0, 50)
})

watch(results, () => {
  selectedIndex.value = 0
})

watch(
  () => props.visible,
  (v) => {
    if (v) {
      lastFocused = document.activeElement as HTMLElement | null
      query.value = ''
      selectedIndex.value = 0
      invalidateIndex() // 每次打开面板时刷新索引（storage 可能已变更）
      window.addEventListener('keydown', handleGlobalKeydown, true)
      nextTick(() => inputEl.value?.focus())
    } else {
      window.removeEventListener('keydown', handleGlobalKeydown, true)
      lastFocused?.focus?.()
      lastFocused = null
    }
  },
  { immediate: true },
)

function onInput() {
  selectedIndex.value = 0
}

function move(delta: number) {
  const n = results.value.length
  if (!n) return
  selectedIndex.value = (selectedIndex.value + delta + n) % n
  scrollToSelected()
}

function scrollToSelected() {
  nextTick(() => {
    const el = listEl.value?.querySelector('.cp-item.is-active') as HTMLElement | null
    el?.scrollIntoView({ block: 'nearest' })
  })
}

function confirm() {
  const item = results.value[selectedIndex.value]
  if (item) emit('select', item)
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    move(1)
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    move(-1)
  } else if (e.key === 'Enter') {
    e.preventDefault()
    confirm()
  } else if (e.key === 'Escape' && !e.defaultPrevented) {
    // 正常浏览器由 window 捕获阶段先处理并 preventDefault；这里保留兜底，
    // 兼容只把事件派发到输入框的测试/嵌入环境，同时避免重复 emit close。
    e.preventDefault()
    emit('close')
  }
}

function highlight(text: string): string {
  const q = query.value.trim()
  if (!q) return esc(text)
  const idx = text.toLowerCase().indexOf(q.toLowerCase())
  if (idx < 0) return esc(text)
  return (
    esc(text.slice(0, idx)) +
    '<mark>' +
    esc(text.slice(idx, idx + q.length)) +
    '</mark>' +
    esc(text.slice(idx + q.length))
  )
}

function onSelect(item: CommandItem) {
  emit('select', item)
}
</script>

<template>
  <Teleport to="body">
    <Transition name="cp-fade">
      <div v-if="visible" class="cp-overlay" @click.self="emit('close')">
        <div ref="rootEl" class="cp-panel" role="dialog" aria-modal="true" aria-label="命令面板" tabindex="-1">
          <div class="cp-search">
            <span class="cp-search-icon">⌘</span>
            <input
              ref="inputEl"
              v-model="query"
              class="cp-input"
              type="text"
              placeholder="搜索房间、页面、动作或输入内容（跨思绪/情绪/心锚…）…"
              role="combobox"
              aria-expanded="true"
              :aria-activedescendant="
                results.length ? 'cp-opt-' + selectedIndex : undefined
              "
              aria-autocomplete="list"
              @input="onInput"
              @keydown="onKeydown"
            />
            <kbd class="cp-kbd">Esc</kbd>
          </div>

          <ul ref="listEl" class="cp-list" role="listbox" aria-label="搜索结果">
            <li
              v-for="(item, idx) in results"
              :id="'cp-opt-' + idx"
              :key="item.id"
              class="cp-item"
              :class="{ 'is-active': idx === selectedIndex }"
              role="option"
              :aria-selected="idx === selectedIndex"
              @mousemove="selectedIndex = idx"
              @click="onSelect(item)"
            >
              <!-- 图片型自定义图标由宿主渲染 <img>：RoomGlyph 按设计忽略图片型 custom，退到内置字形。
                   与侧栏/顶栏同一判据（utils/icon.ts isImageIcon），保证三处显示一致。 -->
              <img
                v-if="item.kind === 'room' && isImageIcon(item.customIcon)"
                class="cp-icon cp-icon-img"
                :src="item.customIcon ?? ''"
                :alt="item.label"
              />
              <RoomGlyph
                v-else-if="item.kind === 'room' && item.roomId"
                class="cp-icon"
                :room-id="item.roomId"
                :custom="item.customIcon"
                :fallback="item.icon"
              />
              <span class="cp-kind" :data-kind="item.kind">{{ KIND_LABEL[item.kind] }}</span>
              <span class="cp-label" v-html="highlight(item.label)"></span>
              <span v-if="item.hint" class="cp-hint">{{ item.hint }}</span>
            </li>
            <li v-if="results.length === 0" class="cp-empty">没有匹配项</li>
          </ul>

          <div class="cp-footer">
            <span>↑↓ 选择</span>
            <span>↵ 打开</span>
            <span>Esc 关闭</span>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.cp-overlay {
  position: fixed;
  inset: 0;
  z-index: var(--z-modal, 9999);
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding-top: 14vh;
  background: rgba(var(--hf-black-rgb), 0.45);
  backdrop-filter: blur(2px);
}

.cp-panel {
  width: min(640px, 92vw);
  max-height: 70vh;
  display: flex;
  flex-direction: column;
  background:
    var(--glass-clear-sheen),
    rgba(26, 24, 30, var(--glass-clear-a-surface));
  border: 1px solid var(--glass-clear-rim);
  border-radius: var(--glass-radius, 16px);
  box-shadow: var(--glass-shadow);
  overflow: hidden;
  backdrop-filter: blur(var(--glass-blur)) saturate(1.5) brightness(1.06);
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(1.5) brightness(1.06);
}

.cp-search {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-bottom: 1px solid rgba(var(--accent-rgb, 212, 165, 116), 0.12);
}

.cp-search-icon {
  color: var(--accent-text, var(--accent));
  font-size: var(--hf-icon-sm);
}

.cp-input {
  flex: 1;
  min-width: 0;
  background: transparent;
  border: none;
  outline: none;
  color: var(--text-primary);
  font-size: var(--hf-f-md);
  font-family: inherit;
}

.cp-input::placeholder {
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
}

.cp-kbd {
  flex: none;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  border: 1px solid var(--hf-overlay-white-8);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
}

.cp-list {
  list-style: none;
  margin: 0;
  padding: var(--hf-s-xs);
  overflow-y: auto;
}

.cp-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  cursor: pointer;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}

.cp-item.is-active {
  background: rgba(var(--accent-rgb, 212, 165, 116), 0.16);
  color: var(--text-primary);
}

.cp-icon {
  flex: none;
  font-size: var(--hf-icon-sm);
  width: 20px;
  text-align: center;
  opacity: 0.85;
}
/* 图片型房间图标：保整图不裁切（用户上传比例任意），与字形图标同一 20px 盒 */
.cp-icon-img {
  height: 20px;
  display: block;
  object-fit: contain;
  border-radius: var(--hf-r-xs);
}

.cp-kind {
  flex: none;
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--accent-rgb, 212, 165, 116), 0.12);
  color: var(--accent-text, var(--accent));
  min-width: 40px;
  text-align: center;
}

.cp-label {
  flex: 1;
  color: inherit;
}

.cp-label :deep(mark) {
  background: transparent;
  color: var(--accent-text, var(--accent));
  font-weight: var(--hf-fw-semibold);
}

.cp-hint {
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  font-size: var(--hf-f-xs);
}

.cp-empty {
  padding: var(--hf-s-2xl);
  text-align: center;
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
}

.cp-footer {
  display: flex;
  gap: var(--hf-s-lg);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-top: 1px solid rgba(var(--accent-rgb, 212, 165, 116), 0.12);
  font-size: var(--hf-f-xs);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
}

.cp-fade-enter-active,
.cp-fade-leave-active {
  transition: opacity calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base);
}

.cp-fade-enter-from,
.cp-fade-leave-to {
  opacity: 0;
}
</style>

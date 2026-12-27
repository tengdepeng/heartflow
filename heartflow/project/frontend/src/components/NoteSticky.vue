<template>
  <div
    v-if="visible"
    :class="['note-sticky', { minimized: note.displayMode === 'minimized' }]"
    :style="stickyStyle"
    @mousedown.prevent="startDrag"
  >
    <!-- 便签头部 -->
    <div class="sticky-header" @dblclick="toggleMinimize">
      <div class="sticky-drag" title="拖动">
        <span class="drag-dots"></span>
      </div>
      <span class="sticky-title" :title="note.title">{{ note.title || '无标题' }}</span>
      <div class="sticky-actions">
        <button
          class="sticky-btn pin-btn"
          :class="{ pinned: note.pinned }"
          :title="note.pinned ? '取消置顶' : '置顶'"
          @click.stop="togglePin"
        >📌</button>
        <button
          class="sticky-btn"
          :title="note.displayMode === 'minimized' ? '展开' : '最小化'"
          @click.stop="toggleMinimize"
        >{{ note.displayMode === 'minimized' ? '🔽' : '🔼' }}</button>
        <button class="sticky-btn close-btn" title="关闭便签" @click.stop="close"><UiIcon name="close" /></button>
      </div>
    </div>

    <!-- 便签内容（展开时显示） -->
    <div
      v-if="note.displayMode !== 'minimized'"
      class="sticky-body"
      role="button"
      tabindex="0"
      aria-label="编辑便签"
      @click.stop="openEditor"
      @keydown.enter.self.prevent.stop="openEditor"
      @keydown.space.self.prevent.stop="openEditor"
    >
      <div class="sticky-text" v-html="renderedContent || '点击编辑内容…'" />
      <div class="sticky-footer">
        <span class="sticky-tags" v-if="note.tags.length">
          <span v-for="t in note.tags" :key="t" class="sticky-tag">{{ t }}</span>
        </span>
        <span class="sticky-time">{{ timeAgo }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { ref, computed } from 'vue'
import type { StickyNote } from '../modules/note'
import { renderMarkdown } from '../utils/markdown'

const props = defineProps<{
  note: StickyNote
  visible: boolean
}>()

const emit = defineEmits<{
  'update:position': [id: string, x: number, y: number]
  'update:mode': [id: string, mode: 'sticky' | 'minimized']
  'edit': [note: StickyNote]
  'delete': [id: string]
  'pin': [id: string]
}>()

// ---- 拖动逻辑 ----
const dragging = ref(false)
const dragOffset = { x: 0, y: 0 }

const posX = ref(props.note.stickyX)
const posY = ref(props.note.stickyY)

function startDrag(e: MouseEvent) {
  // 只有点击头部区域才启动拖动
  const target = e.target as HTMLElement
  if (target.closest('.sticky-btn') || target.closest('.sticky-body')) return

  dragging.value = true
  dragOffset.x = e.clientX
  dragOffset.y = e.clientY

  const onMove = (ev: MouseEvent) => {
    if (!dragging.value) return
    const dx = ev.clientX - dragOffset.x
    const dy = ev.clientY - dragOffset.y
    // 转换为百分比
    const vw = window.innerWidth
    const vh = window.innerHeight
    const newX = posX.value + (dx / vw) * 100
    const newY = posY.value + (dy / vh) * 100
    posX.value = Math.max(0, Math.min(90, newX))
    posY.value = Math.max(0, Math.min(80, newY))
    dragOffset.x = ev.clientX
    dragOffset.y = ev.clientY
  }

  const onUp = () => {
    dragging.value = false
    document.removeEventListener('mousemove', onMove)
    document.removeEventListener('mouseup', onUp)
    emit('update:position', props.note.id, posX.value, posY.value)
  }

  document.addEventListener('mousemove', onMove)
  document.addEventListener('mouseup', onUp)
}

// ---- 样式 ----
const stickyStyle = computed(() => {
  const color = props.note.color || 'f4d03f'
  return {
    left: posX.value + '%',
    top: posY.value + '%',
    '--sticky-color': '#' + color,
    '--sticky-color-rgb': hexToRgb(color),
    zIndex: props.note.pinned ? 100 : 10,
    display: props.visible ? undefined : 'none',
  }
})

function hexToRgb(hex: string): string {
  const r = parseInt(hex.slice(0, 2), 16)
  const g = parseInt(hex.slice(2, 4), 16)
  const b = parseInt(hex.slice(4, 6), 16)
  return `${r}, ${g}, ${b}`
}

// ---- 操作 ----
function toggleMinimize() {
  const newMode = props.note.displayMode === 'minimized' ? 'sticky' : 'minimized'
  emit('update:mode', props.note.id, newMode)
}

function togglePin() {
  emit('pin', props.note.id)
}

function openEditor() {
  emit('edit', props.note)
}

function close() {
  emit('delete', props.note.id)
}

// ---- Markdown 渲染 ----
const renderedContent = computed(() => {
  if (!props.note.content) return ''
  return renderMarkdown(props.note.content)
})

// ---- 时间格式化 ----
const timeAgo = computed(() => {
  const now = Date.now()
  const updated = new Date(props.note.updatedAt).getTime()
  const diff = now - updated
  if (diff < 60000) return '刚刚'
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`
  return `${Math.floor(diff / 86400000)} 天前`
})
</script>

<style scoped>
.note-sticky {
  position: fixed;
  width: 220px;
  min-height: 60px;
  background: var(--sticky-color);
  border-radius: var(--hf-r-xs) var(--hf-r-xs) var(--hf-r-sm) var(--hf-r-sm);
  box-shadow:
    0 4px 16px var(--hf-overlay-black-10),
    0 1px 3px var(--hf-overlay-black-7),
    inset 0 1px 0 rgba(var(--hf-white-rgb), 0.3);
  cursor: default;
  user-select: none;
  overflow: hidden;
  transition: box-shadow var(--hf-motion-md), transform var(--hf-motion-md);
  transform: rotate(var(--rot, -0.5deg));
  --rot: -0.5deg;
}

.note-sticky:nth-child(odd) {
  --rot: 0.5deg;
}

.note-sticky:hover {
  box-shadow:
    0 6px 24px var(--hf-overlay-black-11),
    0 2px 6px var(--hf-overlay-black-8);
  transform: rotate(0deg) scale(1.02);
}

.note-sticky.minimized {
  width: 180px;
  min-height: auto;
}

/* 头部 */
.sticky-header {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  cursor: grab;
  border-bottom: 1px solid var(--hf-overlay-black-2);
  background: rgba(var(--hf-black-rgb), 0.04);
}

.sticky-header:active {
  cursor: grabbing;
}

.drag-dots {
  display: inline-block;
  width: 12px;
  height: 2px;
  background: var(--hf-overlay-black-4);
  border-radius: var(--hf-r-hair);
  box-shadow: 0 4px 0 rgba(0, 0, 0, 0.15), 0 8px 0 rgba(0, 0, 0, 0.15);
}

.sticky-title {
  flex: 1;
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--hf-black-rgb), 0.75);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  line-height: 1.3;
}

.sticky-actions {
  display: flex;
  gap: var(--hf-s-xxs);
  opacity: 0;
  transition: opacity var(--hf-motion-md);
}

.sticky-header:hover .sticky-actions {
  opacity: 1;
}

.sticky-btn {
  width: 20px;
  height: 20px;
  border: none;
  background: transparent;
  cursor: pointer;
  font-size: var(--hf-f-micro);
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--hf-r-hair);
  color: var(--hf-overlay-black-11);
  transition: background var(--hf-motion-sm), color var(--hf-motion-sm);
  line-height: 1;
  padding: 0;

  min-height: 24px;
  min-width: 24px;
}

.sticky-btn:hover {
  background: rgba(var(--hf-black-rgb), 0.1);
  color: rgba(var(--hf-black-rgb), 0.7);
}

.pin-btn.pinned {
  opacity: 1;
  color: var(--danger);
}

.close-btn:hover {
  background: rgba(var(--danger-rgb), .15);
  color: var(--danger);
}

/* 内容 */
.sticky-body {
  padding: var(--hf-s-sm) var(--hf-s-sm);
  cursor: pointer;
  min-height: 40px;
}

.sticky-text {
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: rgba(var(--hf-black-rgb), 0.7);
  word-break: break-word;
  display: -webkit-box;
  -webkit-line-clamp: 6;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.sticky-text :deep(strong) {
  color: rgba(var(--hf-black-rgb), 0.85);
  font-weight: var(--hf-fw-semibold);
}

.sticky-text :deep(code) {
  background: var(--hf-overlay-black-2);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-hair);
  font-size: 0.9em;
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
}

.sticky-text :deep(a) {
  color: rgba(var(--hf-black-rgb), 0.7);
  text-decoration: underline;
}

.sticky-text :deep(.wikilink) {
  color: rgba(var(--hf-black-rgb), 0.85);
  text-decoration: none;
  border-bottom: 1px dashed var(--hf-overlay-black-11);
  cursor: pointer;
}

.sticky-text :deep(p) {
  margin: 0.2em 0;
}

.sticky-text :deep(ul),
.sticky-text :deep(ol) {
  padding-left: var(--hf-s-lg);
  margin: 0.2em 0;
}

.sticky-footer {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-xs);
  flex-wrap: wrap;
}

.sticky-tags {
  display: flex;
  gap: var(--hf-s-xxs);
  flex-wrap: wrap;
}

.sticky-tag {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-hair);
  background: var(--hf-overlay-black-2);
  color: var(--hf-overlay-black-12);
}

.sticky-time {
  font-size: var(--hf-f-micro);
  color: var(--hf-overlay-black-10);
  margin-left: auto;
}
</style>
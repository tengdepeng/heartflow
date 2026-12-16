<template>
  <div v-if="hasLinks" class="backlinks-panel">
    <section v-if="outgoing.length" class="bl-section">
      <h4 class="bl-title">本笔记引用</h4>
      <ul class="bl-list">
        <li
          v-for="l in outgoing"
          :key="l.id"
          class="bl-item"
          role="button"
          tabindex="0"
          @click="open(l.targetId)"
          @keydown.enter.prevent="open(l.targetId)"
          @keydown.space.prevent="open(l.targetId)"
        >
          <span class="bl-dir">→</span>{{ titleOf(l.targetId) }}
          <span v-if="blockText(l)" class="bl-block">「{{ blockText(l) }}」</span>
        </li>
      </ul>
    </section>

    <section v-if="backlinks.length" class="bl-section">
      <h4 class="bl-title">被引用 · 反向链接</h4>
      <ul class="bl-list">
        <li
          v-for="l in backlinks"
          :key="l.id"
          class="bl-item"
          role="button"
          tabindex="0"
          @click="open(l.sourceId)"
          @keydown.enter.prevent="open(l.sourceId)"
          @keydown.space.prevent="open(l.sourceId)"
        >
          <span class="bl-dir">←</span>{{ titleOf(l.sourceId) }}
          <span v-if="blockText(l)" class="bl-block">「{{ blockText(l) }}」</span>
        </li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { getBlockContent, type NoteLink } from '../modules/study/note-links'
import type { Note } from '../types'

const props = defineProps<{
  noteId: string
  notes: Note[]
  outgoing: NoteLink[]
  backlinks: NoteLink[]
}>()
const emit = defineEmits<{ (e: 'open', noteId: string): void }>()

const hasLinks = computed(() => props.backlinks.length > 0 || props.outgoing.length > 0)

function titleOf(id: string): string {
  const n = props.notes.find(x => x.id === id)
  return n ? (n.title || '未命名笔记') : '（已不存在的笔记）'
}

/** 引用了哪一段：取出链/反链携带的块锚点对应文本片段 */
function blockText(l: NoteLink): string | null {
  if (!l.blockId) return null
  // 出链：锚点写在本笔记正文；反链：锚点写在来源笔记正文
  const ownerId = l.sourceId === props.noteId ? props.noteId : l.sourceId
  const n = props.notes.find(x => x.id === ownerId)
  if (!n) return null
  const raw = getBlockContent(n.content, l.blockId)
  if (!raw) return null
  return raw.length > 40 ? raw.slice(0, 40) + '…' : raw
}

function open(id: string) {
  emit('open', id)
}
</script>

<style scoped>
.backlinks-panel {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border: 1px solid var(--hf-overlay-white-5);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-1);
}

.bl-section {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.bl-title {
  margin: 0;
  font-size: var(--hf-f-xs);
  letter-spacing: 1px;
  color: rgba(var(--hf-ink-white-rgb), 0.35);
  font-weight: var(--hf-fw-medium);
}

.bl-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.bl-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-sm);
  color: var(--hf-ink-strong-3);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  cursor: pointer;
  transition: background var(--hf-motion-sm), color var(--hf-motion-sm);
}

.bl-item:hover {
  background: rgba(124, 92, 252, 0.12);
  color: var(--hf-white);
}

.bl-dir {
  color: var(--accent-text, var(--accent));
  font-weight: var(--hf-fw-semibold);
}

.bl-block {
  margin-left: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: var(--hf-ink-strong-1);
  font-style: italic;
}
</style>

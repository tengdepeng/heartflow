<template>
  <section class="rqw-panel" aria-label="金句墙">
    <div class="rqw-head">
      <span class="rqw-title">💬 金句墙</span>
      <span class="rqw-sub">摘录的字句，是阅读留下的回声</span>
      <div class="rqw-actions">
        <button
          v-if="excerpts.length"
          type="button"
          class="rqw-draft"
          data-test="rqw-to-draft"
          :disabled="!selectedIds.length"
          @click="toDraft"
        >
          转为笔记草稿{{ selectedIds.length ? `（${selectedIds.length}）` : '' }}
        </button>
        <span v-if="draftStatus" class="rqw-status" data-test="rqw-draft-status" role="status">{{ draftStatus }}</span>
      </div>
    </div>

    <div v-if="lastDeleted" class="rqw-undo" data-test="rqw-undo-delete" role="status">
      <span>已删除「{{ lastDeleted.item.text.slice(0, 18) }}」</span>
      <button type="button" class="rqw-undo-btn" @click="undoDelete">撤销</button>
    </div>

    <div v-if="excerpts.length === 0" class="rqw-empty">
      <p>金句墙还空着。</p>
      <p class="rqw-empty-hint">在书卷中阅读时选中文字，即可把心动的句子摘录上墙。</p>
    </div>

    <div v-else class="rqw-wall">
      <article
        v-for="ex in excerpts"
        :key="ex.id"
        class="rqw-card"
        :data-test="'rqw-card-' + ex.id"
      >
        <label class="rqw-pick">
          <input
            type="checkbox"
            :checked="selectedIds.includes(ex.id)"
            :data-test="'rqw-pick-' + ex.id"
            :aria-label="`勾选摘录：${ex.text.slice(0, 20)}`"
            @change="togglePick(ex.id)"
          />
        </label>
        <p class="rqw-quote">“{{ ex.text }}”</p>
        <p v-if="ex.note" class="rqw-note">{{ ex.note }}</p>
        <div class="rqw-meta">
          <span class="rqw-source">{{ ex.source || '未命名文本' }}</span>
          <span v-if="isExcerptDrafted(drafted, ex.id)" class="rqw-drafted" :data-test="'rqw-drafted-' + ex.id">已沉淀</span>
          <span class="rqw-time">{{ formatTime(ex.createdAt) }}</span>
        </div>
        <button class="rqw-del" type="button" :data-test="'rqw-del-' + ex.id" @click="remove(ex.id)">删除</button>
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import {
  useReading, buildDraftFromExcerpts, DRAFTED_EXCERPTS_KEY,
  normalizeDraftedExcerpts, isExcerptDrafted, markExcerptsDrafted,
} from '../modules/reading'
import type { Excerpt } from '../modules/reading'
import { getKV, setKV } from '../engine/storage/kv'
import { getNoteStore } from '../modules/note'
import { useNoteEditor } from '../modules/note/useNoteEditor'

const { excerpts, saveExcerpts } = useReading()
const { openEdit } = useNoteEditor()
const selectedIds = ref<string[]>([])
const draftStatus = ref('')
const drafted = ref(normalizeDraftedExcerpts(getKV(DRAFTED_EXCERPTS_KEY, [])))
const lastDeleted = ref<{ item: Excerpt; index: number } | null>(null)

function togglePick(id: string) {
  selectedIds.value = selectedIds.value.includes(id)
    ? selectedIds.value.filter(x => x !== id)
    : [...selectedIds.value, id]
}

/** 把勾选高亮搬运为可编辑的笔记草稿；已沉淀的不重复创建，原摘录一字不改（Pocket / NotionAI 借鉴） */
function toDraft() {
  const picked = excerpts.value.filter(
    e => selectedIds.value.includes(e.id) && !isExcerptDrafted(drafted.value, e.id),
  )
  if (!picked.length) {
    draftStatus.value = '所选摘录已沉淀过，未重复创建草稿'
    return
  }
  const draft = buildDraftFromExcerpts(picked)
  if (!draft) return
  const note = getNoteStore().create(draft.title, draft.content, draft.tags)
  drafted.value = markExcerptsDrafted(drafted.value, picked.map(e => e.id), note.id)
  setKV(DRAFTED_EXCERPTS_KEY, drafted.value)
  draftStatus.value = `已沉淀 ${picked.length} 条到思绪书房，可在编辑器继续加工`
  selectedIds.value = []
  openEdit(note)
}

/** 删除后保留最近一次缓冲，可一键按原位置撤销（写作安全网） */
function remove(id: string) {
  const idx = excerpts.value.findIndex(e => e.id === id)
  if (idx < 0) return
  lastDeleted.value = { item: excerpts.value[idx], index: idx }
  excerpts.value = excerpts.value.filter(e => e.id !== id)
  selectedIds.value = selectedIds.value.filter(x => x !== id)
  saveExcerpts()
}

function undoDelete() {
  const d = lastDeleted.value
  if (!d) return
  const next = [...excerpts.value]
  next.splice(Math.min(d.index, next.length), 0, d.item)
  excerpts.value = next
  lastDeleted.value = null
  saveExcerpts()
}

function formatTime(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
</script>

<style scoped>
.rqw-panel {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  margin-bottom: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  background: var(--card-bg);
}

.rqw-head {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.rqw-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--text-primary-rgb), 0.85);
  letter-spacing: 1px;
}

.rqw-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 1px;
}

.rqw-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-xs);
}

.rqw-draft {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.28);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}

.rqw-draft:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.rqw-status {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}

.rqw-undo {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
}

.rqw-undo-btn {
  border: 1px solid rgba(var(--accent-rgb), 0.28);
  border-radius: var(--hf-r-xs);
  background: transparent;
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  padding: 2px var(--hf-s-sm);
  cursor: pointer;
}

.rqw-drafted {
  padding: 0 6px;
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
}

.rqw-pick {
  display: inline-flex;
  align-items: center;
  margin-bottom: var(--hf-s-xs);
  cursor: pointer;
}

.rqw-pick input {
  accent-color: rgb(var(--accent-rgb));
}

.rqw-empty {
  text-align: center;
  padding: var(--hf-s-5xl) var(--hf-s-xl);
  color: var(--text-secondary);
}

.rqw-empty p {
  margin: 0 0 var(--hf-s-xs);
  font-size: var(--hf-f-base);
}

.rqw-empty-hint {
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.18);
}

.rqw-wall {
  column-count: 2;
  column-gap: var(--hf-s-md);
}

.rqw-card {
  display: inline-block;
  width: 100%;
  break-inside: avoid;
  margin-bottom: var(--hf-s-md);
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  background: rgba(var(--bg-card-rgb), 0.5);
  border-left: 3px solid rgba(var(--accent-rgb), 0.3);
  transition: background var(--hf-motion-md), transform var(--hf-motion-sm);
}

.rqw-card:hover {
  background: var(--bg-card);
  transform: translateY(-2px);
}

.rqw-quote {
  margin: 0 0 var(--hf-s-sm);
  font-size: var(--hf-f-base);
  line-height: 1.6;
  color: var(--text-bright);
  font-style: italic;
}

.rqw-note {
  margin: 0 0 var(--hf-s-sm);
  font-size: var(--hf-f-sm);
  line-height: 1.5;
  color: var(--accent-text);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.06);
}

.rqw-meta {
  display: flex;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.25);
}

.rqw-source {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rqw-del {
  margin-top: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: none;
  border-radius: var(--hf-r-xs);
  background: transparent;
  color: rgba(224, 112, 80, 0.4);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.rqw-del:hover {
  color: rgba(224, 112, 80, 0.7);
  background: rgba(224, 112, 80, 0.06);
}

@media (min-width: 640px) {
  .rqw-wall {
    column-count: 3;
  }
}

@media (min-width: 900px) {
  .rqw-wall {
    column-count: 4;
  }
}

@media (max-width: 480px) {
  .rqw-panel {
    padding: var(--hf-s-md) var(--hf-s-md);
  }

  .rqw-quote {
    font-size: var(--hf-f-sm);
  }
}
</style>

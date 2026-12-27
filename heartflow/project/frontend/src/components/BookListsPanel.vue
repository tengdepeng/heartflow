<template>
  <section class="blp" aria-label="分类书单" data-test="book-lists-panel">
    <div class="blp-head">
      <label class="blp-toggle">
        <input
          type="checkbox"
          data-test="blp-enabled"
          :checked="lists.state.value.enabled"
          :disabled="lists.state.value.lists.length === 0"
          @change="onEnabled"
        />
        <span>分类书单</span>
      </label>
      <span class="blp-hint">自建主题书单 · 拖拽或上下移动排序</span>
    </div>

    <div class="blp-create">
      <input
        v-model="newTitle"
        type="text"
        class="blp-input"
        data-test="blp-title"
        placeholder="新建书单，如：睡前轻读"
        @keyup.enter="create"
      />
      <button type="button" class="hf-btn hf-btn--sm" data-test="blp-create" :disabled="!newTitle.trim()" @click="create">
        新建
      </button>
    </div>

    <div v-if="lists.state.value.lists.length" class="blp-tabs">
      <button
        v-for="l in lists.state.value.lists"
        :key="l.id"
        type="button"
        class="blp-tab"
        :class="{ active: lists.state.value.activeId === l.id }"
        :data-test="'blp-tab-' + l.id"
        @click="select(l.id)"
      >
        {{ l.title }} <span class="blp-tab-count">{{ l.bookIds.length }}</span>
      </button>
      <button
        v-if="lists.state.value.activeId"
        type="button"
        class="blp-del-list"
        data-test="blp-del-list"
        title="删除该书单（不影响书架原书与摘录）"
        @click="removeActive"
      >删除书单</button>
    </div>

    <div v-if="activeList" class="blp-body" data-test="blp-body">
      <div class="blp-add-row">
        <select v-model="addBookId" class="blp-select" data-test="blp-add-select" aria-label="从书架加入书目">
          <option value="">从书架加入书目…</option>
          <option v-for="b in addableBooks" :key="b.id" :value="b.id">{{ b.title }}</option>
        </select>
        <button
          type="button"
          class="hf-btn hf-btn--sm"
          data-test="blp-add-book"
          :disabled="!addBookId"
          @click="addBook"
        >加入</button>
      </div>

      <p v-if="!orderedEntries.length" class="blp-empty">这本书单还没有书目，从上方选择书架里的书加入。</p>
      <ul v-else class="blp-list" data-test="blp-list">
        <li
          v-for="(entry, idx) in orderedEntries"
          :key="entry.id"
          class="blp-item"
          :class="{ 'is-drag': dragId === entry.id }"
          :data-test="'blp-item-' + entry.id"
          draggable="true"
          @dragstart="onDragStart(entry.id)"
          @dragover.prevent
          @drop.prevent="onDrop(entry.id)"
          @dragend="dragId = ''"
        >
          <span class="blp-grip" aria-hidden="true">⋮⋮</span>
          <span class="blp-idx">{{ idx + 1 }}</span>
          <span class="blp-name">{{ entry.title }}</span>
          <span class="blp-ops">
            <button type="button" class="blp-op" :disabled="idx === 0" :title="'上移'" :data-test="'blp-up-' + entry.id" @click="move(entry.id, -1)">▲</button>
            <button type="button" class="blp-op" :disabled="idx === orderedEntries.length - 1" :title="'下移'" :data-test="'blp-down-' + entry.id" @click="move(entry.id, 1)">▼</button>
            <button type="button" class="blp-op" :title="'移出书单'" :data-test="'blp-remove-' + entry.id" @click="removeBook(entry.id)">✕</button>
          </span>
        </li>
      </ul>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useBookLists } from '../modules/reading/book-lists'
import type { Book } from '../modules/reading/types'

const props = defineProps<{ books: Book[] }>()
const emit = defineEmits<{ (e: 'filter-change', ids: string[] | null): void }>()

const lists = useBookLists()
const newTitle = ref('')
const addBookId = ref('')
const dragId = ref('')

const activeList = computed(() =>
  lists.state.value.lists.find(l => l.id === lists.state.value.activeId) ?? null,
)

const bookById = computed(() => new Map(props.books.map(b => [b.id, b])))
const orderedEntries = computed(() => {
  if (!activeList.value) return []
  return activeList.value.bookIds
    .map(id => ({ id, title: bookById.value.get(id)?.title || '（书架中已移除）' }))
})
const addableBooks = computed(() => {
  const used = new Set(activeList.value?.bookIds ?? [])
  return props.books.filter(b => !used.has(b.id))
})

function syncFilter() {
  emit('filter-change', lists.activeIds())
}
function onEnabled(e: Event) {
  lists.setEnabled((e.target as HTMLInputElement).checked)
  syncFilter()
}
function create() {
  const before = lists.state.value.lists.length
  lists.create(newTitle.value)
  if (lists.state.value.lists.length > before) newTitle.value = ''
}
function select(id: string) {
  lists.setActive(id)
  syncFilter()
}
function removeActive() {
  lists.remove(lists.state.value.activeId)
  addBookId.value = ''
  syncFilter()
}
function addBook() {
  if (!activeList.value || !addBookId.value) return
  lists.addBook(activeList.value.id, addBookId.value)
  addBookId.value = ''
  syncFilter()
}
function removeBook(bookId: string) {
  if (!activeList.value) return
  lists.removeBook(activeList.value.id, bookId)
  syncFilter()
}
function move(bookId: string, delta: number) {
  if (!activeList.value) return
  lists.moveBook(activeList.value.id, bookId, delta)
  syncFilter()
}
function onDragStart(id: string) {
  dragId.value = id
}
function onDrop(targetId: string) {
  const from = dragId.value
  dragId.value = ''
  if (!activeList.value || !from || from === targetId) return
  const ids = [...activeList.value.bookIds]
  const i = ids.indexOf(from)
  const j = ids.indexOf(targetId)
  if (i < 0 || j < 0) return
  ids.splice(i, 1)
  ids.splice(j, 0, from)
  lists.reorderBooks(activeList.value.id, ids)
  syncFilter()
}
</script>

<style scoped>
.blp {
  padding: var(--hf-s-md) var(--hf-s-lg);
  margin: var(--hf-s-sm) 0;
  border: 1px dashed var(--border);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
}
.blp-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  flex-wrap: wrap;
}
.blp-toggle {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-sm);
  color: var(--text-high);
  cursor: pointer;
}
.blp-toggle input { accent-color: var(--accent); }
.blp-hint { font-size: var(--hf-f-xxs); color: var(--text-dim); }
.blp-create {
  display: flex;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-sm);
}
.blp-input, .blp-select {
  flex: 1;
  min-width: 0;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid var(--border);
  border-radius: var(--hf-r-sm);
  background: var(--bg-card);
  color: var(--text-high);
  font-size: var(--hf-f-xs);
}
.blp-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-sm);
}
.blp-tab {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border: 1px solid var(--border);
  border-radius: var(--hf-r-pill);
  background: transparent;
  color: var(--text-medium);
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.blp-tab.active {
  border-color: var(--accent);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--text-high);
}
.blp-tab-count { opacity: 0.7; }
.blp-del-list {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border: 1px solid var(--border);
  border-radius: var(--hf-r-pill);
  background: transparent;
  color: var(--text-dim);
  font-size: var(--hf-f-xxs);
  cursor: pointer;
}
.blp-body { margin-top: var(--hf-s-sm); }
.blp-add-row { display: flex; gap: var(--hf-s-sm); }
.blp-empty { margin: var(--hf-s-sm) 0 0; font-size: var(--hf-f-xxs); color: var(--text-dim); }
.blp-list { list-style: none; margin: var(--hf-s-sm) 0 0; padding: 0; display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.blp-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid var(--border);
  border-radius: var(--hf-r-sm);
  background: var(--bg-card);
  font-size: var(--hf-f-xs);
  color: var(--text-high);
}
.blp-item.is-drag { opacity: 0.55; }
.blp-grip { color: var(--text-dim); cursor: grab; }
.blp-idx { color: var(--text-dim); font-variant-numeric: tabular-nums; }
.blp-name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.blp-ops { display: inline-flex; gap: 2px; }
.blp-op {
  padding: 0 var(--hf-s-xs);
  border: 1px solid var(--border);
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--text-medium);
  font-size: var(--hf-f-xxs);
  cursor: pointer;
}
.blp-op:disabled { opacity: 0.35; cursor: default; }
</style>

<template>
  <section class="rin" aria-label="待读箱">
    <div class="hf-panel-head rin-head">
      <span class="hf-panel-title rin-title">📥 待读箱</span>
      <span class="hf-panel-sub rin-sub">收入想读的内容（本地全文本快照），随时打开阅读或转正书架</span>
    </div>

    <!-- 录入 -->
    <form class="rin-add" @submit.prevent="onAdd">
      <input v-model="form.title" class="rin-input" placeholder="标题（可空，自动取首行）" aria-label="标题" />
      <textarea
        v-model="form.content"
        class="rin-textarea"
        rows="6"
        placeholder="粘贴 / 写下待读内容……"
        aria-label="待读内容"
      ></textarea>
      <div class="rin-add-row">
        <input v-model="form.source" class="rin-input rin-input--sm" placeholder="来源（可选）" aria-label="来源" />
        <input v-model="form.tags" class="rin-input rin-input--sm" placeholder="标签,逗号分隔" aria-label="标签" />
      </div>
      <div class="rin-actions">
        <button type="submit" class="hf-btn" :disabled="!form.content.trim()">收入待读箱</button>
        <button type="button" class="hf-btn rin-import" :title="`支持 ${BOOK_ACCEPT.split(',').join(' / ')}`" @click="importInput?.click()">导入文件</button>
        <input ref="importInput" type="file" :accept="BOOK_ACCEPT" hidden @change="onImport" />
      </div>
    </form>

    <!-- 列表 -->
    <div v-if="inbox.length === 0" class="rin-empty" data-test="inbox-empty">
      <p class="rin-empty-title">先把想读的内容收进来</p>
      <p class="rin-empty-hint">粘贴文字或导入文件，随时打开阅读、转正书架。</p>
      <button type="button" class="hf-btn" data-test="inbox-empty-import" @click="importInput?.click()">导入文件</button>
    </div>
    <div v-else class="rin-list">
      <div
        v-for="it in inbox"
        :key="it.id"
        class="rin-item"
        :class="{ read: it.status === 'read' }"
      >
        <div class="rin-item-main">
          <div class="rin-item-title">{{ it.title }}</div>
          <div class="rin-item-snippet">{{ snippet(it) }}</div>
          <div class="rin-item-meta">
            <span class="hf-panel-status rin-badge" :class="it.status">{{ it.status === 'read' ? '已读' : '待读' }}</span>
            <span class="rin-time">{{ formatTime(it.createdAt) }}</span>
            <span v-if="it.source" class="rin-src">· {{ it.source }}</span>
            <span v-if="it.tags.length" class="rin-tags">{{ it.tags.map(t => '#' + t).join(' ') }}</span>
          </div>
        </div>
        <div class="rin-item-side">
          <button class="rin-link" type="button" @click="$emit('open-item', it.id)">打开阅读</button>
          <button class="rin-link" type="button" @click="onPromote(it)">转正书架</button>
          <button class="rin-del" type="button" :title="`移除《${it.title}》`" @click="onRemove(it)"><UiIcon name="close" /></button>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { reactive, ref } from 'vue'
import { useReadingInbox, parseBookFile, BOOK_ACCEPT } from '../modules/reading'
import type { InboxItem } from '../modules/reading'

defineEmits<{ (e: 'open-item', id: string): void }>()

const { inbox, addInboxItem, getInboxContent, removeInboxItem, promoteToBook } = useReadingInbox()

const form = reactive({ title: '', content: '', source: '', tags: '' })
const importInput = ref<HTMLInputElement | null>(null)

function onAdd() {
  if (!form.content.trim()) return
  addInboxItem({
    title: form.title.trim(),
    content: form.content,
    source: form.source.trim() || undefined,
    tags: form.tags.split(/[,，]/).map(t => t.trim()).filter(Boolean),
  })
  form.title = ''
  form.content = ''
  form.source = ''
  form.tags = ''
}

async function onImport(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input?.files?.[0]
  input.value = '' // 允许重复导入同名文件
  if (!file) return
  try {
    const { title, text } = await parseBookFile(file)
    if (!text) return
    addInboxItem({ title: title || file.name.replace(/\.[^.]+$/, ''), content: text })
  } catch (err) {
    console.error('[ReadingInboxPanel] 导入失败', err)
  }
}

function onPromote(it: InboxItem) {
  promoteToBook(it.id)
}

function onRemove(it: InboxItem) {
  removeInboxItem(it.id)
}

function snippet(it: InboxItem): string {
  const c = getInboxContent(it.id) || ''
  const first = c.split(/\n+/).map(p => p.trim()).find(p => p) ?? ''
  return first.length > 80 ? first.slice(0, 80) + '…' : first
}

function formatTime(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
</script>

<style scoped>
.rin {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  background: var(--card-bg);
}

.rin-head { display: flex; align-items: flex-start; gap: var(--hf-s-sm); flex-wrap: wrap; }
.rin-title { font-size: var(--hf-f-md); font-weight: var(--hf-fw-medium); color: rgba(var(--text-primary-rgb), 0.85); letter-spacing: 1px; }
.rin-sub { font-size: var(--hf-f-xs); color: rgba(var(--accent-rgb), 0.85); letter-spacing: 0.5px; }

/* 录入 */
.rin-add { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.rin-input {
  width: 100%;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  background: rgba(var(--hf-black-rgb), 0.22);
  color: var(--text-high);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  box-sizing: border-box;
}
.rin-input:focus { outline: none; border-color: rgba(var(--accent-rgb), 0.85); }
.rin-textarea {
  width: 100%;
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  background: rgba(var(--hf-black-rgb), 0.22);
  color: var(--text-high);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  line-height: 1.6;
  resize: vertical;
  box-sizing: border-box;
}
.rin-textarea:focus { outline: none; border-color: rgba(var(--accent-rgb), 0.85); }
.rin-add-row { display: flex; gap: var(--hf-s-sm); }
.rin-input--sm { flex: 1; min-width: 0; }
.rin-actions { display: flex; gap: var(--hf-s-sm); flex-wrap: wrap; }

.rin-btn {
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-lg);
  cursor: pointer;
  transition: all var(--hf-motion-md);
  white-space: nowrap;
}
.rin-btn:hover:not(:disabled) { background: rgba(var(--accent-rgb), 0.18); border-color: rgba(var(--accent-rgb), 0.85); }
.rin-btn:disabled { opacity: 0.35; cursor: not-allowed; }

/* 列表 */
.rin-empty { display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xs); padding: var(--hf-s-lg) 0; text-align: center; }
.rin-empty-title { margin: 0; font-size: var(--hf-f-sm); color: var(--text-high); }
.rin-empty-hint { margin: 0; font-size: var(--hf-f-xs); color: var(--text-secondary); }
.rin-empty .rin-btn { margin-top: var(--hf-s-xs); }
.rin-list { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.rin-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb), 0.45);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}
.rin-item.read { opacity: 0.62; }
.rin-item-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.rin-item-title { font-size: var(--hf-f-base); color: rgba(var(--text-primary-rgb), 0.9); }
.rin-item-snippet {
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.4);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.rin-item-meta { display: flex; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-micro); color: rgba(var(--text-primary-rgb), 0.35); flex-wrap: wrap; }
.rin-badge { padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-xs); font-size: var(--hf-f-micro); }
.rin-badge.pending { background: rgba(var(--accent-rgb), 0.14); color: var(--accent); }
.rin-badge.read { background: rgba(var(--text-primary-rgb), 0.12); color: rgba(var(--text-primary-rgb), 0.5); }
.rin-tags { color: rgba(var(--accent-rgb), 0.85); }

.rin-item-side { display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap; }
.rin-link { border: none; background: transparent; color: var(--accent); font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer; padding: var(--hf-s-xs) var(--hf-s-xs); border-radius: var(--hf-r-xs); white-space: nowrap; }
.rin-link:hover { background: rgba(var(--accent-rgb), 0.1); }
.rin-del { border: none; background: transparent; color: rgba(var(--text-primary-rgb), 0.35); cursor: pointer; font-size: var(--hf-f-xs); padding: var(--hf-s-xs) var(--hf-s-xs); }
.rin-del:hover { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }

@media (max-width: 480px) {
  .rin { padding: var(--hf-s-md) var(--hf-s-md); }
  .rin-add-row { flex-wrap: wrap; }
  .rin-input--sm { flex: 1 1 100%; }
  .rin-item { flex-wrap: wrap; }
  .rin-item-side { flex-basis: 100%; }
}
</style>

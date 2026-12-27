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

    <!-- 积压清理提醒（Pocket 借鉴）：>7 天未读提示 + 筛选 + 清理已读 -->
    <div v-if="inbox.length" class="rin-cleanup" data-test="inbox-cleanup">
      <div class="rin-cleanup-info">
        <span class="rin-cleanup-counts">待读 {{ cleanup.pending }} · 已读 {{ cleanup.read }}</span>
        <span v-if="cleanup.stale" class="rin-cleanup-warn" data-test="inbox-stale-count">
          积压 {{ cleanup.stale }} 条 · 已放置超过 {{ STALE_DAYS }} 天
        </span>
        <span v-else-if="cleanup.pending > 0" class="rin-cleanup-ok">没有超过 {{ STALE_DAYS }} 天的积压</span>
      </div>
      <div v-if="cleanup.read" class="rin-cleanup-actions">
        <button
          type="button"
          class="rin-clean-btn"
          :class="{ 'rin-clean-btn--confirm': confirmClearRead }"
          data-test="inbox-clear-read"
          @click="onClearReadClick"
        >{{ confirmClearRead ? `确认清理 ${cleanup.read} 条` : `清理已读 ${cleanup.read}` }}</button>
        <button
          v-if="confirmClearRead"
          type="button"
          class="rin-link"
          @click="confirmClearRead = false"
        >取消</button>
      </div>
    </div>
    <div v-if="inbox.length > 1" class="rin-filter-bar" role="group" aria-label="待读筛选" data-test="inbox-filter">
      <button
        v-for="f in filterOptions"
        :key="f.id"
        type="button"
        class="rin-filter-chip"
        :class="{ active: filterMode === f.id }"
        @click="filterMode = f.id"
      >{{ f.label }} {{ f.count }}</button>
    </div>

    <!-- 列表 -->
    <div v-if="inbox.length === 0" class="rin-empty" data-test="inbox-empty">
      <p class="rin-empty-title">先把想读的内容收进来</p>
      <p class="rin-empty-hint">粘贴文字或导入文件，随时打开阅读、转正书架。</p>
      <button type="button" class="hf-btn" data-test="inbox-empty-import" @click="importInput?.click()">导入文件</button>
    </div>
    <div v-else-if="visibleInbox.length === 0" class="rin-empty rin-empty--filter" data-test="inbox-filter-empty">
      <p class="rin-empty-title">{{ filterMode === 'stale' ? '积压已清空' : '这里暂时没有条目' }}</p>
      <button type="button" class="hf-btn" @click="filterMode = 'all'">查看全部</button>
    </div>
    <div v-else class="rin-list">
      <div
        v-for="it in visibleInbox"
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
            <span
              v-if="it.status === 'pending'"
              class="rin-age"
              :class="{ stale: ageDays(it) >= STALE_DAYS }"
            >已等 {{ ageDays(it) }} 天</span>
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
import { computed, reactive, ref, watch } from 'vue'
import { useReadingInbox, parseBookFile, BOOK_ACCEPT, structureText } from '../modules/reading'
import { saveBookStructure } from '../modules/reading/book-content'
import {
  INBOX_STALE_DAYS, filterInboxItems, inboxAgeDays, inboxCleanupSummary,
  type InboxFilterMode,
} from '../modules/reading/inbox-cleanup'
import type { BookChapter } from '../modules/reading/book-structure'
import type { InboxItem } from '../modules/reading'

defineEmits<{ (e: 'open-item', id: string): void }>()

const { inbox, addInboxItem, getInboxContent, removeInboxItem, promoteToBook } = useReadingInbox()

const STALE_DAYS = INBOX_STALE_DAYS
const now = ref(new Date())
const filterMode = ref<InboxFilterMode>('all')
const confirmClearRead = ref(false)
const cleanup = computed(() => inboxCleanupSummary(inbox.value, now.value))
const visibleInbox = computed(() => filterInboxItems(inbox.value, filterMode.value, now.value))
const filterOptions = computed(() => {
  const out: Array<{ id: InboxFilterMode; label: string; count: number }> = [
    { id: 'all', label: '全部', count: cleanup.value.total },
    { id: 'pending', label: '待读', count: cleanup.value.pending },
  ]
  if (cleanup.value.stale > 0) out.push({ id: 'stale', label: '积压', count: cleanup.value.stale })
  out.push({ id: 'read', label: '已读', count: cleanup.value.read })
  return out
})
watch(cleanup, (c) => {
  if (filterMode.value === 'read' && c.read === 0) filterMode.value = 'all'
  if (filterMode.value === 'stale' && c.stale === 0) filterMode.value = 'all'
  if (!c.read) confirmClearRead.value = false
})

function ageDays(it: InboxItem): number {
  return inboxAgeDays(it.createdAt, now.value)
}

function onClearReadClick(): void {
  if (!confirmClearRead.value) {
    confirmClearRead.value = true
    return
  }
  const toRemove = inbox.value.filter(i => i.status === 'read')
  for (const it of toRemove) {
    delete importedChapters[it.id]
    removeInboxItem(it.id)
  }
  confirmClearRead.value = false
  if (filterMode.value === 'read') filterMode.value = 'all'
}

const form = reactive({ title: '', content: '', source: '', tags: '' })
const importInput = ref<HTMLInputElement | null>(null)
/** 导入文件时解析出的真实目录，按待读条目 id 暂存，转正书架时一并落盘 */
const importedChapters = reactive<Record<string, BookChapter[]>>({})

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
    const { title, text, chapters } = await parseBookFile(file)
    if (!text) return
    const item = addInboxItem({ title: title || file.name.replace(/\.[^.]+$/, ''), content: text })
    if (item && chapters?.length) importedChapters[item.id] = chapters
  } catch (err) {
    console.error('[ReadingInboxPanel] 导入失败', err)
  }
}

function onPromote(it: InboxItem) {
  const chapters = importedChapters[it.id]?.length
    ? importedChapters[it.id]
    : structureText(getInboxContent(it.id), it.title).chapters
  const bookId = promoteToBook(it.id)
  if (bookId) saveBookStructure(bookId, chapters)
  delete importedChapters[it.id]
}

function onRemove(it: InboxItem) {
  delete importedChapters[it.id]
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

/* ---- 积压清理提醒（Pocket 借鉴） ---- */
.rin-cleanup {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
  padding: 10px 12px;
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: rgba(var(--accent-rgb), 0.045);
}
.rin-cleanup-info {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  font-size: var(--hf-f-xs);
}
.rin-cleanup-counts { color: rgba(var(--text-primary-rgb), 0.7); }
.rin-cleanup-warn {
  color: #d9a35f;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(217, 163, 95, 0.12);
}
.rin-cleanup-ok { color: rgba(var(--text-primary-rgb), 0.38); font-size: var(--hf-f-micro); }
.rin-cleanup-actions { display: flex; align-items: center; gap: 8px; }
.rin-clean-btn {
  border: 1px solid rgba(var(--accent-rgb), 0.22);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.86);
  font-family: inherit;
  font-size: var(--hf-f-micro);
  padding: 5px 10px;
  border-radius: 999px;
  cursor: pointer;
  white-space: nowrap;
}
.rin-clean-btn:hover { background: rgba(var(--accent-rgb), 0.1); }
.rin-clean-btn--confirm {
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.55);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.08);
}
.rin-filter-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.rin-filter-chip {
  border: 1px solid rgba(var(--accent-rgb), 0.14);
  background: transparent;
  color: rgba(var(--text-primary-rgb), 0.5);
  font-family: inherit;
  font-size: var(--hf-f-micro);
  padding: 5px 10px;
  border-radius: 999px;
  cursor: pointer;
  white-space: nowrap;
}
.rin-filter-chip:hover { background: rgba(var(--accent-rgb), 0.06); }
.rin-filter-chip.active {
  border-color: rgba(var(--accent-rgb), 0.7);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text);
}
.rin-age {
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(var(--text-primary-rgb), 0.06);
  color: rgba(var(--text-primary-rgb), 0.4);
}
.rin-age.stale {
  color: #d9a35f;
  background: rgba(217, 163, 95, 0.12);
}

@media (max-width: 480px) {
  .rin { padding: var(--hf-s-md) var(--hf-s-md); }
  .rin-add-row { flex-wrap: wrap; }
  .rin-input--sm { flex: 1 1 100%; }
  .rin-item { flex-wrap: wrap; }
  .rin-item-side { flex-basis: 100%; }
}
</style>

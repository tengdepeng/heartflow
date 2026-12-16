<template>
  <section class="mdx" aria-label="笔记导出">
    <div class="hf-panel-head mdx-head">
      <span class="hf-panel-title mdx-title">📤 笔记导出</span>
      <span class="hf-panel-sub mdx-sub">单篇 · 批量 · Markdown / HTML / PDF</span>
    </div>

    <!-- 笔记选择 -->
    <p class="hf-panel-sub mdx-subtitle">选择笔记</p>
    <div v-if="notes.length" class="mdx-list">
      <label v-for="n in notes" :key="n.id" class="mdx-item" :class="{ active: selectedIds.includes(n.id) }">
        <input type="checkbox" :checked="selectedIds.includes(n.id)" @change="toggleSelect(n.id)" />
        <span class="mdx-item-title">{{ n.title || '未命名' }}</span>
        <span v-if="n.tags.length" class="mdx-item-tags">#{{ n.tags.slice(0, 2).join(' #') }}</span>
      </label>
    </div>
    <p v-else class="mdx-empty">书架还空着，先写一篇笔记吧。</p>

    <!-- 格式与选项 -->
    <p class="hf-panel-sub mdx-subtitle">导出设置</p>
    <div class="mdx-format">
      <button
        v-for="f in formats"
        :key="f.value"
        class="mdx-fmt"
        :class="{ active: format === f.value }"
        @click="format = f.value"
      >{{ f.label }}</button>
    </div>
    <div class="mdx-opts">
      <label class="mdx-opt"><input type="checkbox" v-model="opts.includeFrontmatter" /> 前置元数据</label>
      <label class="mdx-opt"><input type="checkbox" v-model="opts.includeMetadata" /> 元数据块</label>
      <label class="mdx-opt"><input type="checkbox" v-model="opts.includeTableOfContents" /> 目录</label>
      <label class="mdx-opt"><input type="checkbox" v-model="opts.includeTagLinks" /> 标签链接</label>
    </div>

    <!-- 操作 -->
    <div class="mdx-actions">
      <button class="hf-btn" :disabled="!selectedNote" @click="doExportSingle">导出单篇</button>
      <button class="hf-btn" :disabled="!selectedIds.length" @click="doExportBatch">批量导出</button>
      <button class="hf-btn" :disabled="!selectedNote" @click="doCopy">复制</button>
      <button class="hf-btn" :disabled="!selectedNote" @click="doPreview">预览</button>
    </div>

    <!-- 结果 -->
    <div v-if="result" class="mdx-result">
      <div class="mdx-result-head">
        <span class="mdx-result-name">{{ result.filename }}</span>
        <span class="mdx-result-meta">{{ result.noteCount }} 篇 · {{ result.totalChars }} 字符</span>
      </div>
      <button class="hf-btn hf-btn--sm" @click="doDownload">下载</button>
    </div>

    <!-- 预览 -->
    <pre v-if="preview" class="mdx-preview">{{ preview }}</pre>
  </section>
</template>

<script setup lang="ts">
import { ref, reactive, computed } from 'vue'
import { useMarkdownExport } from '../modules/note/markdown-export'
import type { Note } from '../types'
import type { ExportFormat, ExportResult, MarkdownExportOptions } from '../modules/note/markdown-export'

const props = defineProps<{ notes: Note[] }>()

const {
  exportToMarkdown,
  exportToHTML,
  exportToPDF,
  batchExport,
  copyToClipboard,
  downloadAsFile,
  previewExport,
} = useMarkdownExport()

const selectedIds = ref<string[]>([])
const format = ref<ExportFormat>('markdown')
const opts = reactive({
  includeFrontmatter: true,
  includeMetadata: true,
  includeTableOfContents: false,
  includeTagLinks: true,
})
const result = ref<ExportResult | null>(null)
const preview = ref('')

const formats: { value: ExportFormat; label: string }[] = [
  { value: 'markdown', label: 'Markdown' },
  { value: 'html', label: 'HTML' },
  { value: 'pdf', label: 'PDF' },
]

const selectedNote = computed<Note | null>(() => {
  const id = selectedIds.value[0]
  return id ? props.notes.find(n => n.id === id) || null : null
})

function buildOptions(): Partial<MarkdownExportOptions> {
  return { ...opts, format: format.value }
}

function toggleSelect(id: string): void {
  const idx = selectedIds.value.indexOf(id)
  if (idx >= 0) selectedIds.value.splice(idx, 1)
  else selectedIds.value.push(id)
}

function doExportSingle(): void {
  const note = selectedNote.value
  if (!note) return
  result.value =
    format.value === 'html'
      ? exportToHTML(note, buildOptions())
      : format.value === 'pdf'
        ? exportToPDF(note, buildOptions())
        : exportToMarkdown(note, buildOptions())
  preview.value = ''
}

function doExportBatch(): void {
  const selected = props.notes.filter(n => selectedIds.value.includes(n.id))
  result.value = batchExport(selected, buildOptions())
  preview.value = ''
}

async function doCopy(): Promise<void> {
  const note = selectedNote.value
  if (!note) return
  await copyToClipboard(note, buildOptions())
}

function doPreview(): void {
  const note = selectedNote.value
  if (!note) return
  preview.value = previewExport(note, buildOptions(), 300)
}

function doDownload(): void {
  if (!result.value) return
  downloadAsFile(result.value)
}
</script>

<style scoped>
/* =============================================
   笔记导出 · 单篇/批量 · Markdown/HTML/PDF（INCR-104）
   ============================================= */

.mdx {
  position: relative;
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}

.mdx-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.mdx-title {
  font-size: var(--hf-f-base);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 2px;
}

.mdx-sub {
  font-size: var(--hf-f-xs);
  color: var(--w2-mdx-sub-fg, rgba(var(--accent-text-rgb), 0.85));
  letter-spacing: 1px;
}

.mdx-subtitle {
  margin: var(--hf-s-md) 0 var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--w2-mdx-subtitle-fg, rgba(var(--accent-text-rgb), 0.85));
  letter-spacing: 2px;
}

/* ---- 笔记列表 ---- */
.mdx-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  max-height: 200px;
  overflow-y: auto;
}

.mdx-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.04);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.mdx-item:hover {
  border-color: rgba(var(--accent-rgb), 0.2);
}

.mdx-item.active {
  border-color: rgba(var(--accent-rgb), 0.35);
  background: rgba(var(--accent-rgb), 0.1);
}

.mdx-item input {
  accent-color: var(--accent);
}

.mdx-item-title {
  color: rgba(var(--accent-text-rgb), 0.85);
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mdx-item-tags {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.85);
  flex-shrink: 0;
}

.mdx-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--w2-mdx-empty-fg, rgba(var(--accent-text-rgb), 0.85));
}

/* ---- 格式与选项 ---- */
.mdx-format {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.mdx-fmt {
  font-size: var(--hf-f-xs);
  color: var(--w2-mdx-fmt-fg, rgba(var(--accent-text-rgb), 0.85));
  background: transparent;
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.mdx-fmt:hover {
  border-color: rgba(var(--accent-rgb), 0.3);
}

.mdx-fmt.active {
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.85);
  background: rgba(var(--accent-rgb), 0.1);
}

.mdx-opts {
  display: flex;
  gap: var(--hf-s-md);
  flex-wrap: wrap;
  margin-top: var(--hf-s-sm);
}

.mdx-opt {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  cursor: pointer;
}

.mdx-opt input {
  accent-color: var(--accent);
}

/* ---- 操作 ---- */
.mdx-actions {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
  margin-top: var(--hf-s-md);
}

.mdx-btn {
  font-size: var(--hf-f-xs);
  color: var(--accent-text);
  background: rgba(var(--accent-rgb), 0.1);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.mdx-btn:hover:not(:disabled) {
  background: rgba(var(--accent-rgb), 0.18);
}

.mdx-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.mdx-btn--small {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);

  min-height: var(--hf-ctrl-mini);
}

/* ---- 结果 ---- */
.mdx-result {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  flex-wrap: wrap;
  margin-top: var(--hf-s-md);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.06);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
}

.mdx-result-head {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  flex: 1;
  min-width: 0;
}

.mdx-result-name {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mdx-result-meta {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.85);
}

/* ---- 预览 ---- */
.mdx-preview {
  margin: var(--hf-s-md) 0 0;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.04);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: rgba(var(--accent-text-rgb), 0.85);
  white-space: pre-wrap;
  word-break: break-all;
  max-height: 220px;
  overflow-y: auto;
}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .mdx-sub { --w2-mdx-sub-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .mdx-subtitle { --w2-mdx-subtitle-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .mdx-empty { --w2-mdx-empty-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .mdx-fmt { --w2-mdx-fmt-fg: rgba(32, 20, 123, 0.9); }
</style>

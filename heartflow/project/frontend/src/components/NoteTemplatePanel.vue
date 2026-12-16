<template>
  <section class="ntp" aria-label="笔记模板">
    <div class="hf-panel-head ntp-head">
      <span class="hf-panel-title ntp-title">📋 笔记模板</span>
      <span class="hf-panel-sub ntp-sub">模板库 · 从模板创建 · 自定义</span>
    </div>

    <div class="ntp-tabs">
      <button
        v-for="t in tabs"
        :key="t.key"
        :class="['ntp-tab', { active: tab === t.key }]"
        @click="tab = t.key"
      >{{ t.label }}</button>
    </div>

    <!-- Tab 1: 模板库 -->
    <div v-if="tab === 'library'" class="ntp-pane">
      <div class="ntp-cats">
        <button
          v-for="c in categoryChips"
          :key="c.key"
          :class="['ntp-chip', { active: activeCat === c.key }]"
          @click="activeCat = c.key"
        >{{ c.label }}</button>
      </div>
      <input v-model="keyword" class="ntp-search" placeholder="搜索模板名称 / 描述 / 标签…" />
      <div v-if="filteredTemplates.length" class="ntp-list">
        <div v-for="t in filteredTemplates" :key="t.id" class="ntp-card">
          <span class="ntp-card-icon">{{ iconOf(t.icon) }}</span>
          <div class="ntp-card-info">
            <span class="ntp-card-name">{{ t.name }}</span>
            <span class="ntp-card-desc">{{ t.description }}</span>
            <span class="ntp-card-meta">{{ catLabel(t.category) }} · 使用 {{ t.useCount }} 次{{ t.builtin ? '' : ' · 自定义' }}</span>
          </div>
          <button class="hf-btn hf-btn--sm" @click="useTemplate(t)">使用</button>
        </div>
      </div>
      <p v-else class="ntp-empty">没有匹配的模板</p>
    </div>

    <!-- Tab 2: 创建笔记 -->
    <div v-if="tab === 'create'" class="ntp-pane">
      <div v-if="!selectedTemplate" class="ntp-empty">先在「模板库」选择一个模板</div>
      <template v-else>
        <div class="ntp-create-head">
          <span class="ntp-create-name">{{ iconOf(selectedTemplate.icon) }} {{ selectedTemplate.name }}</span>
          <button class="hf-btn hf-btn--sm" @click="tab = 'library'">换模板</button>
        </div>
        <div v-for="f in selectedTemplate.fields" :key="f.key" class="ntp-field">
          <label class="ntp-field-label">{{ f.label }}<span v-if="f.required" class="ntp-req">*</span></label>
          <textarea
            v-if="f.type === 'textarea'"
            v-model="fieldValues[f.key]"
            :placeholder="f.placeholder"
            class="ntp-input ntp-input--area"
          />
          <select v-else-if="f.type === 'select'" v-model="fieldValues[f.key]" class="ntp-input">
            <option v-for="o in f.options" :key="o" :value="o">{{ o }}</option>
          </select>
          <input v-else-if="f.type === 'date'" v-model="fieldValues[f.key]" type="date" class="ntp-input" />
          <input v-else-if="f.type === 'number'" v-model.number="fieldValues[f.key]" type="number" class="ntp-input" />
          <input v-else-if="f.type === 'checkbox'" :checked="!!fieldValues[f.key]" type="checkbox" class="ntp-check" @change="onCheckChange(f.key, $event)" />
          <input
            v-else-if="f.type === 'tags'"
            v-model="tagsInput[f.key]"
            :placeholder="f.placeholder"
            class="ntp-input"
          />
          <input v-else v-model="fieldValues[f.key]" :placeholder="f.placeholder" class="ntp-input" />
        </div>
        <div class="ntp-actions">
          <button class="hf-btn hf-btn--primary" @click="doCreate">创建笔记</button>
          <button class="hf-btn" @click="doPreview">预览</button>
        </div>
        <div v-if="preview" class="ntp-preview">
          <div class="ntp-preview-title">{{ preview.previewTitle }}</div>
          <pre class="ntp-preview-content">{{ preview.previewContent }}</pre>
          <div v-if="preview.previewTags.length" class="ntp-preview-tags">#{{ preview.previewTags.join(' #') }}</div>
        </div>
      </template>
    </div>

    <!-- Tab 3: 自定义 -->
    <div v-if="tab === 'custom'" class="ntp-pane">
      <div class="ntp-block">
        <h3 class="ntp-block-title">从笔记创建模板</h3>
        <select v-model="customNoteId" class="ntp-input ntp-note-select">
          <option value="">选择笔记…</option>
          <option v-for="n in notes" :key="n.id" :value="n.id">{{ n.title || '未命名' }}</option>
        </select>
        <input v-model="customName" class="ntp-input ntp-custom-name" placeholder="模板名称" />
        <input v-model="customDesc" class="ntp-input ntp-custom-desc" placeholder="模板描述" />
        <select v-model="customCat" class="ntp-input ntp-custom-cat">
          <option v-for="c in categoryOptions" :key="c.key" :value="c.key">{{ c.label }}</option>
        </select>
        <button
          class="hf-btn hf-btn--primary ntp-save-btn"
          :disabled="!customNoteId || !customName"
          @click="doSaveFromNote"
        >保存模板</button>
      </div>
      <div class="ntp-block">
        <h3 class="ntp-block-title">自定义模板</h3>
        <div v-for="t in customTemplates" :key="t.id" class="ntp-card">
          <span class="ntp-card-icon">{{ iconOf(t.icon) }}</span>
          <div class="ntp-card-info">
            <span class="ntp-card-name">{{ t.name }}</span>
            <span class="ntp-card-desc">{{ t.description }}</span>
            <span class="ntp-card-meta">{{ catLabel(t.category) }} · 使用 {{ t.useCount }} 次</span>
          </div>
          <button class="hf-btn hf-btn--danger" @click="doDelete(t.id)">删除</button>
        </div>
        <p v-if="customTemplates.length === 0" class="ntp-empty">还没有自定义模板</p>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, computed, reactive } from 'vue'
import { useNoteTemplates, TEMPLATE_CATEGORY_LABELS } from '../modules/note/note-templates'
import type { Note } from '../types'
import type { NoteTemplate, TemplateCategory } from '../modules/note/note-templates'

const props = defineProps<{ notes: Note[] }>()
const emit = defineEmits<{ (e: 'create-note', payload: { title: string; content: string; tags: string[] }): void }>()

const templates = useNoteTemplates()

const tabs = [
  { key: 'library', label: '模板库' },
  { key: 'create', label: '创建笔记' },
  { key: 'custom', label: '自定义' },
] as const
const tab = ref<'library' | 'create' | 'custom'>('library')

const activeCat = ref<string>('all')
const keyword = ref('')
const selectedTemplate = ref<NoteTemplate | null>(null)
const fieldValues = reactive<Record<string, any>>({})
const tagsInput = reactive<Record<string, string>>({})
const preview = ref<{ previewTitle: string; previewContent: string; previewTags: string[] } | null>(null)

const customNoteId = ref('')
const customName = ref('')
const customDesc = ref('')
const customCat = ref<TemplateCategory>('work')

const categoryChips = computed(() => [
  { key: 'all', label: '全部' },
  ...Object.entries(TEMPLATE_CATEGORY_LABELS).map(([key, label]) => ({ key, label })),
])

const categoryOptions = Object.entries(TEMPLATE_CATEGORY_LABELS).map(([key, label]) => ({ key, label }))

const filteredTemplates = computed(() => {
  const all = templates.getTemplates()
  const byCat = activeCat.value === 'all' ? all : all.filter(t => t.category === activeCat.value)
  const q = keyword.value.trim().toLowerCase()
  if (!q) return byCat
  return byCat.filter(t =>
    t.name.toLowerCase().includes(q) ||
    t.description.toLowerCase().includes(q) ||
    t.defaultTags.some(tag => tag.toLowerCase().includes(q)),
  )
})

const customTemplates = computed(() => templates.getTemplates().filter(t => !t.builtin))

const ICON_MAP: Record<string, string> = {
  users: '👥',
  book: '📖',
  calendar: '📅',
  'book-open': '📚',
  lightbulb: '💡',
  refresh: '🔄',
  target: '🎯',
  'graduation-cap': '🎓',
  file: '📄',
}

function iconOf(icon: string): string {
  return ICON_MAP[icon] || icon
}

function catLabel(cat: TemplateCategory): string {
  return TEMPLATE_CATEGORY_LABELS[cat] || cat
}

function useTemplate(t: NoteTemplate) {
  selectedTemplate.value = t
  for (const k of Object.keys(fieldValues)) delete fieldValues[k]
  for (const k of Object.keys(tagsInput)) delete tagsInput[k]
  const defaults = templates.getFieldDefaults(t.id)
  for (const f of t.fields) {
    if (f.type === 'tags') {
      tagsInput[f.key] = Array.isArray(defaults[f.key]) ? (defaults[f.key] as string[]).join(', ') : ''
    } else if (f.type === 'select' && f.options && f.options.length > 0 && defaults[f.key] == null) {
      fieldValues[f.key] = f.options[0]
    } else {
      fieldValues[f.key] = defaults[f.key] ?? (f.type === 'checkbox' ? false : '')
    }
  }
  preview.value = null
  tab.value = 'create'
}

function buildFieldValues(): Record<string, string | number | boolean | string[]> {
  const result: Record<string, string | number | boolean | string[]> = { ...fieldValues }
  for (const f of selectedTemplate.value?.fields ?? []) {
    if (f.type === 'tags') {
      result[f.key] = (tagsInput[f.key] || '').split(/[,，]/).map(s => s.trim()).filter(Boolean)
    }
  }
  return result
}

function onCheckChange(key: string, e: Event) {
  fieldValues[key] = (e.target as HTMLInputElement).checked
}

function doPreview() {
  if (!selectedTemplate.value) return
  preview.value = templates.previewTemplate(selectedTemplate.value.id, buildFieldValues())
}

function doCreate() {
  if (!selectedTemplate.value) return
  const result = templates.createFromTemplate(selectedTemplate.value.id, buildFieldValues())
  if (!result) return
  emit('create-note', result)
  preview.value = null
}

function doSaveFromNote() {
  const note = props.notes.find(n => n.id === customNoteId.value)
  if (!note || !customName.value) return
  templates.saveFromNote(note, customName.value, customDesc.value, customCat.value)
  customNoteId.value = ''
  customName.value = ''
  customDesc.value = ''
}

function doDelete(id: string) {
  templates.deleteTemplate(id)
}
</script>

<style scoped>
/* =============================================
   笔记模板 · 模板库/创建/自定义（INCR-106）
   ============================================= */

.ntp {
  position: relative;
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}

.ntp-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.ntp-title {
  font-size: var(--hf-f-base);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 2px;
}

.ntp-sub {
  font-size: var(--hf-f-xs);
  color: var(--w2-ntp-sub-fg, var(--accent-text));
  letter-spacing: 1px;
}

/* ---- Tab ---- */
.ntp-tabs {
  display: flex;
  gap: var(--hf-s-sm);
  margin: var(--hf-s-md) 0 var(--hf-s-sm);
}

.ntp-tab {
  font-size: var(--hf-f-xs);
  color: var(--w2-ntp-tab-fg, var(--accent-text));
  background: transparent;
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.ntp-tab:hover {
  border-color: rgba(var(--accent-rgb), 0.3);
}

.ntp-tab.active {
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.85);
  background: rgba(var(--accent-rgb), 0.1);
}

.ntp-pane {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

/* ---- 分类与搜索 ---- */
.ntp-cats {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}

.ntp-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  font-size: var(--hf-f-xs);
  color: var(--w2-ntp-chip-fg, var(--accent-text));
  background: transparent;
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-badge);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  cursor: pointer;
  transition: all var(--hf-motion-md);

  min-height: var(--hf-ctrl-mini);
}

.ntp-chip:hover {
  border-color: rgba(var(--accent-rgb), 0.3);
}

.ntp-chip.active {
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.85);
  background: rgba(var(--accent-rgb), 0.1);
}

.ntp-search {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  background: rgba(var(--accent-rgb), 0.04);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  outline: none;
  transition: border-color var(--hf-motion-md);
}

.ntp-search:focus {
  border-color: rgba(var(--accent-rgb), 0.35);
}

/* ---- 模板卡 ---- */
.ntp-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  max-height: 260px;
  overflow-y: auto;
}

.ntp-card {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.04);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  transition: border-color var(--hf-motion-md);
}

.ntp-card:hover {
  border-color: rgba(var(--accent-rgb), 0.2);
}

.ntp-card-icon {
  font-size: var(--hf-icon-sm);
  flex-shrink: 0;
}

.ntp-card-info {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  flex: 1;
  min-width: 0;
}

.ntp-card-name {
  font-size: var(--hf-f-xs);
  color: var(--accent-text);
}

.ntp-card-desc {
  font-size: var(--hf-f-xs);
  color: var(--w2-ntp-card-desc-fg, var(--accent-text));
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ntp-card-meta {
  font-size: var(--hf-f-xs);
  color: var(--w2-ntp-card-meta-fg, var(--accent-text));
}

.ntp-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.35);
}

/* ---- 创建 ---- */
.ntp-create-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}

.ntp-create-name {
  font-size: var(--hf-f-sm);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.ntp-field {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.ntp-field-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 1px;
}

.ntp-req {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  margin-left: var(--hf-s-xxs);
}

.ntp-input {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  background: rgba(var(--accent-rgb), 0.04);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  outline: none;
  transition: border-color var(--hf-motion-md);
}

.ntp-input:focus {
  border-color: rgba(var(--accent-rgb), 0.35);
}

.ntp-input--area {
  min-height: 72px;
  resize: vertical;
  line-height: 1.5;
}

.ntp-check {
  accent-color: var(--accent);
}

/* ---- 操作 ---- */
.ntp-actions {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.ntp-btn {
  font-size: var(--hf-f-xs);
  color: var(--accent-text);
  background: rgba(var(--accent-rgb), 0.1);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.ntp-btn:hover:not(:disabled) {
  background: rgba(var(--accent-rgb), 0.18);
}

.ntp-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.ntp-btn--primary {
  color: var(--hf-white);
  background: rgba(var(--accent-rgb), 0.75);
  border-color: transparent;
}

.ntp-btn--primary:hover:not(:disabled) {
  background: rgba(var(--accent-rgb), 0.9);
}

.ntp-btn--sm {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  flex-shrink: 0;

  min-height: var(--hf-ctrl-mini);
}

.ntp-btn--danger {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.4);
}

/* ---- 预览 ---- */
.ntp-preview {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.04);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}

.ntp-preview-title {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  margin-bottom: var(--hf-s-xs);
}

.ntp-preview-content {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: rgba(var(--accent-text-rgb), 0.85);
  white-space: pre-wrap;
  word-break: break-all;
  max-height: 160px;
  overflow-y: auto;
}

.ntp-preview-tags {
  margin-top: var(--hf-s-xs);
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.85);
}

/* ---- 自定义 ---- */
.ntp-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.03);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}

.ntp-block-title {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 1px;
}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .ntp-sub { --w2-ntp-sub-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .ntp-tab { --w2-ntp-tab-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .ntp-chip { --w2-ntp-chip-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .ntp-card-desc { --w2-ntp-card-desc-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .ntp-card-meta { --w2-ntp-card-meta-fg: rgba(32, 20, 123, 0.9); }
</style>

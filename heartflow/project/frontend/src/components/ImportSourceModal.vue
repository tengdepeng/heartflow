<template>
  <div class="ism-overlay" @click.self="$emit('close')">
    <div class="ism-card" role="dialog" aria-modal="true" aria-label="导入内容">
      <h2 class="hf-panel-title ism-title">导入内容</h2>

      <!-- 导入类型选择 -->
      <div class="ism-type-grid">
        <button
          v-for="st in IMPORT_SOURCE_TYPES"
          :key="st.type"
          class="ism-type-btn"
          :class="{ active: selectedType === st.type }"
          @click="selectedType = st.type"
        >
          <span class="ism-type-icon">{{ st.icon }}</span>
          <span class="ism-type-label">{{ st.label }}</span>
          <span class="ism-type-desc">{{ st.desc }}</span>
        </button>
      </div>

      <!-- 表单 -->
      <div class="ism-form">
        <input v-model="formTitle" class="ism-input" placeholder="标题" />
        <textarea v-model="formContent" class="ism-textarea" placeholder="内容…" rows="4"></textarea>
        <input v-if="selectedType === 'book'" v-model="formMeta.author" class="ism-input" placeholder="作者" />
        <input v-if="selectedType === 'web'" v-model="formMeta.url" class="ism-input" placeholder="网页链接" />
        <input v-if="selectedType === 'chat'" v-model="formMeta.source" class="ism-input" placeholder="来源平台（如微信、飞书）" />
        <input v-if="selectedType === 'call'" v-model="formMeta.duration" class="ism-input" placeholder="通话时长（如 15min）" />
      </div>

      <div class="ism-actions">
        <button class="hf-btn ism-btn-cancel" @click="$emit('close')">取消</button>
        <button class="hf-btn ism-btn-import" @click="handleImport" :disabled="!formTitle || !formContent">导入</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive } from 'vue'
import { IMPORT_SOURCE_TYPES, createImportSource } from '../modules/knowledge/importer'
import type { ImportSourceType } from '../modules/knowledge/importer'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'
import { useBodyScrollLock } from '../composables/useBodyScrollLock'

const emit = defineEmits<{
  close: []
  import: [source: ReturnType<typeof createImportSource>]
}>()

// Esc 关闭：本浮层由父级 v-if 控制挂载，挂着即「打开」
useEscapeDismiss(() => true, () => emit('close'))
useBodyScrollLock(() => true)

const selectedType = ref<ImportSourceType>('book')
const formTitle = ref('')
const formContent = ref('')
const formMeta = reactive({ author: '', url: '', source: '', duration: '' })

function handleImport() {
  const meta: Record<string, string> = {}
  if (selectedType.value === 'book' && formMeta.author) meta.author = formMeta.author
  if (selectedType.value === 'web' && formMeta.url) meta.url = formMeta.url
  if (selectedType.value === 'chat' && formMeta.source) meta.source = formMeta.source
  if (selectedType.value === 'call' && formMeta.duration) meta.duration = formMeta.duration

  const source = createImportSource({
    type: selectedType.value,
    title: formTitle.value,
    content: formContent.value,
    sourceMeta: Object.keys(meta).length > 0 ? meta : undefined,
  })
  emit('import', source)
  formTitle.value = ''
  formContent.value = ''
  Object.assign(formMeta, { author: '', url: '', source: '', duration: '' })
}
</script>

<style scoped>
/* ---- 弹窗覆盖层 ---- */
.ism-overlay {
  position: fixed;
  inset: 0;
  background: rgba(var(--bg-deepest-rgb), 0.75);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: var(--hf-z-dialog);
}

.ism-card {
  background: var(--bg-deep);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-2xl);
  width: 420px;
  max-width: 90vw;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-lg);
  box-shadow: 0 8px 40px rgba(0, 0, 0, 0.5);
}

.ism-title {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-medium);
  color: var(--text-high);
  margin: 0;
  letter-spacing: 2px;
}

/* ---- 导入类型选择 ---- */
.ism-type-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: var(--hf-s-sm);
}

.ism-type-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  background: var(--card-bg);
  cursor: pointer;
  transition: all var(--hf-motion-md);
  font-family: inherit;
}

.ism-type-btn:hover {
  background: rgba(var(--bg-card-hover-rgb), 0.6);
  border-color: rgba(var(--accent-rgb), 0.15);
}

.ism-type-btn.active {
  background: rgba(var(--accent-rgb), 0.1);
  border-color: rgba(var(--accent-rgb), 0.25);
}

.ism-type-icon {
  font-size: var(--hf-icon-lg);
}

.ism-type-label {
  font-size: var(--hf-f-sm);
  color: var(--text-bright);
  font-weight: var(--hf-fw-medium);
}

.ism-type-desc {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
  text-align: center;
  line-height: 1.3;
}

/* ---- 表单 ---- */
.ism-form {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.ism-input,
.ism-textarea {
  padding: var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--bg-card-rgb), 0.5);
  color: var(--text-high);
  font-family: inherit;
  font-size: var(--hf-f-sm);
  outline: none;
  transition: border-color var(--hf-motion-lg);
  box-sizing: border-box;
}

.ism-input::placeholder,
.ism-textarea::placeholder {
  color: var(--text-secondary);
}

.ism-input:focus,
.ism-textarea:focus {
  border-color: rgba(var(--accent-rgb), 0.25);
}

.ism-textarea {
  resize: vertical;
  min-height: 60px;
}

/* ---- 操作按钮 ---- */
.ism-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--hf-s-sm);
}

.ism-btn-cancel {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: transparent;
  color: var(--text-medium);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.ism-btn-cancel:hover {
  background: var(--card-bg);
  color: var(--text-bright);
}

.ism-btn-import {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.ism-btn-import:hover:not(:disabled) {
  background: rgba(var(--accent-rgb), 0.2);
  border-color: rgba(var(--accent-rgb), 0.3);
}

.ism-btn-import:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
</style>
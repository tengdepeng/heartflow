<script setup lang="ts">
// ============================================================
// CSV 健康数据导入面板（#118）
// 粘贴或选择 CSV → 自动映射列 → 手动校正 → 授权校验 → 导入并留审计。
// Apple Health XML / Health Connect JSON 暂未支持，不假装能读。
// ============================================================

import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import {
  HEALTH_IMPORT_TEMPLATES,
  HEALTH_IMPORT_TEMPLATE_LIST,
  autoMap,
  fieldsForTemplate,
  importHealthCsv,
  parseCsv,
  previewHealthCsv,
} from '../modules/body/health-import'
import type {
  ColumnMapping,
  HealthImportPreview,
  HealthImportResult,
  HealthImportTemplate,
  MappingKey,
} from '../modules/body/health-import'
import { hasConsent } from '../modules/body/privacy-consent'

const template = ref<HealthImportTemplate>('weight')
const csvText = ref('')
const fileName = ref('')
const mapping = ref<ColumnMapping>({})
const preview = shallowRef<HealthImportPreview | null>(null)
const result = shallowRef<HealthImportResult | null>(null)
const error = ref('')
const message = ref('')

const spec = computed(() => HEALTH_IMPORT_TEMPLATES[template.value])
const fields = computed(() => spec.value.fields)
const headers = computed(() => preview.value?.table.headers ?? [])
const source = computed(() => fileName.value || 'manual-csv')
const granted = computed(() => hasConsent('import', fieldsForTemplate(template.value)))
const canImport = computed(() => granted.value && !!preview.value?.rows.length)

function rebuild() {
  result.value = null
  message.value = ''
  if (!csvText.value.trim()) {
    preview.value = null
    error.value = ''
    return
  }
  try {
    preview.value = previewHealthCsv(csvText.value, {
      template: template.value,
      mapping: mapping.value,
      source: source.value,
    })
    error.value = ''
  } catch (e) {
    preview.value = null
    error.value = e instanceof Error ? e.message : String(e)
  }
}

onMounted(rebuild)

watch(csvText, () => {
  mapping.value = autoMap(parseCsv(csvText.value).headers, template.value)
  rebuild()
})

function onTemplateChange(event: Event) {
  template.value = (event.target as HTMLSelectElement).value as HealthImportTemplate
  mapping.value = autoMap(headers.value, template.value)
  rebuild()
}

function onMappingChange(key: MappingKey, event: Event) {
  const value = (event.target as HTMLSelectElement).value
  mapping.value = { ...mapping.value, [key]: value || undefined }
  rebuild()
}

async function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  fileName.value = file.name
  csvText.value = await file.text()
}

function doImport() {
  if (!granted.value) {
    error.value = `请先在「身体数据授权与导入审计」面板打开「${spec.value.label}」的导入授权`
    return
  }
  if (!csvText.value.trim()) {
    error.value = '请先粘贴 CSV 内容或选择文件'
    return
  }
  try {
    result.value = importHealthCsv(csvText.value, {
      template: template.value,
      mapping: mapping.value,
      source: source.value,
    })
    error.value = ''
    message.value = `已导入 ${result.value.imported.length} 条，跳过重复 ${result.value.duplicates.length} 条，批次 ${result.value.batch.id}`
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  }
}
</script>

<template>
  <section class="hi" data-test="health-import">
    <header class="hi-head">
      <div>
        <span class="hi-kicker">数据入口</span>
        <h3>CSV 健康数据导入</h3>
      </div>
      <span class="hi-badge">本地解析</span>
    </header>

    <p class="hi-note">
      CSV 只在本机解析后写入身体温室，不外发。体重 / 血压 / CGM 之外的格式请先选「自定义列映射」。
      Apple Health XML 与 Health Connect JSON 暂未支持。
    </p>

    <div class="hi-controls">
      <label class="hi-field">
        <span>模板</span>
        <select :value="template" data-test="import-template" @change="onTemplateChange">
          <option v-for="item in HEALTH_IMPORT_TEMPLATE_LIST" :key="item.id" :value="item.id">
            {{ item.label }}
          </option>
        </select>
      </label>
      <label class="hi-field">
        <span>选择 CSV 文件</span>
        <input type="file" accept=".csv,text/csv" data-test="import-file" @change="onFileChange" />
      </label>
    </div>
    <p class="hi-hint">{{ spec.hint }}</p>

    <label class="hi-textarea-label">
      <span>或直接粘贴 CSV 内容</span>
      <textarea
        v-model="csvText"
        rows="5"
        placeholder="date,weight,bodyFat,id&#10;2026-03-15,70.2,22.1,w1"
        data-test="import-text"
      ></textarea>
    </label>

    <div v-if="headers.length" class="hi-mapping" data-test="import-mapping">
      <h4>列映射</h4>
      <div v-for="f in fields" :key="f.key" class="hi-map-row">
        <label>
          <span>{{ f.label }}{{ f.required ? '（必填）' : '' }}</span>
          <select
            :value="mapping[f.key] ?? ''"
            :data-test="`map-${f.key}`"
            @change="onMappingChange(f.key, $event)"
          >
            <option value="">不映射</option>
            <option v-for="h in headers" :key="h" :value="h">{{ h }}</option>
          </select>
        </label>
      </div>
    </div>

    <p v-if="preview" class="hi-preview" data-test="import-preview">
      识别 {{ preview.rows.length }} 行有效记录<span v-if="preview.issues.length">，{{ preview.issues.length }} 行待修正</span>。
      来源标记：<code>{{ source }}</code>
    </p>
    <ul v-if="preview?.issues.length" class="hi-issues" data-test="import-issues">
      <li v-for="(issue, i) in preview.issues" :key="i">第 {{ issue.row }} 行：{{ issue.message }}</li>
    </ul>

    <p v-if="!granted" class="hi-lock" data-test="import-lock">
      当前未授权导入「{{ spec.label }}」数据。请先在上方「身体数据授权与导入审计」面板开启对应导入授权。
    </p>

    <div class="hi-actions">
      <button type="button" class="hi-btn" :disabled="!canImport" data-test="import-submit" @click="doImport">
        导入并留审计
      </button>
      <span v-if="message" class="hi-msg" data-test="import-result">{{ message }}</span>
    </div>
    <p v-if="error" class="hi-error" data-test="import-error">{{ error }}</p>

    <ul v-if="result?.duplicates.length" class="hi-issues">
      <li>重复跳过 {{ result.duplicates.length }} 条（同来源、同外部 ID、同测量时间）</li>
    </ul>

    <p class="hi-disclaimer">导入只做自身记录的汇总与对照，不构成诊断或医疗建议。</p>
  </section>
</template>

<style scoped>
.hi {
  --hi-accent: var(--hf-accent, #6b9fc4);
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  margin: var(--hf-s-sm, 12px) 0;
  padding: clamp(12px, 2.5vw, 20px);
  border: 1px solid color-mix(in srgb, var(--hi-accent) 26%, transparent);
  border-radius: var(--hf-radius-lg, 16px);
  background: linear-gradient(
    150deg,
    color-mix(in srgb, var(--hi-accent) 7%, transparent),
    color-mix(in srgb, var(--hf-panel, #1b2230) 92%, transparent)
  );
}
.hi-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.hi-kicker {
  font-size: 12px;
  letter-spacing: 0.08em;
  color: var(--hf-text-dim, #9aa7ba);
}
.hi h3 {
  margin: 4px 0 0;
  font-size: clamp(17px, 2.6vw, 21px);
  color: var(--hf-text, #e8edf5);
}
.hi-badge {
  padding: 4px 10px;
  border: 1px solid color-mix(in srgb, var(--hi-accent) 40%, transparent);
  border-radius: 999px;
  font-size: 12px;
  color: var(--hi-accent);
  white-space: nowrap;
}
.hi-note,
.hi-hint,
.hi-preview,
.hi-lock,
.hi-disclaimer,
.hi-msg,
.hi-error {
  font-size: 13px;
  line-height: 1.6;
  color: var(--hf-text-dim, #b8c2d2);
  overflow-wrap: anywhere;
}
.hi-note { margin: 10px 0 14px; }
.hi-hint { margin: 8px 0 12px; font-size: 12px; }
.hi-preview { margin: 12px 0 6px; }
.hi-preview code { color: var(--hi-accent); }
.hi-lock {
  margin: 10px 0;
  padding: 8px 10px;
  border-radius: 10px;
  background: color-mix(in srgb, #c8a24a 12%, transparent);
}
.hi-error { color: #e0a0a0; }
.hi-disclaimer { margin: 12px 0 0; font-size: 11px; color: var(--hf-text-dim, #8792a4); }

.hi-controls {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 10px;
}
.hi-field,
.hi-textarea-label,
.hi-map-row label {
  display: grid;
  gap: 6px;
  min-width: 0;
  font-size: 12px;
  color: var(--hf-text-dim, #9aa7ba);
}
.hi select,
.hi textarea,
.hi input[type='file'] {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  min-height: 44px;
  padding: 8px 10px;
  border: 1px solid color-mix(in srgb, var(--hi-accent) 30%, transparent);
  border-radius: 10px;
  background: var(--hf-panel-2, #232c3d);
  color: var(--hf-text, #e8edf5);
  font-size: 13px;
}
.hi textarea {
  resize: vertical;
  line-height: 1.5;
  font-family: inherit;
}
.hi-textarea-label { margin-top: 12px; }

.hi-mapping {
  margin-top: 14px;
}
.hi-mapping h4 {
  margin: 0 0 8px;
  font-size: 14px;
  color: var(--hf-text, #e8edf5);
}
.hi-map-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 8px;
  padding: 6px 0;
}
.hi-issues {
  margin: 6px 0;
  padding-left: 20px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--hf-text-dim, #9aa7ba);
}

.hi-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 14px;
}
.hi-btn {
  min-height: 44px;
  padding: 8px 16px;
  border: 1px solid color-mix(in srgb, var(--hi-accent) 45%, transparent);
  border-radius: 10px;
  background: color-mix(in srgb, var(--hi-accent) 14%, transparent);
  color: var(--hf-text, #e8edf5);
  font-size: 13px;
  cursor: pointer;
}
.hi-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
</style>

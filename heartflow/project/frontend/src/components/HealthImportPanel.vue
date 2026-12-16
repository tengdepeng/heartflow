<script setup lang="ts">
// ============================================================
// 健康数据多格式导入面板（#118 / #119 / #120）
// CSV / Apple Health XML / Health Connect JSON：
// 本机解析 → 预览 → 按实际字段授权校验 → 导入并留审计。
// ============================================================

import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import {
  HEALTH_IMPORT_TEMPLATES,
  HEALTH_IMPORT_TEMPLATE_LIST,
  autoMap,
  fieldsForTemplate,
  importAppleHealthXml,
  importHealthCsv,
  importHealthConnectJson,
  parseCsv,
  previewAppleHealthXml,
  previewHealthCsv,
  previewHealthConnectJson,
} from '../modules/body/health-import'
import type {
  ColumnMapping,
  HealthImportFormat,
  HealthImportPreview,
  HealthImportResult,
  HealthImportTemplate,
  MappingKey,
} from '../modules/body/health-import'
import { hasConsent } from '../modules/body/privacy-consent'
import { SENSITIVE_FIELD_META } from '../modules/body/privacy-consent'
import type { SensitiveField } from '../modules/body/privacy-consent'

const FORMAT_LABELS: Record<HealthImportFormat, string> = {
  csv: 'CSV 表格',
  'apple-health': 'Apple Health XML',
  'health-connect': 'Health Connect JSON',
}
const FORMAT_HINTS: Record<HealthImportFormat, string> = {
  csv: '选择模板后自动映射列，可手动校正。',
  'apple-health': '读取 export.xml 中的体重 / 血压 / 血糖；血压按同刻配对。',
  'health-connect': '读取 WeightRecord / BloodPressureRecord / BloodGlucoseRecord。',
}
const FORMAT_ACCEPT: Record<HealthImportFormat, string> = {
  csv: '.csv,text/csv',
  'apple-health': '.xml,text/xml,application/xml',
  'health-connect': '.json,application/json',
}
const FORMAT_SAMPLE: Record<HealthImportFormat, string> = {
  csv: 'date,weight,bodyFat,id\n2026-03-15,70.2,22.1,w1',
  'apple-health': '<Record type="HKQuantityTypeIdentifierBodyMass" value="70.2" unit="kg" startDate="2026-03-15 08:00:00 +0800" sourceName="体重秤" UUID="w1"/>',
  'health-connect': '{"records":[{"recordType":"WeightRecord","time":"2026-03-15T08:00:00+08:00","weight":{"inKilograms":70.2},"metadata":{"id":"w1"}}]}',
}

const format = ref<HealthImportFormat>('csv')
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
const source = computed(() => fileName.value || `manual-${format.value}`)
const isCsv = computed(() => format.value === 'csv')

/** 非 CSV 格式一行可能有不同模板，授权按预览里实际出现的类型算。 */
const requiredFields = computed<SensitiveField[]>(() => {
  if (isCsv.value) return fieldsForTemplate(template.value)
  const seen = new Set<SensitiveField>()
  for (const row of preview.value?.rows ?? []) {
    for (const field of fieldsForTemplate(row.template)) seen.add(field)
  }
  return [...seen]
})
const requiredLabels = computed(() =>
  requiredFields.value.map((f) => SENSITIVE_FIELD_META[f].label).join('、'),
)
const granted = computed(() => hasConsent('import', requiredFields.value))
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
    if (format.value === 'apple-health') {
      preview.value = previewAppleHealthXml(csvText.value, { source: source.value })
    } else if (format.value === 'health-connect') {
      preview.value = previewHealthConnectJson(csvText.value, { source: source.value })
    } else {
      preview.value = previewHealthCsv(csvText.value, {
        template: template.value,
        mapping: mapping.value,
        source: source.value,
      })
    }
    error.value = ''
  } catch (e) {
    preview.value = null
    error.value = e instanceof Error ? e.message : String(e)
  }
}

onMounted(rebuild)

watch([csvText, format], () => {
  if (isCsv.value) mapping.value = autoMap(parseCsv(csvText.value).headers, template.value)
  else mapping.value = {}
  rebuild()
})

function onFormatChange(event: Event) {
  format.value = (event.target as HTMLSelectElement).value as HealthImportFormat
  fileName.value = ''
  onTemplateChangeValue(template.value)
}

function onTemplateChange(event: Event) {
  onTemplateChangeValue((event.target as HTMLSelectElement).value as HealthImportTemplate)
}

function onTemplateChangeValue(value: HealthImportTemplate) {
  template.value = value
  mapping.value = isCsv.value ? autoMap(headers.value, value) : {}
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
  rebuild()
}

function doImport() {
  if (!granted.value) {
    error.value = `请先在「身体数据授权与导入审计」面板打开「${requiredLabels.value}」的导入授权`
    return
  }
  if (!csvText.value.trim()) {
    error.value = `请先粘贴 ${FORMAT_LABELS[format.value]} 内容或选择文件`
    return
  }
  try {
    if (format.value === 'apple-health') {
      result.value = importAppleHealthXml(csvText.value, { source: source.value })
    } else if (format.value === 'health-connect') {
      result.value = importHealthConnectJson(csvText.value, { source: source.value })
    } else {
      result.value = importHealthCsv(csvText.value, {
        template: template.value,
        mapping: mapping.value,
        source: source.value,
      })
    }
    error.value = ''
    message.value = `已导入 ${result.value.imported.length} 条，跳过重复 ${result.value.duplicates.length} 条，批次 ${result.value.batch.id}`
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  }
}
</script>

<template>
  <section class="hi" data-test="health-import">
    <header class="hf-panel-head hi-head">
      <div>
        <span class="hi-kicker">数据入口</span>
        <h3>健康数据导入</h3>
      </div>
      <span class="hf-panel-status hi-badge">本地解析</span>
    </header>

    <p class="hi-note">
      三种格式只在本机解析后写入身体温室，不外发。Apple Health / Health Connect
      按文件里实际出现的类型逐行授权，缺任一字段就整批拒绝。
    </p>

    <div class="hi-controls">
      <label class="hi-field">
        <span>导入格式</span>
        <select :value="format" data-test="import-format" @change="onFormatChange">
          <option v-for="(label, key) in FORMAT_LABELS" :key="key" :value="key">{{ label }}</option>
        </select>
      </label>
      <label class="hi-field">
        <span>模板（仅 CSV）</span>
        <select :value="template" data-test="import-template" :disabled="!isCsv" @change="onTemplateChange">
          <option v-for="item in HEALTH_IMPORT_TEMPLATE_LIST" :key="item.id" :value="item.id">
            {{ item.label }}
          </option>
        </select>
      </label>
      <label class="hi-field">
        <span>选择文件</span>
        <input type="file" :accept="FORMAT_ACCEPT[format]" data-test="import-file" @change="onFileChange" />
      </label>
    </div>
    <p class="hi-hint">{{ FORMAT_HINTS[format] }}</p>

    <label class="hi-textarea-label">
      <span>或直接粘贴内容</span>
      <textarea
        v-model="csvText"
        rows="5"
        :placeholder="FORMAT_SAMPLE[format]"
        data-test="import-text"
      ></textarea>
    </label>

    <div v-if="isCsv && headers.length" class="hi-mapping" data-test="import-mapping">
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
      当前未授权导入「{{ requiredLabels }}」数据。请先在上方「身体数据授权与导入审计」面板开启对应导入授权。
    </p>

    <div class="hi-actions">
      <button type="button" class="hf-btn" :disabled="!canImport" data-test="import-submit" @click="doImport">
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

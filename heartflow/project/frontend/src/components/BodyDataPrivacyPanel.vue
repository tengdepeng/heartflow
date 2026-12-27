<script setup lang="ts">
// ============================================================
// 身体数据授权与导入审计面板（#117）
// 默认全关；导入/导出前显式授权；导入批次可整批移除。
// 导出文件一旦离设备无法召回，UI 只留审计，不给虚假撤回按钮。
// ============================================================

import { computed, onMounted, ref } from 'vue'
import {
  readConsent,
  revokeAllConsent,
  setFieldConsent,
  SENSITIVE_FIELDS,
  SENSITIVE_FIELD_META,
} from '../modules/body/privacy-consent'
import type { ConsentState, DataAction, SensitiveField } from '../modules/body/privacy-consent'
import { listAuditBatches, revokeImportBatch } from '../modules/body/import-audit'
import type { DataAuditBatch } from '../modules/body/import-audit'

const consent = ref<ConsentState>(readConsent())
// 导入/撤销在别的组件里写 KV；listAuditBatches() 依赖 storageVersion，
// 这里用 computed 才能让批次列表跨组件即时刷新。
const batches = computed<DataAuditBatch[]>(() => listAuditBatches())
const message = ref('')
const confirmingRevokeAll = ref(false)

function refresh() {
  consent.value = readConsent()
}
onMounted(refresh)

function toggle(action: DataAction, field: SensitiveField, event: Event) {
  const input = event.target as HTMLInputElement
  setFieldConsent(action, field, input.checked)
  refresh()
  message.value = `${SENSITIVE_FIELD_META[field].label} · ${action === 'import' ? '导入' : '导出'}授权已${input.checked ? '开启' : '关闭'}`
}

function revokeAll() {
  revokeAllConsent()
  confirmingRevokeAll.value = false
  refresh()
  message.value = '全部授权已撤销'
}

function revoke(batch: DataAuditBatch) {
  if (batch.direction !== 'import') return
  const result = revokeImportBatch(batch.id)
  refresh()
  if (!result) message.value = '该批次已不可撤销'
  else if (result.revoked) message.value = `已移除 ${result.removed} 条导入记录`
  else message.value = `有 ${result.failedKeys.length} 个存储键未能移除，批次仍保留`
}

function formatTime(iso: string): string {
  if (!iso) return '时间未知'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('zh-CN', { hour12: false })
}

function fieldLabels(batch: DataAuditBatch): string {
  return batch.fields.map((f) => SENSITIVE_FIELD_META[f].label).join('、') || '未标记字段'
}
</script>

<template>
  <section class="bdp" data-test="body-data-privacy">
    <header class="hf-panel-head bdp-head">
      <div class="bdp-head-text">
        <span class="bdp-kicker">数据边界</span>
        <h3>身体数据授权与导入审计</h3>
      </div>
      <span class="hf-panel-status bdp-badge">默认全关</span>
    </header>

    <p class="bdp-note">
      授权只保存在本机。每次导入 / 导出都需逐字段显式打开，并留下来源与批次记录。
      导出文件一旦离设备无法召回，面板只记录事实，不提供虚假撤回。
    </p>

    <div class="bdp-table" data-test="bdp-table">
      <div class="bdp-row bdp-row--head">
        <span>敏感字段</span>
        <span>允许导入</span>
        <span>允许导出</span>
      </div>
      <div v-for="field in SENSITIVE_FIELDS" :key="field" class="bdp-row" :data-test="`field-${field}`">
        <span class="bdp-field">
          <strong>{{ SENSITIVE_FIELD_META[field].label }}</strong>
          <small>{{ SENSITIVE_FIELD_META[field].detail }}</small>
        </span>
        <label class="bdp-check">
          <input
            type="checkbox"
            :checked="consent.import[field]"
            :data-test="`consent-import-${field}`"
            @change="toggle('import', field, $event)"
          />
          <span>导入</span>
        </label>
        <label class="bdp-check">
          <input
            type="checkbox"
            :checked="consent.export[field]"
            :data-test="`consent-export-${field}`"
            @change="toggle('export', field, $event)"
          />
          <span>导出</span>
        </label>
      </div>
    </div>

    <div class="bdp-actions">
      <template v-if="!confirmingRevokeAll">
        <button type="button" class="hf-btn" data-test="revoke-all" @click="confirmingRevokeAll = true">
          撤销全部授权
        </button>
      </template>
      <template v-else>
        <span class="bdp-confirm">确认撤销全部授权？</span>
        <button type="button" class="hf-btn hf-btn--ghost" @click="confirmingRevokeAll = false">取消</button>
        <button type="button" class="hf-btn hf-btn--danger" data-test="revoke-all-confirm" @click="revokeAll">
          确认撤销
        </button>
      </template>
      <span v-if="message" class="bdp-msg" data-test="bdp-message">{{ message }}</span>
    </div>

    <div v-if="batches.length" class="bdp-audits" data-test="bdp-audits">
      <h4>导入 / 导出记录</h4>
      <div v-for="batch in batches" :key="batch.id" class="bdp-audit" data-test="audit-batch">
        <div class="bdp-audit-main">
          <span class="bdp-dir" :data-direction="batch.direction">
            {{ batch.direction === 'import' ? '导入' : '导出' }}
          </span>
          <strong>{{ batch.source }}</strong>
          <small>{{ fieldLabels(batch) }} · {{ batch.count }} 条</small>
          <small>{{ formatTime(batch.createdAt) }} · {{ batch.id }}</small>
        </div>
        <span v-if="batch.status === 'revoked'" class="hf-panel-status bdp-status">已撤销</span>
        <button
          v-else-if="batch.direction === 'import'"
          type="button"
          class="hf-btn hf-btn--danger"
          data-test="revoke-batch"
          @click="revoke(batch)"
        >
          移除整批
        </button>
        <span v-else class="hf-panel-status bdp-status">仅留审计</span>
      </div>
    </div>
    <p v-else class="bdp-empty" data-test="bdp-empty">还没有导入或导出记录。</p>

    <p class="bdp-disclaimer">授权与审计只描述你自己的数据边界，不构成医疗建议。</p>
  </section>
</template>

<style scoped>
.bdp {
  --bdp-accent: var(--hf-accent, #6b9fc4);
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  margin: var(--hf-s-sm, 12px) 0;
  padding: clamp(12px, 2.5vw, 20px);
  border: 1px solid color-mix(in srgb, var(--bdp-accent) 26%, transparent);
  border-radius: var(--hf-radius-lg, 16px);
  background: linear-gradient(
    150deg,
    color-mix(in srgb, var(--bdp-accent) 7%, transparent),
    color-mix(in srgb, var(--hf-panel, #1b2230) 92%, transparent)
  );
}

.bdp-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.bdp-kicker {
  font-size: 12px;
  letter-spacing: 0.08em;
  color: var(--hf-text-dim, #9aa7ba);
}
.bdp h3 {
  margin: 4px 0 0;
  font-size: clamp(17px, 2.6vw, 21px);
  color: var(--hf-text, #e8edf5);
}
.bdp-badge {
  padding: 4px 10px;
  border: 1px solid color-mix(in srgb, var(--bdp-accent) 40%, transparent);
  border-radius: 999px;
  font-size: 12px;
  color: var(--bdp-accent);
  white-space: nowrap;
}

.bdp-note {
  margin: 10px 0 14px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--hf-text-dim, #b8c2d2);
  overflow-wrap: anywhere;
}

.bdp-table {
  display: grid;
  gap: 6px;
}
.bdp-row {
  display: grid;
  grid-template-columns: minmax(0, 1.6fr) 96px 96px;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 8px 10px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--hf-panel-2, #232c3d) 64%, transparent);
}
.bdp-row--head {
  padding-top: 4px;
  padding-bottom: 4px;
  background: transparent;
  font-size: 12px;
  color: var(--hf-text-dim, #8792a4);
}
.bdp-field {
  min-width: 0;
}
.bdp-field strong,
.bdp-field small {
  display: block;
  overflow-wrap: anywhere;
}
.bdp-field strong {
  font-size: 14px;
  color: var(--hf-text, #e8edf5);
}
.bdp-field small {
  margin-top: 2px;
  font-size: 12px;
  color: var(--hf-text-dim, #9aa7ba);
}

.bdp-check {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 44px;
  font-size: 13px;
  color: var(--hf-text-dim, #b8c2d2);
  cursor: pointer;
}
.bdp-check input {
  width: 18px;
  height: 18px;
  accent-color: var(--bdp-accent);
  cursor: pointer;
}

.bdp-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
}
.bdp-btn {
  min-height: 44px;
  padding: 8px 14px;
  border: 1px solid color-mix(in srgb, var(--bdp-accent) 40%, transparent);
  border-radius: 10px;
  background: color-mix(in srgb, var(--bdp-accent) 12%, transparent);
  color: var(--hf-text, #e8edf5);
  font-size: 13px;
  cursor: pointer;
}
.bdp-btn:hover {
  background: color-mix(in srgb, var(--bdp-accent) 22%, transparent);
}
.bdp-btn--ghost {
  background: transparent;
}
.bdp-btn--danger {
  border-color: color-mix(in srgb, var(--danger) 55%, transparent);
  background: color-mix(in srgb, var(--danger) 12%, transparent);
}
.bdp-confirm,
.bdp-msg {
  font-size: 12px;
  color: var(--hf-text-dim, #9aa7ba);
  overflow-wrap: anywhere;
}

.bdp-audits {
  margin-top: 16px;
}
.bdp-audits h4 {
  margin: 0 0 8px;
  font-size: 14px;
  color: var(--hf-text, #e8edf5);
}
.bdp-audit {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 10px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--hf-panel-2, #232c3d) 64%, transparent);
}
.bdp-audit + .bdp-audit {
  margin-top: 6px;
}
.bdp-audit-main {
  display: grid;
  gap: 2px;
  min-width: 0;
  font-size: 13px;
}
.bdp-audit-main small {
  color: var(--hf-text-dim, #9aa7ba);
  overflow-wrap: anywhere;
}
.bdp-dir {
  width: max-content;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  border: 1px solid color-mix(in srgb, var(--bdp-accent) 40%, transparent);
  color: var(--bdp-accent);
}
.bdp-dir[data-direction='export'] {
  border-color: color-mix(in srgb, #c8a24a 45%, transparent);
  color: #c8a24a;
}
.bdp-status {
  font-size: 12px;
  color: var(--hf-text-dim, #8792a4);
}

.bdp-empty,
.bdp-disclaimer {
  margin: 12px 0 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--hf-text-dim, #8792a4);
}

@media (max-width: 520px) {
  .bdp-row {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }
  .bdp-field {
    grid-column: 1 / -1;
  }
  .bdp-row--head {
    display: none;
  }
}
</style>

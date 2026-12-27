<template>
  <section class="br-panel" aria-label="备份恢复与安全报告">
    <div class="hf-panel-head br-panel-head">
      <span class="hf-panel-title br-panel-title">🛟 备份恢复</span>
      <span class="hf-panel-sub br-panel-sub">加密快照 · 安全报告</span>
    </div>

    <!-- 概览 -->
    <div class="br-block">
      <span class="br-block-label">备份概览</span>
      <div class="br-row">
        <span class="br-stat">{{ backupCount }} 份备份</span>
        <span class="br-stat">共 {{ fmtSize(totalBackupSize) }}</span>
        <span v-if="lastBackup" class="br-stat">最近 {{ fmtDate(lastBackup.createdAt) }}</span>
        <span v-else class="br-stat">尚未备份</span>
      </div>
    </div>

    <!-- 创建备份 -->
    <div class="br-block">
      <span class="br-block-label">创建加密备份</span>
      <div class="br-row">
        <select v-model="backupType" class="br-select">
          <option value="full">全量</option>
          <option value="incremental">增量</option>
          <option value="config-only">仅配置</option>
        </select>
        <input v-model="backupName" class="br-input" placeholder="备份名称（可选）" />
        <button class="hf-btn hf-btn--primary" @click="doBackup" :disabled="isBackingUp || !passphrase">
          {{ isBackingUp ? '备份中…' : '创建备份' }}
        </button>
      </div>
      <p v-if="!passphrase" class="br-hint">解锁保险库后可用当前口令创建加密备份</p>
      <p v-if="backupMsg" class="br-msg">{{ backupMsg }}</p>
    </div>

    <!-- 备份列表 -->
    <div class="br-block">
      <span class="br-block-label">备份列表 · {{ backups.length }}</span>
      <ul v-if="backups.length" class="br-list">
        <li v-for="b in backups" :key="b.id" class="br-item">
          <div class="br-item-head">
            <strong>{{ b.name }}</strong>
            <span class="br-type">{{ typeLabel(b.type) }}</span>
          </div>
          <div class="br-item-meta">
            <span>{{ fmtDate(b.createdAt) }}</span>
            <span>{{ fmtSize(b.sizeBytes) }}</span>
            <span>{{ b.keyCount }} 键</span>
          </div>
          <div class="br-item-actions">
            <button class="hf-btn hf-btn--sm" data-test="br-restore" @click="doRestore(b.id)" :disabled="isRestoring || !passphrase">恢复</button>
            <template v-if="pendingDeleteId === b.id">
              <button class="hf-btn hf-btn--sm br-danger" data-test="br-delete-confirm" @click="confirmDelete(b.id)">确认删除</button>
              <button class="hf-btn hf-btn--sm" @click="pendingDeleteId = ''">取消</button>
            </template>
            <button v-else class="hf-btn hf-btn--sm br-danger" data-test="br-delete" @click="pendingDeleteId = b.id">删除</button>
          </div>
        </li>
      </ul>
      <p v-else class="br-empty">还没有备份</p>
      <p v-if="restoreMsg" class="br-msg" data-test="br-restore-msg" role="status">{{ restoreMsg }}</p>
      <div v-if="rollbackId" class="br-item-actions">
        <button class="hf-btn hf-btn--sm" data-test="br-rollback" :disabled="isRestoring || !passphrase" @click="doRollback">撤销本次恢复</button>
      </div>
    </div>

    <!-- 安全报告 -->
    <div class="br-block">
      <span class="br-block-label">安全报告</span>
      <div class="br-row">
        <select v-model="reportPeriod" class="br-select">
          <option value="daily">日报</option>
          <option value="weekly">周报</option>
          <option value="monthly">月报</option>
        </select>
        <button class="hf-btn" @click="genReport">生成报告</button>
      </div>
      <div v-if="latestReport" class="br-report">
        <div class="br-report-score">
          <span class="br-score-num">{{ latestReport.score.total }}</span>
          <span class="br-score-label">{{ scoreLevel(latestReport.score.level) }}</span>
        </div>
        <p v-if="latestReport.recommendations.length" class="br-recs">
          <span v-for="r in latestReport.recommendations" :key="r" class="br-rec">· {{ r }}</span>
        </p>
      </div>
      <p v-else class="br-empty">尚未生成报告</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useBackupRecovery, useSecurityReports, getSafetyScore } from '../modules/safety'
import type { BackupType, SecurityReportPeriod, SafetyScore } from '../modules/safety'

const props = defineProps<{ passphrase: string }>()

const r = useBackupRecovery()
const rep = useSecurityReports()

const backupType = ref<BackupType>('full')
const backupName = ref('')
const backupMsg = ref('')
const restoreMsg = ref('')
const rollbackId = ref('')
const pendingDeleteId = ref('')
const reportPeriod = ref<SecurityReportPeriod>('weekly')

const passphrase = computed(() => props.passphrase)
const isBackingUp = computed(() => r.isBackingUp.value)
const isRestoring = computed(() => r.isRestoring.value)
const backups = computed(() => r.backups.value)
const lastBackup = computed(() => r.lastBackup.value)
const backupCount = computed(() => r.backupCount.value)
const totalBackupSize = computed(() => r.totalBackupSize.value)
const latestReport = computed(() => rep.latestReport.value)

async function doBackup() {
  if (!passphrase.value) return
  const meta = await r.createBackup(backupType.value, backupName.value.trim() || undefined, passphrase.value)
  backupMsg.value = meta ? `已创建备份「${meta.name}」` : '创建失败'
  backupName.value = ''
}

async function doRestore(id: string) {
  if (!passphrase.value) return
  pendingDeleteId.value = ''
  const result = await r.restoreBackup(id, passphrase.value, { createSafetySnapshot: true })
  rollbackId.value = result.rollbackBackupId || ''
  restoreMsg.value = result.success
    ? `恢复成功（${result.restored} 个键）${rollbackId.value ? ' · 已创建恢复前安全快照，可一键撤销' : ''}`
    : `恢复失败：${result.errors[0] ?? '未知错误'}`
}

/** 回滚到恢复前自动快照；不再次创建安全快照，避免套娃 */
async function doRollback() {
  if (!passphrase.value || !rollbackId.value) return
  const id = rollbackId.value
  const result = await r.restoreBackup(id, passphrase.value)
  rollbackId.value = ''
  restoreMsg.value = result.success
    ? `已撤销恢复，回到恢复前状态（${result.restored} 个键）`
    : `撤销失败：${result.errors[0] ?? '未知错误'}`
}

function confirmDelete(id: string) {
  r.deleteBackup(id)
  pendingDeleteId.value = ''
  if (rollbackId.value === id) rollbackId.value = ''
}

function genReport() {
  rep.generateReport(reportPeriod.value, getSafetyScore)
}

function typeLabel(t: BackupType) {
  return t === 'full' ? '全量' : t === 'config-only' ? '仅配置' : '增量'
}

function fmtSize(bytes: number) {
  if (!bytes) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  return `${(bytes / 1024).toFixed(1)} KB`
}

function fmtDate(iso: string) {
  if (!iso) return ''
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function scoreLevel(level: SafetyScore['level']) {
  return level === 'excellent' ? '优秀' : level === 'good' ? '良好' : '待加强'
}
</script>

<style scoped>
.br-panel {
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--hf-ink-moss-22-26-21-rgb), 0.42);
  border: 1px solid var(--hf-overlay-white-4);
  backdrop-filter: blur(10px);
}
.br-panel-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}
.br-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
}
.br-panel-sub {
  font-size: var(--hf-f-micro);
  letter-spacing: 1px;
  color: var(--text-low);
}
.br-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
}
.br-block-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: var(--text-medium);
}
.br-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.br-stat {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.75);
  background: var(--hf-overlay-white-2);
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
}
.br-select,
.br-input {
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border: 1px solid var(--hf-overlay-white-6);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-2);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
}
.br-input {
  flex: 1;
  min-width: 140px;
}
.br-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-6);
  background: var(--hf-overlay-white-3);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: transform calc(var(--hf-motion-sm) - 30ms) var(--hf-ease-base), background var(--hf-motion-md) var(--hf-ease-base);
}
.br-btn:hover {
  background: rgba(var(--hf-white-rgb), 0.09);
}
.br-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.br-btn-primary {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.18);
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.35);
  color: var(--success);
}
.br-btn-sm {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);

  min-height: var(--hf-ctrl-mini);
}
.br-danger {
  color: #e07a6a;
}
.br-hint {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-low);
}
.br-msg {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: #b8c4a0;
}
.br-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.br-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-white-rgb), 0.025);
  border: 1px solid var(--hf-overlay-white-2);
  flex-wrap: wrap;
}
.br-item-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex: 1;
  min-width: 120px;
  font-size: var(--hf-f-sm);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.9);
}
.br-type {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.16);
  color: #b8c4a0;
}
.br-item-meta {
  display: flex;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-micro);
  color: var(--text-low);
}
.br-item-actions {
  display: flex;
  gap: var(--hf-s-xs);
}
.br-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-low);
}
.br-report {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-white-rgb), 0.025);
  border: 1px solid var(--hf-overlay-white-3);
}
.br-report-score {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.br-score-num {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-bold);
  color: #b8c4a0;
}
.br-score-label {
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
}
.br-recs {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
}
</style>

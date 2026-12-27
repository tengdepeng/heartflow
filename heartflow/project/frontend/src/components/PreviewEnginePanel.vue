<template>
  <section class="pe-panel" aria-label="预览引擎">
    <div class="hf-panel-head pe-panel-head">
      <span class="hf-panel-title pe-panel-title">🎬 预览引擎</span>
      <span class="hf-panel-sub pe-panel-sub">撤销重做 · 装修历史 · 批量操作</span>
    </div>

    <!-- 撤销/重做 -->
    <div class="pe-block">
      <span class="pe-block-label">撤销 / 重做</span>
      <div class="pe-row">
        <button class="hf-btn" @click="undo" :disabled="!canUndo">↩ 撤销 ({{ undoCount }})</button>
        <button class="hf-btn" @click="redo" :disabled="!canRedo">↪ 重做 ({{ redoCount }})</button>
        <button class="hf-btn hf-btn--danger" @click="clearUndoRedo" :disabled="!canUndo && !canRedo">清空</button>
      </div>
    </div>

    <!-- 预览状态 -->
    <div class="pe-block">
      <span class="pe-block-label">实时预览</span>
      <div v-if="!previewActive" class="pe-row">
        <select v-model="targetConfigId" class="pe-select">
          <option value="">选择配置</option>
          <option v-for="cfg in configs" :key="cfg.id" :value="cfg.id">{{ cfg.name }}</option>
        </select>
        <button class="hf-btn hf-btn--primary" @click="startPreview" :disabled="!targetConfigId">开始预览</button>
      </div>
      <div v-else class="pe-row">
        <span class="pe-previewing">预览中 · {{ previewConfigName }}</span>
        <button class="hf-btn hf-btn--primary" @click="commitPreview">提交</button>
        <button class="hf-btn" @click="cancelPreview">取消</button>
      </div>
    </div>

    <!-- 装修历史 -->
    <div class="pe-block">
      <span class="pe-block-label">装修历史 · {{ history.length }}</span>
      <ul v-if="recentHistory.length" class="pe-list">
        <li v-for="h in recentHistory" :key="h.id" class="pe-item">
          <span class="pe-item-desc">{{ h.description }}</span>
          <span class="pe-item-meta">{{ fmtTime(h.timestamp) }}</span>
        </li>
      </ul>
      <p v-else class="pe-empty">暂无装修历史。</p>
      <button class="hf-btn hf-btn--danger" @click="clearHistory" :disabled="!history.length" style="margin-top:var(--hf-s-sm)">清空历史</button>
    </div>

    <!-- 批量操作 -->
    <div class="pe-block">
      <span class="pe-block-label">批量操作 · {{ batchOps.length }}</span>
      <div class="pe-row">
        <select v-model="batchType" class="pe-select">
          <option value="update">批量更新</option>
          <option value="duplicate">批量复制</option>
          <option value="delete">批量删除</option>
        </select>
        <button class="hf-btn hf-btn--primary" @click="createBatch" :disabled="!configs.length">创建</button>
      </div>
      <ul v-if="batchOps.length" class="pe-list">
        <li v-for="op in batchOps" :key="op.id" class="pe-item">
          <span class="pe-item-desc">{{ batchTypeLabel(op.type) }} · {{ op.status }}</span>
          <span class="pe-item-meta">成功 {{ op.successCount }} / 失败 {{ op.failureCount }}</span>
          <button class="hf-btn" @click="executeBatch(op.id)" :disabled="op.status !== 'pending' && op.status !== 'running'">执行</button>
        </li>
      </ul>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { usePreviewEngine } from '../modules/customization/preview-engine'
import { getSpaceConfigs } from '../modules/customization/engine'

const pe = usePreviewEngine()

const configs = computed(() => getSpaceConfigs())
const canUndo = computed(() => pe.canUndo.value)
const canRedo = computed(() => pe.canRedo.value)
const undoCount = computed(() => pe.undoCount.value)
const redoCount = computed(() => pe.redoCount.value)
const history = computed(() => pe.history.value)
const recentHistory = computed(() => pe.recentHistory.value)
const batchOps = computed(() => pe.batchOps.value)
const previewActive = computed(() => pe.previewState.value.active)

const targetConfigId = ref('')
const batchType = ref<'update' | 'duplicate' | 'delete'>('update')

const previewConfigName = computed(() => {
  const id = pe.previewState.value.configId
  return configs.value.find(c => c.id === id)?.name ?? ''
})

function startPreview() {
  if (!targetConfigId.value) return
  pe.startPreview(targetConfigId.value)
}
function commitPreview() {
  pe.commitPreview('应用预览修改')
  targetConfigId.value = ''
}
function cancelPreview() {
  pe.cancelPreview()
  targetConfigId.value = ''
}
function undo() {
  pe.undo()
}
function redo() {
  pe.redo()
}
function clearUndoRedo() {
  pe.clearUndoRedo()
}
function clearHistory() {
  pe.clearHistory()
}
function createBatch() {
  if (!configs.value.length) return
  const ids = configs.value.slice(0, 3).map(c => c.id)
  const params = batchType.value === 'update' ? { description: '批量更新' } : { suffix: ' (副本)' }
  pe.createBatchOperation(batchType.value, ids, params)
}
function executeBatch(id: string) {
  pe.executeBatchOperation(id)
}
function batchTypeLabel(type: string): string {
  const labels: Record<string, string> = { update: '更新', delete: '删除', duplicate: '复制', export: '导出', import: '导入' }
  return labels[type] ?? type
}
function fmtTime(iso: string): string {
  return iso.slice(0, 16).replace('T', ' ')
}
</script>

<style scoped>
.pe-panel {
  width: 100%;
  max-width: 520px;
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
.pe-panel-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}
.pe-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
}
.pe-panel-sub {
  font-size: var(--hf-f-micro);
  letter-spacing: 1px;
  color: var(--text-low);
}
.pe-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
}
.pe-block-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: var(--text-medium);
}
.pe-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.pe-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-7);
  background: var(--hf-overlay-white-3);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.8);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.pe-btn-primary {
  background: rgba(var(--accent-rgb), .12);
  border-color: rgba(var(--accent-rgb), .3);
  color: var(--accent-text);
}
.pe-btn-danger {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.1);
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.3);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.pe-btn:disabled {
  opacity: 0.35;
  cursor: default;
}
.pe-select {
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border: 1px solid var(--hf-overlay-white-6);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-2);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
  flex: 1;
  min-width: 100px;
}
.pe-previewing {
  font-size: var(--hf-f-xs);
  color: var(--accent-cyan);
  flex: 1;
}
.pe-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.pe-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
}
.pe-item-desc {
  flex: 1;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.9);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.pe-item-meta {
  font-size: var(--hf-f-micro);
  color: var(--text-low);
  font-variant-numeric: tabular-nums;
}
.pe-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-low);
  text-align: center;
}
</style>

<template>
  <section class="os-panel" aria-label="版本快照">
    <div class="hf-panel-head os-panel-head">
      <span class="hf-panel-title os-panel-title">📸 版本快照</span>
      <span class="hf-panel-sub os-panel-sub">本地备份 · 一键恢复</span>
    </div>
    <!-- 概览 -->
    <div class="os-block">
      <span class="os-block-label">快照概览</span>
      <div class="os-stats">
        <div class="os-stat">
          <span class="os-stat-num">{{ snapshots.length }}</span>
          <span class="os-stat-label">快照</span>
        </div>
        <div class="os-stat">
          <span class="os-stat-num">{{ records.length }}</span>
          <span class="os-stat-label">当前记录</span>
        </div>
        <div class="os-stat">
          <span class="os-stat-num">{{ latest ? latest.recordCount : '—' }}</span>
          <span class="os-stat-label">最近快照</span>
        </div>
      </div>
    </div>
    <!-- 创建快照 -->
    <div class="os-block">
      <span class="os-block-label">创建快照</span>
      <div class="os-row">
        <input v-model="label" class="os-input" placeholder="快照标签（可选）" @keyup.enter="doCreate" />
        <button class="hf-btn hf-btn--primary" :disabled="records.length === 0" @click="doCreate">备份当前</button>
      </div>
      <p v-if="records.length === 0" class="os-hint">当前没有输出记录，暂无可备份内容。</p>
    </div>
    <!-- 快照列表 -->
    <div v-if="snapshots.length" class="os-block">
      <span class="os-block-label">快照列表（{{ snapshots.length }}）</span>
      <div v-for="s in snapshots" :key="s.id" class="os-snap">
        <div class="os-snap-head">
          <span class="os-snap-label">{{ s.label }}</span>
          <span class="os-snap-count">{{ s.recordCount }} 条</span>
          <button class="os-snap-del" @click="removeSnapshot(s.id)" aria-label="删除这个快照"><UiIcon name="close" /></button>
        </div>
        <span class="os-snap-time">{{ formatTime(s.createdAt) }}</span>
        <div class="os-snap-actions">
          <button class="hf-btn hf-btn--sm" @click="restoreSnapshot(s.id)">恢复</button>
        </div>
      </div>
      <button class="hf-btn hf-btn--danger" @click="clearAll">清空全部快照</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, onMounted, ref } from 'vue'
import { askConfirm } from '../composables/useConfirm'
import { storage } from '../engine/storage'
import { useOutputSnapshots } from '../modules/output/snapshot'
import type { OutputRecord } from '../modules/output'

const props = defineProps<{ records: OutputRecord[] }>()
const emit = defineEmits<{ (e: 'restored'): void }>()

const snapshotsApi = useOutputSnapshots()
const label = ref('')

const snapshots = computed(() => snapshotsApi.snapshots.value)
const latest = computed(() => snapshots.value[0] || null)

onMounted(() => {
  snapshotsApi.load()
})

function doCreate() {
  snapshotsApi.createSnapshot(props.records, label.value)
  label.value = ''
}

async function restoreSnapshot(id: string) {
  const records = snapshotsApi.getSnapshotRecords(id)
  if (!records) return
  if (!(await askConfirm(`确定恢复到快照「${snapshots.value.find(s => s.id === id)?.label || ''}」？当前 ${props.records.length} 条记录将被替换。`, { danger: true }))) return
  storage.setKV('hf:output_records', records)
  emit('restored')
}

function removeSnapshot(id: string) {
  snapshotsApi.deleteSnapshot(id)
}

async function clearAll() {
  if (!(await askConfirm('确定清空全部快照？此操作不可撤销。', { danger: true }))) return
  snapshotsApi.clearSnapshots()
}

function formatTime(iso: string) {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
</script>

<style scoped>
.os-panel {
  border: 1px solid rgba(139, 155, 122, 0.25);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  background: rgba(20, 24, 20, 0.35);
  margin-top: var(--hf-s-lg);
}
.os-panel-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.os-panel-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
}
.os-panel-sub {
  font-size: var(--hf-f-xs);
  color: var(--w2-os-panel-sub-fg, rgba(var(--hf-ink-warm-232-228-216-rgb), 0.55));
}
.os-block {
  margin-bottom: var(--hf-s-md);
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid rgba(139, 155, 122, 0.14);
}
.os-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: var(--w2-os-block-label-fg, rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6));
  margin-bottom: var(--hf-s-sm);
  letter-spacing: 0.05em;
}
.os-stats {
  display: flex;
  gap: var(--hf-s-xl);
}
.os-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
}
.os-stat-num {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-bold);
  color: rgb(var(--hf-ink-moss-201-214-184-rgb));
}
.os-stat-label {
  font-size: var(--hf-f-xs);
  color: var(--w2-os-stat-label-fg, rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6));
}
.os-row {
  display: flex;
  gap: var(--hf-s-sm);
}
.os-input {
  flex: 1;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(139, 155, 122, 0.3);
  background: rgba(10, 12, 10, 0.5);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
  font-size: var(--hf-f-sm);
}
.os-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid transparent;
  font-size: var(--hf-f-sm);
  cursor: pointer;
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
  background: rgba(139, 155, 122, 0.2);
}
.os-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.os-btn-primary {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.35);
}
.os-btn-danger {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.3);
}
.os-btn-sm {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}
.os-hint {
  font-size: var(--hf-f-xs);
  color: var(--w2-os-hint-fg, rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6));
  margin-top: var(--hf-s-sm);
}
.os-snap {
  padding: var(--hf-s-sm) 0;
  border-bottom: 1px dashed rgba(139, 155, 122, 0.15);
}
.os-snap:last-child {
  border-bottom: none;
}
.os-snap-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.os-snap-label {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
}
.os-snap-count {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
}
.os-snap-del {
  margin-left: auto;
  background: none;
  border: none;
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
  font-size: var(--hf-f-md);
  cursor: pointer;
}
.os-snap-time {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
}
.os-snap-actions {
  margin-top: var(--hf-s-xs);
}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .os-block-label { --w2-os-block-label-fg: rgba(59, 55, 43, 0.9); }
[data-bg="light"] .os-stat-label { --w2-os-stat-label-fg: rgba(59, 55, 43, 0.9); }
[data-bg="light"] .os-hint { --w2-os-hint-fg: rgba(59, 55, 43, 0.9); }


/* W2 第十批-D：浅底提亮/加深（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5 且底色 lum<0.6（深底深字/中灰底深字），
   改用组件级令牌 + 浅底后代选择器调整文字；fallback 取原值 ⇒ 深底渲染不变；
   覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .os-panel-sub { --w2-os-panel-sub-fg: rgba(59, 55, 43, 1.00); }
</style>

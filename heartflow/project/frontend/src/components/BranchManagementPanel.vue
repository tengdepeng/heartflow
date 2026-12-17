<template>
  <section class="bmp" aria-label="时间分支管理">
    <div class="hf-panel-head bmp-head">
      <span class="hf-panel-title bmp-title">🌿 时间分支</span>
      <span class="hf-panel-sub bmp-sub">分支管理 · 检查点 · 世界快照</span>
    </div>

    <!-- 统计总览 -->
    <div class="bmp-stats">
      <div class="bmp-stat"><b>{{ stats.branches }}</b><span>分支</span></div>
      <div class="bmp-stat"><b>{{ stats.checkpoints }}</b><span>检查点</span></div>
      <div class="bmp-stat"><b>{{ stats.snapshots }}</b><span>快照</span></div>
      <div class="bmp-stat bmp-stat--hot"><b class="bmp-stat-name">{{ activeBranchName }}</b><span>当前分支</span></div>
    </div>

    <!-- 分支管理 -->
    <div class="bmp-block">
      <span class="bmp-block-label">分支管理</span>
      <div class="bmp-create">
        <input v-model="branchForm.name" class="bmp-input" placeholder="分支名称，如：副业线" />
        <input v-model="branchForm.description" class="bmp-input" placeholder="分支描述（可选）" />
        <div class="bmp-create-row">
          <select v-model="branchForm.parentId" class="bmp-select">
            <option value="" disabled>从分支分叉</option>
            <option v-for="b in branches" :key="b.id" :value="b.id">{{ b.name }}</option>
          </select>
          <select v-model="branchForm.color" class="bmp-select">
            <option v-for="c in BRANCH_COLORS" :key="c.value" :value="c.value">{{ c.label }}</option>
          </select>
          <button class="hf-btn hf-btn--primary bmp-create-btn" :disabled="!branchForm.name.trim()" @click="addBranch">＋ 创建分支</button>
        </div>
      </div>
      <div v-if="branches.length" class="bmp-branch-list">
        <div v-for="b in branches" :key="b.id" class="bmp-branch" :class="{ active: b.isActive }">
          <span class="bmp-branch-dot" :style="{ background: b.color }"></span>
          <div class="bmp-branch-body">
            <strong class="bmp-branch-name">{{ b.name }}</strong>
            <span class="bmp-branch-meta">{{ b.checkpointCount }} 检查点 · {{ b.description || '无描述' }}</span>
          </div>
          <button v-if="!b.isActive" class="hf-btn hf-btn--sm bmp-switch-btn" @click="switchTo(b.id)">切换</button>
          <span v-else class="bmp-branch-active">当前</span>
          <button v-if="b.id !== 'pw_trunk' && !b.isActive" class="hf-btn hf-btn--sm bmp-del-btn" @click="removeBranch(b.id)" aria-label="删除这条分支"><UiIcon name="close" /></button>
        </div>
      </div>
      <div v-else class="bmp-empty">还没有分支。</div>
    </div>

    <!-- 检查点管理 -->
    <div class="bmp-block">
      <span class="bmp-block-label">检查点 · {{ activeBranchName }}</span>
      <div class="bmp-create">
        <input v-model="cpForm.label" class="bmp-input" placeholder="检查点标签，如：升职" />
        <input v-model="cpForm.description" class="bmp-input" placeholder="检查点描述（可选）" />
        <div class="bmp-create-row">
          <input v-model="cpForm.tags" class="bmp-input" placeholder="标签，逗号分隔（可选）" />
          <input v-model="cpForm.snapshot" class="bmp-input" placeholder='快照 JSON（可选），如 {"level": 2}' />
          <button class="hf-btn hf-btn--primary bmp-cp-btn" :disabled="!cpForm.label.trim()" @click="addCheckpoint">＋ 留下检查点</button>
        </div>
      </div>
      <div v-if="activeCheckpoints.length" class="bmp-cp-list">
        <div v-for="cp in activeCheckpoints" :key="cp.id" class="bmp-cp">
          <span class="bmp-cp-icon">📍</span>
          <div class="bmp-cp-body">
            <strong class="bmp-cp-label">{{ cp.label }}</strong>
            <span class="bmp-cp-meta">{{ cp.description || '无描述' }} · {{ fmtDate(cp.createdAt) }}</span>
            <span v-if="cp.tags.length" class="bmp-cp-tags">{{ cp.tags.join(' · ') }}</span>
          </div>
          <button class="hf-btn hf-btn--sm bmp-del-btn" @click="removeCheckpoint(cp.id)" aria-label="删除这个检查点"><UiIcon name="close" /></button>
        </div>
      </div>
      <div v-else class="bmp-empty">当前分支还没有检查点。</div>
    </div>

    <!-- 世界快照 -->
    <div class="bmp-block">
      <span class="bmp-block-label">世界快照 · {{ snapshots.length }}</span>
      <div class="bmp-create">
        <input v-model="snapForm.label" class="bmp-input" placeholder="快照名称，如：2026 年 3 月" />
        <input v-model="snapForm.description" class="bmp-input" placeholder="快照描述（可选）" />
        <button class="hf-btn hf-btn--primary bmp-snap-btn" :disabled="!snapForm.label.trim()" @click="takeSnap">📸 拍摄快照</button>
      </div>
      <div v-if="snapshots.length" class="bmp-snap-list">
        <div v-for="s in snapshots" :key="s.timestamp" class="bmp-snap">
          <span class="bmp-snap-icon">📸</span>
          <div class="bmp-snap-body">
            <strong class="bmp-snap-label">{{ s.metadata.label }}</strong>
            <span class="bmp-snap-meta">{{ s.metadata.totalCheckpoints }} 检查点 · {{ fmtDate(s.timestamp) }}</span>
          </div>
          <button class="hf-btn hf-btn--sm bmp-restore-btn" @click="restoreSnap(s.timestamp)">恢复</button>
        </div>
      </div>
      <div v-else class="bmp-empty">还没有世界快照。拍摄快照可以随时回到这一刻。</div>
    </div>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, onMounted, reactive } from 'vue'
import { useParallelWorld, BRANCH_COLORS } from '../modules/parallel-world'

const parallelWorld = useParallelWorld()
const branches = parallelWorld.branches
const checkpoints = parallelWorld.checkpoints
const snapshots = parallelWorld.snapshots

const branchForm = reactive({ name: '', description: '', parentId: '', color: BRANCH_COLORS[0].value })
const cpForm = reactive({ label: '', description: '', tags: '', snapshot: '' })
const snapForm = reactive({ label: '', description: '' })

const activeBranchName = computed(() => parallelWorld.activeBranch.value?.name ?? '主干')

const activeCheckpoints = computed(() =>
  checkpoints.value
    .filter(cp => cp.branchId === (parallelWorld.activeBranch.value?.id ?? 'pw_trunk'))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
)

const stats = computed(() => ({
  branches: branches.value.length,
  checkpoints: checkpoints.value.length,
  snapshots: snapshots.value.length,
}))

onMounted(() => {
  parallelWorld.load()
})

async function addBranch() {
  const name = branchForm.name.trim()
  if (!name) return
  await parallelWorld.createBranch(name, branchForm.description.trim(), branchForm.color, branchForm.parentId || undefined)
  branchForm.name = ''
  branchForm.description = ''
}

async function switchTo(id: string) {
  await parallelWorld.switchBranch(id)
}

async function removeBranch(id: string) {
  await parallelWorld.deleteBranch(id)
}

async function addCheckpoint() {
  const label = cpForm.label.trim()
  if (!label) return
  let snapshot: Record<string, unknown> = {}
  if (cpForm.snapshot.trim()) {
    try {
      snapshot = JSON.parse(cpForm.snapshot.trim())
    } catch {
      snapshot = {}
    }
  }
  const tags = cpForm.tags.split(',').map(t => t.trim()).filter(Boolean)
  await parallelWorld.createCheckpoint(label, cpForm.description.trim(), snapshot, tags)
  cpForm.label = ''
  cpForm.description = ''
  cpForm.tags = ''
  cpForm.snapshot = ''
}

async function removeCheckpoint(id: string) {
  await parallelWorld.deleteCheckpoint(id)
}

async function takeSnap() {
  const label = snapForm.label.trim()
  if (!label) return
  await parallelWorld.takeSnapshot(label, snapForm.description.trim())
  snapForm.label = ''
  snapForm.description = ''
}

async function restoreSnap(timestamp: string) {
  await parallelWorld.restoreSnapshot(timestamp)
}

function fmtDate(iso: string) {
  const d = new Date(iso)
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`
}
</script>

<style scoped>
.bmp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-5);
}

.bmp-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
}

.bmp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 0.03em;
}

.bmp-sub {
  font-size: var(--hf-f-xs);
  opacity: 0.6;
}

.bmp-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
}

.bmp-stat {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-2);
  min-width: 0;
}

.bmp-stat b {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
}

.bmp-stat span {
  font-size: var(--hf-f-xs);
  opacity: 0.6;
}

.bmp-stat--hot b {
  color: rgb(var(--hf-ink-warm-224-169-109-rgb));
}

.bmp-stat-name {
  font-size: var(--hf-f-sm) !important;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.bmp-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.bmp-block-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  opacity: 0.75;
  letter-spacing: 0.04em;
}

.bmp-create {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.bmp-create-row {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.bmp-input {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-8);
  background: var(--hf-overlay-white-3);
  color: inherit;
  font-size: var(--hf-f-sm);
  font-family: inherit;
  outline: none;
  width: 100%;
  box-sizing: border-box;
}

.bmp-input:focus {
  border-color: rgba(var(--hf-ink-warm-224-169-109-rgb), 0.4);
}

.bmp-select {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-8);
  background: var(--hf-overlay-white-3);
  color: inherit;
  font-size: var(--hf-f-sm);
  font-family: inherit;
  outline: none;
  flex: 1;
  min-width: 110px;
}

.bmp-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-8);
  background: var(--hf-overlay-white-3);
  color: inherit;
  font-size: var(--hf-f-sm);
  cursor: pointer;
  font-family: inherit;
}

.bmp-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.bmp-btn--primary {
  background: rgba(var(--hf-ink-warm-224-169-109-rgb), 0.18);
  border-color: rgba(var(--hf-ink-warm-224-169-109-rgb), 0.35);
}

.bmp-btn--sm {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}

.bmp-branch-list,
.bmp-cp-list,
.bmp-snap-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.bmp-branch,
.bmp-cp,
.bmp-snap {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-4);
}

.bmp-branch.active {
  border-color: rgba(var(--hf-ink-warm-224-169-109-rgb), 0.4);
  background: rgba(var(--hf-ink-warm-224-169-109-rgb), 0.06);
}

.bmp-branch-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
}

.bmp-branch-body,
.bmp-cp-body,
.bmp-snap-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  min-width: 0;
}

.bmp-branch-name,
.bmp-cp-label,
.bmp-snap-label {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
}

.bmp-branch-meta,
.bmp-cp-meta,
.bmp-snap-meta {
  font-size: var(--hf-f-xs);
  opacity: 0.55;
}

.bmp-cp-tags {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-warm-224-169-109-rgb));
}

.bmp-branch-active {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-warm-224-169-109-rgb));
  flex-shrink: 0;
}

.bmp-empty {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-1);
  border: 1px dashed var(--hf-overlay-white-7);
  font-size: var(--hf-f-xs);
  opacity: 0.6;
}

/* W2 parallel 路由浅底对比度收编（深底 base 逐字节不变）。
   opacity 稀释型（0.55~0.6）浅底给深墨色 + opacity:0.8；#e0a96d → #7a5916。 */
[data-bg="light"] .bmp-sub,
[data-bg="light"] .bmp-stat span,
[data-bg="light"] .bmp-branch-meta,
[data-bg="light"] .bmp-empty {
  color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.9);
  opacity: 0.8;
}
[data-bg="light"] .bmp-branch-active { color: rgb(var(--hf-ink-warm-122-89-22-rgb)); }
</style>

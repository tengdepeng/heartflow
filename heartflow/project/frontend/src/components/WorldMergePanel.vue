<template>
  <section class="wmp" aria-label="世界融合">
    <!-- 面板头 -->
    <div class="hf-panel-head wmp-head">
      <div class="wmp-head-left">
        <span class="hf-panel-title wmp-title">🧬 世界融合</span>
        <span class="hf-panel-sub wmp-sub">分支合并 · 遗产继承 · 回滚</span>
      </div>
      <span class="hf-panel-status wmp-badge">{{ merge.successfulMergeCount.value }} 次融合 · {{ merge.rollbackCount.value }} 回滚</span>
    </div>

    <!-- 空态 -->
    <p v-if="branches.length < 2" class="wmp-empty">
      至少需要两个时间分支才能融合。先在「分支星图」种下分支与检查点。
    </p>

    <template v-else>
      <!-- 选择合并对象 -->
      <div class="wmp-form">
        <select v-model="sourceId" class="wmp-input" aria-label="源分支">
          <option v-for="b in branches" :key="'s-' + b.id" :value="b.id">{{ b.name }}</option>
        </select>
        <span class="wmp-arrow">⇢</span>
        <select v-model="targetId" class="wmp-input" aria-label="目标分支">
          <option v-for="b in branches" :key="'t-' + b.id" :value="b.id">{{ b.name }}</option>
        </select>
        <button class="hf-btn" :disabled="!canMerge" @click="previewMerge">预览</button>
        <button class="hf-btn wmp-run" :disabled="!canMerge" @click="execute">执行融合</button>
      </div>

      <!-- 策略推荐 -->
      <div v-if="canMerge" class="wmp-reco">
        <span class="wmp-reco-label">建议策略</span>
        <span class="wmp-reco-text">{{ strategyLabel(recommendation.strategy) }} — {{ recommendation.reason }}</span>
      </div>

      <!-- 合并预览 -->
      <div v-if="preview" class="wmp-block">
        <div class="wmp-block-title">
          合并预览 · {{ strategyLabel(preview.strategy) }}
        </div>
        <div class="wmp-preview-grid">
          <div class="wmp-preview-stat">
            <span class="wmp-preview-num">{{ preview.newCheckpoints }}</span>
            <span class="wmp-preview-label">新增检查点</span>
          </div>
          <div class="wmp-preview-stat">
            <span class="wmp-preview-num">{{ preview.modifiedCheckpoints }}</span>
            <span class="wmp-preview-label">修改检查点</span>
          </div>
          <div class="wmp-preview-stat">
            <span class="wmp-preview-num">{{ preview.totalConflicts }}</span>
            <span class="wmp-preview-label">冲突</span>
          </div>
        </div>

        <!-- 冲突列表 -->
        <div v-if="preview.conflicts.length" class="wmp-conflicts">
          <div v-for="c in preview.conflicts" :key="c.id" class="wmp-conflict">
            <span class="wmp-conflict-sev" :class="'sev-' + c.severity">{{ SEV_LABELS[c.severity] }}</span>
            <span class="wmp-conflict-desc">{{ c.description }}</span>
            <button v-if="!c.resolved" class="hf-btn wmp-mini" @click="resolve(c.id, 'keep-source')">保留源</button>
            <button v-if="!c.resolved" class="hf-btn wmp-mini" @click="resolve(c.id, 'keep-target')">保留目标</button>
            <button v-if="!c.resolved" class="hf-btn wmp-mini wmp-merge" @click="resolve(c.id, 'merge')">合并</button>
            <span v-else class="wmp-conflict-done">✓ 已解决</span>
          </div>
        </div>
        <button v-if="preview.conflicts.length" class="hf-btn wmp-mini wmp-auto" @click="autoResolve">自动解决非关键</button>
      </div>

      <!-- 融合结果 -->
      <div v-if="lastResult" class="wmp-block wmp-result">
        <div class="wmp-result-head">
          <span class="wmp-result-status" :class="{ ok: lastResult.success, fail: !lastResult.success }">
            {{ lastResult.success ? '✓ 融合成功' : '✗ 融合失败' }}
          </span>
          <span class="wmp-result-summary">{{ lastResult.summary }}</span>
        </div>
        <div v-if="lastResult.legacies.length" class="wmp-legacies">
          <div class="wmp-block-title">遗产继承（{{ lastResult.legacies.length }}）</div>
          <div v-for="(l, i) in lastResult.legacies" :key="i" class="wmp-legacy">
            <span class="wmp-legacy-type">{{ LEGACY_LABELS[l.type] }}</span>
            <span class="wmp-legacy-reason">{{ l.reason }}</span>
          </div>
        </div>
      </div>

      <!-- 回滚历史 -->
      <div v-if="rollbackHistory.length" class="wmp-block">
        <div class="wmp-block-title">回滚历史</div>
        <div v-for="r in rollbackHistory" :key="r.id" class="wmp-rollback">
          <span class="wmp-rollback-type">{{ ROLLBACK_LABELS[r.type] }}</span>
          <span class="wmp-rollback-desc">{{ r.description }}</span>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { storage } from '../engine/storage'
import { useWorldMergeEngine } from '../modules/parallel-world/world-merge-engine'
import { PARALLEL_WORLD_STORAGE_KEYS } from '../modules/parallel-world/types'
import type { WorldBranch, Checkpoint, WorldSnapshot } from '../modules/parallel-world/types'
import type { MergeStrategy, MergePreview, ConflictSeverity, LegacyItem, RollbackAction } from '../modules/parallel-world/world-merge-engine'

const props = defineProps<{
  branches: WorldBranch[]
  checkpoints: Checkpoint[]
  snapshots: WorldSnapshot[]
}>()

const STRATEGY_LABELS: Record<MergeStrategy, string> = {
  'fast-forward': '快进合并',
  'three-way': '三方合并',
  'squash': '压缩合并',
  'rebase': '变基合并',
}

const SEV_LABELS: Record<ConflictSeverity, string> = {
  info: '提示',
  warning: '警告',
  critical: '严重',
}

const LEGACY_LABELS: Record<LegacyItem['type'], string> = {
  checkpoint: '检查点',
  tag: '标签',
  label: '标签名',
  metadata: '元数据',
  color: '颜色',
}

const ROLLBACK_LABELS: Record<RollbackAction['type'], string> = {
  snapshot: '快照',
  checkpoint: '检查点',
  merge: '融合',
}

const merge = useWorldMergeEngine(
  () => props.branches,
  () => props.checkpoints,
  () => props.snapshots,
  async () => {
    await storage.setKV(PARALLEL_WORLD_STORAGE_KEYS.BRANCHES, props.branches)
    await storage.setKV(PARALLEL_WORLD_STORAGE_KEYS.CHECKPOINTS, props.checkpoints)
    await storage.setKV(PARALLEL_WORLD_STORAGE_KEYS.SNAPSHOTS, props.snapshots)
  },
)

const sourceId = ref(props.branches[0]?.id ?? '')
const targetId = ref(props.branches[1]?.id ?? '')
const preview = ref<MergePreview | null>(null)

const canMerge = computed(() => {
  if (!sourceId.value || !targetId.value) return false
  return sourceId.value !== targetId.value
})

const recommendation = computed(() => {
  if (!canMerge.value) return { strategy: 'three-way' as MergeStrategy, reason: '' }
  return merge.recommendStrategy(sourceId.value, targetId.value)
})

const lastResult = computed(() => merge.latestMergeResult.value)
const rollbackHistory = computed(() => merge.getRollbackHistory())

function previewMerge() {
  preview.value = merge.previewMerge(sourceId.value, targetId.value)
}

function execute() {
  // 复用已存在的预览（含手动解决的冲突），避免重新检测丢失协调结果
  const p = preview.value ?? merge.previewMerge(sourceId.value, targetId.value)
  if (!p) return
  preview.value = p
  merge.executeMerge(sourceId.value, targetId.value, recommendation.value.strategy, p.id)
}

function resolve(conflictId: string, resolution: 'keep-source' | 'keep-target' | 'merge') {
  if (preview.value) merge.resolveConflict(preview.value.id, conflictId, resolution)
}

function autoResolve() {
  if (preview.value) merge.autoResolveNonCritical(preview.value.id)
}

function strategyLabel(s: MergeStrategy): string {
  return STRATEGY_LABELS[s]
}
</script>

<style scoped>
.wmp {
  margin-top: var(--hf-s-xs);
  padding: var(--hf-s-lg) var(--hf-s-lg);
  border: 1px solid rgba(195, 159, 106, 0.25);
  border-radius: var(--hf-r-lg);
  background: linear-gradient(180deg, rgba(195, 159, 106, 0.05), rgba(var(--hf-ink-moss-138-154-122-rgb), 0.04));
}
.wmp-head { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-md); flex-wrap: wrap; margin-bottom: var(--hf-s-md); }
.wmp-head-left { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.wmp-title { font-size: var(--hf-f-md); font-weight: var(--hf-fw-bold); color: var(--text, #f0d9a8); }
.wmp-sub { font-size: var(--hf-f-xs); opacity: 0.72; }
.wmp-badge {
  padding: var(--hf-s-xxs) var(--hf-s-md); border-radius: var(--hf-r-pill);
  background: rgba(195, 159, 106, 0.16); border: 1px solid rgba(195, 159, 106, 0.4);
  color: rgb(var(--hf-ink-warm-217-195-144-rgb)); font-size: var(--hf-f-xs); white-space: nowrap;
}
.wmp-empty { font-size: var(--hf-f-sm); color: #a6a096; line-height: 1.7; }

.wmp-form { display: flex; flex-wrap: wrap; gap: var(--hf-s-sm); align-items: center; margin-bottom: var(--hf-s-sm); }
.wmp-input {
  flex: 1; min-width: 110px; padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-sm);
  border: 1px solid rgba(195, 159, 106, 0.22); background: rgba(20, 24, 20, 0.45);
  color: #e8dcc8; font-size: var(--hf-f-xs);
}
.wmp-arrow { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.wmp-btn {
  padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), .4); background: rgba(var(--accent-rgb), .14);
  color: var(--accent-text); font-size: var(--hf-f-xs); cursor: pointer;
}
.wmp-btn:disabled { opacity: 0.4; cursor: not-allowed; }
.wmp-run { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2); border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.5); color: #cfe0b0; }
.wmp-mini {
  display: inline-flex;
  align-items: center;
  justify-content: center;
   padding: var(--hf-s-xxs) var(--hf-s-sm); font-size: var(--hf-f-xs); 
  min-height: var(--hf-ctrl-mini);
}
.wmp-merge { background: rgba(107, 159, 196, 0.16); border-color: rgba(107, 159, 196, 0.4); color: #a8c8e0; }
.wmp-auto { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2); border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.5); color: #cfe0b0; margin-top: var(--hf-s-xs); }

.wmp-reco { display: flex; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); margin-bottom: var(--hf-s-sm); flex-wrap: wrap; }
.wmp-reco-label { padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-pill); background: rgba(195, 159, 106, 0.16); color: rgb(var(--hf-ink-warm-217-195-144-rgb)); font-size: var(--hf-f-xs); white-space: nowrap; }
.wmp-reco-text { color: #e0d4ba; }

.wmp-block { border: 1px solid rgba(195, 159, 106, 0.22); border-radius: var(--hf-r-md); padding: var(--hf-s-sm) var(--hf-s-md); background: rgba(195, 159, 106, 0.06); margin-bottom: var(--hf-s-sm); }
.wmp-block-title { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-bold); color: rgb(var(--hf-ink-warm-217-195-144-rgb)); margin-bottom: var(--hf-s-xs); }

.wmp-preview-grid { display: flex; gap: var(--hf-s-sm); }
.wmp-preview-stat { flex: 1; display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs); padding: var(--hf-s-sm); border-radius: var(--hf-r-sm); background: rgba(195, 159, 106, 0.05); }
.wmp-preview-num { font-size: var(--hf-f-lg); font-weight: var(--hf-fw-bold); color: rgb(var(--hf-ink-warm-240-217-168-rgb)); }
.wmp-preview-label { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }

.wmp-conflicts { display: flex; flex-direction: column; gap: var(--hf-s-xs); margin-top: var(--hf-s-xs); }
.wmp-conflict { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-xs) 0; font-size: var(--hf-f-xs); border-bottom: 1px dashed rgba(195, 159, 106, 0.12); flex-wrap: wrap; }
.wmp-conflict-sev { padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-pill); font-size: var(--hf-f-xs); white-space: nowrap; }
.wmp-conflict-sev.sev-critical { background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.2); color: #e0a08a; }
.wmp-conflict-sev.sev-warning { background: rgba(195, 159, 106, 0.16); color: rgb(var(--hf-ink-warm-217-195-144-rgb)); }
.wmp-conflict-sev.sev-info { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.18); color: #a9c08a; }
.wmp-conflict-desc { flex: 1; color: #e0d4ba; min-width: 140px;
}
.wmp-conflict-done { color: #a9c08a; font-size: var(--hf-f-xs); }

.wmp-result { border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.3); }
.wmp-result-head { display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap; }
.wmp-result-status { font-weight: var(--hf-fw-bold); font-size: var(--hf-f-sm); white-space: nowrap; }
.wmp-result-status.ok { color: #a9c08a; }
.wmp-result-status.fail { color: #e0a08a; }
.wmp-result-summary { font-size: var(--hf-f-xs); color: #e0d4ba; line-height: 1.6; }

.wmp-legacies { margin-top: var(--hf-s-sm); }
.wmp-legacy { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-xxs) 0; font-size: var(--hf-f-xs); border-bottom: 1px dashed rgba(195, 159, 106, 0.12); }
.wmp-legacy-type { padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-pill); background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.18); color: #a9c08a; font-size: var(--hf-f-xs); white-space: nowrap; }
.wmp-legacy-reason { flex: 1; color: #e0d4ba; }

.wmp-rollback { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-xxs) 0; font-size: var(--hf-f-xs); border-bottom: 1px dashed rgba(195, 159, 106, 0.12); }
.wmp-rollback-type { padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-pill); background: rgba(107, 159, 196, 0.16); color: #a8c8e0; font-size: var(--hf-f-xs); white-space: nowrap; }
.wmp-rollback-desc { flex: 1; color: #e0d4ba; }

/* W2 parallel 路由浅底对比度收编（深底 base 逐字节不变）。
   #d9c390 金 → #7a5916；#a6a096 浅灰 → 暖墨。 */
[data-bg="light"] .wmp-badge { color: rgb(var(--hf-ink-warm-122-89-22-rgb)); }
[data-bg="light"] .wmp-empty { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
</style>

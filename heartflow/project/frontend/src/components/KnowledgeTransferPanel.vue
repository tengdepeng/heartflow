<template>
  <section class="ktp" aria-label="知识迁移">
    <!-- 面板头 -->
    <div class="hf-panel-head ktp-head">
      <div class="ktp-head-left">
        <span class="hf-panel-title ktp-title">📤 知识迁移</span>
        <span class="hf-panel-sub ktp-sub">跨分支经验传递 · 应用与沉淀</span>
      </div>
      <span class="hf-panel-status ktp-badge">成功率 {{ Math.round(successRate * 100) }}%</span>
    </div>

    <!-- 空态 -->
    <p v-if="branches.length < 2" class="ktp-empty">
      至少需要两个时间分支才能迁移知识。先在「分支星图」种下分支。
    </p>

    <template v-else>
      <!-- 创建迁移 -->
      <div class="ktp-form">
        <select v-model="sourceId" class="ktp-input" aria-label="源分支">
          <option v-for="b in branches" :key="'s-' + b.id" :value="b.id">{{ b.name }}</option>
        </select>
        <span class="ktp-arrow">→</span>
        <select v-model="targetId" class="ktp-input" aria-label="目标分支">
          <option v-for="b in branches" :key="'t-' + b.id" :value="b.id">{{ b.name }}</option>
        </select>
        <input v-model="knowledge" class="ktp-input ktp-wide" placeholder="要迁移的知识点…" @keydown.enter.prevent="create" />
        <select v-model="type" class="ktp-input ktp-narrow" aria-label="知识类型">
          <option v-for="(label, key) in TYPE_LABELS" :key="key" :value="key">{{ label }}</option>
        </select>
        <button class="hf-btn ktp-add" :disabled="!canCreate" @click="create">迁移</button>
      </div>

      <!-- 迁移列表 -->
      <p v-if="!transfers.length" class="ktp-empty">
        还没有知识迁移。把一个分支里学到的经验，传递给另一个世界的自己。
      </p>

      <div v-else class="ktp-list">
        <div v-for="t in transfers" :key="t.id" class="ktp-card">
          <div class="ktp-card-head">
            <span class="ktp-card-type">{{ TYPE_LABELS[t.type] }}</span>
            <span class="ktp-card-route">{{ branchName(t.sourceBranchId) }} → {{ branchName(t.targetBranchId) }}</span>
            <span class="ktp-card-result" :class="'res-' + t.result">{{ RESULT_LABELS[t.result] }}</span>
          </div>
          <p class="ktp-card-knowledge">{{ t.knowledge }}</p>
          <div class="ktp-card-meta">
            <span>适用性 {{ Math.round(t.applicabilityScore * 100) }}%</span>
            <span v-if="t.feedback" class="ktp-card-feedback">反馈：{{ t.feedback }}</span>
          </div>
          <div v-if="t.result === 'pending'" class="ktp-card-actions">
            <button class="hf-btn ktp-mini ktp-apply" @click="apply(t.id)">应用</button>
            <button class="hf-btn ktp-mini ktp-reject" @click="reject(t.id)">拒绝</button>
            <button class="hf-btn ktp-mini ktp-adapt" @click="adapt(t.id)">改写应用</button>
          </div>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useKnowledgeTransfer } from '../modules/parallel-world/branch-visualization'
import type { WorldBranch } from '../modules/parallel-world/types'
import type { KnowledgeTransfer } from '../modules/parallel-world/branch-visualization'

const props = defineProps<{
  branches: WorldBranch[]
}>()

const TYPE_LABELS: Record<KnowledgeTransfer['type'], string> = {
  lesson: '教训',
  skill: '技能',
  insight: '洞察',
  pattern: '模式',
  decision: '决策',
}

const RESULT_LABELS: Record<KnowledgeTransfer['result'], string> = {
  pending: '待处理',
  applied: '已应用',
  rejected: '已拒绝',
  adapted: '改写应用',
}

const engine = useKnowledgeTransfer()

const sourceId = ref(props.branches[0]?.id ?? '')
const targetId = ref(props.branches[1]?.id ?? '')
const knowledge = ref('')
const type = ref<KnowledgeTransfer['type']>('lesson')

const canCreate = computed(() => {
  if (!sourceId.value || !targetId.value) return false
  if (sourceId.value === targetId.value) return false
  return knowledge.value.trim().length > 0
})

const transfers = computed(() => engine.transfers.value)
const successRate = computed(() => engine.getTransferSuccessRate())

function create() {
  if (!canCreate.value) return
  engine.createTransfer(sourceId.value, targetId.value, knowledge.value.trim(), type.value)
  knowledge.value = ''
}

function apply(id: string) {
  engine.applyTransfer(id)
}

function reject(id: string) {
  engine.rejectTransfer(id)
}

function adapt(id: string) {
  const t = engine.transfers.value.find(x => x.id === id)
  if (!t) return
  const adapted = prompt('改写后的知识点：', t.knowledge)
  if (adapted && adapted.trim()) {
    engine.adaptTransfer(id, adapted.trim())
  }
}

function branchName(id: string): string {
  return props.branches.find(b => b.id === id)?.name ?? id
}
</script>

<style scoped>
.ktp {
  margin-top: var(--hf-s-xs);
  padding: var(--hf-s-lg) var(--hf-s-lg);
  border: 1px solid rgba(195, 159, 106, 0.25);
  border-radius: var(--hf-r-lg);
  background: linear-gradient(180deg, rgba(195, 159, 106, 0.05), rgba(var(--hf-ink-moss-138-154-122-rgb), 0.04));
}
.ktp-head { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-md); flex-wrap: wrap; margin-bottom: var(--hf-s-md); }
.ktp-head-left { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.ktp-title { font-size: var(--hf-f-md); font-weight: var(--hf-fw-bold); color: var(--text, #f0d9a8); }
.ktp-sub { font-size: var(--hf-f-xs); opacity: 0.72; }
.ktp-badge {
  padding: var(--hf-s-xxs) var(--hf-s-md); border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.16); border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.4);
  color: #a9c08a; font-size: var(--hf-f-xs); white-space: nowrap;
}
.ktp-empty { font-size: var(--hf-f-sm); color: #a6a096; line-height: 1.7; }

.ktp-form { display: flex; flex-wrap: wrap; gap: var(--hf-s-sm); align-items: center; margin-bottom: var(--hf-s-sm); }
.ktp-input {
  flex: 1; min-width: 110px; padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-sm);
  border: 1px solid rgba(195, 159, 106, 0.22); background: rgba(20, 24, 20, 0.45);
  color: #e8dcc8; font-size: var(--hf-f-xs);
}
.ktp-wide { flex-basis: 100%; }
.ktp-narrow { flex: 0.6; min-width: 90px;
}
.ktp-arrow { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.ktp-btn {
  padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), .4); background: rgba(var(--accent-rgb), .14);
  color: var(--accent-text); font-size: var(--hf-f-xs); cursor: pointer;
}
.ktp-btn:disabled { opacity: 0.4; cursor: not-allowed; }
.ktp-add { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2); border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.5); color: #cfe0b0; }
.ktp-mini {
  display: inline-flex;
  align-items: center;
  justify-content: center;
   padding: var(--hf-s-xxs) var(--hf-s-sm); font-size: var(--hf-f-xs); 
  min-height: var(--hf-ctrl-mini);
}
.ktp-apply { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2); border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.5); color: #cfe0b0; }
.ktp-reject { background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.16); border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.4); color: #e0a08a; }
.ktp-adapt { background: rgba(107, 159, 196, 0.16); border-color: rgba(107, 159, 196, 0.4); color: #a8c8e0; }

.ktp-list { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.ktp-card { border: 1px solid rgba(var(--accent-rgb), .22); border-radius: var(--hf-r-md); padding: var(--hf-s-sm) var(--hf-s-md); background: rgba(var(--accent-rgb), .06); }
.ktp-card-head { display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap; }
.ktp-card-type { padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-pill); background: rgba(195, 159, 106, 0.16); color: rgb(var(--hf-ink-warm-217-195-144-rgb)); font-size: var(--hf-f-xs); white-space: nowrap; }
.ktp-card-route { flex: 1; color: rgb(var(--hf-ink-moss-138-154-122-rgb)); font-size: var(--hf-f-xs); }
.ktp-card-result { padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-pill); font-size: var(--hf-f-xs); white-space: nowrap; }
.ktp-card-result.res-pending { background: rgba(195, 159, 106, 0.16); color: rgb(var(--hf-ink-warm-217-195-144-rgb)); }
.ktp-card-result.res-applied, .ktp-card-result.res-adapted { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.18); color: #a9c08a; }
.ktp-card-result.res-rejected { background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.16); color: #e0a08a; }
.ktp-card-knowledge { font-size: var(--hf-f-sm); color: #e8dcc8; line-height: 1.6; margin: var(--hf-s-xs) 0 var(--hf-s-xs); }
.ktp-card-meta { display: flex; gap: var(--hf-s-md); font-size: var(--hf-f-xs); color: #8a8a80; flex-wrap: wrap; }
.ktp-card-feedback { color: #a9c08a; }
.ktp-card-actions { display: flex; gap: var(--hf-s-xs); margin-top: var(--hf-s-sm); }

/* W2 parallel 路由浅底对比度收编（深底 base 逐字节不变）。
   #a9c08a 绿 → #1f6b42 保色相压明度；#a6a096 浅灰 → 暖墨。 */
[data-bg="light"] .ktp-badge { color: #1f6b42; }
[data-bg="light"] .ktp-empty { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
</style>

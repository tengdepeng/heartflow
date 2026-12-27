<template>
  <section class="acp-panel" aria-label="冲突仲裁">
    <!-- 面板头 -->
    <div class="hf-panel-head acp-head">
      <div class="acp-head-left">
        <span class="hf-panel-title acp-title">⚖️ 冲突仲裁</span>
        <span class="hf-panel-sub acp-sub">自动解决 · 规则引擎 · 模式分析</span>
      </div>
      <span class="hf-panel-status acp-badge">{{ resolutionCount }} 次解决 · {{ rules.length }} 条规则</span>
    </div>

    <!-- 空态 -->
    <EmptyState v-if="branches.length === 0" icon="🌱" title="还没有平行分支可仲裁。先在「分支星图」种下时间分支与检查点，再让规则替你裁决分歧。" :glow="false" cta-label="" />
    <EmptyState v-else-if="branches.length < 2" icon="🌿" :title="`至少需要两个分支才能仲裁。当前仅有「${branches[0].name}」，再多建一个分支吧。`" :glow="false" cta-label="" />

    <template v-else>
      <!-- 标签页 -->
      <div class="acp-tabs">
        <button v-for="t in tabs" :key="t.key" class="acp-tab" :class="{ active: tab === t.key }" @click="tab = t.key">
          {{ t.label }}
        </button>
      </div>

      <!-- 仲裁页 -->
      <div v-if="tab === 'arbitrate'" class="acp-page">
        <div class="acp-form">
          <select v-model="sourceCpId" class="acp-input" aria-label="源检查点">
            <option value="">选择源检查点</option>
            <option v-for="c in allCheckpoints" :key="'s-' + c.id" :value="c.id">{{ branchName(c.branchId) }} · {{ c.label }}</option>
          </select>
          <span class="acp-arrow">⇄</span>
          <select v-model="targetCpId" class="acp-input" aria-label="目标检查点">
            <option value="">选择目标检查点</option>
            <option v-for="c in allCheckpoints" :key="'t-' + c.id" :value="c.id">{{ branchName(c.branchId) }} · {{ c.label }}</option>
          </select>
          <button class="hf-btn acp-detect" :disabled="!canDetect" @click="detect">检测冲突</button>
        </div>

        <!-- 冲突列表 -->
        <div v-if="conflicts.length" class="acp-block">
          <div class="acp-block-title">检测到 {{ conflicts.length }} 个冲突</div>
          <div class="acp-conflicts">
            <div v-for="c in conflicts" :key="c.id" class="acp-conflict">
              <span class="acp-conflict-type">{{ TYPE_LABELS[c.type] }}</span>
              <span class="acp-conflict-field">{{ c.fieldName }}</span>
              <span class="acp-conflict-desc">{{ c.description }}</span>
            </div>
          </div>
          <div class="acp-resolve-row">
            <select v-model="strategy" class="acp-input acp-strategy" aria-label="解决策略">
              <option v-for="s in strategies" :key="s.value" :value="s.value">{{ s.label }}</option>
            </select>
            <button class="hf-btn acp-run" @click="resolve">一键解决</button>
          </div>
        </div>

        <!-- 解决结果 -->
        <div v-if="lastResult" class="acp-result">
          <div class="acp-result-head">
            <span class="acp-result-status" :class="{ ok: lastResult.allResolved, fail: !lastResult.allResolved }">
              {{ lastResult.allResolved ? '✓ 全部解决' : '✗ 部分解决' }}
            </span>
            <span class="acp-result-summary">{{ lastResult.summary }}</span>
          </div>
        </div>

        <!-- 默认策略（并入 ConflictResolutionPanel 独有能力 INCR-400） -->
        <div class="acp-block">
          <div class="acp-block-title">默认策略</div>
          <div class="acp-form">
            <select v-model="defaultStrategy" class="acp-input acp-strategy" aria-label="默认策略">
              <option v-for="s in strategies" :key="s.value" :value="s.value">{{ s.label }}</option>
            </select>
            <span class="acp-default-hint">未命中规则时的兜底策略</span>
          </div>
        </div>

        <!-- 解决历史（并入 ConflictResolutionPanel 独有能力 INCR-400） -->
        <div class="acp-block">
          <div class="acp-block-title">解决历史（{{ historyRecords.length }}）</div>
          <EmptyState v-if="!historyRecords.length" icon="📜" title="还没有解决记录。检测并解决冲突后会记录在这里。" :glow="false" cta-label="" />
          <div v-else class="acp-history">
            <div
              v-for="h in historyRecords"
              :key="h.id"
              class="acp-history-item"
              :class="{ active: h.id === selectedHistoryId }"
              @click="selectedHistoryId = h.id"
             role="button" tabindex="0" @keydown.enter.self.prevent="selectedHistoryId = h.id" @keydown.space.self.prevent="selectedHistoryId = h.id">
              <span class="acp-history-summary">{{ h.summary }}</span>
              <span class="acp-history-meta">{{ fmtTime(h.resolvedAt) }} · {{ h.allResolved ? '全部解决' : '部分解决' }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 规则页 -->
      <div v-else-if="tab === 'rules'" class="acp-page">
        <div class="acp-rules-head">
          <span class="acp-block-title">解决规则（{{ rules.length }}）</span>
          <button class="hf-btn acp-mini" @click="resetRules">重置默认</button>
        </div>
        <EmptyState v-if="!rules.length" icon="⚙️" title="还没有规则。添加一条规则，让冲突自动裁决。" :glow="false" cta-label="" />
        <div v-else class="acp-rules">
          <div v-for="r in rules" :key="r.id" class="acp-rule" :class="{ disabled: !r.enabled }">
            <div class="acp-rule-body">
              <div class="acp-rule-top">
                <span class="acp-rule-name">{{ r.name }}</span>
                <span class="acp-rule-priority">P{{ r.priority }}</span>
                <span class="acp-rule-strategy">{{ RULE_STRATEGY_LABELS[r.strategy] }}</span>
                <span class="acp-rule-hit">{{ r.hitCount }} 次命中</span>
              </div>
              <p v-if="r.description" class="acp-rule-desc">{{ r.description }}</p>
              <div v-if="r.conflictTypes.length" class="acp-rule-types">
                <span v-for="ct in r.conflictTypes" :key="ct" class="acp-rule-type-tag">{{ TYPE_LABELS[ct] }}</span>
              </div>
            </div>
            <div class="acp-rule-ops">
              <button class="hf-btn acp-mini" :class="{ on: r.enabled }" @click="toggleRule(r.id)">{{ r.enabled ? '启用' : '停用' }}</button>
              <button class="hf-btn acp-mini acp-del" @click="deleteRule(r.id)">删除</button>
            </div>
          </div>
        </div>

        <!-- 新增规则 -->
        <div class="acp-block">
          <div class="acp-block-title">新增规则</div>
          <div class="acp-form acp-form--col">
            <input v-model="ruleForm.name" class="acp-input" placeholder="规则名称（必填）" />
            <input v-model="ruleForm.description" class="acp-input" placeholder="规则描述（可选）" />
            <div class="acp-form-row">
              <select v-model="ruleForm.strategy" class="acp-input acp-strategy" aria-label="规则策略">
                <option v-for="s in ruleStrategies" :key="s.value" :value="s.value">{{ s.label }}</option>
              </select>
              <input v-model.number="ruleForm.priority" type="number" min="1" max="10" class="acp-input acp-priority" placeholder="优先级 1-10" />
            </div>
            <input v-model="ruleForm.fieldPatterns" class="acp-input" placeholder="字段模式，逗号分隔（可空），如：tags,label" />
            <div class="acp-block-label acp-types-title">冲突类型</div>
            <div class="acp-type-grid">
              <label v-for="t in typeOptions" :key="t.value" class="acp-type-cell" :class="{ on: ruleForm.conflictTypes.includes(t.value) }">
                <input v-model="ruleForm.conflictTypes" type="checkbox" :value="t.value" class="acp-type-check" />
                <span>{{ t.label }}</span>
              </label>
            </div>
            <EmptyState v-if="!ruleForm.conflictTypes.length" icon="" title="至少选择一种冲突类型" :glow="false" cta-label="" />
            <button class="hf-btn acp-add acp-rule-save" :disabled="!ruleForm.name.trim() || ruleForm.conflictTypes.length === 0" @click="addRule">添加规则</button>
          </div>
        </div>
      </div>

      <!-- 分析页 -->
      <div v-else class="acp-page">
        <EmptyState v-if="!analysis.totalResolved" icon="📊" title="还没有解决记录。先在「仲裁」页检测并解决一次冲突，这里会生成模式分析。" :glow="false" cta-label="" />
        <template v-else>
          <div class="acp-stats">
            <div class="acp-stat">
              <span class="acp-stat-num">{{ analysis.totalResolved }}</span>
              <span class="acp-stat-label">已解决</span>
            </div>
            <div class="acp-stat">
              <span class="acp-stat-num">{{ Math.round(analysis.autoResolveRate * 100) }}%</span>
              <span class="acp-stat-label">自动率</span>
            </div>
            <div class="acp-stat">
              <span class="acp-stat-num">{{ Math.round(analysis.ruleHitRate * 100) }}%</span>
              <span class="acp-stat-label">规则命中</span>
            </div>
          </div>
          <div v-if="analysis.mostCommonTypes.length" class="acp-block">
            <div class="acp-block-title">高频冲突类型</div>
            <div v-for="t in analysis.mostCommonTypes" :key="t.type" class="acp-analysis-row">
              <span class="acp-analysis-key">{{ TYPE_LABELS[t.type] }}</span>
              <span class="acp-analysis-count">{{ t.count }} 次</span>
            </div>
          </div>
          <div v-if="analysis.recommendations.length" class="acp-block">
            <div class="acp-block-title">建议</div>
            <div v-for="(rec, i) in analysis.recommendations" :key="i" class="acp-analysis-row">
              <span class="acp-analysis-key">💡</span>
              <span class="acp-analysis-count">{{ rec }}</span>
            </div>
          </div>
        </template>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { ref, reactive, computed } from 'vue'
import EmptyState from './EmptyState.vue'
import { useAutoConflictResolution } from '../modules/parallel-world'
import type { WorldBranch, Checkpoint } from '../modules/parallel-world/types'
import type {
  ConflictStrategy,
  AutoConflictType,
  ResolutionStrategy,
  ConflictResolution,
  ResolutionResult,
} from '../modules/parallel-world/auto-conflict-resolution'

const props = defineProps<{
  branches: WorldBranch[]
  checkpoints: Checkpoint[]
}>()

const engine = useAutoConflictResolution()

const tab = ref<'arbitrate' | 'rules' | 'analysis'>('arbitrate')
const tabs: { key: 'arbitrate' | 'rules' | 'analysis'; label: string }[] = [
  { key: 'arbitrate', label: '仲裁' },
  { key: 'rules', label: '规则' },
  { key: 'analysis', label: '分析' },
]

const sourceCpId = ref('')
const targetCpId = ref('')
const strategy = ref<ConflictStrategy>('newest-wins')
const conflicts = ref<ConflictResolution[]>([])

const ruleForm = reactive({
  name: '',
  description: '',
  conflictTypes: [] as AutoConflictType[],
  strategy: 'merge' as ResolutionStrategy,
  priority: 5,
  fieldPatterns: '',
})

const rules = computed(() => engine.rules.value)
const resolutionCount = computed(() => engine.resolutionHistory.value.length)
const lastResult = computed<ResolutionResult | null>(() => engine.latestResolution.value)
const analysis = computed(() => engine.analyzeConflictPatterns())
const defaultStrategy = computed({
  get: () => engine.defaultStrategy.value,
  set: (v: ConflictStrategy) => engine.setDefaultStrategy(v),
})
const historyRecords = computed(() => engine.resolutionHistory.value)
const selectedHistoryId = ref('')

const allCheckpoints = computed(() => props.checkpoints)
const canDetect = computed(() => {
  if (!sourceCpId.value || !targetCpId.value) return false
  const s = props.checkpoints.find(c => c.id === sourceCpId.value)
  const t = props.checkpoints.find(c => c.id === targetCpId.value)
  return !!s && !!t && s.branchId !== t.branchId
})

const strategies = engine.getAvailableStrategies()

const TYPE_LABELS: Record<AutoConflictType, string> = {
  data: '数据',
  label: '标签名',
  tag: '标签',
  metadata: '元数据',
  timeline: '时间线',
  snapshot: '快照',
}

const RULE_STRATEGY_LABELS: Record<ResolutionStrategy, string> = {
  'keep-source': '保留源',
  'keep-target': '保留目标',
  'keep-newest': '保留最新',
  'keep-oldest': '保留最旧',
  'merge': '合并',
  'keep-both': '保留双方',
  'skip': '跳过',
  'custom': '自定义',
}

const typeOptions: { value: AutoConflictType; label: string }[] = [
  { value: 'data', label: '数据' },
  { value: 'label', label: '标签名' },
  { value: 'tag', label: '标签' },
  { value: 'metadata', label: '元数据' },
  { value: 'timeline', label: '时间线' },
  { value: 'snapshot', label: '快照' },
]

const ruleStrategies: { value: ResolutionStrategy; label: string }[] = [
  { value: 'keep-source', label: '保留源' },
  { value: 'keep-target', label: '保留目标' },
  { value: 'keep-newest', label: '保留最新' },
  { value: 'keep-oldest', label: '保留最旧' },
  { value: 'merge', label: '合并' },
  { value: 'keep-both', label: '保留双方' },
  { value: 'skip', label: '跳过' },
  { value: 'custom', label: '自定义' },
]

function detect() {
  const source = props.checkpoints.find(c => c.id === sourceCpId.value)
  const target = props.checkpoints.find(c => c.id === targetCpId.value)
  if (!source || !target) return
  conflicts.value = engine.detectConflicts(source, target)
}

function resolve() {
  const source = props.checkpoints.find(c => c.id === sourceCpId.value)
  const target = props.checkpoints.find(c => c.id === targetCpId.value)
  if (!source || !target || !conflicts.value.length) return
  const sourceBranch = props.branches.find(b => b.id === source.branchId)
  const targetBranch = props.branches.find(b => b.id === target.branchId)
  engine.resolveConflict(conflicts.value, strategy.value, sourceBranch, targetBranch)
}

function toggleRule(id: string) {
  const rule = engine.getRule(id)
  if (rule) engine.toggleRule(id, !rule.enabled)
}

function deleteRule(id: string) {
  engine.deleteRule(id)
}

function resetRules() {
  engine.resetRules()
}

function addRule() {
  if (!ruleForm.name.trim() || ruleForm.conflictTypes.length === 0) return
  engine.addResolutionRule(ruleForm.name.trim(), ruleForm.description.trim(), [...ruleForm.conflictTypes], ruleForm.strategy, {
    fieldPatterns: ruleForm.fieldPatterns.split(',').map(s => s.trim()).filter(Boolean),
    priority: ruleForm.priority,
  })
  ruleForm.name = ''
  ruleForm.description = ''
  ruleForm.conflictTypes = []
  ruleForm.priority = 5
  ruleForm.fieldPatterns = ''
}

function fmtTime(iso: string): string {
  const d = new Date(iso)
  const now = new Date()
  const diff = now.getTime() - d.getTime()
  if (diff < 60000) return '刚刚'
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function branchName(id: string): string {
  return props.branches.find(b => b.id === id)?.name ?? id
}
</script>

<style scoped>
.acp-panel {
  margin-top: var(--hf-s-xs);
  padding: var(--hf-s-lg) var(--hf-s-lg);
  border: 1px solid rgba(var(--accent-rgb), .25);
  border-radius: var(--hf-r-lg);
  background: linear-gradient(180deg, rgba(195, 159, 106, 0.05), rgba(var(--hf-ink-moss-138-154-122-rgb), 0.04));
}
.acp-head { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-md); flex-wrap: wrap; margin-bottom: var(--hf-s-md); }
.acp-head-left { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.acp-title { font-size: var(--hf-f-md); font-weight: var(--hf-fw-bold); color: var(--text, #f0d9a8); }
.acp-sub { font-size: var(--hf-f-xs); opacity: 0.72; }
.acp-badge {
  padding: var(--hf-s-xxs) var(--hf-s-md); border-radius: var(--hf-r-pill);
  background: rgba(195, 159, 106, 0.16); border: 1px solid rgba(195, 159, 106, 0.4);
  color: rgb(var(--hf-ink-warm-217-195-144-rgb)); font-size: var(--hf-f-xs); white-space: nowrap;
}

.acp-tabs { display: flex; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-md); }
.acp-tab {
  padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-pill); font-size: var(--hf-f-xs);
  border: 1px solid rgba(195, 159, 106, 0.2); background: transparent;
  color: #c9bea6; cursor: pointer;
}
.acp-tab.active { background: rgba(195, 159, 106, 0.18); border-color: rgba(195, 159, 106, 0.45); color: rgb(var(--hf-ink-warm-240-217-168-rgb)); }

.acp-page { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.acp-form { display: flex; flex-wrap: wrap; gap: var(--hf-s-sm); align-items: center; }
.acp-input {
  flex: 1; min-width: 110px; padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-sm);
  border: 1px solid rgba(195, 159, 106, 0.22); background: rgba(20, 24, 20, 0.45);
  color: #e8dcc8; font-size: var(--hf-f-xs);
}
.acp-strategy { flex: 1.2; }
.acp-priority { flex: 0.5; min-width: 80px;
}
.acp-arrow { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.acp-btn {
  padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), .4); background: rgba(var(--accent-rgb), .14);
  color: var(--accent-text); font-size: var(--hf-f-xs); cursor: pointer;
}
.acp-btn:disabled { opacity: 0.4; cursor: not-allowed; }
.acp-detect { background: rgba(195, 159, 106, 0.2); }
.acp-run { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2); border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.5); color: #cfe0b0; }
.acp-add { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2); border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.5); color: #cfe0b0; }
.acp-mini {
  display: inline-flex;
  align-items: center;
  justify-content: center;
   padding: var(--hf-s-xxs) var(--hf-s-sm); font-size: var(--hf-f-xs); 
  min-height: var(--hf-ctrl-mini);
}
.acp-mini.on { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.22); border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.5); color: #cfe0b0; }
.acp-del { background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.16); border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.4); color: #e0a08a; }

.acp-block {
  border: 1px solid rgba(195, 159, 106, 0.22); border-radius: var(--hf-r-md); padding: var(--hf-s-sm) var(--hf-s-md);
  background: rgba(195, 159, 106, 0.06);
}
.acp-block-title { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-bold); color: rgb(var(--hf-ink-warm-217-195-144-rgb)); margin-bottom: var(--hf-s-xs); }

.acp-conflicts { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.acp-conflict { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-xs) 0; font-size: var(--hf-f-xs); border-bottom: 1px dashed rgba(195, 159, 106, 0.12); }
.acp-conflict-type { padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-pill); background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.18); color: #e0a08a; font-size: var(--hf-f-xs); white-space: nowrap; }
.acp-conflict-field { color: rgb(var(--hf-ink-warm-217-195-144-rgb)); font-size: var(--hf-f-xs); white-space: nowrap; }
.acp-conflict-desc { flex: 1; color: #e0d4ba; }
.acp-resolve-row { display: flex; gap: var(--hf-s-sm); margin-top: var(--hf-s-xs); }

.acp-result {
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.3); border-radius: var(--hf-r-md); padding: var(--hf-s-sm) var(--hf-s-md);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.08);
}
.acp-result-head { display: flex; align-items: center; gap: var(--hf-s-sm); }
.acp-result-status { font-weight: var(--hf-fw-bold); font-size: var(--hf-f-sm); white-space: nowrap; }
.acp-result-status.ok { color: #a9c08a; }
.acp-result-status.fail { color: #e0a08a; }
.acp-result-summary { font-size: var(--hf-f-xs); color: #e0d4ba; line-height: 1.6; }

.acp-rules-head { display: flex; align-items: center; justify-content: space-between; }
.acp-rules { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.acp-rule { display: flex; align-items: flex-start; gap: var(--hf-s-sm); padding: var(--hf-s-sm) 0; font-size: var(--hf-f-xs); border-bottom: 1px dashed rgba(195, 159, 106, 0.12); }
.acp-rule.disabled { opacity: 0.55; }
.acp-rule-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.acp-rule-top { display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap; }
.acp-rule-name { color: #e8dcc8; }
.acp-rule-priority { padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-pill); background: rgba(var(--hf-ink-warm-224-169-109-rgb), 0.14); color: rgb(var(--hf-ink-warm-224-169-109-rgb)); font-size: var(--hf-f-xs); white-space: nowrap; }
.acp-rule-strategy { padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-pill); background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2); color: #a9c08a; font-size: var(--hf-f-xs); white-space: nowrap; }
.acp-rule-hit { font-size: var(--hf-f-xs); color: #8a8a80; white-space: nowrap; }
.acp-rule-desc { margin: 0; font-size: var(--hf-f-xs); color: #c4b89e; line-height: 1.5; }
.acp-rule-types { display: flex; gap: var(--hf-s-xs); flex-wrap: wrap; }
.acp-rule-type-tag { padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-xs); background: rgba(195, 159, 106, 0.12); color: #c9bea6; font-size: var(--hf-f-micro); }
.acp-rule-ops { display: flex; gap: var(--hf-s-xs); flex-shrink: 0; }

.acp-stats { display: flex; gap: var(--hf-s-sm); }
.acp-stat {
  flex: 1; display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm); border-radius: var(--hf-r-md);
  border: 1px solid rgba(195, 159, 106, 0.22); background: rgba(195, 159, 106, 0.06);
}
.acp-stat-num { font-size: var(--hf-f-xl); font-weight: var(--hf-fw-bold); color: rgb(var(--hf-ink-warm-240-217-168-rgb)); }
.acp-stat-label { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.acp-analysis-row { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-xs) 0; font-size: var(--hf-f-xs); border-bottom: 1px dashed rgba(195, 159, 106, 0.12); }
.acp-analysis-key { color: rgb(var(--hf-ink-warm-217-195-144-rgb)); white-space: nowrap; }
.acp-analysis-count { flex: 1; color: #e0d4ba; }

/* INCR-400 并入 ConflictResolutionPanel 独有能力样式 */
.acp-default-hint { font-size: var(--hf-f-xs); color: #8a8a80; }
.acp-history { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.acp-history-item { display: flex; flex-direction: column; gap: var(--hf-s-xxs); padding: var(--hf-s-sm) var(--hf-s-sm); border-radius: var(--hf-r-sm); border: 1px solid transparent; background: rgba(195, 159, 106, 0.05); cursor: pointer; }
.acp-history-item:hover { background: rgba(195, 159, 106, 0.1); }
.acp-history-item.active { border-color: rgba(195, 159, 106, 0.35); background: rgba(195, 159, 106, 0.12); }
.acp-history-summary { font-size: var(--hf-f-xs); color: #e0d4ba; line-height: 1.5; }
.acp-history-meta { font-size: var(--hf-f-xs); color: #8a8a80; }
.acp-form--col { flex-direction: column; align-items: stretch; }
.acp-form--col .acp-input { flex: none; width: 100%; }
.acp-form-row { display: flex; gap: var(--hf-s-sm); flex-wrap: wrap; }
.acp-form-row .acp-input { flex: 1; min-width: 120px; }
.acp-types-title { margin-top: var(--hf-s-xxs); }
.acp-type-grid { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); }
.acp-type-cell { display: inline-flex; align-items: center; gap: var(--hf-s-xs); padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-sm); border: 1px solid rgba(195, 159, 106, 0.22); background: rgba(195, 159, 106, 0.06); font-size: var(--hf-f-xs); cursor: pointer; }
.acp-type-cell.on { border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.5); background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.14); }
.acp-type-check { accent-color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.acp-rule-save { align-self: flex-start; }

/* W2 parallel 路由浅底对比度收编（深底 base 逐字节不变）。
   scope map 曾把这组 acp-* 误挂 EmptyState.vue；真源在本文件。
   #f0d9a8/#d9c390 金 → #7a5916 保色相压明度。 */
[data-bg="light"] .acp-title,
[data-bg="light"] .acp-badge { color: rgb(var(--hf-ink-warm-122-89-22-rgb)); }
</style>

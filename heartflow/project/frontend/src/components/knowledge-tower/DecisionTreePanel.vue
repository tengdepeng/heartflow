<template>
  <section class="dtp" aria-label="决策树">
    <div class="hf-panel-head dtp-head">
      <span class="hf-panel-title dtp-title">🌳 决策树</span>
      <span class="hf-panel-sub dtp-sub">期望值计算 · 路径分析 · 灵敏度测试</span>
    </div>

    <!-- 统计总览 -->
    <div class="dtp-stats">
      <div class="dtp-stat"><b>{{ trees.length }}</b><span>决策树</span></div>
      <div class="dtp-stat"><b>{{ totalNodes }}</b><span>总节点</span></div>
      <div class="dtp-stat dtp-stat--hot"><b>{{ bestEv }}</b><span>最高期望值</span></div>
    </div>

    <!-- 空态 -->
    <div v-if="trees.length === 0" class="dtp-empty">
      <span>🌱</span>
      <p>还没有决策树。创建一棵树，把复杂决策拆成可计算的分支。</p>
    </div>

    <!-- 创建决策树 -->
    <div class="dtp-block">
      <span class="dtp-block-label">创建决策树</span>
      <div class="dtp-create">
        <input v-model="newName" class="dtp-input" placeholder="决策主题，如「是否跳槽」" type="text" />
        <button class="hf-btn hf-btn--primary" @click="createBlank">＋ 空白树</button>
        <button v-if="nodes.length" class="hf-btn" @click="createFromKnowledge">✦ 从知识节点生成</button>
      </div>
    </div>

    <!-- 决策树列表 -->
    <div v-if="trees.length" class="dtp-block">
      <span class="dtp-block-label">决策树</span>
      <div class="dtp-tree-list">
        <button
          v-for="t in trees"
          :key="t.id"
          :class="['dtp-tree-chip', { active: current?.id === t.id }]"
          @click="selectTree(t.id)"
        >
          {{ t.name }}
          <span class="dtp-tree-count">{{ t.nodes.size }} 节点</span>
        </button>
      </div>
    </div>

    <!-- 当前决策树编辑 -->
    <div v-if="current" class="dtp-block">
      <div class="dtp-tree-head">
        <span class="dtp-tree-name">{{ current.name }}</span>
        <div class="dtp-tree-actions">
          <button class="hf-btn" @click="runStats">📊 统计</button>
          <button class="hf-btn" @click="runReport">📄 报告</button>
          <button class="hf-btn hf-btn--danger" @click="removeTree(current.id)">删除</button>
        </div>
      </div>
      <p v-if="current.description" class="dtp-tree-desc">{{ current.description }}</p>

      <!-- 节点树 -->
      <div class="dtp-nodes">
        <div
          v-for="f in flatNodes"
          :key="f.node.id"
          class="dtp-node"
          :style="{ paddingLeft: (f.depth * 20) + 'px' }"
        >
          <div class="dtp-node-row" :class="'dtp-node--' + f.node.type">
            <span class="dtp-node-type" :style="{ color: typeColor(f.node.type) }">{{ typeIcon(f.node.type) }}</span>
            <span class="dtp-node-label">{{ f.node.label }}</span>
            <span v-if="f.node.type === 'outcome'" class="dtp-node-val">值 {{ f.node.value }}</span>
            <span v-if="f.node.parentId && parentType(f.node) === 'chance'" class="dtp-node-prob">
              P={{ Math.round(f.node.probability * 100) }}%
            </span>
            <span v-if="f.node.type !== 'outcome'" class="dtp-node-add" role="button" tabindex="0" aria-label="添加子节点" @click="startAdd(f.node.id)" @keydown.enter.prevent="startAdd(f.node.id)" @keydown.space.prevent="startAdd(f.node.id)">＋</span>
            <span v-if="f.node.id !== current.rootId" class="dtp-node-del" role="button" tabindex="0" aria-label="删除节点" @click="removeNode(f.node.id)" @keydown.enter.prevent="removeNode(f.node.id)" @keydown.space.prevent="removeNode(f.node.id)">✕</span>
          </div>

          <!-- 内联添加子节点 -->
          <div v-if="addingTo === f.node.id" class="dtp-add-form">
            <input v-model="addLabel" class="dtp-input dtp-input--sm" placeholder="分支名称" type="text" />
            <select v-model="addType" class="dtp-select">
              <option value="decision">决策点</option>
              <option value="chance">机会点</option>
              <option value="outcome">结果</option>
            </select>
            <input v-if="addType === 'outcome'" v-model="addValue" class="dtp-input dtp-input--sm" placeholder="结果值" type="number" />
            <input v-else v-model="addProb" class="dtp-input dtp-input--sm" placeholder="概率 0-1" type="number" min="0" max="1" step="0.1" />
            <button class="hf-btn hf-btn--primary" @click="confirmAdd" aria-label="确认添加节点"><UiIcon name="check" /></button>
            <button class="hf-btn" @click="addingTo = null" aria-label="取消添加节点"><UiIcon name="close" /></button>
          </div>
        </div>
      </div>
    </div>

    <!-- 统计结果 -->
    <div v-if="stats" class="dtp-block">
      <span class="dtp-block-label">树统计</span>
      <div class="dtp-stats-grid">
        <div class="dtp-stat-cell"><b>{{ stats.totalNodes }}</b><span>总节点</span></div>
        <div class="dtp-stat-cell"><b>{{ stats.decisionNodes }}</b><span>决策点</span></div>
        <div class="dtp-stat-cell"><b>{{ stats.chanceNodes }}</b><span>机会点</span></div>
        <div class="dtp-stat-cell"><b>{{ stats.outcomeNodes }}</b><span>结果</span></div>
        <div class="dtp-stat-cell"><b>{{ stats.maxDepth }}</b><span>最大深度</span></div>
        <div class="dtp-stat-cell"><b>{{ stats.totalPaths }}</b><span>路径数</span></div>
        <div class="dtp-stat-cell dtp-stat-cell--hot"><b>{{ stats.overallExpectedValue }}</b><span>期望值</span></div>
      </div>
      <div v-if="stats.bestPath" class="dtp-path">
        <span class="dtp-path-label">最佳路径</span>
        <p class="dtp-path-text">{{ stats.bestPath.label }}</p>
        <p class="dtp-path-meta">期望值 {{ stats.bestPath.expectedValue }} · 概率 {{ Math.round(stats.bestPath.probability * 100) }}%</p>
      </div>
      <div v-if="stats.worstPath && stats.worstPath.id !== stats.bestPath?.id" class="dtp-path dtp-path--worst">
        <span class="dtp-path-label">最差路径</span>
        <p class="dtp-path-text">{{ stats.worstPath.label }}</p>
        <p class="dtp-path-meta">期望值 {{ stats.worstPath.expectedValue }}</p>
      </div>
    </div>

    <!-- 报告 -->
    <div v-if="report" class="dtp-block">
      <span class="dtp-block-label">决策报告</span>
      <div v-if="report.recommendedPath" class="dtp-report-rec">
        <span class="dtp-report-rec-label">推荐路径</span>
        <p class="dtp-path-text">{{ report.recommendedPath.label }}</p>
      </div>
      <div v-if="report.risks.length" class="dtp-report">
        <span class="dtp-report-label dtp-report--risk">风险提示</span>
        <p v-for="(r, idx) in report.risks" :key="idx" class="dtp-report-item">{{ r }}</p>
      </div>
      <div v-if="report.recommendations.length" class="dtp-report">
        <span class="dtp-report-label dtp-report--rec">建议</span>
        <p v-for="(r, idx) in report.recommendations" :key="idx" class="dtp-report-item">{{ r }}</p>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import UiIcon from '../ui/UiIcon.vue'
import { computed, onMounted, ref } from 'vue'
import { getKnowledgeNodes, loadNodes } from '../../modules/knowledge'
import { useDecisionTree } from '../../modules/knowledge'
import { getDecisionAnalysisStore } from '../../modules/knowledge'
import type { DecisionTreeNode, DecisionTreeNodeType, DecisionTreeStats, DecisionAnalysisReport } from '../../modules/knowledge'

const store = getDecisionAnalysisStore()
const api = useDecisionTree()

// 真源统一：从 useKnowledgeTower 单例读 hf:knowledge（不再读孤儿库 hf:knowledge_nodes）。
// setup 期主动 load，computed 保持响应式，避免单例未 load 时读到空数组。
loadNodes()
const trees = store.trees
const nodes = computed(() => getKnowledgeNodes())

const newName = ref('')
const currentId = ref<string | null>(null)
const current = computed(() => trees.value.find(t => t.id === currentId.value) ?? null)

const addingTo = ref<string | null>(null)
const addLabel = ref('')
const addType = ref<DecisionTreeNodeType>('outcome')
const addValue = ref('5')
const addProb = ref('0.5')

const stats = ref<DecisionTreeStats | null>(null)
const report = ref<DecisionAnalysisReport | null>(null)

const totalNodes = computed(() => trees.value.reduce((s, t) => s + t.nodes.size, 0))
const bestEv = computed(() => {
  if (trees.value.length === 0) return '—'
  let best = -Infinity
  for (const t of trees.value) {
    const v = api.calculateExpectedValue(t, t.rootId)
    if (v > best) best = v
  }
  return best === -Infinity ? '—' : String(Math.round(best * 100) / 100)
})

interface FlatNode { node: DecisionTreeNode; depth: number }
const flatNodes = computed<FlatNode[]>(() => {
  const tree = current.value
  if (!tree) return []
  const nodes = tree.nodes
  const rootId = tree.rootId
  const result: FlatNode[] = []
  function walk(id: string, depth: number) {
    const n = nodes.get(id)
    if (!n) return
    result.push({ node: n, depth })
    for (const c of n.childrenIds) walk(c, depth + 1)
  }
  walk(rootId, 0)
  return result
})

function typeColor(type: DecisionTreeNodeType) {
  const m: Record<DecisionTreeNodeType, string> = { decision: '#6b9fc4', chance: '#f0c040', outcome: '#8a9a7a' }
  return m[type]
}
function typeIcon(type: DecisionTreeNodeType) {
  const m: Record<DecisionTreeNodeType, string> = { decision: '◆', chance: '◇', outcome: '○' }
  return m[type]
}
function parentType(n: DecisionTreeNode): DecisionTreeNodeType | null {
  const t = current.value
  if (!t || !n.parentId) return null
  return t.nodes.get(n.parentId)?.type ?? null
}

function createBlank() {
  const name = newName.value.trim()
  if (!name) return
  const t = api.createTree(name)
  trees.value.push(t)
  store.saveTrees()
  currentId.value = t.id
  newName.value = ''
}

function createFromKnowledge() {
  const name = newName.value.trim() || '知识决策树'
  const t = api.buildFromKnowledge(name, nodes.value)
  trees.value.push(t)
  store.saveTrees()
  currentId.value = t.id
  newName.value = ''
}

function selectTree(id: string) {
  currentId.value = id
  stats.value = null
  report.value = null
}

function startAdd(parentId: string) {
  addingTo.value = parentId
  addLabel.value = ''
  addType.value = 'outcome'
  addValue.value = '5'
  addProb.value = '0.5'
}

function confirmAdd() {
  const t = current.value
  if (!t || !addingTo.value || !addLabel.value.trim()) return
  const opts = addType.value === 'outcome'
    ? { value: Number(addValue.value) || 0 }
    : { probability: Math.max(0, Math.min(1, Number(addProb.value) || 0)) }
  api.addChild(t, addingTo.value, addLabel.value.trim(), addType.value, opts)
  store.saveTrees()
  stats.value = null
  report.value = null
  addingTo.value = null
}

function removeNode(id: string) {
  const t = current.value
  if (!t) return
  api.removeNode(t, id)
  store.saveTrees()
  stats.value = null
  report.value = null
}

function removeTree(id: string) {
  trees.value = trees.value.filter(t => t.id !== id)
  if (currentId.value === id) currentId.value = null
  store.saveTrees()
  stats.value = null
  report.value = null
}

function runStats() {
  const t = current.value
  if (!t) return
  stats.value = api.getStats(t)
}

function runReport() {
  const t = current.value
  if (!t) return
  report.value = api.generateReport(t)
  stats.value = api.getStats(t)
}

onMounted(() => {
  store.load()
  loadNodes() // 父视图 onMounted 可能晚于本子组件，主动刷新真源
})
</script>

<style scoped>
.dtp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  width: 100%;
}
.dtp-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
}
.dtp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: var(--text-high, rgba(var(--text-primary-rgb), 0.88));
}
.dtp-sub {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6);
}
.dtp-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-sm);
}
.dtp-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-4);
}
.dtp-stat b {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-high, rgba(var(--text-primary-rgb), 0.88));
}
.dtp-stat span {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6);
}
.dtp-stat--hot b {
  color: var(--warning);
}
.dtp-block {
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: rgba(18, 14, 11, 0.5);
  border: 1px solid var(--hf-overlay-white-5);
}
.dtp-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  letter-spacing: 2px;
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6);
  margin-bottom: var(--hf-s-sm);
}
.dtp-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-3xl) var(--hf-s-lg);
  text-align: center;
}
.dtp-empty span {
  font-size: var(--hf-f-3xl);
}
.dtp-empty p {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6);
}
.dtp-create {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.dtp-input {
  flex: 1;
  min-width: 140px;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-8);
  background: var(--hf-overlay-black-8);
  color: var(--text-high, rgba(var(--text-primary-rgb), 0.88));
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
}
.dtp-input:focus {
  border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.4);
}
.dtp-input--sm {
  flex: 0 1 auto;
  min-width: 90px;
  padding: var(--hf-s-xs) var(--hf-s-sm);
}
.dtp-select {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-8);
  background: var(--hf-overlay-black-8);
  color: var(--text-high, rgba(var(--text-primary-rgb), 0.88));
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
}
.dtp-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.25);
  background: transparent;
  color: var(--accent-text, var(--accent)); /* W2: accent 3.96 on deep -> accent-text; light override below */
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.dtp-btn--primary {
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.12);
  border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.35);
}
.dtp-btn--primary:hover {
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.2);
}
.dtp-btn--danger {
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.3);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.dtp-tree-list {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}
.dtp-tree-chip {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid var(--hf-overlay-white-8);
  background: transparent;
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.dtp-tree-chip.active {
  border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.4);
  color: var(--warning);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.1);
}
.dtp-tree-count {
  font-size: var(--hf-f-micro);
  opacity: 0.6;
  margin-left: var(--hf-s-xs);
}
.dtp-tree-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.dtp-tree-name {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-high, rgba(var(--text-primary-rgb), 0.88));
}
.dtp-tree-actions {
  display: flex;
  gap: var(--hf-s-xs);
}
.dtp-tree-desc {
  margin: var(--hf-s-xs) 0 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.45);
  white-space: pre-line;
}
.dtp-nodes {
  margin-top: var(--hf-s-sm);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.dtp-node-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: var(--bg-surface);
  border-left: 2px solid var(--hf-overlay-white-7);
}
.dtp-node--decision { border-left-color: var(--accent-blue); }
.dtp-node--chance { border-left-color: var(--warning); }
.dtp-node--outcome { border-left-color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.dtp-node-type {
  font-size: var(--hf-f-xs);
}
.dtp-node-label {
  flex: 1;
  font-size: var(--hf-f-xs);
  color: var(--text-high, rgba(var(--text-primary-rgb), 0.88));
}
.dtp-node-val,
.dtp-node-prob {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5);
}
.dtp-node-add,
.dtp-node-del {
  font-size: var(--hf-f-sm);
  cursor: pointer;
  padding: 0 var(--hf-s-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.4);
}
.dtp-node-add:hover {
  color: var(--warning);
}
.dtp-node-del:hover {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.dtp-node-add:focus-visible,
.dtp-node-del:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 4px; }
.dtp-add-form {
  display: flex;
  gap: var(--hf-s-xs);
  align-items: center;
  margin: var(--hf-s-xs) 0 var(--hf-s-xs) var(--hf-s-xl);
  flex-wrap: wrap;
}
.dtp-stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(90px, 1fr));
  gap: var(--hf-s-sm);
}
.dtp-stat-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-sm);
  background: var(--bg-surface);
}
.dtp-stat-cell b {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-high, rgba(var(--text-primary-rgb), 0.88));
}
.dtp-stat-cell span {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.4);
}
.dtp-stat-cell--hot b {
  color: var(--warning);
}
.dtp-path {
  margin-top: var(--hf-s-sm);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.08);
}
.dtp-path--worst {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.08);
}
.dtp-path-label {
  display: block;
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  margin-bottom: var(--hf-s-xs);
}
.dtp-path--worst .dtp-path-label {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.dtp-path-text {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-high, rgba(var(--text-primary-rgb), 0.88));
  line-height: 1.5;
}
.dtp-path-meta {
  margin: var(--hf-s-xs) 0 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5);
}
.dtp-report-rec {
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.06);
  margin-bottom: var(--hf-s-sm);
}
.dtp-report-rec-label {
  display: block;
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: var(--warning);
  margin-bottom: var(--hf-s-xs);
}
.dtp-report {
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-1);
  margin-top: var(--hf-s-sm);
}
.dtp-report-label {
  display: block;
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  margin-bottom: var(--hf-s-xs);
}
.dtp-report--risk {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.dtp-report--rec {
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.dtp-report-item {
  margin: var(--hf-s-xxs) 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.65);
  line-height: 1.6;
}

/* W2 浅底对比度：.dtp-btn 用 var(--accent)，浅底翻为深靛 rgb(32,20,123)，
   压 rgb(145,136,117) 仅 4.13:1。浅底覆写更深藏蓝 rgb(15,9,56) ⇒ 5.3+:1；深底不动（值守恒）。
   注：.dtp-btn--primary 只改背景/描边、不设 color ⇒ 覆写基类即可覆盖变体。 */
[data-bg="light"] .dtp-btn { color: rgb(15,9,56); }

/* W2 A4 第76批：.dtp-block-label 暖墨压浅底中灰卡 rgb(132,129,125) 1.74:1；
   实测单提 α 到 1.0 仍仅 3.12（深卡暖墨上限物理无解）⇒ 浅底翻 .dtp-block 浅面 +
   label 走深墨。深底 base 不动（值守恒）。 */
[data-bg="light"] .dtp-block { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.92); }
[data-bg="light"] .dtp-block-label { color: rgba(var(--hf-ink-warm-232-221-208-rgb), 1); }

/* W2 knowledge：暖墨 α0.4/0.45 压浅底 rgb(245,243,238)/rgb(250,249,247) 仅 2.16~2.42:1；浅底提到不透明深墨。深底 base 不动。 */
[data-bg="light"] .dtp-sub,
[data-bg="light"] .dtp-stat span,
[data-bg="light"] .dtp-empty p { color: rgba(var(--hf-ink-warm-232-221-208-rgb), 1); }
</style>

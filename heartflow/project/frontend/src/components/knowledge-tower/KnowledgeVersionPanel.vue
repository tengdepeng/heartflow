<template>
  <section class="kvp" aria-label="版本留档">
    <div class="hf-panel-head kvp-head">
      <span class="hf-panel-title kvp-title">📜 版本留档</span>
      <span class="hf-panel-sub kvp-sub">节点快照 · 变更追踪 · 回滚预览</span>
    </div>

    <!-- 统计总览 -->
    <div class="kvp-stats">
      <div class="kvp-stat"><b>{{ stats.totalVersions }}</b><span>总快照</span></div>
      <div class="kvp-stat"><b>{{ stats.nodesWithVersions }}</b><span>留档节点</span></div>
      <div class="kvp-stat"><b>{{ stats.averageVersionsPerNode }}</b><span>平均每节点</span></div>
    </div>

    <!-- 空态 -->
    <div v-if="nodes.length === 0" class="kvp-empty">
      <span>🌱</span>
      <p>还没有知识节点。先在经略阁添加节点，再回来为它们留下版本。</p>
    </div>

    <!-- 节点选择 -->
    <div v-else class="kvp-block">
      <span class="kvp-block-label">选择节点</span>
      <div class="kvp-groups">
        <div v-if="versionedNodes.length" class="kvp-group">
          <span class="kvp-group-label">已有留档</span>
          <div class="kvp-chips">
            <button
              v-for="n in versionedNodes"
              :key="n.id"
              :class="['kvp-chip', { active: currentNodeId === n.id }]"
              @click="selectNode(n.id)"
            >
              {{ n.title }}
              <span class="kvp-chip-count">{{ nodeVersionCount(n.id) }}</span>
            </button>
          </div>
        </div>
        <div class="kvp-group">
          <span class="kvp-group-label">全部节点</span>
          <div class="kvp-chips">
            <button
              v-for="n in plainNodes"
              :key="n.id"
              :class="['kvp-chip', { active: currentNodeId === n.id }]"
              @click="selectNode(n.id)"
            >
              {{ n.title }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 选中节点 -->
    <div v-if="currentNode" class="kvp-block">
      <div class="kvp-node-head">
        <span class="kvp-node-title">{{ currentNode.title }}</span>
        <button class="hf-btn" @click="captureSnapshot">⧉ 捕获快照</button>
      </div>
      <p v-if="captureHint" class="kvp-hint">{{ captureHint }}</p>

      <div v-if="versionsOfNode.length === 0" class="kvp-sub-empty">
        这个节点还没有留档，点「捕获快照」留下第 1 个版本。
      </div>

      <div v-else class="kvp-versions">
        <article
          v-for="v in versionsOfNode"
          :key="v.id"
          :class="['kvp-version', { open: expandedId === v.id }]"
        >
          <div class="kvp-version-head" role="button" tabindex="0" :aria-expanded="expandedId === v.id" :aria-label="'展开/收起版本 v' + v.version" @click="toggleExpand(v.id)" @keydown.enter.prevent="toggleExpand(v.id)" @keydown.space.prevent="toggleExpand(v.id)">
            <span class="kvp-version-num">v{{ v.version }}</span>
            <span class="kvp-version-type" :style="{ color: typeColor(v.changeType) }">{{ typeLabel(v.changeType) }}</span>
            <span class="kvp-version-desc">{{ v.changeDescription }}</span>
            <span class="kvp-version-date">{{ fmtDate(v.changedAt) }}</span>
            <span class="kvp-version-caret">{{ expandedId === v.id ? '▾' : '▸' }}</span>
          </div>

          <!-- 展开详情 -->
          <div v-if="expandedId === v.id" class="kvp-version-detail">
            <div class="kvp-snapshot">
              <div class="kvp-snapshot-title">{{ v.title }}</div>
              <p class="kvp-snapshot-desc">{{ v.desc || '（无描述）' }}</p>
              <div v-if="v.tags.length" class="kvp-snapshot-tags">
                <span v-for="t in v.tags" :key="t" class="kvp-snapshot-tag">{{ t }}</span>
              </div>
            </div>

            <!-- 与上一版本对比 -->
            <div v-if="diffSummary" class="kvp-diff">
              <span class="kvp-diff-label">与 v{{ diffSummary.fromVersion }} 对比</span>
              <div class="kvp-diff-fields">
                <span v-for="f in diffFields" :key="f.key" :class="['kvp-diff-field', { changed: f.changed }]">
                  {{ f.label }}{{ f.changed ? ' ✦' : '' }}
                </span>
              </div>
              <p class="kvp-diff-summary">{{ diffSummary.summary }}</p>
            </div>

            <!-- 回滚预览 -->
            <div class="kvp-rollback">
              <button class="hf-btn kvp-btn--rollback" @click="previewRollback(v)">↩ 回滚到此版本</button>
              <p v-if="rollbackPreview && rollbackPreview.versionId === v.id" class="kvp-rollback-preview">
                将恢复标题「{{ rollbackPreview.title }}」、描述与 {{ rollbackPreview.tags.length }} 个标签（分类保持不变）
              </p>
            </div>
          </div>
        </article>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { getKnowledgeNodes, loadNodes } from '../../modules/knowledge'
import { useVersionManager } from '../../modules/knowledge'
import type { KnowledgeNode, KnowledgeVersion } from '../../modules/knowledge'

const api = useVersionManager()

// 统一读真源 hf:knowledge（不再读孤儿库）；setup 期主动 load，computed 保持响应式。
loadNodes()
const nodes = computed<KnowledgeNode[]>(() => getKnowledgeNodes())
const stats = computed(() => api.getVersionStats())

const versionedNodes = computed(() =>
  nodes.value.filter(n => api.getVersions(n.id).length > 0),
)
const plainNodes = computed(() =>
  nodes.value.filter(n => api.getVersions(n.id).length === 0),
)

const currentNodeId = ref('')
const currentNode = computed<KnowledgeNode | null>(
  () => nodes.value.find(n => n.id === currentNodeId.value) ?? null,
)
const versionsOfNode = computed(() =>
  currentNode.value ? api.getVersions(currentNode.value.id) : [],
)

function nodeVersionCount(nodeId: string): number {
  return api.getVersions(nodeId).length
}

function selectNode(id: string) {
  currentNodeId.value = id
  expandedId.value = ''
  diffSummary.value = null
  captureHint.value = ''
}

// 自动选中首篇已有留档的节点
onMounted(() => {
  api.loadVersions()
  if (!currentNodeId.value && versionedNodes.value.length > 0) {
    currentNodeId.value = versionedNodes.value[0].id
  }
})

// ---- 捕获快照 ----
const captureHint = ref('')
function captureSnapshot() {
  if (!currentNode.value) return
  const v = api.createVersion(currentNode.value, 'update', '手动留档')
  captureHint.value = `已捕获 v${v.version}`
}

// ---- 展开 / 对比 ----
const expandedId = ref('')
const diffSummary = ref<{ fromVersion: number; toVersion: number; summary: string } | null>(null)

const TYPE_LABEL: Record<KnowledgeVersion['changeType'], string> = {
  create: '创建',
  update: '更新',
  major_update: '重大更新',
  merge: '合并',
  split: '拆分',
}

const TYPE_COLOR: Record<KnowledgeVersion['changeType'], string> = {
  create: '#8a9a7a',
  update: '#f0c060',
  major_update: '#c46a5a',
  merge: '#6b9fc4',
  split: '#a07c8c',
}

function typeLabel(t: KnowledgeVersion['changeType']): string {
  return TYPE_LABEL[t] ?? t
}

function typeColor(t: KnowledgeVersion['changeType']): string {
  return TYPE_COLOR[t] ?? '#f0c060'
}

function toggleExpand(versionId: string) {
  if (expandedId.value === versionId) {
    expandedId.value = ''
    diffSummary.value = null
    return
  }
  expandedId.value = versionId
  rollbackPreview.value = null
  if (!currentNode.value) return
  const versions = api.getVersions(currentNode.value.id)
  const idx = versions.findIndex(v => v.id === versionId)
  if (idx < 0) return
  const prev = versions[idx + 1] // getVersions 按版本降序
  if (prev) {
    const d = api.compareVersions(prev.id, versionId)
    diffSummary.value = d
      ? { fromVersion: d.fromVersion, toVersion: d.toVersion, summary: d.summary }
      : null
  } else {
    diffSummary.value = null
  }
}

const diffFields = computed(() => {
  const d = diffSummary.value
  if (!d) return []
  // 通过重新对比获取字段级变更
  if (!currentNode.value) return []
  const versions = api.getVersions(currentNode.value.id)
  const cur = versions.find(v => v.version === d.toVersion)
  const prev = versions.find(v => v.version === d.fromVersion)
  if (!cur || !prev) return []
  const full = api.compareVersions(prev.id, cur.id)
  if (!full) return []
  return [
    { key: 'title', label: '标题', changed: full.titleChanged },
    { key: 'desc', label: '描述', changed: full.descChanged },
    { key: 'tags', label: '标签', changed: full.tagsChanged },
    { key: 'category', label: '分类', changed: full.categoryChanged },
  ]
})

// ---- 回滚预览 ----
const rollbackPreview = ref<{ versionId: string; title: string; desc: string; tags: string[] } | null>(null)

function previewRollback(v: KnowledgeVersion) {
  if (!currentNode.value) return
  const result = api.rollbackToVersion(v.id, currentNode.value)
  if (result) {
    rollbackPreview.value = {
      versionId: v.id,
      title: result.restoredNode.title ?? '',
      desc: result.restoredNode.desc ?? '',
      tags: result.restoredNode.tags ?? [],
    }
    // 回滚会生成一条「回滚到版本 X」的新版本，刷新当前列表
    expandedId.value = ''
    diffSummary.value = null
    captureHint.value = `已回滚到 v${v.version}，并生成一条回滚记录。`
  }
}

// ---- 格式化 ----
function fmtDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
</script>

<style scoped>
.kvp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  width: 100%;
}

.kvp-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
}

.kvp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: var(--text-high, rgba(var(--text-primary-rgb), 0.88));
}

.kvp-sub {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.55);
}

.kvp-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-sm);
}

.kvp-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-4);
}

.kvp-stat b {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-high, rgba(var(--text-primary-rgb), 0.88));
}

.kvp-stat span {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.55);
}

.kvp-block {
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-1);
  border: 1px solid var(--hf-overlay-white-4);
}

.kvp-block-label {
  font-size: var(--hf-f-xs);
  letter-spacing: 2px;
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.45);
  margin-bottom: var(--hf-s-sm);
  display: block;
}

.kvp-empty,
.kvp-sub-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-2xl) 0;
  text-align: center;
}

.kvp-empty span { font-size: var(--hf-f-3xl); }
.kvp-empty p,
.kvp-sub-empty {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.55);
  margin: 0;
  line-height: 1.6;
}

.kvp-groups {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.kvp-group { display: flex; flex-direction: column; gap: var(--hf-s-xs); }

.kvp-group-label {
  font-size: var(--hf-f-micro);
  letter-spacing: 1px;
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.52);
}

.kvp-chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}

.kvp-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-lg);
  border: 1px solid var(--hf-overlay-white-7);
  background: transparent;
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.55);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.kvp-chip:hover {
  color: var(--text-high, rgba(var(--text-primary-rgb), 0.88));
  border-color: rgba(var(--hf-white-rgb), 0.25);
}

.kvp-chip.active {
  background: rgba(240, 192, 96, 0.12);
  border-color: rgba(240, 192, 96, 0.35);
  color: #f0c060;
}

.kvp-chip-count {
  font-size: var(--hf-f-micro);
  padding: 0 var(--hf-s-xs);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-6);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6);
}

.kvp-node-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}

.kvp-node-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--text-high, rgba(var(--text-primary-rgb), 0.88));
}

.kvp-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid rgba(var(--warning-rgb), .3);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--warning-rgb), .08);
  color: var(--warning);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.kvp-btn:hover { background: rgba(var(--warning-rgb), .16); }

.kvp-btn--rollback { border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.35); color: rgb(var(--hf-ink-warm-196-106-90-rgb)); background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.06); }
.kvp-btn--rollback:hover { background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.14); }

.kvp-hint {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.45);
  margin: 0 0 var(--hf-s-sm);
}

.kvp-versions {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-sm);
}

.kvp-version {
  border: 1px solid var(--hf-overlay-white-5);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-1);
  overflow: hidden;
}

.kvp-version.open { border-color: rgba(240, 192, 96, 0.25); }

.kvp-version-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  cursor: pointer;
}
.kvp-version-head:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: var(--hf-r-md); }

.kvp-version-num {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: #f0c060;
  flex: 0 0 auto;
}

.kvp-version-type {
  font-size: var(--hf-f-micro);
  flex: 0 0 auto;
}

.kvp-version-desc {
  flex: 1;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.kvp-version-date {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.52);
  flex: 0 0 auto;
}

.kvp-version-caret {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.4);
  flex: 0 0 auto;
}

.kvp-version-detail {
  padding: var(--hf-s-sm);
  border-top: 1px solid var(--hf-overlay-white-3);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.kvp-snapshot {
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: var(--bg-surface);
  border: 1px dashed rgba(240, 192, 96, 0.2);
}

.kvp-snapshot-title {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.75);
  margin-bottom: var(--hf-s-xs);
}

.kvp-snapshot-desc {
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5);
  white-space: pre-wrap;
  word-break: break-word;
  margin: 0 0 var(--hf-s-xs);
}

.kvp-snapshot-tags { display: flex; gap: var(--hf-s-xs); flex-wrap: wrap; }

.kvp-snapshot-tag {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: var(--hf-overlay-white-4);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.55);
}

.kvp-diff { display: flex; flex-direction: column; gap: var(--hf-s-xs); }

.kvp-diff-label {
  font-size: var(--hf-f-micro);
  letter-spacing: 1px;
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.55);
}

.kvp-diff-fields {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}

.kvp-diff-field {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: var(--hf-overlay-white-2);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.4);
}

.kvp-diff-field.changed {
  background: rgba(240, 192, 96, 0.12);
  color: #f0c060;
}

.kvp-diff-summary {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.55);
  margin: 0;
}

.kvp-rollback { display: flex; flex-direction: column; gap: var(--hf-s-xs); }

.kvp-rollback-preview {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.8);
  margin: 0;
  line-height: 1.5;
}

/* W2 knowledge：暖墨 α0.55 压浅底仅 2.19~3.14:1；浅底提到不透明深墨。深底 base 不动。 */
[data-bg="light"] .kvp-sub,
[data-bg="light"] .kvp-stat span,
[data-bg="light"] .kvp-empty p,
[data-bg="light"] .kvp-sub-empty { color: rgba(var(--hf-ink-warm-232-221-208-rgb), 1); }
</style>
<template>
  <section class="cep-panel">
    <div class="hf-panel-head cep-header">
      <h4 class="hf-panel-title cep-title">⚖ 立法厅 · 用户条款</h4>
      <span class="hf-panel-sub cep-subtitle">宪法体系补全 · 条款增删改 · 修订工作流 · 冲突检测</span>
    </div>

    <!-- 统计概览 -->
    <div class="cep-stats">
      <div class="cep-stat">
        <span class="cep-stat-num">{{ stats.total }}</span>
        <span class="cep-stat-label">条款总数</span>
      </div>
      <div class="cep-stat">
        <span class="cep-stat-num">{{ stats.byType.user }}</span>
        <span class="cep-stat-label">用户条款</span>
      </div>
      <div class="cep-stat">
        <span class="cep-stat-num">{{ stats.totalAmendments }}</span>
        <span class="cep-stat-label">修订案</span>
      </div>
      <div class="cep-stat">
        <span class="cep-stat-num">{{ stats.unresolvedConflicts }}</span>
        <span class="cep-stat-label">未决冲突</span>
      </div>
      <div class="cep-stat">
        <span class="cep-stat-num cep-health" :class="`h-${report.health}`">{{ healthLabel }}</span>
        <span class="cep-stat-label">宪法健康</span>
      </div>
    </div>

    <!-- 选项卡 -->
    <div class="cep-tabs">
      <button
        v-for="t in tabs"
        :key="t.key"
        :class="['cep-tab', { active: activeTab === t.key }]"
        @click="activeTab = t.key"
      >{{ t.label }}</button>
    </div>

    <!-- ===== 条款 ===== -->
    <div v-if="activeTab === 'clauses'" class="cep-section">
      <form class="cep-add-form" @submit.prevent="handleAddClause">
        <div class="cep-form-row">
          <input v-model="form.number" class="cep-input cep-input-sm" placeholder="编号(如 6.1)" />
          <input v-model="form.title" class="cep-input" placeholder="条款标题" required />
        </div>
        <textarea v-model="form.content" class="cep-textarea" rows="2" placeholder="条款正文…" required></textarea>
        <div class="cep-form-row">
          <select v-model="form.severity" class="cep-input cep-input-sm">
            <option value="constitutional">宪法级</option>
            <option value="statutory">法律级</option>
            <option value="regulatory">规章级</option>
            <option value="guideline">指引级</option>
          </select>
          <input v-model="form.chapter" class="cep-input cep-input-sm" placeholder="章节(如 用户条款)" />
          <input v-model="form.tagsText" class="cep-input cep-input-sm" placeholder="标签(逗号分隔)" />
          <button class="hf-btn hf-btn--primary" type="submit">新增条款</button>
        </div>
      </form>

      <div v-if="clauses.length === 0" class="cep-empty">暂无条款</div>
      <div v-for="chapter in chapters" :key="chapter" class="cep-chapter">
        <div class="cep-chapter-head">
          <span class="cep-chapter-name">{{ chapter }}</span>
          <span class="cep-chapter-count">{{ clausesByChapter(chapter).length }} 条</span>
        </div>
        <div
          v-for="clause in clausesByChapter(chapter)"
          :key="clause.id"
          class="cep-clause"
          :class="{ 'is-system': isKernel(clause), 'is-repealed': clause.status === 'repealed' }"
        >
          <div class="cep-clause-head">
            <span class="cep-clause-number">第{{ clause.number }}条</span>
            <span class="cep-clause-status" :class="`st-${clause.status}`">{{ statusLabel(clause.status) }}</span>
            <span class="cep-clause-severity" :class="`sv-${clause.severity}`">{{ severityLabel(clause.severity) }}</span>
            <span v-if="isKernel(clause)" class="cep-clause-system">内核</span>
            <div class="cep-clause-actions">
              <button v-if="!isKernel(clause)" class="hf-btn hf-btn--sm" @click="startEdit(clause)">编辑</button>
              <button
                v-if="!isKernel(clause) && clause.status !== 'repealed'"
                class="hf-btn hf-btn--sm cep-btn-warn"
                @click="handleRepeal(clause.id)"
              >废止</button>
              <button v-if="!isKernel(clause)" class="hf-btn hf-btn--danger" @click="handleRemove(clause.id)">删除</button>
            </div>
          </div>
          <div class="cep-clause-title">{{ clause.title }}</div>
          <p class="cep-clause-content">{{ clause.content }}</p>
          <div v-if="editingId === clause.id" class="cep-edit-form">
            <input v-model="editForm.title" class="cep-input" placeholder="标题" />
            <textarea v-model="editForm.content" class="cep-textarea" rows="2"></textarea>
            <div class="cep-form-row">
              <button class="hf-btn hf-btn--primary" @click="saveEdit(clause.id)">保存</button>
              <button class="hf-btn" @click="editingId = null">取消</button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ===== 修订 ===== -->
    <div v-if="activeTab === 'amendments'" class="cep-section">
      <form class="cep-add-form" @submit.prevent="handleCreateAmendment">
        <div class="cep-form-row">
          <input v-model="amForm.title" class="cep-input" placeholder="修订案标题" required />
        </div>
        <textarea v-model="amForm.description" class="cep-textarea" rows="2" placeholder="修订描述…"></textarea>
        <div class="cep-form-row">
          <select v-model="amForm.clauseNumber" class="cep-input cep-input-sm">
            <option v-for="c in clauses" :key="c.id" :value="c.number">第{{ c.number }}条 · {{ c.title }}</option>
          </select>
          <select v-model="amForm.changeType" class="cep-input cep-input-sm">
            <option value="modify">修改</option>
            <option value="repeal">废止</option>
            <option value="add">新增</option>
          </select>
          <button class="hf-btn hf-btn--primary" type="submit">发起修订</button>
        </div>
        <textarea
          v-if="amForm.changeType !== 'repeal'"
          v-model="amForm.newContent"
          class="cep-textarea"
          rows="2"
          placeholder="新条款内容…"
        ></textarea>
      </form>

      <div v-if="amendments.length === 0" class="cep-empty">暂无修订案</div>
      <div v-for="am in amendments" :key="am.id" class="cep-amendment">
        <div class="cep-amendment-head">
          <span class="cep-amendment-title">{{ am.title }}</span>
          <span class="cep-amendment-status" :class="`st-${am.status}`">{{ amendmentStatusLabel(am.status) }}</span>
        </div>
        <p class="cep-amendment-desc">{{ am.description }}</p>
        <div class="cep-amendment-meta">
          <span>涉及：{{ am.targetClauseNumbers.join('、') }}</span>
          <span>提议者：{{ am.proposer }}</span>
        </div>
        <div class="cep-amendment-actions">
          <button v-if="am.status === 'draft'" class="hf-btn hf-btn--sm" @click="handleSubmitAmendment(am.id)">提交</button>
          <button
            v-if="am.status === 'proposed' || am.status === 'under_review'"
            class="hf-btn hf-btn--primary"
            @click="handleReview(am.id, 'approve')"
          >通过</button>
          <button
            v-if="am.status === 'proposed' || am.status === 'under_review'"
            class="hf-btn hf-btn--danger"
            @click="handleReview(am.id, 'reject')"
          >驳回</button>
          <button v-if="am.status === 'approved'" class="hf-btn hf-btn--primary" @click="handleEnact(am.id)">生效</button>
        </div>
      </div>
    </div>

    <!-- ===== 冲突 ===== -->
    <div v-if="activeTab === 'conflicts'" class="cep-section">
      <div v-if="unresolvedConflicts.length === 0" class="cep-empty cep-empty-ok">✓ 暂无未决冲突</div>
      <div v-for="conflict in unresolvedConflicts" :key="conflict.id" class="cep-conflict">
        <div class="cep-conflict-head">
          <span class="cep-conflict-type" :class="`ct-${conflict.type}`">{{ conflictTypeLabel(conflict.type) }}</span>
          <span class="cep-conflict-severity" :class="`cs-${conflict.severity}`">{{ conflictSeverityLabel(conflict.severity) }}</span>
          <button class="hf-btn hf-btn--primary" @click="handleResolve(conflict.id)">标记已解决</button>
        </div>
        <p class="cep-conflict-desc">{{ conflict.description }}</p>
        <p class="cep-conflict-suggestion">建议：{{ conflict.suggestion }}</p>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useClauseEditor, KERNEL_CLAUSE_NUMBERS } from '../modules/constitution/clause-editor'
import type { Clause, ClauseSeverity } from '../modules/constitution/clause-editor'

const {
  clauses,
  amendments,
  conflicts,
  addClause,
  updateClause,
  repealClause,
  removeClause,
  createAmendment,
  submitAmendment,
  reviewAmendment,
  approveAmendment,
  rejectAmendment,
  enactAmendment,
  resolveConflict,
  getClauseStats,
  generateClauseReport,
} = useClauseEditor()

const activeTab = ref<'clauses' | 'amendments' | 'conflicts'>('clauses')
const tabs: { key: 'clauses' | 'amendments' | 'conflicts'; label: string }[] = [
  { key: 'clauses', label: '条款' },
  { key: 'amendments', label: '修订' },
  { key: 'conflicts', label: '冲突' },
]

const stats = computed(() => getClauseStats())
const report = computed(() => generateClauseReport())
const healthLabel = computed(
  () => ({ healthy: '健康', caution: '谨慎', warning: '警示', critical: '危急' })[report.value.health],
)
const unresolvedConflicts = computed(() => conflicts.value.filter((c) => !c.resolved))

// ---- 条款表单 ----
const form = ref({
  number: '',
  title: '',
  content: '',
  severity: 'statutory' as ClauseSeverity,
  chapter: '用户条款',
  tagsText: '',
})

function handleAddClause() {
  if (!form.value.title.trim() || !form.value.content.trim()) return
  addClause(
    form.value.number.trim() || `U${clauses.value.length + 1}`,
    form.value.title.trim(),
    form.value.content.trim(),
    'user',
    form.value.severity,
    form.value.chapter.trim() || '用户条款',
    form.value.tagsText.split(/[,，]/).map((s) => s.trim()).filter(Boolean),
  )
  form.value = { number: '', title: '', content: '', severity: 'statutory', chapter: '用户条款', tagsText: '' }
}

// ---- 章节分组 ----
const chapters = computed(() => [...new Set(clauses.value.map((c) => c.chapter))])
function clausesByChapter(chapter: string): Clause[] {
  return clauses.value.filter((c) => c.chapter === chapter).sort((a, b) => a.order - b.order)
}

/**
 * 是否内核条款（不可编辑 / 删除）。
 *
 * ⚠️ 判据必须与引擎 `clause-editor.ts` 的保护逻辑**同源**：
 * 引擎的 `updateClause` / `removeClause` 都以 `KERNEL_CLAUSE_NUMBERS`（编号 1-2）为准。
 * 若这里改用 `type === 'core' && severity === 'constitutional'` 自成一套，
 * 就会出现「界面允许点编辑、引擎静默拒绝」的口径分裂（用户点了没反应也不知道原因），
 * 反之也可能把引擎保护不了的条款误标成内核。故直接复用同一常量。
 */
function isKernel(c: Clause): boolean {
  return KERNEL_CLAUSE_NUMBERS.has(c.number)
}

// ---- 编辑 ----
const editingId = ref<string | null>(null)
const editForm = ref({ title: '', content: '' })

function startEdit(c: Clause) {
  editingId.value = c.id
  editForm.value = { title: c.title, content: c.content }
}

function saveEdit(id: string) {
  updateClause(id, { title: editForm.value.title.trim(), content: editForm.value.content.trim() })
  editingId.value = null
}

function handleRepeal(id: string) {
  repealClause(id)
}

function handleRemove(id: string) {
  removeClause(id)
}

// ---- 修订 ----
const amForm = ref({
  title: '',
  description: '',
  clauseNumber: '',
  changeType: 'modify' as 'modify' | 'repeal' | 'add',
  newContent: '',
})

function handleCreateAmendment() {
  if (!amForm.value.title.trim()) return
  createAmendment(
    amForm.value.title.trim(),
    amForm.value.description.trim(),
    'user',
    [
      {
        clauseNumber: amForm.value.clauseNumber,
        changeType: amForm.value.changeType,
        newContent: amForm.value.newContent.trim(),
        rationale: amForm.value.description.trim() || '用户发起修订',
      },
    ],
  )
  amForm.value = { title: '', description: '', clauseNumber: '', changeType: 'modify', newContent: '' }
}

function handleSubmitAmendment(id: string) {
  submitAmendment(id)
}

function handleReview(id: string, opinion: 'approve' | 'reject') {
  reviewAmendment(id, 'user', opinion, opinion === 'approve' ? '同意' : '驳回')
  if (opinion === 'approve') approveAmendment(id)
  else rejectAmendment(id)
}

function handleEnact(id: string) {
  enactAmendment(id)
}

// ---- 冲突 ----
function handleResolve(id: string) {
  resolveConflict(id)
}

// ---- 标签映射 ----
const statusLabels: Record<string, string> = {
  draft: '草稿', proposed: '已提议', review: '评审中', approved: '已批准',
  enacted: '已生效', repealed: '已废止', amended: '已修订',
}
function statusLabel(s: string): string {
  return statusLabels[s] ?? s
}

const severityLabels: Record<string, string> = {
  constitutional: '宪法级', statutory: '法律级', regulatory: '规章级', guideline: '指引级',
}
function severityLabel(s: string): string {
  return severityLabels[s] ?? s
}

const amendmentStatusLabels: Record<string, string> = {
  draft: '草稿', proposed: '已提议', under_review: '评审中', approved: '已批准',
  rejected: '已驳回', enacted: '已生效',
}
function amendmentStatusLabel(s: string): string {
  return amendmentStatusLabels[s] ?? s
}

const conflictTypeLabels: Record<string, string> = {
  contradiction: '矛盾', overlap: '重叠', tension: '张力', precedence: '优先级',
}
function conflictTypeLabel(s: string): string {
  return conflictTypeLabels[s] ?? s
}

const conflictSeverityLabels: Record<string, string> = {
  critical: '严重', major: '重要', minor: '轻微',
}
function conflictSeverityLabel(s: string): string {
  return conflictSeverityLabels[s] ?? s
}
</script>

<style scoped>
.cep-panel {
  margin-top: var(--hf-s-4xl);
  padding: var(--hf-s-xl) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  border: 1px solid rgba(var(--accent-rgb), 0.14);
  background: rgba(var(--bg-card-rgb), 0.35);
}

.cep-header {
  margin-bottom: var(--hf-s-lg);
}

.cep-title {
  margin: 0 0 var(--hf-s-xs);
  font-size: var(--hf-f-md);
  font-weight: 600;
  color: var(--w2-cep-title-fg, var(--accent-text));
  font-family: var(--font-heading-zh);
  letter-spacing: 1px;
}

.cep-subtitle {
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.6);
}

/* ---- 统计 ---- */
.cep-stats {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-lg);
}

.cep-stat {
  flex: 1;
  min-width: 90px;
  padding: var(--hf-s-md) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.05);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  text-align: center;
}

.cep-stat-num {
  display: block;
  font-size: var(--hf-f-xl);
  font-weight: 600;
  color: var(--w2-cep-stat-num-fg, var(--accent-text));
  font-variant-numeric: tabular-nums;
}

.cep-stat-label {
  display: block;
  margin-top: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.6);
}

.cep-health.h-healthy { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.cep-health.h-caution { color: #d4b464; }
.cep-health.h-warning { color: #c87864; }
.cep-health.h-critical { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }

/* ---- 选项卡 ---- */
.cep-tabs {
  display: flex;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-lg);
  border-bottom: 1px solid rgba(var(--accent-rgb), 0.1);
}

.cep-tab {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border: none;
  background: transparent;
  color: rgba(var(--text-primary-rgb), 0.6);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  border-bottom: 2px solid transparent;
  transition: all 0.2s;
}

.cep-tab:hover {
  color: var(--w2-cep-tab-hover-fg, var(--accent-text));
}

.cep-tab.active {
  color: var(--w2-cep-tab-active-fg, var(--accent-text));
  border-bottom-color: var(--accent);
}

/* ---- 表单 ---- */
.cep-add-form {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-xl);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.04);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
}

.cep-form-row {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
  align-items: center;
}

.cep-input,
.cep-textarea {
  font-family: inherit;
  font-size: var(--hf-f-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  border-radius: var(--hf-r-sm);
  background: var(--card-bg);
  color: var(--text-primary);
  outline: none;
  transition: border-color 0.2s;
  box-sizing: border-box;
}

.cep-input:focus,
.cep-textarea:focus {
  border-color: var(--accent);
}

.cep-input { flex: 1; min-width: 120px;
}
.cep-input-sm { flex: 0 1 auto; min-width: 90px;
}
.cep-textarea { width: 100%; resize: vertical; }

/* ---- 按钮 ---- */
.cep-btn {
  font-family: inherit;
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: rgba(var(--text-primary-rgb), 0.7);
  cursor: pointer;
  transition: all 0.2s;
}

.cep-btn:hover {
  border-color: rgba(var(--accent-rgb), 0.35);
  color: var(--w2-cep-btn-hover-fg, var(--accent-text));
}

.cep-btn-primary {
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--w2-cep-btn-primary-fg, var(--accent-text));
  border-color: rgba(var(--accent-rgb), 0.25);
}

.cep-btn-primary:hover {
  background: rgba(var(--accent-rgb), 0.2);
}

.cep-btn-warn {
  color: var(--warning);
  border-color: rgba(var(--warning-rgb), .25);
}

.cep-btn-warn:hover {
  background: rgba(var(--warning-rgb), .12);
  color: var(--warning);
}

.cep-btn-danger {
  color: var(--danger);
  border-color: rgba(var(--danger-rgb), .25);
}

.cep-btn-danger:hover {
  background: rgba(var(--danger-rgb), .12);
  color: var(--danger);
}

.cep-btn-sm {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);

  min-height: var(--hf-ctrl-mini);
}

/* ---- 章节 ---- */
.cep-chapter {
  margin-bottom: var(--hf-s-lg);
}

.cep-chapter-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--hf-s-sm);
}

.cep-chapter-name {
  font-size: var(--hf-f-sm);
  font-weight: 600;
  color: var(--text-primary);
  font-family: var(--font-heading-zh);
}

.cep-chapter-count {
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.6);
}

/* ---- 条款卡片 ---- */
.cep-clause {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb), 0.3);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  margin-bottom: var(--hf-s-sm);
  transition: all 0.2s;
}

.cep-clause:hover {
  border-color: rgba(var(--accent-rgb), 0.18);
}

.cep-clause.is-system {
  background: rgba(212, 180, 100, 0.04);
  border-color: rgba(212, 180, 100, 0.12);
}

.cep-clause.is-repealed {
  opacity: 0.45;
}

.cep-clause-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.cep-clause-number {
  font-size: var(--hf-f-sm);
  font-weight: 600;
  color: var(--w2-cep-clause-number-fg, var(--accent-text));
  font-family: var(--font-heading-zh);
}

.cep-clause-status,
.cep-clause-severity {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  letter-spacing: 0.3px;
}

.cep-clause-status.st-draft { background: rgba(180, 180, 190, 0.12); color: #9a9aa6; }
.cep-clause-status.st-enacted { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.14); color: #9bab89; }
.cep-clause-status.st-repealed { background: rgba(200, 120, 100, 0.14); color: #c87864; }
.cep-clause-status.st-proposed { background: rgba(212, 180, 100, 0.14); color: #d4b464; }

.cep-clause-severity.sv-constitutional { background: rgba(212, 180, 100, 0.12); color: #d4b464; }
.cep-clause-severity.sv-statutory { background: rgba(var(--accent-rgb), 0.1); color: var(--w2-cep-sev-statutory-fg, var(--accent-text)); }
.cep-clause-severity.sv-regulatory { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.12); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.cep-clause-severity.sv-guideline { background: rgba(180, 180, 190, 0.1); color: #9a9aa6; }

.cep-clause-system {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(212, 180, 100, 0.12);
  color: #d4b464;
  border: 1px solid rgba(212, 180, 100, 0.2);
}

.cep-clause-actions {
  margin-left: auto;
  display: flex;
  gap: var(--hf-s-xs);
}

.cep-clause-title {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-base);
  font-weight: 600;
  color: var(--text-primary);
  font-family: var(--font-heading-zh);
}

.cep-clause-content {
  margin: var(--hf-s-xs) 0 0;
  font-size: var(--hf-f-sm);
  line-height: 1.7;
  color: rgba(var(--text-primary-rgb), 0.75);
}

.cep-edit-form {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-sm);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.04);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
}

/* ---- 修订案 ---- */
.cep-amendment {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb), 0.3);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  margin-bottom: var(--hf-s-sm);
}

.cep-amendment-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.cep-amendment-title {
  font-size: var(--hf-f-base);
  font-weight: 500;
  color: var(--text-primary);
}

.cep-amendment-status {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  letter-spacing: 0.3px;
}

.cep-amendment-status.st-draft { background: rgba(180, 180, 190, 0.12); color: #9a9aa6; }
.cep-amendment-status.st-proposed { background: rgba(212, 180, 100, 0.14); color: #d4b464; }
.cep-amendment-status.st-under_review { background: rgba(var(--accent-rgb), 0.1); color: var(--accent); }
.cep-amendment-status.st-approved { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.14); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.cep-amendment-status.st-rejected { background: rgba(200, 120, 100, 0.14); color: #c87864; }
.cep-amendment-status.st-enacted { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.14); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }

.cep-amendment-desc {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: rgba(var(--text-primary-rgb), 0.65);
}

.cep-amendment-meta {
  display: flex;
  gap: var(--hf-s-md);
  margin-top: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.45);
}

.cep-amendment-actions {
  display: flex;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-sm);
}

/* ---- 冲突 ---- */
.cep-conflict {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(200, 120, 100, 0.04);
  border: 1px solid rgba(200, 120, 100, 0.12);
  margin-bottom: var(--hf-s-sm);
}

.cep-conflict-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.cep-conflict-type,
.cep-conflict-severity {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  letter-spacing: 0.3px;
}

.cep-conflict-type.ct-contradiction { background: rgba(200, 120, 100, 0.14); color: #c87864; }
.cep-conflict-type.ct-overlap { background: rgba(212, 180, 100, 0.14); color: #d4b464; }
.cep-conflict-type.ct-tension { background: rgba(var(--accent-rgb), 0.1); color: var(--accent); }

.cep-conflict-severity.cs-critical { background: rgba(200, 120, 100, 0.16); color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.cep-conflict-severity.cs-major { background: rgba(212, 180, 100, 0.14); color: #d4b464; }
.cep-conflict-severity.cs-minor { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.12); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }

.cep-conflict-desc {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-sm);
  line-height: 1.6;
  color: rgba(var(--text-primary-rgb), 0.75);
}

.cep-conflict-suggestion {
  margin: var(--hf-s-xs) 0 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.5);
}

/* ---- 空状态 ---- */
.cep-empty {
  text-align: center;
  padding: var(--hf-s-2xl) var(--hf-s-md);
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.4);
  border: 1px dashed rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-md);
}

.cep-empty-ok {
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2);
}

@media (max-width: 639px) {
  .cep-stats {
    gap: var(--hf-s-xs);
  }
  .cep-stat {
    min-width: 70px;
}
}

/* W2 浅底对比度：.cep-clause-number 用 var(--accent)，浅底翻为深靛 rgb(32,20,123)，
   压中灰底 rgb(137,136,136) 仅 4.11:1。浅底覆写更深藏蓝 rgb(15,9,56) ⇒ 5.3+:1；深底不动（值守恒）。 */
[data-bg="light"] .cep-clause-number { color: rgb(15,9,56); }

/* 第53批 A4：.cep 根卡 rgba(--bg-card-rgb,0.35) 浅底叠出 rgb(137,136,136) 中灰卡，
     深墨 α 标签与状态原色双向失败。浅底翻卡底为浅面 + 状态色按语义翻深墨；深底值守恒。 */

[data-bg="light"] .cep { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.88); border-color: rgba(43, 38, 32, 0.16); }

[data-bg="light"] .cep-stat,
[data-bg="light"] .cep-amendment,
[data-bg="light"] .cep-clause { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.7); }

[data-bg="light"] .cep-subtitle,
[data-bg="light"] .cep-chapter-count,
[data-bg="light"] .cep-tab,
[data-bg="light"] .cep-stat-label,
[data-bg="light"] .cep-clause-content { color: rgba(43, 38, 32, 0.85); }

[data-bg="light"] .cep-btn,
[data-bg="light"] .cep-btn-warn,
[data-bg="light"] .cep-btn-warn:hover,
[data-bg="light"] .cep-clause-status.st-proposed,
[data-bg="light"] .cep-clause-severity.sv-constitutional,
[data-bg="light"] .cep-clause-system,
[data-bg="light"] .cep-amendment-status.st-proposed,
[data-bg="light"] .cep-conflict-type.ct-overlap,
[data-bg="light"] .cep-conflict-severity.cs-major { color: #6b5a12; }

[data-bg="light"] .cep-btn-danger,
[data-bg="light"] .cep-btn-danger:hover,
[data-bg="light"] .cep-clause-status.st-repealed,
[data-bg="light"] .cep-amendment-status.st-rejected,
[data-bg="light"] .cep-conflict-type.ct-contradiction,
[data-bg="light"] .cep-conflict-severity.cs-critical { color: #8a3226; }

[data-bg="light"] .cep-stat-num,
[data-bg="light"] .cep-health.h-healthy,
[data-bg="light"] .cep-clause-status.st-enacted,
[data-bg="light"] .cep-clause-severity.sv-regulatory,
[data-bg="light"] .cep-amendment-status.st-approved,
[data-bg="light"] .cep-amendment-status.st-enacted,
[data-bg="light"] .cep-conflict-severity.cs-minor { color: #2f6b32; }

[data-bg="light"] .cep-health.h-caution { color: #6b5a12; }
[data-bg="light"] .cep-health.h-warning,
[data-bg="light"] .cep-health.h-critical { color: #8a3226; }

[data-bg="light"] .cep-btn-sm { color: rgba(43, 38, 32, 0.85); }
/* cep-btn-primary 底是 rgba(--accent-rgb,0.12) 叠浅面成 rgb(153,150,165) 中灰，深金不够深 ⇒ 翻深墨 */
[data-bg="light"] .cep-btn-primary { color: #2a2420; }
</style>

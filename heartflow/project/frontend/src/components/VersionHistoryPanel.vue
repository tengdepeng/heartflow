<template>
  <section class="vhp-panel" data-enter aria-label="版本历史">
    <header class="hf-panel-head vhp-header">
      <h4 class="hf-panel-title vhp-title">📜 版本历史</h4>
      <p class="hf-panel-sub vhp-subtitle">自动保存 · 对比 · 恢复</p>
    </header>

    <!-- 概览 -->
    <div class="vhp-stats">
      <div class="vhp-stat">
        <span class="vhp-stat-num">{{ stats.totalVersions }}</span>
        <span class="vhp-stat-label">总版本</span>
      </div>
      <div class="vhp-stat">
        <span class="vhp-stat-num">{{ stats.notesWithVersions }}</span>
        <span class="vhp-stat-label">有版本笔记</span>
      </div>
      <div class="vhp-stat">
        <span class="vhp-stat-num">{{ stats.milestoneCount }}</span>
        <span class="vhp-stat-label">里程碑</span>
      </div>
      <div class="vhp-stat">
        <span class="vhp-stat-num">{{ fmtChars(stats.totalChars) }}</span>
        <span class="vhp-stat-label">总字符</span>
      </div>
    </div>

    <!-- 笔记选择 -->
    <div class="vhp-pick">
      <span class="vhp-block-label">选择笔记</span>
      <select v-model="selectedNoteId" class="vhp-select">
        <option value="">— 选择一篇笔记查看版本 —</option>
        <option v-for="n in notes" :key="n.id" :value="n.id">{{ n.title || '未命名' }}</option>
      </select>
    </div>

    <!-- 版本列表 -->
    <div v-if="selectedNoteId" class="vhp-versions">
      <div class="vhp-versions-head">
        <span class="vhp-block-label">版本（{{ noteVersions.length }}）</span>
        <div class="vhp-head-actions">
          <button class="hf-btn vhp-btn-mini" @click="saveMilestone">★ 存为里程碑</button>
          <button class="hf-btn hf-btn--danger vhp-btn-mini" @click="deleteAll">清空本笔记版本</button>
        </div>
      </div>
      <input v-model="milestoneLabel" class="vhp-input" placeholder="里程碑标签（可选）" />

      <div v-if="noteVersions.length" class="vhp-version-list">
        <div
          v-for="v in noteVersions"
          :key="v.id"
          class="vhp-version"
          :class="{ 'is-active': v.id === selectedVersionId, 'is-milestone': v.isMilestone }"
        >
          <div class="vhp-version-head">
            <span class="vhp-version-num">v{{ v.versionNumber }}</span>
            <span class="vhp-version-desc">{{ v.description }}</span>
            <span class="vhp-version-meta">{{ fmtTime(v.createdAt) }} · +{{ v.changeSize }} 字</span>
            <span v-if="v.isMilestone" class="hf-panel-status vhp-badge">★ {{ v.milestoneLabel || '里程碑' }}</span>
          </div>
          <div class="vhp-version-actions">
            <button class="hf-btn vhp-btn-mini" @click="toggleMilestone(v.id)">
              {{ v.isMilestone ? '取消里程碑' : '标记里程碑' }}
            </button>
            <button class="hf-btn vhp-btn-mini" @click="selectVersion(v.id)">
              {{ selectedVersionId === v.id ? '收起差异' : '查看差异' }}
            </button>
            <button class="hf-btn vhp-btn-mini" @click="restore(v.id)">恢复此版本</button>
            <button class="hf-btn hf-btn--danger vhp-btn-mini" @click="removeVersion(v.id)">删除</button>
          </div>

          <!-- 差异视图 -->
          <div v-if="selectedVersionId === v.id && diffSnapshot" class="vhp-diff">
            <p class="vhp-diff-summary">
              与上一版本相似度 {{ Math.round(diffSnapshot.similarity * 100) }}% · 变更 {{ diffSnapshot.totalChangedLines }} 行
            </p>
            <div
              v-for="(d, i) in diffSnapshot.diffs"
              :key="i"
              class="vhp-diff-line"
              :class="'vhp-diff--' + d.type"
            >
              <span class="vhp-diff-marker">{{ diffMarker(d.type) }}</span>
              <span class="vhp-diff-text">{{ diffText(d) }}</span>
            </div>
          </div>
        </div>
      </div>
      <p v-else class="vhp-hint">这篇笔记还没有版本。编辑笔记后手动保存，或标记里程碑。</p>
    </div>

    <!-- 配置 -->
    <div class="vhp-config">
      <button class="vhp-config-toggle" @click="showConfig = !showConfig">
        {{ showConfig ? '收起设置' : '⚙ 版本设置' }}
      </button>
      <div v-if="showConfig" class="vhp-config-body">
        <label class="vhp-config-row">
          <span>每篇最大版本数</span>
          <input
            type="number"
            :value="config.maxVersionsPerNote"
            @change="updateConfigNum('maxVersionsPerNote', $event)"
          />
        </label>
        <label class="vhp-config-row">
          <span>自动保存间隔（分钟）</span>
          <input
            type="number"
            :value="Math.round(config.autoSaveIntervalMs / 60000)"
            @change="updateConfigInterval($event)"
          />
        </label>
        <label class="vhp-config-row">
          <span>最小变更字符</span>
          <input
            type="number"
            :value="config.minChangeSize"
            @change="updateConfigNum('minChangeSize', $event)"
          />
        </label>
        <label class="vhp-config-row">
          <span>清理保留最近</span>
          <input
            type="number"
            :value="config.cleanupKeepRecent"
            @change="updateConfigNum('cleanupKeepRecent', $event)"
          />
        </label>
        <label class="vhp-config-row vhp-config-check">
          <input
            type="checkbox"
            :checked="config.cleanupKeepMilestones"
            @change="updateConfigBool('cleanupKeepMilestones', $event)"
          />
          <span>清理时保留里程碑</span>
        </label>
        <button class="hf-btn vhp-btn-mini" @click="resetConfig">恢复默认设置</button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import type { Note } from '../types'
import {
  useVersionHistory,
  type DiffType,
  type VersionDiff,
} from '../modules/note/version-history'

const props = defineProps<{ notes: Note[] }>()

const emit = defineEmits<{
  restore: [payload: { noteId: string; snapshot: { title: string; content: string; tags: string[] } }]
}>()

const vh = useVersionHistory()
const stats = computed(() => vh.versionStats.value)
const config = computed(() => vh.config.value)

const selectedNoteId = ref('')
const selectedVersionId = ref('')
const milestoneLabel = ref('')
const showConfig = ref(false)

const selectedNote = computed<Note | undefined>(() =>
  props.notes.find(n => n.id === selectedNoteId.value),
)

const noteVersions = computed(() => {
  if (!selectedNoteId.value) return []
  return vh.versions.value
    .filter(v => v.noteId === selectedNoteId.value)
    .sort((a, b) => a.versionNumber - b.versionNumber)
})

const diffSnapshot = computed(() => {
  if (!selectedNoteId.value || !selectedVersionId.value) return null
  return vh.getDiff(selectedNoteId.value, selectedVersionId.value)
})

function selectVersion(id: string) {
  selectedVersionId.value = selectedVersionId.value === id ? '' : id
}

function toggleMilestone(id: string) {
  const v = vh.versions.value.find(x => x.id === id)
  if (!v) return
  if (v.isMilestone) vh.unmarkMilestone(id)
  else vh.markAsMilestone(id, v.description)
}

function saveMilestone() {
  if (!selectedNote.value) return
  const label = milestoneLabel.value.trim() || `里程碑 v${noteVersions.value.length + 1}`
  vh.saveMilestone(selectedNote.value, label)
  milestoneLabel.value = ''
}

function restore(id: string) {
  const snapshot = vh.restoreVersion(id)
  if (!snapshot || !selectedNoteId.value) return
  emit('restore', { noteId: selectedNoteId.value, snapshot })
}

function removeVersion(id: string) {
  vh.deleteVersion(id)
  if (selectedVersionId.value === id) selectedVersionId.value = ''
}

function deleteAll() {
  if (!selectedNoteId.value) return
  vh.deleteAllVersions(selectedNoteId.value)
  selectedVersionId.value = ''
}

function updateConfigNum(key: 'maxVersionsPerNote' | 'minChangeSize' | 'cleanupKeepRecent', e: Event) {
  const val = Number((e.target as HTMLInputElement).value)
  if (Number.isFinite(val) && val > 0) vh.updateConfig({ [key]: val })
}

function updateConfigInterval(e: Event) {
  const minutes = Number((e.target as HTMLInputElement).value)
  if (Number.isFinite(minutes) && minutes > 0) {
    vh.updateConfig({ autoSaveIntervalMs: Math.round(minutes * 60000) })
  }
}

function updateConfigBool(key: 'cleanupKeepMilestones', e: Event) {
  vh.updateConfig({ [key]: (e.target as HTMLInputElement).checked })
}

function resetConfig() {
  vh.resetConfig()
}

function fmtTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function fmtChars(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1)}w`
  return String(n)
}

function diffMarker(type: DiffType): string {
  switch (type) {
    case 'added': return '+'
    case 'removed': return '−'
    case 'modified': return '~'
    case 'unchanged': return ' '
  }
}

function diffText(d: VersionDiff): string {
  switch (d.type) {
    case 'added': return d.newValue
    case 'removed': return d.oldValue
    case 'modified': return `${d.oldValue} → ${d.newValue}`
    case 'unchanged': return d.oldValue
  }
}
</script>

<style scoped>
.vhp-panel {
  margin-top: var(--hf-s-lg);
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  background: rgba(var(--bg-card-rgb), 0.45);
}

.vhp-header {
  margin-bottom: var(--hf-s-sm);
}

.vhp-title {
  margin: 0;
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  letter-spacing: 1px;
}

.vhp-subtitle {
  margin: var(--hf-s-xxs) 0 0;
  font-size: var(--hf-f-xs);
  color: var(--w2-vhp-subtitle-fg, rgba(var(--text-primary-rgb), 0.6));
}

.vhp-block-label {
  display: block;
  margin-bottom: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: var(--w2-vhp-block-label-fg, rgba(var(--text-primary-rgb), 0.65));
}

.vhp-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-md);
}

.vhp-stat {
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.08);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.18);
  text-align: center;
}

.vhp-stat-num {
  display: block;
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
[data-bg="light"] .vhp-stat-num { color: rgb(34, 38, 30); }

.vhp-stat-label {
  display: block;
  margin-top: var(--hf-s-xxs);
  font-size: var(--hf-f-xs);
  color: var(--w2-vhp-stat-label-fg, rgba(var(--text-primary-rgb), 0.6));
}

.vhp-pick {
  margin-bottom: var(--hf-s-md);
}

.vhp-select {
  width: 100%;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  background: rgba(var(--bg-card-rgb), 0.5);
  color: rgba(var(--text-primary-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
}

.vhp-versions {
  margin-bottom: var(--hf-s-md);
}

.vhp-versions-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--hf-s-xs);
}

.vhp-versions-head .vhp-block-label {
  margin-bottom: 0;
}

.vhp-head-actions {
  display: flex;
  gap: var(--hf-s-xs);
}

.vhp-input {
  width: 100%;
  box-sizing: border-box;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  background: rgba(var(--bg-card-rgb), 0.5);
  color: rgba(var(--text-primary-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
}

.vhp-version-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.vhp-version {
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  background: rgba(var(--bg-card-rgb), 0.35);
}

.vhp-version.is-active {
  border-color: rgba(217, 164, 65, 0.35);
  background: rgba(217, 164, 65, 0.06);
}

.vhp-version.is-milestone {
  border-left: 3px solid #d9a441;
}

.vhp-version-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.vhp-version-num {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: #d9a441;
}

.vhp-version-desc {
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.8);
}

.vhp-version-meta {
  margin-left: auto;
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.6);
}

.vhp-badge {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(217, 164, 65, 0.14);
  border: 1px solid rgba(217, 164, 65, 0.3);
  font-size: var(--hf-f-micro);
  color: #d9a441;
}

.vhp-version-actions {
  display: flex;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-xs);
  flex-wrap: wrap;
}

.vhp-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  border-radius: var(--hf-r-pill);
  background: transparent;
  color: rgba(var(--text-primary-rgb), 0.6);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);

  min-height: var(--hf-ctrl-mini);
}

.vhp-btn:hover {
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.4);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}

.vhp-btn-danger:hover {
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.4);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}

/* 模板使用 .vhp-btn-mini（与 hf-btn 叠加）：只收紧尺寸与圆角，保留 hf-btn 语义色 */
.vhp-btn-mini {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  min-height: var(--hf-ctrl-mini);
  border-radius: var(--hf-r-pill);
  font-family: inherit;
  font-size: var(--hf-f-xs);
}

.vhp-diff {
  margin-top: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--bg-card-rgb), 0.5);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  max-height: 220px;
  overflow-y: auto;
}

.vhp-diff-summary {
  margin: 0 0 var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.65);
}

.vhp-diff-line {
  display: flex;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xxs) 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
}

.vhp-diff-marker {
  flex-shrink: 0;
  width: 12px;
  text-align: center;
  font-weight: var(--hf-fw-semibold);
}

.vhp-diff--added .vhp-diff-marker { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.vhp-diff--added .vhp-diff-text { color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.9); }
.vhp-diff--removed .vhp-diff-marker { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.vhp-diff--removed .vhp-diff-text { color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.85); text-decoration: line-through; }
.vhp-diff--modified .vhp-diff-marker { color: #d9a441; }
.vhp-diff--modified .vhp-diff-text { color: rgba(217, 164, 65, 0.9); }
.vhp-diff--unchanged .vhp-diff-text { color: rgba(var(--text-primary-rgb), 0.6); }

.vhp-hint {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.6);
}

.vhp-config {
  margin-bottom: var(--hf-s-xs);
}

.vhp-config-toggle {
  padding: var(--hf-s-xs) 0;
  border: none;
  background: transparent;
  color: var(--w2-vhp-config-toggle-fg, rgba(var(--text-primary-rgb), 0.65));
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}

.vhp-config-toggle:hover {
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}

.vhp-config-body {
  margin-top: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--bg-card-rgb), 0.4);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.vhp-config-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.7);
}

.vhp-config-row input[type='number'] {
  width: 90px;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  background: rgba(var(--bg-card-rgb), 0.5);
  color: rgba(var(--text-primary-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
}

.vhp-config-check {
  justify-content: flex-start;
  gap: var(--hf-s-sm);
}


/* W2 第十批-D：浅底提亮/加深（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5 且底色 lum<0.6（深底深字/中灰底深字），
   改用组件级令牌 + 浅底后代选择器调整文字；fallback 取原值 ⇒ 深底渲染不变；
   覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .vhp-subtitle { --w2-vhp-subtitle-fg: rgba(31, 27, 22, 1.00); }
[data-bg="light"] .vhp-stat-label { --w2-vhp-stat-label-fg: rgba(31, 27, 22, 1.00); }
[data-bg="light"] .vhp-block-label { --w2-vhp-block-label-fg: rgba(31, 27, 22, 1.00); }
[data-bg="light"] .vhp-config-toggle { --w2-vhp-config-toggle-fg: rgba(31, 27, 22, 1.00); }
</style>

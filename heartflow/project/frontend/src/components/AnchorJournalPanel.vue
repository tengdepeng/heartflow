<template>
  <section class="ajp" aria-label="手札档案">
    <div class="hf-panel-head ajp-head">
      <span class="hf-panel-title ajp-title">📖 手札档案</span>
      <span class="hf-panel-sub ajp-sub">日记 · 复盘 · 洞见 · 感恩</span>
    </div>

    <!-- 手札统计 -->
    <div class="ajp-block">
      <div class="ajp-block-title">📊 手札统计</div>
      <div class="ajp-stats">
        <div class="ajp-stat">
          <span class="ajp-stat-value">{{ stats.total }}</span>
          <span class="ajp-stat-label">总手札</span>
        </div>
        <div class="ajp-stat">
          <span class="ajp-stat-value">{{ stats.diary }}</span>
          <span class="ajp-stat-label">日记</span>
        </div>
        <div class="ajp-stat">
          <span class="ajp-stat-value">{{ stats.review }}</span>
          <span class="ajp-stat-label">复盘</span>
        </div>
        <div class="ajp-stat">
          <span class="ajp-stat-value">{{ stats.insight + stats.gratitude }}</span>
          <span class="ajp-stat-label">洞见+感恩</span>
        </div>
      </div>
    </div>

    <!-- 今日手札建议 + 元数据条（Apple Journal / Day One 式，数据驱动预填） -->
    <JournalContextPanel :anchors="props.anchors" @apply="applySuggestion" />

    <!-- 新建手札 -->
    <div class="ajp-block">
      <div class="ajp-block-title">✍️ 新建手札</div>
      <div class="ajp-form">
        <!-- 情绪优先输入：先选此刻心情，再写手札（对标 Day One / Apple Journal 的「此刻心情」） -->
        <div class="ajp-mood">
          <span class="ajp-form-label">此刻心情</span>
          <div class="ajp-mood-chips">
            <button
              v-for="m in MOODS"
              :key="m.emoji"
              type="button"
              :class="['ajp-mood-chip', 'hf-touch-target', { on: form.mood === m.emoji }]"
              :title="m.label"
              @click="toggleMood(m.emoji)"
            >{{ m.emoji }}</button>
          </div>
        </div>
        <select v-model="form.anchorId" class="ajp-input ajp-select">
          <option value="">选择关联锚点</option>
          <option v-for="a in props.anchors" :key="a.id" :value="a.id">{{ a.text }}</option>
        </select>
        <input v-model="form.title" type="text" class="ajp-input" placeholder="标题（可选）" />
        <div class="ajp-type-row">
          <button
            v-for="t in TYPE_ORDER"
            :key="t"
            :class="['ajp-type-chip', 'hf-touch-target', { on: form.type === t }]"
            @click="form.type = t"
          >
            {{ JOURNAL_TYPE_ICONS[t] }} {{ JOURNAL_TYPE_LABELS[t] }}
          </button>
        </div>
        <textarea v-model="form.content" class="ajp-textarea" placeholder="写下与这个锚点相关的思绪…" rows="3"></textarea>
        <div class="ajp-row">
          <input v-model="form.moodText" type="text" class="ajp-input" placeholder="或自定义情绪（可选）" @input="onMoodTextInput" />
          <button class="hf-btn hf-btn--primary hf-touch-target" :disabled="!canCreate" @click="createJournal">
            保存手札
          </button>
        </div>
        <p v-if="!canCreate" class="ajp-hint">选择关联锚点并写下内容后即可保存。</p>
      </div>
    </div>

    <!-- 手札列表 -->
    <div class="ajp-block">
      <div class="ajp-block-title">🗂️ 手札列表</div>
      <div v-if="journalList.length" class="ajp-list">
        <div v-for="j in journalList" :key="j.id" class="ajp-item">
          <div class="ajp-item-head">
            <span class="ajp-item-icon">{{ JOURNAL_TYPE_ICONS[j.type] }}</span>
            <div class="ajp-item-info">
              <span class="ajp-item-title">{{ j.title || '（无标题）' }}</span>
              <span class="ajp-item-meta">
                {{ JOURNAL_TYPE_LABELS[j.type] }} · {{ anchorText(j.anchorId) }} · {{ dateLabel(j.createdAt) }}{{ j.mood ? ' · ' + j.mood : '' }}
              </span>
            </div>
            <span class="ajp-item-actions">
              <span class="ajp-item-link-count" :data-test="'ajp-link-count-' + j.id">相关记录 {{ linkCount(j.id) }}</span>
              <button class="hf-btn ajp-btn--link hf-touch-target" :data-test="'ajp-link-' + j.id" @click="openLink(j)">🔗 引用</button>
              <button class="hf-btn hf-btn--danger hf-touch-target" @click="removeJournal(j)">删除</button>
            </span>
          </div>
          <p class="ajp-item-content">{{ j.content }}</p>
        </div>
      </div>
      <EmptyState v-else icon="📓" title="暂无手札" hint="为锚点写下第一篇手札吧。" />
    </div>

    <!-- 光丝连接 -->
    <div class="ajp-block">
      <div class="ajp-block-title">🔗 光丝连接</div>
      <div v-if="threads.length" class="ajp-thread-list">
        <div v-for="(t, i) in threads" :key="i" class="ajp-thread">
          <span class="ajp-thread-strength" :style="{ background: strengthColor(t.strength) }">
            {{ Math.round(t.strength * 100) }}
          </span>
          <div class="ajp-thread-info">
            <span class="ajp-thread-pair">{{ anchorText(t.sourceId) }} ↔ {{ anchorText(t.targetId) }}</span>
            <span class="ajp-thread-reason">{{ t.reason }}</span>
          </div>
        </div>
      </div>
      <EmptyState v-else icon="📓" title="暂无光丝连接" hint="锚点间共享标签或同日安放，就会产生连接。" />
    </div>

    <!-- 年尺度摘要 -->
    <div class="ajp-block">
      <div class="ajp-block-title">📅 {{ currentYear }} 年尺度摘要</div>
      <div v-if="yearSummary.totalAnchors > 0" class="ajp-year">
        <div class="ajp-year-stats">
          <span class="ajp-year-chip">总锚点 {{ yearSummary.totalAnchors }}</span>
          <span class="ajp-year-chip">完成率 {{ yearSummary.completionRate }}%</span>
        </div>
        <div v-if="yearSummary.topTags.length" class="ajp-year-tags">
          <span class="ajp-year-label">高频标签</span>
          <span v-for="t in yearSummary.topTags.slice(0, 5)" :key="t.tag" class="ajp-tag">{{ t.tag }} ×{{ t.count }}</span>
        </div>
        <div v-if="yearSummary.topCategories.length" class="ajp-year-cats">
          <span class="ajp-year-label">高频分类</span>
          <span v-for="c in yearSummary.topCategories.slice(0, 5)" :key="c.category" class="ajp-tag">{{ c.category }} ×{{ c.count }}</span>
        </div>
      </div>
      <EmptyState v-else icon="📓" title="今年暂无锚点数据" hint="添加锚点后，这里会汇总年度尺度。" />
    </div>

    <!-- T5-5 关联选择：用户显式点击「引用」才出现 -->
    <RecordLinkPicker v-if="linkFrom" :from="linkFrom" @linked="onLinked" @close="linkJournalId = null" />
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import EmptyState from './EmptyState.vue'
import {
  useAnchorJournal,
  JOURNAL_TYPE_LABELS,
  JOURNAL_TYPE_ICONS,
} from '../modules/anchor/anchor-journal'
import type { JournalType } from '../modules/anchor/anchor-journal'
import type { Anchor } from '../modules/anchor/types'
import { getLocalDateKey } from '../utils/time'
import { linksOf, type IRecordRef } from '../modules/anchor/record-links'
import JournalContextPanel from './JournalContextPanel.vue'
import RecordLinkPicker from './RecordLinkPicker.vue'

const props = defineProps<{ anchors: Anchor[] }>()

const {
  load,
  getAll,
  create,
  remove,
  computeLightThreads,
  getYearScaleSummary,
} = useAnchorJournal()

const TYPE_ORDER: JournalType[] = ['diary', 'review', 'insight', 'gratitude']

/** 情绪优先输入：先选此刻心情（emoji），再写手札；对标 Day One / Apple Journal 的「此刻心情」 */
const MOODS: { emoji: string; label: string }[] = [
  { emoji: '😊', label: '平静' },
  { emoji: '😄', label: '开心' },
  { emoji: '🥰', label: '温暖' },
  { emoji: '😌', label: '释然' },
  { emoji: '🤔', label: '思考' },
  { emoji: '😢', label: '难过' },
  { emoji: '😟', label: '焦虑' },
  { emoji: '😴', label: '疲惫' },
  { emoji: '😠', label: '烦躁' },
]

const currentYear = new Date().getFullYear()

const form = ref<{ anchorId: string; title: string; content: string; type: JournalType; mood: string; moodText: string }>({
  anchorId: '',
  title: '',
  content: '',
  type: 'diary',
  mood: '',
  moodText: '',
})

const journalList = computed(() => getAll())

// ---- T5-5 手札关联（显式按钮，非自动呈现）----
const linkJournalId = ref<string | null>(null)
const linkVersion = ref(0)
const linkFrom = computed<IRecordRef | null>(
  () => (linkJournalId.value ? { kind: 'journal', id: linkJournalId.value } : null),
)
function linkCount(id: string): number {
  linkVersion.value
  return linksOf({ kind: 'journal', id }).length
}
function openLink(j: { id: string }): void {
  linkJournalId.value = j.id
}
function onLinked(): void {
  linkVersion.value += 1
  linkJournalId.value = null
}

const stats = computed(() => {
  const all = getAll()
  return {
    total: all.length,
    diary: all.filter(j => j.type === 'diary').length,
    review: all.filter(j => j.type === 'review').length,
    insight: all.filter(j => j.type === 'insight').length,
    gratitude: all.filter(j => j.type === 'gratitude').length,
  }
})

const threads = computed(() => computeLightThreads(props.anchors, getAll()))

const yearSummary = computed(() => getYearScaleSummary(currentYear, props.anchors, getAll()))

const canCreate = computed(() => Boolean(form.value.anchorId && form.value.content.trim()))

onMounted(() => {
  load()
})

function anchorText(id: string): string {
  const a = props.anchors.find(x => x.id === id)
  return a ? a.text : '未知锚点'
}

function dateLabel(iso: string): string {
  return getLocalDateKey(new Date(iso))
}

function strengthColor(s: number): string {
  if (s >= 0.6) return '#8a9a7a'
  if (s >= 0.3) return '#f0c040'
  return '#c46a5a'
}

function toggleMood(emoji: string): void {
  if (form.value.mood === emoji) {
    form.value.mood = ''
  } else {
    form.value.mood = emoji
    form.value.moodText = ''
  }
}
function onMoodTextInput(): void {
  if (form.value.moodText.trim()) form.value.mood = ''
}

function createJournal() {
  if (!canCreate.value) return
  create({
    anchorId: form.value.anchorId,
    title: form.value.title.trim() || '手札',
    content: form.value.content.trim(),
    type: form.value.type,
    mood: form.value.mood || form.value.moodText.trim() || undefined,
  })
  form.value = { anchorId: '', title: '', content: '', type: 'diary', mood: '', moodText: '' }
}

function removeJournal(j: { id: string }) {
  remove(j.id)
}

/** 建议卡点选 → 预填手札编辑区（保留已选锚点，未选则落到首个锚点） */
function applySuggestion(payload: { prefill: string; type: JournalType }) {
  form.value.content = payload.prefill
  form.value.type = payload.type
  if (!form.value.anchorId && props.anchors.length) {
    form.value.anchorId = props.anchors[0].id
  }
}
</script>

<style scoped>
.ajp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-md);
  border: 1px solid var(--border-color, var(--hf-overlay-white-6));
  border-radius: var(--hf-r-md);
  background: var(--bg-panel, #1a1612);
}
.ajp-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
}
.ajp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.ajp-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.ajp-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.06);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.16);
}
.ajp-block-title {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.ajp-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
}
.ajp-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-1);
  border: 1px solid var(--border-color, var(--hf-overlay-white-4));
}
.ajp-stat-value {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-bold);
  /* W2 第八批：--warning 浅底不翻转（浅态恒 #f0c040，本组实测 1.02~1.62）
     ⇒ 改暖金 ink 通道（深态 = #f0c040 逐字节值守恒；浅态翻保色相深版 #5a4209） */
  color: rgb(var(--hf-ink-warm-240-192-64-rgb));
}
.ajp-stat-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.ajp-form {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.ajp-input {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid var(--border-color, var(--hf-overlay-white-7));
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: var(--hf-f-xs);
  outline: none;
}
.ajp-input::placeholder {
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.ajp-select {
  appearance: none;
}
.ajp-textarea {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid var(--border-color, var(--hf-overlay-white-7));
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: var(--hf-f-xs);
  outline: none;
  resize: vertical;
  font-family: inherit;
}
.ajp-hint { margin: 6px 0 0; font-size: 12px; color: var(--text-muted, #8a857c); }
.ajp-textarea::placeholder {
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.ajp-mood {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.ajp-form-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.ajp-mood-chips {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.ajp-mood-chip {
  width: 34px;
  height: 34px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: var(--hf-f-lg);
  border: 1px solid var(--border-color, var(--hf-overlay-white-7));
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.ajp-mood-chip:hover {
  border-color: var(--warning);
  transform: translateY(-1px);
}
.ajp-mood-chip.on {
  border-color: var(--warning);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.12);
  box-shadow: 0 0 8px rgba(240, 192, 64, 0.2);
}
.ajp-type-row {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.ajp-type-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid var(--border-color, var(--hf-overlay-white-7));
  border-radius: var(--hf-r-pill);
  background: transparent;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md);

  min-height: var(--hf-ctrl-mini);
}
.ajp-type-chip.on {
  border-color: var(--warning);
  color: var(--warning);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08);
}
.ajp-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.ajp-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid var(--border-color, var(--hf-overlay-white-7));
  border-radius: var(--hf-r-md);
  background: transparent;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md);
  white-space: nowrap;
}
.ajp-btn:hover {
  border-color: var(--warning);
  color: var(--warning);
}
.ajp-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.ajp-btn--primary {
  border-color: var(--warning);
  color: var(--warning);
}
.ajp-btn--danger {
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.4);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.ajp-btn--danger:hover {
  border-color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.ajp-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.ajp-item {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-1);
  border: 1px solid var(--border-color, var(--hf-overlay-white-5));
}
.ajp-item-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.ajp-item-icon {
  font-size: var(--hf-icon-sm);
}
.ajp-item-info {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  min-width: 0;
}
.ajp-item-title {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.ajp-item-meta {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.ajp-item-head .ajp-btn {
  margin-left: auto;
}
.ajp-item-actions {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  margin-left: auto;
}
.ajp-item-actions .ajp-btn {
  margin-left: 0;
}
.ajp-item-link-count {
  font-size: var(--hf-f-xs);
  color: var(--warning);
  white-space: nowrap;
}
.ajp-btn--link {
  border-color: rgba(var(--accent-rgb), .45);
  color: var(--accent-text);
}
.ajp-item-content {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  white-space: pre-wrap;
  word-break: break-word;
}
.ajp-thread-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.ajp-thread {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-1);
  border: 1px solid var(--border-color, var(--hf-overlay-white-4));
}
.ajp-thread-strength {
  width: 32px;
  height: 32px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-bold);
  color: #1a1a1a;
}
.ajp-thread-info {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  min-width: 0;
}
.ajp-thread-pair {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.ajp-thread-reason {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.ajp-year {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.ajp-year-stats {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.ajp-year-chip {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08);
  border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.25);
  color: var(--warning);
  font-size: var(--hf-f-xs);
}
.ajp-year-tags,
.ajp-year-cats {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.ajp-year-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.ajp-tag {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.12);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.25);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  font-size: var(--hf-f-xs);
}
</style>

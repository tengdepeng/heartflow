<template>
  <section class="nhap nhap-archive">
    <!-- 空态：书房未启 -->
    <div v-if="report.writing.totalNotes === 0" class="nhap-empty">
      <span class="hf-panel-status nhap-badge nhap-badge-neutral">书房未启</span>
      <span class="nhap-empty-icon">📖</span>
      <p class="nhap-empty-title">书房未启</p>
      <p class="nhap-empty-desc">书房还空着。写下第一篇笔记，健康档案会为每篇思绪把脉——充实、标签、回顾，逐一显影。</p>
    </div>

    <!-- 填充态 -->
    <template v-else>
      <!-- 徽标 + 健康度摘要 -->
      <div class="hf-panel-head nhap-head">
        <span class="hf-panel-status nhap-badge" :class="'nhap-badge-' + summaryGrade">{{ GRADE_META[summaryGrade].label }}</span>
        <span class="nhap-head-title">笔记健康档案</span>
        <span class="nhap-head-sub">健康度 · 写作 · 标签 · 生命周期 · 质量</span>
      </div>

      <div class="nhap-health">
        <span class="nhap-block-label nhap-health-label">健康度摘要</span>
        <div class="nhap-health-score">
          <span class="nhap-health-num">{{ report.healthSummary.avgScore }}</span>
          <span class="nhap-health-unit">平均健康分</span>
        </div>
        <div class="nhap-health-right">
          <div class="nhap-grade-bar">
            <div
              v-for="g in gradeRows"
              :key="g.key"
              class="nhap-grade-seg"
              :class="'seg-' + g.key"
              :style="{ width: gradeWidth(g.count) }"
              :title="`${g.label} ${g.count} 篇`"
            ></div>
          </div>
          <div class="nhap-grade-legend">
            <span v-for="g in gradeRows" :key="g.key" class="nhap-grade-item">
              <i class="nhap-grade-dot" :class="'dot-' + g.key"></i>{{ g.label }} {{ g.count }}
            </span>
          </div>
          <p v-if="report.healthSummary.attentionNeeded.length > 0" class="nhap-attention">
            ⚠️ {{ report.healthSummary.attentionNeeded.length }} 篇笔记需要关注
          </p>
        </div>
      </div>

      <!-- 写作统计 -->
      <div class="nhap-block">
        <span class="nhap-block-label">✍️ 写作统计</span>
        <div class="nhap-stats">
          <div class="nhap-stat">
            <span class="nhap-stat-num">{{ report.writing.totalNotes }}</span>
            <span class="nhap-stat-label">总笔记</span>
          </div>
          <div class="nhap-stat">
            <span class="nhap-stat-num">{{ fmt(report.writing.totalChars) }}</span>
            <span class="nhap-stat-label">总字数</span>
          </div>
          <div class="nhap-stat">
            <span class="nhap-stat-num">{{ fmt(report.writing.avgCharsPerNote) }}</span>
            <span class="nhap-stat-label">平均字数</span>
          </div>
          <div class="nhap-stat">
            <span class="nhap-stat-num">{{ fmt(report.writing.maxCharsPerNote) }}</span>
            <span class="nhap-stat-label">最长</span>
          </div>
          <div class="nhap-stat">
            <span class="nhap-stat-num">{{ fmt(report.writing.minCharsPerNote) }}</span>
            <span class="nhap-stat-label">最短</span>
          </div>
          <div class="nhap-stat">
            <span class="nhap-stat-num">{{ fmt(report.writing.medianCharsPerNote) }}</span>
            <span class="nhap-stat-label">中位数</span>
          </div>
        </div>
        <div class="nhap-dist">
          <div v-for="b in report.writing.lengthDistribution" :key="b.label" class="nhap-dist-row">
            <span class="nhap-dist-label">{{ b.label }}</span>
            <div class="nhap-dist-bar">
              <div class="nhap-dist-fill" :style="{ width: Math.max(2, b.ratio * 100) + '%' }"></div>
            </div>
            <span class="nhap-dist-count">{{ b.count }}</span>
          </div>
        </div>
      </div>

      <!-- 标签分析 -->
      <div class="nhap-block">
        <span class="nhap-block-label">🏷️ 标签分析</span>
        <div class="nhap-stats nhap-stats-3">
          <div class="nhap-stat">
            <span class="nhap-stat-num">{{ report.tags.avgTagsPerNote }}</span>
            <span class="nhap-stat-label">平均标签</span>
          </div>
          <div class="nhap-stat">
            <span class="nhap-stat-num">{{ report.tags.untaggedCount }}</span>
            <span class="nhap-stat-label">无标签</span>
          </div>
          <div class="nhap-stat">
            <span class="nhap-stat-num">{{ pct(report.tags.untaggedRatio) }}</span>
            <span class="nhap-stat-label">无标签占比</span>
          </div>
        </div>
        <div class="nhap-tags" v-if="report.tags.topTags.length">
          <span v-for="t in report.tags.topTags.slice(0, 8)" :key="t.tag" class="nhap-tag">
            #{{ t.tag }} <small>{{ t.count }}</small>
          </span>
        </div>
      </div>

      <!-- 生命周期 -->
      <div class="nhap-block">
        <span class="nhap-block-label">🔄 生命周期</span>
        <div class="nhap-stats nhap-stats-4">
          <div class="nhap-stat">
            <span class="nhap-stat-num">{{ report.lifecycle.activeCount }}</span>
            <span class="nhap-stat-label">活跃</span>
          </div>
          <div class="nhap-stat">
            <span class="nhap-stat-num">{{ report.lifecycle.archivedCount }}</span>
            <span class="nhap-stat-label">归档</span>
          </div>
          <div class="nhap-stat">
            <span class="nhap-stat-num">{{ report.lifecycle.deletedCount }}</span>
            <span class="nhap-stat-label">回收站</span>
          </div>
          <div class="nhap-stat">
            <span class="nhap-stat-num">{{ pct(report.lifecycle.archiveRatio) }}</span>
            <span class="nhap-stat-label">归档率</span>
          </div>
        </div>
      </div>

      <!-- 内容质量 -->
      <div class="nhap-block">
        <span class="nhap-block-label">🔍 内容质量</span>
        <div class="nhap-stats nhap-stats-5">
          <div class="nhap-stat">
            <span class="nhap-stat-num">{{ pct(report.quality.uniqueWordRatio) }}</span>
            <span class="nhap-stat-label">唯一词</span>
          </div>
          <div class="nhap-stat">
            <span class="nhap-stat-num">{{ report.quality.avgTitleLength }}</span>
            <span class="nhap-stat-label">标题长度</span>
          </div>
          <div class="nhap-stat">
            <span class="nhap-stat-num">{{ report.quality.avgParagraphs }}</span>
            <span class="nhap-stat-label">段落</span>
          </div>
          <div class="nhap-stat">
            <span class="nhap-stat-num">{{ pct(report.quality.linkRatio) }}</span>
            <span class="nhap-stat-label">含链接</span>
          </div>
          <div class="nhap-stat">
            <span class="nhap-stat-num">{{ pct(report.quality.codeBlockRatio) }}</span>
            <span class="nhap-stat-label">含代码</span>
          </div>
        </div>
      </div>

      <!-- 待打磨 -->
      <div class="nhap-block nhap-attn" v-if="attentionNotes.length">
        <span class="nhap-block-label">🪛 待打磨</span>
        <div class="nhap-attention-list">
          <div v-for="n in attentionNotes" :key="n.noteId" class="nhap-attention-item">
            <span class="nhap-attention-title">{{ n.title }}</span>
            <span class="nhap-attention-score" :class="'sc-' + n.grade">{{ n.overallScore }}</span>
            <span class="nhap-attention-tip">{{ n.suggestions[0] }}</span>
          </div>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useStudy } from '../modules/study'
import { useNoteAnalytics } from '../modules/note/note-analytics'
import type { NoteHealthScore } from '../modules/note/note-analytics'

const study = useStudy()
const analytics = useNoteAnalytics()

const GRADE_META: Record<NoteHealthScore['grade'], { label: string }> = {
  excellent: { label: '优秀' },
  good: { label: '良好' },
  fair: { label: '一般' },
  poor: { label: '较差' },
  critical: { label: '严重' },
}

const gradeRows = computed(() => {
  const s = report.value.healthSummary
  return [
    { key: 'excellent', label: '优秀', count: s.excellentCount },
    { key: 'good', label: '良好', count: s.goodCount },
    { key: 'fair', label: '一般', count: s.fairCount },
    { key: 'poor', label: '较差', count: s.poorCount },
    { key: 'critical', label: '严重', count: s.criticalCount },
  ]
})

const report = computed(() => analytics.generateReport(study.notes.value, []))

const summaryGrade = computed<NoteHealthScore['grade']>(() => {
  const s = report.value.healthSummary.avgScore
  if (s >= 85) return 'excellent'
  if (s >= 70) return 'good'
  if (s >= 50) return 'fair'
  if (s >= 30) return 'poor'
  return 'critical'
})

const attentionNotes = computed(() => report.value.healthScores.slice(0, 3))

function gradeWidth(count: number): string {
  const total = report.value.healthSummary.excellentCount + report.value.healthSummary.goodCount
    + report.value.healthSummary.fairCount + report.value.healthSummary.poorCount
    + report.value.healthSummary.criticalCount
  if (total === 0) return '0%'
  return `${(count / total) * 100}%`
}

function fmt(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1)}w`
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
  return String(n)
}

function pct(v: number): string {
  return `${Math.round(v * 100)}%`
}
</script>

<style scoped>
.nhap {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  margin: var(--hf-s-md) 0;
}

/* 空态 */
.nhap-empty {
  border: 1px dashed #e0d6c2;
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-2xl) var(--hf-s-xl);
  text-align: center;
  background: #fdfbf5;
}
.nhap-empty-icon {
  font-size: var(--hf-icon-xl);
}
.nhap-empty-title {
  margin: var(--hf-s-sm) 0 var(--hf-s-xs);
  font-weight: var(--hf-fw-bold);
  color: #6b6353;
}
.nhap-empty-desc {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9);
  line-height: 1.7;
}

/* 头部徽标 */
.nhap-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.nhap-badge {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-bold);
  padding: var(--hf-s-xxs) var(--hf-s-md);
  border-radius: var(--hf-r-md);
}
.nhap-badge-excellent { background: #4c8a5a; color: rgb(var(--hf-ink-gray-255-255-255-rgb)); }
.nhap-badge-good { background: rgb(var(--hf-ink-moss-138-154-122-rgb)); color: rgb(var(--hf-ink-gray-255-255-255-rgb)); }
.nhap-badge-fair { background: var(--warning); color: #4a4234; }
.nhap-badge-poor { background: #e08a4a; color: rgb(var(--hf-ink-gray-255-255-255-rgb)); }
.nhap-badge-critical { background: rgb(var(--hf-ink-warm-196-106-90-rgb)); color: rgb(var(--hf-ink-gray-255-255-255-rgb)); }
.nhap-badge-neutral { background: #e6ddca; color: #4a4234; }
.nhap-head-title {
  font-weight: var(--hf-fw-bold);
  color: #4a4234;
}
.nhap-head-sub {
  font-size: var(--hf-f-xs);
  color: #8a8170;
}

/* 健康度摘要 */
.nhap-health {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hf-s-sm) var(--hf-s-lg);
  background: linear-gradient(135deg, #fdf6e3, #f7efd8);
  border: 1px solid #eadfbe;
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-md) var(--hf-s-lg);
}
.nhap-health-label {
  width: 100%;
  color: #c49a3a;
}
.nhap-health-score {
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 76px;
}
.nhap-health-num {
  font-size: var(--hf-f-4xl);
  font-weight: var(--hf-fw-extrabold);
  color: #c49a3a;
}
.nhap-health-unit {
  font-size: var(--hf-f-xs);
  color: #8a8170;
}
.nhap-health-right {
  flex: 1;
}
.nhap-grade-bar {
  display: flex;
  height: 10px;
  border-radius: var(--hf-r-xs);
  overflow: hidden;
  background: #eadfbe;
}
.nhap-grade-seg { height: 100%; }
.seg-excellent { background: #4c8a5a; }
.seg-good { background: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.seg-fair { background: var(--warning); }
.seg-poor { background: #e08a4a; }
.seg-critical { background: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.nhap-grade-legend {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: #6b6353;
}
.nhap-grade-item {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
}
.nhap-grade-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  display: inline-block;
}
.dot-excellent { background: #4c8a5a; }
.dot-good { background: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.dot-fair { background: var(--warning); }
.dot-poor { background: #e08a4a; }
.dot-critical { background: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.nhap-attention {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}

/* 区块 */
.nhap-block {
  background: #fffdf7;
  border: 1px solid #e6ddca;
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-md) var(--hf-s-md);
}
.nhap-block-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-bold);
  color: #8a8170;
  letter-spacing: 0.5px;
}

/* 统计格 */
.nhap-stats {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-sm);
}
.nhap-stats-3 { grid-template-columns: repeat(3, 1fr); }
.nhap-stats-4 { grid-template-columns: repeat(4, 1fr); }
.nhap-stats-5 { grid-template-columns: repeat(5, 1fr); }
.nhap-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: #f7f4ec;
}
.nhap-stat-num {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-extrabold);
  color: #4a4234;
}
.nhap-stat-label {
  font-size: var(--hf-f-micro);
  color: #8a8170;
}

/* 字数分布 */
.nhap-dist {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-sm);
}
.nhap-dist-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}
.nhap-dist-label {
  width: 64px;
  color: #6b6353;
}
.nhap-dist-bar {
  flex: 1;
  height: 8px;
  background: #f0e9da;
  border-radius: var(--hf-r-xs);
  overflow: hidden;
}
.nhap-dist-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--warning), #c49a3a);
  border-radius: var(--hf-r-xs);
}
.nhap-dist-count {
  width: 24px;
  text-align: right;
  color: #8a8170;
}

/* 标签 chips */
.nhap-tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-sm);
}
.nhap-tag {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: #f1ece1;
  color: #6b6353;
}
.nhap-tag small {
  font-size: var(--hf-f-micro);
  color: #a09888;
}

/* 待打磨 */
.nhap-attention-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-sm);
}
.nhap-attention-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: #f7f4ec;
}
.nhap-attention-title {
  flex: 1;
  color: #4a4234;
  font-weight: var(--hf-fw-semibold);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.nhap-attention-score {
  font-weight: var(--hf-fw-extrabold);
  min-width: 26px;
  text-align: center;
}
.sc-excellent { color: #4c8a5a; }
.sc-good { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.sc-fair { color: #c49a3a; }
.sc-poor { color: #e08a4a; }
.sc-critical { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.nhap-attention-tip {
  color: #8a8170;
  max-width: 200px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>

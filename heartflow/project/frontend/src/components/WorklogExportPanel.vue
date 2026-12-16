<template>
  <section class="we-panel" aria-label="更漏导出">
    <div class="hf-panel-head we-panel-head">
      <span class="hf-panel-title we-panel-title">📤 导出留档</span>
      <span class="hf-panel-sub we-panel-sub">多格式导出 · 报告生成</span>
    </div>

    <!-- 概览 -->
    <div class="we-block">
      <span class="we-block-label">日志概览</span>
      <div class="we-stats">
        <div class="we-stat">
          <span class="we-stat-num">{{ entries.length }}</span>
          <span class="we-stat-label">日志</span>
        </div>
        <div class="we-stat">
          <span class="we-stat-num">{{ tagCount }}</span>
          <span class="we-stat-label">标签</span>
        </div>
        <div class="we-stat">
          <span class="we-stat-num">{{ lastExport ? '✓' : '—' }}</span>
          <span class="we-stat-label">最近导出</span>
        </div>      </div>
    </div>

    <!-- 条目导出 -->
    <div class="we-block">
      <span class="we-block-label">条目导出</span>
      <div class="we-row">
        <select v-model="entryFormat" class="we-select">
          <option v-for="f in formats" :key="f.key" :value="f.key">{{ f.icon }} {{ f.label }}</option>
        </select>
        <label class="we-check"><input type="checkbox" v-model="entryOpts.includeMood" /> 情绪</label>
        <label class="we-check"><input type="checkbox" v-model="entryOpts.includeTags" /> 标签</label>
      </div>
      <div class="we-row">
        <input v-model="entryOpts.dateRange.start" type="date" class="we-input we-date" />
        <span class="we-sep">—</span>
        <input v-model="entryOpts.dateRange.end" type="date" class="we-input we-date" />
      </div>
      <div class="we-row">
        <button class="hf-btn hf-btn--primary" @click="doExport">导出</button>
        <button class="hf-btn" @click="doCopy">复制</button>
        <button class="hf-btn" @click="doDownload">下载</button>
      </div>
      <p v-if="exportResult" class="we-result">已导出 {{ exportResult.entryCount }} 条 → {{ exportResult.filename }}</p>
    </div>

    <!-- 报告生成 -->
    <div class="we-block">
      <span class="we-block-label">报告生成</span>
      <div class="we-row">
        <select v-model="reportOpts.template" class="we-select">
          <option v-for="t in REPORT_TEMPLATES" :key="t.id" :value="t.id">{{ t.icon }} {{ t.label }}</option>
        </select>
        <select v-model="reportOpts.format" class="we-select">
          <option v-for="f in formats" :key="f.key" :value="f.key">{{ f.icon }} {{ f.label }}</option>
        </select>
      </div>
      <div class="we-row">
        <input v-model="reportPeriod" type="text" class="we-input" placeholder="周期（如 2026-08 / 2026）" />
        <button class="hf-btn hf-btn--primary" @click="doReport">生成</button>
        <button class="hf-btn" @click="doReportCopy">复制</button>
      </div>
      <p v-if="reportResult" class="we-result">已生成 {{ reportResult.entryCount }} 条 → {{ reportResult.filename }}</p>
    </div>

    <!-- 内容预览 -->
    <div v-if="preview" class="we-block">
      <span class="we-block-label">内容预览</span>
      <pre class="we-preview">{{ preview }}</pre>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import {
  useWorklog,
  useWorklogExport,
  EXPORT_FORMAT_META,
  REPORT_TEMPLATES,
} from '../modules/worklog'
import type { ExportFormat, ExportResult, ReportOptions } from '../modules/worklog'
import { getLocalMonthKey, getLocalDateKey } from '../utils/time'

const worklog = useWorklog()
const exportEngine = useWorklogExport()

const entries = computed(() => worklog.entries.value)
const tagCount = computed(() => {
  const set = new Set<string>()
  for (const e of entries.value) for (const t of e.tags) set.add(t)
  return set.size
})

const formats = Object.entries(EXPORT_FORMAT_META).map(([key, meta]) => ({
  key: key as ExportFormat,
  ...meta,
}))

const entryFormat = ref<ExportFormat>('markdown')
const entryOpts = reactive({
  includeMood: true,
  includeTags: true,
  includeSessions: false,
  includeRoom: false,
  dateRange: { start: '', end: '' },
})

const reportOpts = reactive({
  template: 'weekly' as ReportOptions['template'],
  format: 'markdown' as ExportFormat,
})
const reportPeriod = ref('')

const exportResult = ref<ExportResult | null>(null)
const reportResult = ref<ExportResult | null>(null)
const preview = ref('')
const lastExport = ref(false)

function buildEntryConfig() {
  return {
    format: entryFormat.value,
    includeMood: entryOpts.includeMood,
    includeTags: entryOpts.includeTags,
    includeSessions: entryOpts.includeSessions,
    includeRoom: entryOpts.includeRoom,
    dateRange:
      entryOpts.dateRange.start && entryOpts.dateRange.end
        ? { start: entryOpts.dateRange.start, end: entryOpts.dateRange.end }
        : undefined,
    pretty: true,
  }
}

function doExport() {
  const r = exportEngine.exportEntries(entries.value, buildEntryConfig())
  exportResult.value = r
  preview.value = r.content
}

async function doCopy() {
  const r = exportEngine.exportEntries(entries.value, buildEntryConfig())
  await exportEngine.copyToClipboard(r)
  exportResult.value = r
  preview.value = r.content
}

function doDownload() {
  const r = exportEngine.exportEntries(entries.value, buildEntryConfig())
  exportEngine.download(r)
  exportResult.value = r
  preview.value = r.content
}

function buildSummaries() {
  const template = reportOpts.template
  const now = new Date()
  if (template === 'daily') {
    const date = reportPeriod.value || getLocalDateKey(now)
    return { summaries: [worklog.generateDailySummary(new Date(date))], weekly: null, period: date }
  }
  if (template === 'weekly') {
    const weekly = worklog.generateWeeklySummary(now)
    return { summaries: weekly.dailySummaries, weekly, period: weekly.weekStart }
  }
  if (template === 'monthly') {
    const month = reportPeriod.value || getLocalMonthKey(now)
    const [y, m] = month.split('-').map(Number)
    const daysInMonth = new Date(y, m, 0).getDate()
    const summaries = []
    for (let d = 1; d <= daysInMonth; d++) summaries.push(worklog.generateDailySummary(new Date(y, m - 1, d)))
    return { summaries, weekly: null, period: month }
  }
  const year = reportPeriod.value || String(now.getFullYear())
  const summaries = []
  for (let m = 0; m < 12; m++) {
    const daysInMonth = new Date(Number(year), m + 1, 0).getDate()
    for (let d = 1; d <= daysInMonth; d++) summaries.push(worklog.generateDailySummary(new Date(Number(year), m, d)))
  }
  return { summaries, weekly: null, period: year }
}

function doReport() {
  const { summaries, weekly, period } = buildSummaries()
  const r = exportEngine.generateReport(entries.value, summaries, weekly, {
    template: reportOpts.template,
    format: reportOpts.format,
    period,
    includeHabits: true,
    includePrediction: true,
    includeMood: true,
  })
  reportResult.value = r
  preview.value = r.content
}

async function doReportCopy() {
  const { summaries, weekly, period } = buildSummaries()
  const r = exportEngine.generateReport(entries.value, summaries, weekly, {
    template: reportOpts.template,
    format: reportOpts.format,
    period,
    includeHabits: true,
    includePrediction: true,
    includeMood: true,
  })
  await exportEngine.copyToClipboard(r)
  reportResult.value = r
  preview.value = r.content
}
</script>

<style scoped>
.we-panel {
  width: 100%;
  max-width: 520px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--hf-ink-moss-22-26-21-rgb), 0.42);
  border: 1px solid var(--hf-overlay-white-4);
  backdrop-filter: blur(10px);
}
.we-panel-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}
.we-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
}
.we-panel-sub {
  font-size: var(--hf-f-micro);
  letter-spacing: 1px;
  color: var(--w2-we-panel-sub-fg, var(--text-low));
}
.we-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
}
.we-block-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: var(--text-medium);
}
.we-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-sm);
}
.we-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
}
.we-stat-num {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
}
.we-stat-label {
  font-size: var(--hf-f-micro);
  color: var(--text-low);
}
.we-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.we-select {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid var(--hf-overlay-white-6);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-2);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
}
.we-input {
  flex: 1;
  min-width: 0;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid var(--hf-overlay-white-6);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-2);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
}
.we-date {
  flex: 0 0 130px;
}
.we-sep {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
}
.we-check {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
}
.we-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-7);
  background: var(--hf-overlay-white-3);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.8);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.we-btn-primary {
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.12);
  border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.3);
  /* W2 第八批：--warning 浅底不翻转（浅态恒 #f0c040，本组实测 1.02~1.62）
     ⇒ 改暖金 ink 通道（深态 = #f0c040 逐字节值守恒；浅态翻保色相深版 #5a4209） */
  color: rgb(var(--hf-ink-warm-240-192-64-rgb));
}
.we-result {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
}
.we-preview {
  margin: 0;
  max-height: 220px;
  overflow: auto;
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-black-8);
  font-size: var(--hf-f-micro);
  line-height: 1.5;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.6);
  white-space: pre-wrap;
  word-break: break-all;
}


/* W2 第十批-D：浅底提亮/加深（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5 且底色 lum<0.6（深底深字/中灰底深字），
   改用组件级令牌 + 浅底后代选择器调整文字；fallback 取原值 ⇒ 深底渲染不变；
   覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .we-panel-sub { --w2-we-panel-sub-fg: rgba(31, 27, 22, 1.00); }
</style>

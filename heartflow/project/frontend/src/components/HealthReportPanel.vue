<template>
  <section class="hrp">
    <header class="hrp-head">
      <h3 class="hrp-title">📋 健康报告档案</h3>
      <p class="hrp-sub">日报/周报/月报 · 把身体数据整理成一段可回看的记录</p>
    </header>

    <!-- 温和洞察 -->
    <div class="hrp-insights" v-if="insights.length">
      <p v-for="(ins, i) in insights" :key="i" class="hrp-insight">{{ ins }}</p>
    </div>

    <!-- 报告生成 -->
    <div class="hrp-gen">
      <div class="hrp-periods">
        <button
          v-for="p in PERIODS"
          :key="p.key"
          class="hrp-period"
          :class="{ active: period === p.key }"
          @click="period = p.key"
        >{{ p.label }}</button>
      </div>
      <button class="hrp-gen-btn" @click="generate">✨ 生成{{ currentPeriodLabel }}</button>
    </div>

    <!-- 空态 -->
    <div class="hrp-empty" v-if="reports.length === 0">
      <span>📄</span>
      <p>报告还没生成。生成一份日报/周报/月报，把身体数据整理成一段可回看的记录。</p>
    </div>

    <!-- 报告列表 -->
    <div class="hrp-list" v-else>
      <article
        v-for="r in reports"
        :key="r.id"
        class="hrp-card"
        :class="{ open: selectedId === r.id, unread: !r.read }"
        role="button"
        tabindex="0"
        :aria-expanded="selectedId === r.id"
        @click="toggleDetail(r.id)"
        @keydown.enter.self.prevent="toggleDetail(r.id)"
        @keydown.space.self.prevent="toggleDetail(r.id)"
      >
        <div class="hrp-card-head">
          <div class="hrp-card-main">
            <span class="hrp-card-title">{{ r.title }}</span>
            <span class="hrp-card-period">{{ PERIOD_LABEL[r.period] }}</span>
            <span class="hrp-card-range">{{ formatRange(r.dateRange) }}</span>
          </div>
          <div class="hrp-card-meta">
            <span class="hrp-score" :class="'hrp-grade-' + r.summary.grade">{{ r.summary.overallScore }}</span>
            <span class="hrp-grade" :class="'hrp-grade-' + r.summary.grade">{{ GRADE_LABEL[r.summary.grade] }}</span>
            <span class="hrp-bookmark" v-if="r.bookmarked">⭐</span>
            <span class="hrp-unread-dot" v-if="!r.read"></span>
          </div>
        </div>

        <!-- 展开详情 -->
        <div class="hrp-detail" v-if="selectedId === r.id" @click.stop>
          <div class="hrp-summary">
            <div class="hrp-summary-row">
              <span>追踪 <b>{{ r.summary.trackingDays }}</b> 天</span>
              <span>数据完整度 <b>{{ Math.round(r.summary.dataCompleteness * 100) }}%</b></span>
              <span>评分变化 <b :class="r.summary.scoreChange >= 0 ? 'up' : 'down'">{{ r.summary.scoreChange >= 0 ? '+' : '' }}{{ r.summary.scoreChange }}</b></span>
            </div>
            <div class="hrp-findings" v-if="r.summary.highlights.length">
              <p class="hrp-finding hl" v-for="(h, i) in r.summary.highlights" :key="'h' + i">💚 {{ h }}</p>
            </div>
            <div class="hrp-findings" v-if="r.summary.concerns.length">
              <p class="hrp-finding cn" v-for="(c, i) in r.summary.concerns" :key="'c' + i">🧡 {{ c }}</p>
            </div>
          </div>

          <!-- 章节 -->
          <div class="hrp-sections" v-if="r.sections.length">
            <details v-for="s in r.sections" :key="s.id" class="hrp-section">
              <summary class="hrp-section-title">{{ s.title }}</summary>
              <pre class="hrp-section-content">{{ s.content }}</pre>
            </details>
          </div>

          <!-- 建议 -->
          <div class="hrp-recs" v-if="r.recommendations.length">
            <h4 class="hrp-recs-title">💡 健康建议</h4>
            <div v-for="rec in r.recommendations" :key="rec.id" class="hrp-rec">
              <div class="hrp-rec-head">
                <span class="hrp-rec-priority" :class="'p-' + rec.priority">{{ PRIORITY_LABEL[rec.priority] }}</span>
                <span class="hrp-rec-title">{{ rec.title }}</span>
              </div>
              <p class="hrp-rec-desc">{{ rec.description }}</p>
              <p class="hrp-rec-outcome">预期效果：{{ rec.expectedOutcome }}</p>
            </div>
          </div>

          <!-- 操作 -->
          <div class="hrp-actions">
            <button class="hrp-act" @click="toggleBookmark(r.id)">{{ r.bookmarked ? '取消收藏' : '收藏' }}</button>
            <button class="hrp-act" @click="markRead(r.id)" v-if="!r.read">标记已读</button>
            <button class="hrp-act" @click="exportJson(r.id)">导出 JSON</button>
            <button class="hrp-act" @click="exportMarkdown(r.id)">导出 Markdown</button>
            <button class="hrp-act danger" @click="removeReport(r.id)">删除</button>
          </div>
          <pre class="hrp-export" v-if="exportText">{{ exportText }}</pre>
        </div>
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
import { getLocalDateKey } from '../utils/time'
import { ref, computed } from 'vue'
import { useHealthReport, healthReportInsights } from '../modules/body/health-report'
import type { ReportPeriod, HealthReport } from '../modules/body/health-report'
import type { BodyMetric, SleepRecord } from '../modules/body/types'
import type { BodyLog } from '../stores/health'

const props = defineProps<{ logs: BodyLog[] }>()

const {
  reports,
  generateReport,
  getHistoricalReports,
  exportReport,
  markAsRead,
  toggleBookmark,
  deleteReport,
} = useHealthReport()

const PERIODS: { key: ReportPeriod; label: string }[] = [
  { key: 'daily', label: '日报' },
  { key: 'weekly', label: '周报' },
  { key: 'monthly', label: '月报' },
]
const PERIOD_LABEL: Record<ReportPeriod, string> = { daily: '日报', weekly: '周报', monthly: '月报' }
const GRADE_LABEL: Record<HealthReport['summary']['grade'], string> = {
  excellent: '优秀', good: '良好', fair: '一般', poor: '需改善',
}
const PRIORITY_LABEL: Record<string, string> = { high: '🔴 高', medium: '🟡 中', low: '🔵 低' }

const period = ref<ReportPeriod>('weekly')
const selectedId = ref<string | null>(null)
const exportText = ref('')

const currentPeriodLabel = computed(() => PERIOD_LABEL[period.value])

const latestReport = computed(() => getHistoricalReports(undefined, 1)[0] ?? null)
const insights = computed(() => healthReportInsights(latestReport.value))

function logsToMetrics(logs: BodyLog[]): BodyMetric[] {
  const out: BodyMetric[] = []
  for (const l of logs) {
    const date = getLocalDateKey(new Date(l.at))
    if (l.type === 'sleep' && typeof l.value.hours === 'number') {
      out.push({ id: `m_${l.id}`, type: 'sleep', value: l.value.hours, unit: '小时', timestamp: l.at, date })
    } else if (l.type === 'exercise' && typeof l.value.minutes === 'number') {
      out.push({ id: `m_${l.id}`, type: 'exercise', value: l.value.minutes, unit: '分钟', timestamp: l.at, date })
    }
  }
  return out
}

function logsToSleepRecords(logs: BodyLog[]): SleepRecord[] {
  const out: SleepRecord[] = []
  for (const l of logs) {
    if (l.type !== 'sleep' || typeof l.value.hours !== 'number') continue
    const date = getLocalDateKey(new Date(l.at))
    out.push({
      id: `s_${l.id}`,
      sleepAt: l.at,
      wakeAt: l.at,
      duration: Math.round(l.value.hours * 60),
      quality: 4,
      date,
    })
  }
  return out
}

function generate() {
  generateReport(period.value, {
    metrics: logsToMetrics(props.logs),
    sleepRecords: logsToSleepRecords(props.logs),
    healthGoals: [],
  })
  selectedId.value = null
}

function toggleDetail(id: string) {
  selectedId.value = selectedId.value === id ? null : id
  exportText.value = ''
}

function markRead(id: string) { markAsRead(id) }
function removeReport(id: string) {
  deleteReport(id)
  if (selectedId.value === id) selectedId.value = null
}
function exportJson(id: string) { exportText.value = exportReport(id, 'json') }
function exportMarkdown(id: string) { exportText.value = exportReport(id, 'markdown') }

function formatRange(range: { start: string; end: string }): string {
  return `${range.start} ~ ${range.end}`
}
</script>

<style scoped>
.hrp {
  margin: var(--hf-s-md) 0;
  padding: var(--hf-s-md) var(--hf-s-lg);
  background: linear-gradient(160deg, rgba(107, 159, 196, 0.08), rgba(90, 184, 160, 0.05));
  border: 1px solid rgba(107, 159, 196, 0.25);
  border-radius: var(--hf-r-lg);
}
.hrp-head { margin-bottom: var(--hf-s-sm); }
.hrp-title { margin: 0 0 var(--hf-s-xs); font-size: var(--hf-f-base); color: #1a1a2e; }
.hrp-sub { margin: 0; font-size: var(--hf-f-xs); color: #7a8a9a; }
[data-bg="light"] .hrp-sub { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); } /* 浅底 3.19→8.19 */
.hrp-insights { margin: var(--hf-s-sm) 0; }
.hrp-insight {
  margin: var(--hf-s-xs) 0; padding: var(--hf-s-xs) var(--hf-s-sm); font-size: var(--hf-f-xs); color: var(--w2-hrp-insight-fg, #7a8a9a);
  background: var(--hf-surface); border-radius: var(--hf-r-sm); border-left: 3px solid var(--accent-blue);
}
[data-bg="light"] .hrp-insight { --w2-hrp-insight-fg: #4a5a6a; }
.hrp-gen { display: flex; align-items: center; gap: var(--hf-s-sm); margin: var(--hf-s-sm) 0; flex-wrap: wrap; }
.hrp-periods { display: flex; gap: var(--hf-s-xs); }
.hrp-period {
  padding: var(--hf-s-xs) var(--hf-s-md); font-size: var(--hf-f-xs); border: 1px solid rgba(107, 159, 196, 0.4);
  border-radius: var(--hf-r-pill); background: transparent; color: var(--w2-hrp-period-fg, rgba(168, 196, 222, 0.9)); cursor: pointer;
}
.hrp-period.active { background: var(--accent-blue); border-color: var(--accent-blue); color: rgb(var(--hf-ink-gray-255-255-255-rgb)); }
.hrp-gen-btn {
  padding: var(--hf-s-xs) var(--hf-s-md); font-size: var(--hf-f-xs); border: none; border-radius: var(--hf-r-pill);
  background: var(--accent-cyan); color: rgb(var(--hf-ink-gray-255-255-255-rgb)); cursor: pointer;
}
.hrp-gen-btn:hover { filter: brightness(1.05); }
.hrp-empty { padding: var(--hf-s-xl); text-align: center; color: rgb(var(--hf-ink-moss-138-154-122-rgb)); font-size: var(--hf-f-sm); }
[data-bg="light"] .hrp-empty { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); } /* 浅底 2.71→8.12 */
.hrp-empty span { display: block; font-size: var(--hf-f-3xl); margin-bottom: var(--hf-s-xs); }
.hrp-empty p { margin: 0; line-height: 1.6; }
.hrp-card {
  margin: var(--hf-s-sm) 0; padding: var(--hf-s-sm) var(--hf-s-md); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.7);
  border: 1px solid rgba(var(--accent-rgb), .2); border-radius: var(--hf-r-md); cursor: pointer;
}
.hrp-card.unread { border-left: 3px solid var(--accent-blue); }
.hrp-card.open { border-color: var(--accent-blue); }
.hrp-card-head { display: flex; justify-content: space-between; align-items: center; gap: var(--hf-s-sm); }
.hrp-card-main { display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap; }
.hrp-card-title { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); color: #1a1a2e; }
.hrp-card-period { font-size: var(--hf-f-xs); color: var(--accent-text); background: rgba(107, 159, 196, 0.12); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-pill); }
.hrp-card-range { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.hrp-card-meta { display: flex; align-items: center; gap: var(--hf-s-xs); }
.hrp-score { font-size: var(--hf-f-md); font-weight: var(--hf-fw-bold); }
.hrp-grade { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-pill); }
.hrp-grade-excellent { color: #2e8b6a; background: rgba(90, 184, 160, 0.15); }
.hrp-grade-good { color: #3d7ea6; background: rgba(107, 159, 196, 0.15); }
.hrp-grade-fair { color: #b08a2a; background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.18); }
.hrp-grade-poor { color: #b04a3a; background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.18); }
.hrp-unread-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--accent-blue); }
.hrp-detail { margin-top: var(--hf-s-sm); padding-top: var(--hf-s-sm); border-top: 1px dashed rgba(107, 159, 196, 0.3); }
.hrp-summary-row { display: flex; gap: var(--hf-s-md); flex-wrap: wrap; font-size: var(--hf-f-xs); color: #4a5a6a; }
.hrp-summary-row .up { color: #2e8b6a; }
.hrp-summary-row .down { color: #b04a3a; }
.hrp-findings { margin-top: var(--hf-s-xs); }
.hrp-finding { margin: var(--hf-s-xxs) 0; font-size: var(--hf-f-xs); }
.hrp-finding.hl { color: #2e8b6a; }
.hrp-finding.cn { color: #b08a2a; }
.hrp-sections { margin-top: var(--hf-s-sm); }
.hrp-section { margin: var(--hf-s-xs) 0; border: 1px solid rgba(107, 159, 196, 0.2); border-radius: var(--hf-r-sm); overflow: hidden; }
.hrp-section-title { padding: var(--hf-s-xs) var(--hf-s-sm); font-size: var(--hf-f-xs); color: #3d7ea6; background: rgba(107, 159, 196, 0.08); cursor: pointer; }
.hrp-section-content {
  margin: 0; padding: var(--hf-s-sm) var(--hf-s-sm); font-size: var(--hf-f-xs); line-height: 1.7; color: #4a5a6a;
  white-space: pre-wrap; font-family: inherit; background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.5);
}
.hrp-recs { margin-top: var(--hf-s-sm); }
.hrp-recs-title { margin: 0 0 var(--hf-s-xs); font-size: var(--hf-f-xs); color: #1a1a2e; }
.hrp-rec { padding: var(--hf-s-sm) var(--hf-s-sm); margin: var(--hf-s-xs) 0; background: var(--hf-surface); border-radius: var(--hf-r-sm); }
.hrp-rec-head { display: flex; align-items: center; gap: var(--hf-s-sm); }
.hrp-rec-priority { font-size: var(--hf-f-xs); }
.hrp-rec-priority.p-high { color: #b04a3a; }
.hrp-rec-priority.p-medium { color: #b08a2a; }
.hrp-rec-priority.p-low { color: #3d7ea6; }
.hrp-rec-title { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); color: #1a1a2e; }
.hrp-rec-desc { margin: var(--hf-s-xs) 0 0; font-size: var(--hf-f-xs); color: #4a5a6a; }
.hrp-rec-outcome { margin: var(--hf-s-xxs) 0 0; font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.hrp-actions { display: flex; gap: var(--hf-s-sm); margin-top: var(--hf-s-sm); flex-wrap: wrap; }
.hrp-act {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xs) var(--hf-s-sm); font-size: var(--hf-f-xs); border: 1px solid rgba(107, 159, 196, 0.4);
  border-radius: var(--hf-r-pill); background: transparent; color: #3d7ea6; cursor: pointer;

  min-height: var(--hf-ctrl-mini);
}
.hrp-act.danger { border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.4); color: #b04a3a; }
.hrp-act:hover { background: rgba(107, 159, 196, 0.1); }
.hrp-export {
  margin: var(--hf-s-sm) 0 0; padding: var(--hf-s-sm); max-height: 220px; overflow: auto;
  font-size: var(--hf-f-xs); line-height: 1.6; color: #3a4a5a; background: rgba(26, 26, 46, 0.05);
  border-radius: var(--hf-r-sm); white-space: pre-wrap; font-family: inherit;
}


/* W2 第十批-D：浅底提亮/加深（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5 且底色 lum<0.6（深底深字/中灰底深字），
   改用组件级令牌 + 浅底后代选择器调整文字；fallback 取原值 ⇒ 深底渲染不变；
   覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .hrp-period { --w2-hrp-period-fg: rgb(40,40,40); }
/* W2 A4 尾部：.hrp-period.active 白字压 --accent-blue 派生浅紫底 rgb(148,135,252) 仅 2.95
   （A5 已证 --accent-blue 派生色压白字物理无解）⇒ 浅底改深墨字压浅紫底；
   非 active 态走上面的 --w2 令牌。深底 base 不动（值守恒）。 */
[data-bg="light"] .hrp-period.active { color: rgb(15, 9, 56); }
</style>

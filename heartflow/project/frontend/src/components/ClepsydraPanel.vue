<template>
  <section class="clp" aria-label="更漏工作光仪">
    <div class="clp-head">
      <span class="clp-title">⏳ 工作光仪</span>
      <span class="clp-sub">手动计时 · 分类组织 · 光仪编织 · 时间哨塔</span>
    </div>

    <!-- 光仪状态 -->
    <div class="clp-block">
      <span class="clp-block-label">光仪聚集</span>
      <div class="clp-state">
        <div class="clp-state-ring" :style="ringStyle">
          <span class="clp-state-core">{{ running ? '⏸' : '▶' }}</span>
        </div>
        <div class="clp-state-meta">
          <div class="clp-state-row">
            <span class="clp-state-name">光丝密度</span>
            <span class="clp-state-val">{{ Math.round(state.threadDensity * 100) }}%</span>
          </div>
          <div class="clp-state-row">
            <span class="clp-state-name">主导色相</span>
            <span class="clp-state-val">{{ dominantLabel }}</span>
          </div>
          <div class="clp-state-row">
            <span class="clp-state-name">旋转速度</span>
            <span class="clp-state-val">{{ Math.round(state.rotationSpeed * 100) }}%</span>
          </div>
        </div>
      </div>
    </div>

    <!-- 工作计时 -->
    <div class="clp-block">
      <span class="clp-block-label">工作计时</span>
      <div v-if="running" class="clp-running">
        <span class="clp-running-icon">{{ WORK_CATEGORY_META[running.category].icon }}</span>
        <div class="clp-running-body">
          <strong class="clp-running-name">{{ WORK_CATEGORY_META[running.category].label }} · {{ intensityLabel(running.intensity) }}</strong>
          <span class="clp-running-time">{{ fmtClock(runningStartedAt) }}</span>
        </div>
        <button type="button" class="clp-btn clp-btn--stop" @click="stop">⏹ 结束</button>
      </div>
      <div v-else class="clp-start">
        <select v-model="startCategory" class="clp-select">
          <option v-for="c in categoryOptions" :key="c.key" :value="c.key">{{ c.icon }} {{ c.label }}</option>
        </select>
        <button type="button" class="clp-btn clp-btn--primary" @click="start">▶ 开始计时</button>
      </div>
    </div>

    <!-- 今日 / 本周汇总 -->
    <div class="clp-block">
      <div class="clp-tabs">
        <button
          v-for="m in summaryModes"
          :key="m.key"
          type="button"
          class="clp-tab"
          :class="{ active: summaryMode === m.key }"
          @click="summaryMode = m.key"
        >
          {{ m.label }}
        </button>
      </div>
      <div class="clp-summary">
        <div class="clp-summary-stat">
          <span class="clp-summary-val">{{ formatSeconds(summary.totalSeconds) }}</span>
          <span class="clp-summary-label">总时长</span>
        </div>
        <div class="clp-summary-stat">
          <span class="clp-summary-val">{{ summary.count }}</span>
          <span class="clp-summary-label">记录数</span>
        </div>
        <div class="clp-summary-stat">
          <span class="clp-summary-val">{{ formatSeconds(summary.avgSeconds) }}</span>
          <span class="clp-summary-label">平均单条</span>
        </div>
      </div>
      <div class="clp-bars">
        <div v-for="c in categoryOptions" :key="c.key" class="clp-bar-row">
          <span class="clp-bar-name">{{ c.icon }} {{ c.label }}</span>
          <div class="clp-bar-track">
            <i class="clp-bar-fill" :style="{ width: barWidth(c.key) + '%', background: c.color }" />
          </div>
          <span class="clp-bar-val">{{ formatSeconds(summary.byCategory[c.key]) }}</span>
        </div>
      </div>
    </div>

    <!-- 专注块 · 计划 vs 实际专注（INCR-425） -->
    <div class="clp-block" v-if="focusReport.rows.length">
      <span class="clp-block-label">专注块 · 计划 vs 实际专注</span>
      <div class="clp-fvp-rows">
        <div
          v-for="row in focusReport.rows"
          :key="row.blockId"
          class="clp-fvp"
          :class="{ 'clp-fvp--over': row.deltaMin > 0, 'clp-fvp--under': row.deltaMin < 0 }"
        >
          <div class="clp-fvp-head">
            <span class="clp-fvp-icon">{{ WORK_CATEGORY_META[row.category].icon }}</span>
            <strong class="clp-fvp-title">{{ row.title }}</strong>
            <span class="clp-fvp-sessions">×{{ row.sessionCount }}</span>
          </div>
          <div class="clp-fvp-body">
            <span class="clp-fvp-cell">
              <span class="clp-fvp-num">{{ row.plannedMin }}<i>分</i></span>
              <span class="clp-fvp-cap">计划</span>
            </span>
            <span class="clp-fvp-arrow">→</span>
            <span class="clp-fvp-cell">
              <span class="clp-fvp-num">{{ formatSeconds(row.actualSec) }}</span>
              <span class="clp-fvp-cap">实际专注</span>
            </span>
            <span
              class="clp-fvp-delta"
              :class="row.deltaMin >= 0 ? 'clp-fvp-delta--pos' : 'clp-fvp-delta--neg'"
            >
              {{ row.deltaMin >= 0 ? '+' : '' }}{{ row.deltaMin }}<i>分</i>
            </span>
          </div>
        </div>
      </div>
      <div class="clp-fvp-total">
        <span>合计</span>
        <span>计划 {{ focusReport.totalPlannedMin }}<i>分</i></span>
        <span>实际 {{ formatSeconds(focusReport.totalActualMin * 60) }}</span>
        <span
          class="clp-fvp-total-delta"
          :class="focusReport.totalDeltaMin >= 0 ? 'clp-fvp-delta--pos' : 'clp-fvp-delta--neg'"
        >偏差 {{ focusReport.totalDeltaMin >= 0 ? '+' : '' }}{{ focusReport.totalDeltaMin }}<i>分</i></span>
        <span>{{ focusReport.totalSessions }} 段</span>
      </div>
    </div>

    <!-- 专注趋势 · 月/季（INCR-427） -->
    <div class="clp-block" v-if="focusTrend.hasData">
      <div class="clp-trend-head">
        <span class="clp-block-label">专注趋势 · {{ trendPeriod === 'month' ? '近一月' : '近一季' }}</span>
        <div class="clp-tabs">
          <button
            v-for="m in trendPeriods"
            :key="m.key"
            type="button"
            class="clp-tab"
            :class="{ active: trendPeriod === m.key }"
            @click="trendPeriod = m.key"
          >{{ m.label }}</button>
        </div>
      </div>
      <div class="clp-trend-summary">
        <span>计划 {{ focusTrend.totalPlannedMin }}<i>分</i></span>
        <span>实际 {{ focusTrend.totalActualMin }}<i>分</i></span>
        <span class="clp-trend-rate" :class="rateClass(focusTrend.totalRate)">执行率 {{ Math.round(focusTrend.totalRate * 100) }}%</span>
      </div>
      <div class="clp-trend-chart">
        <div
          v-for="b in focusTrend.buckets"
          :key="b.key"
          class="clp-trend-col"
          :title="`${b.label} 计划${b.plannedMin}分 · 实际${b.actualMin}分 · 执行${Math.round(b.rate * 100)}%`"
        >
          <div class="clp-trend-track">
            <div class="clp-trend-goal" :style="{ bottom: trendPct(b.plannedMin) + '%' }"></div>
            <div class="clp-trend-actual" :class="rateClass(b.rate)" :style="{ height: trendPct(b.actualMin) + '%' }"></div>
          </div>
          <span class="clp-trend-label">{{ b.label }}</span>
        </div>
      </div>
    </div>

    <!-- 专注日历热力图（INCR-428） -->
    <div class="clp-block" v-if="focusHeatmap.hasData">
      <div class="clp-trend-head">
        <span class="clp-block-label">专注日历热力图 · {{ heatRange === 'year' ? '近一年' : '近一季' }}</span>
        <div class="clp-tabs">
          <button
            v-for="m in heatRanges"
            :key="m.key"
            type="button"
            class="clp-tab"
            :class="{ active: heatRange === m.key }"
            @click="heatRange = m.key"
          >{{ m.label }}</button>
        </div>
      </div>
      <div class="clp-heat-wrap">
        <div class="clp-heat-weekdays">
          <span>一</span><span></span><span>三</span><span></span><span>五</span><span></span><span>日</span>
        </div>
        <div class="clp-heatmap">
          <div
            v-for="d in focusHeatmap.days"
            :key="d.key"
            class="clp-heat-cell"
            :class="heatCellClass(d)"
            :style="heatCellStyle(d)"
            :title="heatTitle(d)"
          ></div>
        </div>
      </div>
      <div class="clp-heat-legend">
        <span class="clp-heat-legend-cell clp-heat--empty"></span><span>无数据</span>
        <span class="clp-heat-legend-cell" style="background: rgba(196, 106, 90, 0.3)"></span><span>偏低</span>
        <span class="clp-heat-legend-cell" style="background: rgba(196, 106, 90, 0.7)"></span><span>欠计划</span>
        <span class="clp-heat-legend-cell" style="background: rgba(143, 201, 154, 0.7)"></span><span>达标</span>
        <span class="clp-heat-legend-cell" style="background: rgba(143, 201, 154, 0.95)"></span><span>超额</span>
      </div>
    </div>

    <!-- 专注时段分布（INCR-429） -->
    <div class="clp-block" v-if="focusHourly.hasData">
      <div class="clp-trend-head">
        <span class="clp-block-label">专注时段分布 · {{ hourWindowLabel }}</span>
        <div class="clp-tabs">
          <button
            v-for="m in hourWindows"
            :key="m.key"
            type="button"
            class="clp-tab"
            :class="{ active: hourWindow === m.key }"
            @click="hourWindow = m.key"
          >{{ m.label }}</button>
        </div>
      </div>
      <div class="clp-hourly-chart">
        <div
          v-for="b in focusHourly.buckets"
          :key="b.hour"
          class="clp-hour-col"
        >
          <div
            class="clp-hour-bar"
            :class="{ 'clp-hour--peak': b.hour === focusHourly.peakHour }"
            :style="hourBarHeight(b.minutes)"
            :title="`${String(b.hour).padStart(2, '0')}:00 专注 ${Math.round(b.minutes)} 分`"
          ></div>
          <span class="clp-hour-tick" v-if="b.hour % 6 === 0">{{ b.hour }}</span>
        </div>
      </div>
      <div class="clp-hourly-summary">
        <span>高峰时段 <b>{{ String(focusHourly.peakHour).padStart(2, '0') }}:00</b>（约 {{ Math.round(focusHourly.peakMinutes) }} 分）</span>
        <span>窗口内共专注 <b>{{ Math.round((focusHourly.totalMinutes / 60) * 10) / 10 }}</b> 小时</span>
      </div>
    </div>

    <!-- 专注分类占比（INCR-430） -->
    <div class="clp-block" v-if="focusCategory.hasData">
      <div class="clp-trend-head">
        <span class="clp-block-label">专注分类占比 · {{ hourWindowLabel }}</span>
      </div>
      <div class="clp-cat-body">
        <div class="clp-cat-donut" :style="catDonutStyle(focusCategory)">
          <div class="clp-cat-hole">
            <span class="clp-cat-hole-num">{{ Math.round((focusCategory.totalMinutes / 60) * 10) / 10 }}</span>
            <span class="clp-cat-hole-unit">小时</span>
          </div>
        </div>
        <ul class="clp-cat-legend">
          <li v-for="s in focusCategory.slices" :key="s.category" class="clp-cat-legend-item">
            <span class="clp-cat-dot" :style="{ background: s.color }"></span>
            <span class="clp-cat-icon">{{ s.icon }}</span>
            <span class="clp-cat-name">{{ s.label }}</span>
            <span class="clp-cat-min">{{ Math.round(s.minutes) }} 分</span>
            <span class="clp-cat-pct">{{ s.pct }}%</span>
          </li>
        </ul>
      </div>
    </div>

    <!-- 专注目标达成率（INCR-431） -->
    <div class="clp-block">
      <div class="clp-trend-head">
        <span class="clp-block-label">专注目标达成率 · {{ goalWindow === 'today' ? '今日' : '本周' }}</span>
        <div class="clp-tabs">
          <button
            v-for="g in goalWindows"
            :key="g.key"
            type="button"
            class="clp-tab"
            :class="{ active: goalWindow === g.key }"
            @click="goalWindow = g.key"
          >{{ g.label }}</button>
        </div>
      </div>
      <div class="clp-goal-set">
        <span class="clp-goal-set-label">每日目标</span>
        <input v-model.number="goalDraft" type="number" min="0" class="clp-input clp-input--num" placeholder="分钟" />
        <button type="button" class="clp-btn clp-btn--primary" @click="saveFocusGoal">保存</button>
      </div>
      <div class="clp-goal-body" v-if="focusGoalProgress.hasGoal">
        <div class="clp-goal-track">
          <div
            class="clp-goal-fill"
            :class="{ 'clp-goal--done': focusGoalProgress.achieved }"
            :style="{ width: goalBarPct(focusGoalProgress) + '%' }"
          ></div>
        </div>
        <div class="clp-goal-summary">
          <span>实际 <b>{{ Math.round(focusGoalProgress.actualMinutes) }}</b> / 目标 <b>{{ focusGoalProgress.goalMinutes }}</b> 分</span>
          <span>达成率 <b>{{ Math.round(focusGoalProgress.rate * 100) }}%</b></span>
          <span>{{ goalHint(focusGoalProgress) }}</span>
        </div>
      </div>
    </div>

    <!-- 专注连续天数（INCR-432） -->
    <div class="clp-block" v-if="focusStreak.hasData">
      <span class="clp-block-label">专注连续天数</span>
      <div class="clp-streak-body">
        <div class="clp-streak-item">
          <span class="clp-streak-num">🔥 {{ focusStreak.current }}</span>
          <span class="clp-streak-cap">当前连击（天）</span>
        </div>
        <div class="clp-streak-item">
          <span class="clp-streak-num">{{ focusStreak.longest }}</span>
          <span class="clp-streak-cap">最长连击（天）</span>
        </div>
        <div class="clp-streak-item">
          <span class="clp-streak-num">{{ focusStreak.activeDays }}</span>
          <span class="clp-streak-cap">活跃天数</span>
        </div>
      </div>
    </div>

    <!-- 周/月复盘报告（INCR-433） -->
    <div class="clp-block" v-if="focusReview.hasData">
      <div class="clp-trend-head">
        <span class="clp-block-label">专注复盘 · {{ focusReview.windowLabel }}</span>
      </div>
      <div class="clp-review-grid">
        <div class="clp-review-cell">
          <span class="clp-review-cap">总专注</span>
          <span class="clp-review-val">{{ Math.round((focusReview.totalMinutes / 60) * 10) / 10 }} 小时</span>
        </div>
        <div class="clp-review-cell">
          <span class="clp-review-cap">活跃天数</span>
          <span class="clp-review-val">{{ focusReview.activeDays }} 天</span>
        </div>
        <div class="clp-review-cell">
          <span class="clp-review-cap">日均（活跃天）</span>
          <span class="clp-review-val">{{ Math.round(focusReview.avgMinutesPerActiveDay) }} 分</span>
        </div>
        <div class="clp-review-cell">
          <span class="clp-review-cap">高峰时段</span>
          <span class="clp-review-val">{{ String(focusReview.peakHour).padStart(2, '0') }}:00</span>
        </div>
        <div class="clp-review-cell">
          <span class="clp-review-cap">主领域</span>
          <span class="clp-review-val">{{ focusReview.topCategoryLabel || '—' }}</span>
        </div>
        <div class="clp-review-cell">
          <span class="clp-review-cap">当前连击</span>
          <span class="clp-review-val">{{ focusReview.streak }} 天</span>
        </div>
      </div>
    </div>

    <!-- 时间哨塔（倒计时） -->
    <div class="clp-block">
      <span class="clp-block-label">时间哨塔 · {{ timers.length }}</span>
      <div class="clp-countdown-add">
        <input v-model="cdLabel" class="clp-input" placeholder="名称（如：番茄专注）" />
        <select v-model="cdCategory" class="clp-select">
          <option v-for="c in categoryOptions" :key="c.key" :value="c.key">{{ c.icon }} {{ c.label }}</option>
        </select>
        <input v-model.number="cdSeconds" type="number" min="1" class="clp-input clp-input--num" placeholder="秒数" />
        <select v-model="cdRepeat" class="clp-select">
          <option v-for="(m, k) in COUNTDOWN_REPEAT_META" :key="k" :value="k">{{ m.icon }} {{ m.label }}</option>
        </select>
        <button type="button" class="clp-btn clp-btn--primary" :disabled="!cdLabel.trim() || cdSeconds < 1" @click="addCountdown">添加</button>
      </div>
      <div v-if="timers.length" class="clp-cd-list">
        <div v-for="t in timers" :key="t.id" class="clp-cd" :class="`clp-cd--${t.status}`">
          <span class="clp-cd-icon">{{ WORK_CATEGORY_META[t.category].icon }}</span>
          <div class="clp-cd-body">
            <div class="clp-cd-head">
              <strong class="clp-cd-name">{{ t.label }}</strong>
              <span class="clp-cd-status">{{ countdownStatusLabel(t.status) }}</span>
            </div>
            <span class="clp-cd-time">{{ fmtCountdown(t) }}</span>
            <span class="clp-cd-meta">{{ countdownRepeatLabel(t.repeat) }} · {{ formatSeconds(t.totalSeconds) }}</span>
          </div>
          <div class="clp-cd-actions">
            <button v-if="t.status === 'idle' || t.status === 'paused'" type="button" class="clp-btn" @click="cdStart(t.id)">▶</button>
            <button v-else-if="t.status === 'running'" type="button" class="clp-btn" @click="cdPause(t.id)">⏸</button>
            <button v-if="t.status !== 'idle'" type="button" class="clp-btn" @click="cdReset(t.id)">↺</button>
            <button type="button" class="clp-btn clp-btn--danger" @click="cdRemove(t.id)">✕</button>
          </div>
        </div>
      </div>
      <p v-else class="clp-empty">还没有倒计时。添加一个哨塔，到点静默转为工作记录。</p>
    </div>

    <!-- 记录列表 -->
    <div class="clp-block">
      <span class="clp-block-label">记录 · {{ records.length }}</span>
      <div v-if="records.length" class="clp-records">
        <div v-for="g in recordsByDate" :key="g.date" class="clp-date-group">
          <span class="clp-date-label">{{ g.date }}</span>
          <div v-for="r in g.items" :key="r.id" class="clp-record">
            <span class="clp-record-icon">{{ WORK_CATEGORY_META[r.category].icon }}</span>
            <div class="clp-record-body">
              <div class="clp-record-head">
                <strong class="clp-record-name">{{ WORK_CATEGORY_META[r.category].label }}</strong>
                <span class="clp-record-meta">{{ intensityLabel(r.intensity) }} · {{ formatSeconds(r.durationSeconds) }}</span>
              </div>
              <span v-if="r.note" class="clp-record-note">{{ r.note }}</span>
            </div>
            <button type="button" class="clp-btn clp-btn--danger" @click="removeRecord(r.id)">✕</button>
          </div>
        </div>
      </div>
      <p v-else class="clp-empty">暂无工作记录。开始一段计时，光仪将随之聚集。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import {
  useClepsydra,
  useClepsydraCountdown,
  useTimeBlock,
  aggregateFocusVsPlan,
  buildFocusTrend,
  buildFocusHeatmap,
  buildFocusHourly,
  buildFocusCategoryBreakdown,
  computeFocusGoalProgress,
  computeFocusStreak,
  buildFocusReview,
  weekDaysOf,
  todayKey,
  WORK_CATEGORY_META,
  intensityLabel,
  formatSeconds,
  COUNTDOWN_REPEAT_META,
  countdownStatusLabel,
  countdownRepeatLabel,
  countdownRemaining,
} from '../modules/clepsydra'
import type { WorkCategory, CountdownRepeat, CountdownTimer, FocusVsPlanReport, FocusTrend, TrendPeriod, FocusHeatmap, HeatRange, HeatDay, FocusHourly, HourWindow, FocusCategoryBreakdown, FocusGoalWindow, FocusGoalProgress, FocusStreak, FocusReview } from '../modules/clepsydra'

const clepsydra = useClepsydra()
const countdown = useClepsydraCountdown()
const tb = useTimeBlock()

const records = computed(() => clepsydra.records.value)
const running = computed(() => clepsydra.running.value)
const timers = computed(() => countdown.timers.value)

const summaryMode = ref<'day' | 'week'>('day')
const now = ref(new Date())

const summary = computed(() => clepsydra.summary(summaryMode.value, now.value))
const state = computed(() => clepsydra.state(now.value))
const recordsByDate = computed(() => clepsydra.recordsByDate())

/**
 * 专注块 · 计划 vs 实际专注（INCR-425）：复用时间块排程与更漏专注会话，
 * 随 summaryMode 在「今日 / 本周」窗口内聚合。仅展示、不写存储、不发提醒。
 */
const focusReport = computed<FocusVsPlanReport>(() => {
  const recs = clepsydra.records.value
  if (summaryMode.value === 'day') {
    const today = todayKey()
    return aggregateFocusVsPlan(tb.blocks.value, recs, d => d === today)
  }
  const days = new Set(weekDaysOf(now.value))
  return aggregateFocusVsPlan(tb.blocks.value, recs, d => days.has(d))
})

/**
 * 专注趋势（INCR-427）：月/季时间窗内「计划 vs 实际专注」时间序列。
 * 复用 buildFocusTrend，随趋势周期（月/季）聚合，纯展示、不写存储、不发提醒。
 */
const trendPeriod = ref<TrendPeriod>('month')
const focusTrend = computed<FocusTrend>(() =>
  buildFocusTrend(tb.blocks.value, clepsydra.records.value, trendPeriod.value, now.value),
)
const trendPeriods = [
  { key: 'month' as const, label: '月' },
  { key: 'quarter' as const, label: '季' },
]
function trendPct(min: number): number {
  if (focusTrend.value.chartMax <= 0) return 0
  return Math.min(100, Math.round((min / focusTrend.value.chartMax) * 100))
}
function rateClass(rate: number): string {
  return rate >= 1 ? 'clp-trend--over' : 'clp-trend--under'
}

/**
 * 专注日历热力图（INCR-428）：季/年窗口内逐日「计划 vs 实际专注」强度网格。
 * 复用 buildFocusHeatmap，纯展示、不写存储、不发提醒。
 */
const heatRange = ref<HeatRange>('quarter')
const heatWindowDays = computed(() => (heatRange.value === 'year' ? 364 : 91))
const focusHeatmap = computed<FocusHeatmap>(() =>
  buildFocusHeatmap(tb.blocks.value, clepsydra.records.value, now.value, heatWindowDays.value),
)
const heatRanges = [
  { key: 'quarter' as const, label: '季' },
  { key: 'year' as const, label: '年' },
]
function heatCellClass(d: HeatDay): string {
  if (d.isFuture) return 'clp-heat--future'
  if (!d.hasData) return 'clp-heat--empty'
  return d.rate >= 1 ? 'clp-heat--over' : 'clp-heat--under'
}
function heatCellStyle(d: HeatDay): Record<string, string> {
  if (d.isFuture) return { background: 'rgba(255, 255, 255, 0.02)' }
  if (!d.hasData) return { background: 'rgba(255, 255, 255, 0.05)' }
  const over = d.rate >= 1
  const rgb = over ? '143, 201, 154' : '196, 106, 90'
  const alpha = over
    ? Math.min(0.55 + 0.4 * Math.min(Math.max(d.rate - 1, 0), 0.5) / 0.5, 0.95)
    : 0.25 + 0.6 * d.rate
  return { background: `rgba(${rgb}, ${alpha.toFixed(2)})` }
}
function heatTitle(d: HeatDay): string {
  if (d.isFuture) return `${d.label}（未来）`
  if (!d.hasData) return `${d.label} 无数据`
  return `${d.label} 计划${d.plannedMin}分 · 实际${d.actualMin}分 · 执行${Math.round(d.rate * 100)}%`
}

/**
 * 专注时段分布（INCR-429）：按小时聚合实际专注分钟，看一天内专注高峰/低谷。
 * 复用 buildFocusHourly，纯展示、不写存储、不发提醒。
 */
const hourWindow = ref<HourWindow>('month')
const hourWindowDays = computed(() =>
  hourWindow.value === 'week' ? 7 : hourWindow.value === 'month' ? 30 : 91,
)
const focusHourly = computed<FocusHourly>(() =>
  buildFocusHourly(clepsydra.records.value, now.value, hourWindowDays.value),
)
const hourWindows = [
  { key: 'week' as const, label: '本周' },
  { key: 'month' as const, label: '近一月' },
  { key: 'quarter' as const, label: '近一季' },
]
const hourWindowLabel = computed(() =>
  hourWindow.value === 'week' ? '本周' : hourWindow.value === 'month' ? '近一月' : '近一季',
)
const HOUR_CHART_MAX = 64
function hourBarHeight(min: number): Record<string, string> {
  const max = focusHourly.value.peakMinutes
  const h = max > 0 ? Math.max(2, (min / max) * HOUR_CHART_MAX) : 2
  return { height: `${h}px` }
}

/**
 * 专注分类占比（INCR-430）：按五色领域聚合实际专注分钟占比，看时间花在哪。
 * 复用 buildFocusCategoryBreakdown，纯展示、不写存储、不发提醒；窗口跟随 hourWindow。
 */
const focusCategory = computed<FocusCategoryBreakdown>(() =>
  buildFocusCategoryBreakdown(clepsydra.records.value, now.value, hourWindowDays.value),
)
function catDonutStyle(b: FocusCategoryBreakdown): Record<string, string> {
  if (!b.hasData) return {}
  let acc = 0
  const stops: string[] = []
  for (const s of b.slices) {
    const deg = (s.minutes / b.totalMinutes) * 360
    stops.push(`${s.color} ${acc}deg ${acc + deg}deg`)
    acc += deg
  }
  return { background: `conic-gradient(${stops.join(', ')})` }
}

/**
 * 专注目标达成率（INCR-431）：对照日目标看今日/本周达成率与缺口。
 * 目标值走轻量 KV 存储（hf:clepsydra_focus_goal），其余纯展示、不发提醒。
 */
const goalWindow = ref<FocusGoalWindow>('today')
const goalDraft = ref<number>(tb.focusGoal.value)
const focusGoalProgress = computed<FocusGoalProgress>(() =>
  computeFocusGoalProgress(clepsydra.records.value, tb.focusGoal.value, goalWindow.value, now.value),
)
const goalWindows = [
  { key: 'today' as const, label: '今日' },
  { key: 'week' as const, label: '本周' },
]
function saveFocusGoal(): void {
  tb.setFocusGoal(goalDraft.value)
}
function goalBarPct(p: FocusGoalProgress): number {
  if (!p.hasGoal) return 0
  return Math.min(100, Math.max(0, p.rate * 100))
}
function goalHint(p: FocusGoalProgress): string {
  if (!p.hasGoal) return '未设目标'
  if (p.achieved) return `已达标（超额 ${Math.round(p.actualMinutes - p.goalMinutes)} 分）`
  return `还差 ${Math.round(p.remainingMinutes)} 分达标`
}

/** 专注连续天数（INCR-432）：当前连击 / 最长连击 / 活跃天数，纯展示、不写存储。 */
const focusStreak = computed<FocusStreak>(() => computeFocusStreak(clepsydra.records.value, now.value))

/** 周/月复盘报告（INCR-433）：汇总已有分析轴，纯展示、不写存储。 */
const focusReview = computed<FocusReview>(() =>
  buildFocusReview(clepsydra.records.value, now.value, hourWindowDays.value),
)

const categoryOptions = (Object.keys(WORK_CATEGORY_META) as WorkCategory[]).map(k => ({
  key: k,
  label: WORK_CATEGORY_META[k].label,
  icon: WORK_CATEGORY_META[k].icon,
  color: WORK_CATEGORY_META[k].color,
}))

const summaryModes = [
  { key: 'day' as const, label: '今日' },
  { key: 'week' as const, label: '本周' },
]

const dominantLabel = computed(() => {
  const order: WorkCategory[] = ['project', 'daily', 'study', 'create', 'custom']
  const maxIdx = state.value.balanceIndex.reduce(
    (best, v, i) => (v > best.v ? { v, i } : best),
    { v: -1, i: 0 },
  ).i
  return WORK_CATEGORY_META[order[maxIdx]].label
})

const ringStyle = computed(() => ({
  // 透明玻璃质感，对齐幕僚玉珠：冷白月光进度弧（半透明），背景可透出
  background: `conic-gradient(rgba(216, 232, 252, 0.45) ${Math.round(state.value.threadDensity * 360)}deg, rgba(255, 255, 255, 0.05) 0deg)`,
  animation: `clp-spin ${Math.round(20 - state.value.rotationSpeed * 12)}s linear infinite`,
  // 提升为独立合成层：conic-gradient 只在首帧绘制，后续旋转由 GPU 变换纹理，
  // 避免每帧重绘渐变（移动端 WebView 上表现为闪烁）。
  willChange: 'transform',
}))

function barWidth(key: WorkCategory): number {
  const total = summary.value.totalSeconds
  if (total <= 0) return 0
  return Math.round((summary.value.byCategory[key] / total) * 100)
}

// ---- 工作计时 ----
const startCategory = ref<WorkCategory>('project')
const runningStartedAt = ref(new Date())

function start() {
  clepsydra.startTimer({ category: startCategory.value })
  runningStartedAt.value = new Date()
}

function stop() {
  clepsydra.stopTimer()
}

function fmtClock(d: Date): string {
  const diff = Math.max(0, Math.floor((now.value.getTime() - d.getTime()) / 1000))
  const h = Math.floor(diff / 3600)
  const m = Math.floor((diff % 3600) / 60)
  const s = diff % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

// ---- 倒计时 ----
const cdLabel = ref('')
const cdCategory = ref<WorkCategory>('project')
const cdSeconds = ref(1500)
const cdRepeat = ref<CountdownRepeat>('once')

function addCountdown() {
  countdown.add({
    label: cdLabel.value.trim(),
    category: cdCategory.value,
    totalSeconds: cdSeconds.value,
    repeat: cdRepeat.value,
  })
  cdLabel.value = ''
}

function cdStart(id: string) { countdown.start(id, now.value) }
function cdPause(id: string) { countdown.pause(id, now.value) }
function cdReset(id: string) { countdown.reset(id) }
function cdRemove(id: string) { countdown.remove(id) }

function fmtCountdown(t: CountdownTimer): string {
  const s = countdownRemaining(t, now.value)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
}

function removeRecord(id: string) {
  clepsydra.removeRecord(id)
}

// ---- 每秒推进 ----
let timer: ReturnType<typeof setInterval> | null = null
timer = setInterval(() => {
  now.value = new Date()
  countdown.tickAll(now.value)
}, 1000)

watch(running, (r) => {
  if (r) runningStartedAt.value = new Date(r.startedAt)
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})
</script>

<style scoped>
.clp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: rgba(14, 16, 24, 0.42);
  border: 1px solid rgba(255, 255, 255, 0.06);
  backdrop-filter: blur(10px);
}
.clp-head { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.clp-title { font-size: var(--hf-f-md); font-weight: var(--hf-fw-semibold); letter-spacing: 1px; color: var(--text-primary); }
.clp-sub { font-size: var(--hf-f-xs); color: var(--w2-clp-sub-fg, var(--text-secondary)); }
.clp-block { display: flex; flex-direction: column; gap: var(--hf-s-sm); padding-top: var(--hf-s-xs); }
.clp-block-label { font-size: var(--hf-f-xs); letter-spacing: 1px; color: var(--w2-clp-block-label-fg, var(--text-secondary)); }

.clp-state { display: flex; align-items: center; gap: var(--hf-s-lg); }
.clp-state-ring {
  width: 72px; height: 72px; border-radius: 50%; flex-shrink: 0;
  display: flex; align-items: center; justify-content: center;
  /* 透明玻璃质感，对齐幕僚玉珠：细冷白描边 + 柔月光晕，背景透出 */
  border: 1px solid rgba(216, 232, 252, 0.35);
  box-shadow: 0 0 22px rgba(165, 195, 235, 0.28);
}
.clp-state-core { font-size: var(--hf-f-xl); }
.clp-state-meta { flex: 1; display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.clp-state-row { display: flex; justify-content: space-between; font-size: var(--hf-f-xs); }
.clp-state-name { color: var(--w2-clp-state-name-fg, var(--text-secondary)); }
.clp-state-val { color: var(--text-primary); font-variant-numeric: tabular-nums; }

.clp-running, .clp-start { display: flex; align-items: center; gap: var(--hf-s-sm); }
.clp-running {
  padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.06);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
}
.clp-running-icon { font-size: var(--hf-icon-md); }
.clp-running-body { flex: 1; display: flex; flex-direction: column; }
.clp-running-name { font-size: var(--hf-f-sm); }
.clp-running-time { font-size: var(--hf-f-lg); font-variant-numeric: tabular-nums; color: var(--accent); }
.clp-start { gap: var(--hf-s-sm); }

.clp-tabs { display: flex; gap: var(--hf-s-xs); }
.clp-tab {
  padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-pill); font-size: var(--hf-f-xs); cursor: pointer;
  border: 1px solid rgba(var(--accent-rgb), 0.1); background: transparent; color: var(--w2-clp-tab-fg, var(--text-secondary));
}
.clp-tab.active { background: rgba(var(--accent-rgb), 0.14); color: var(--accent-text); border-color: rgba(var(--accent-rgb), 0.3); }

.clp-summary { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--hf-s-sm); }
.clp-summary-stat {
  display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs); border-radius: var(--hf-r-md);
  background: var(--bg-surface); border: 1px solid rgba(255, 255, 255, 0.05);
}
.clp-summary-val { font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); color: var(--text-primary); font-variant-numeric: tabular-nums; }
.clp-summary-label { font-size: var(--hf-f-micro); color: var(--text-secondary); }

.clp-bars { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.clp-bar-row { display: flex; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); }
.clp-bar-name { width: 64px; flex-shrink: 0; color: var(--w2-clp-bar-name-fg, var(--text-secondary)); }
.clp-bar-track { flex: 1; height: 6px; border-radius: var(--hf-r-hair); background: rgba(255, 255, 255, 0.05); overflow: hidden; }
.clp-bar-fill { display: block; height: 100%; border-radius: var(--hf-r-hair); transition: width var(--hf-motion-2xl) var(--hf-ease-base); }
.clp-bar-val { width: 52px; text-align: right; color: var(--text-primary); font-variant-numeric: tabular-nums; }

.clp-countdown-add { display: flex; gap: var(--hf-s-xs); flex-wrap: wrap; }
.clp-input, .clp-select {
  padding: var(--hf-s-sm) var(--hf-s-sm); border-radius: var(--hf-r-sm); font-size: var(--hf-f-xs); color: var(--text-primary);
  border: 1px solid rgba(var(--accent-rgb), 0.12); background: rgba(255, 255, 255, 0.04); outline: none;
}
.clp-input { flex: 1; min-width: 120px; }
.clp-input--num { flex: 0 0 90px; }
.clp-select { flex: 0 0 auto; cursor: pointer; }

.clp-cd-list { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.clp-cd {
  display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md); background: var(--bg-surface);
  border: 1px solid rgba(255, 255, 255, 0.05);
}
.clp-cd--running { border-color: rgba(var(--accent-rgb), 0.25); background: rgba(var(--accent-rgb), 0.05); }
.clp-cd--done { opacity: 0.6; }
.clp-cd-icon { font-size: var(--hf-icon-md); }
.clp-cd-body { flex: 1; display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.clp-cd-head { display: flex; align-items: center; gap: var(--hf-s-sm); }
.clp-cd-name { font-size: var(--hf-f-sm); }
.clp-cd-status { font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-pill); background: rgba(var(--accent-rgb), 0.1); color: var(--accent); }
.clp-cd-time { font-size: var(--hf-f-md); font-variant-numeric: tabular-nums; }
.clp-cd-meta { font-size: var(--hf-f-micro); color: var(--text-secondary); }
.clp-cd-actions { display: flex; gap: var(--hf-s-xs); }

.clp-btn {
  padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-sm); font-size: var(--hf-f-xs); cursor: pointer;
  border: 1px solid rgba(var(--accent-rgb), 0.15); background: rgba(255, 255, 255, 0.04); color: var(--w2-clp-btn-fg, var(--text-secondary));
}
.clp-btn:hover:not(:disabled) { background: rgba(var(--accent-rgb), 0.12); color: var(--w2-clp-btn-fg, var(--text-primary)); }
.clp-btn:disabled { opacity: 0.4; cursor: not-allowed; }
.clp-btn--primary { background: rgba(var(--accent-rgb), 0.14); color: var(--accent-text); border-color: rgba(var(--accent-rgb), 0.3); }
.clp-btn--stop { color: var(--w2-clp-btn-fg, #c46a5a); border-color: rgba(196, 106, 90, 0.3); }
.clp-btn--danger { color: var(--w2-clp-btn-fg, #c46a5a); border-color: rgba(196, 106, 90, 0.2); }

.clp-records { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.clp-date-group { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.clp-date-label { font-size: var(--hf-f-xs); color: var(--text-secondary); letter-spacing: 1px; }
.clp-record {
  display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-md); background: rgba(255, 255, 255, 0.02);
  border: 1px solid rgba(255, 255, 255, 0.04);
}
.clp-record-icon { font-size: var(--hf-icon-sm); }
.clp-record-body { flex: 1; display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.clp-record-head { display: flex; align-items: center; gap: var(--hf-s-sm); }
.clp-record-name { font-size: var(--hf-f-xs); }
.clp-record-meta { font-size: var(--hf-f-micro); color: var(--text-secondary); }
.clp-record-note { font-size: var(--hf-f-xs); color: var(--text-secondary); }

.clp-empty { font-size: var(--hf-f-xs); color: var(--w2-clp-empty-fg, var(--text-secondary)); text-align: center; padding: var(--hf-s-md) 0; }

/* ---- 专注块 · 计划 vs 实际专注（INCR-425） ---- */
.clp-fvp-rows { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.clp-fvp {
  display: flex; flex-direction: column; gap: var(--hf-s-xs); padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md); background: var(--bg-surface);
  border: 1px solid rgba(255, 255, 255, 0.05);
  border-left: 3px solid rgba(var(--accent-rgb), 0.35);
}
.clp-fvp--over { border-left-color: rgba(143, 201, 154, 0.55); }
.clp-fvp--under { border-left-color: rgba(196, 106, 90, 0.5); }
.clp-fvp-head { display: flex; align-items: center; gap: var(--hf-s-sm); }
.clp-fvp-icon { font-size: var(--hf-icon-sm); }
.clp-fvp-title { flex: 1; font-size: var(--hf-f-sm); color: var(--text-primary); }
.clp-fvp-sessions { font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-pill); background: rgba(var(--accent-rgb), 0.1); color: var(--accent); }
.clp-fvp-body { display: flex; align-items: center; gap: var(--hf-s-sm); }
.clp-fvp-cell { display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs); }
.clp-fvp-num { font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); color: var(--text-primary); font-variant-numeric: tabular-nums; }
.clp-fvp-num i { font-size: var(--hf-f-micro); font-style: normal; color: var(--text-secondary); margin-left: var(--hf-s-xxs); }
.clp-fvp-cap { font-size: var(--hf-f-micro); color: var(--text-secondary); }
.clp-fvp-arrow { font-size: var(--hf-f-base); color: var(--text-secondary); }
.clp-fvp-delta { margin-left: auto; font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); font-variant-numeric: tabular-nums; }
.clp-fvp-delta--pos { color: rgb(143, 201, 154); }
.clp-fvp-delta--neg { color: rgb(196, 132, 120); }
.clp-fvp-total {
  display: flex; flex-wrap: wrap; align-items: center; gap: var(--hf-s-xs) var(--hf-s-md);
  padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-md); font-size: var(--hf-f-xs); color: var(--text-secondary);
  background: rgba(255, 255, 255, 0.02); border: 1px solid rgba(255, 255, 255, 0.04);
}
.clp-fvp-total span { white-space: nowrap; }
.clp-fvp-total-delta { font-weight: var(--hf-fw-semibold); }

/* ---- 专注趋势 · 月/季（INCR-427） ---- */
.clp-trend-head { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-sm); }
.clp-trend-summary { display: flex; flex-wrap: wrap; align-items: center; gap: var(--hf-s-xs) var(--hf-s-md); font-size: var(--hf-f-xs); color: var(--text-secondary); }
.clp-trend-summary i { font-style: normal; font-size: var(--hf-f-micro); margin-left: var(--hf-s-xxs); }
.clp-trend-rate { font-weight: var(--hf-fw-semibold); }
.clp-trend-rate.clp-trend--over { color: rgb(143, 201, 154); }
.clp-trend-rate.clp-trend--under { color: rgb(196, 132, 120); }
.clp-trend-chart {
  display: flex; align-items: flex-end; gap: var(--hf-s-xxs); overflow-x: auto;
  padding-bottom: var(--hf-s-xxs); scrollbar-width: thin;
}
.clp-trend-col { display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs); flex: 0 0 auto; min-width: 11px; }
.clp-trend-track {
  position: relative; width: 11px; height: 64px;
  background: rgba(255, 255, 255, 0.04); border-radius: var(--hf-r-hair); overflow: hidden;
}
.clp-trend-actual {
  position: absolute; left: 0; right: 0; bottom: 0; border-radius: var(--hf-r-hair) var(--hf-r-hair) 0 0;
  background: var(--accent); transition: height var(--hf-motion-xl) var(--hf-ease-base);
}
.clp-trend-actual.clp-trend--over { background: rgb(143, 201, 154); }
.clp-trend-actual.clp-trend--under { background: rgb(196, 132, 120); }
.clp-trend-goal { position: absolute; left: -1px; right: -1px; height: 2px; background: rgba(255, 255, 255, 0.42); }
.clp-trend-label { font-size: var(--hf-f-micro); color: var(--text-secondary); white-space: nowrap; }

/* ---- 专注日历热力图（INCR-428） ---- */
.clp-heat-wrap { display: flex; gap: var(--hf-s-xs); }
.clp-heat-weekdays {
  display: grid; grid-template-rows: repeat(7, 12px); gap: var(--hf-s-xxs);
  font-size: var(--hf-f-micro); color: var(--text-secondary); align-items: center;
}
.clp-heat-weekdays span { display: flex; align-items: center; height: 12px; }
.clp-heatmap {
  display: grid; grid-template-rows: repeat(7, 12px); grid-auto-flow: column;
  grid-auto-columns: 12px; gap: var(--hf-s-xxs); overflow-x: auto; padding-bottom: var(--hf-s-xxs); scrollbar-width: thin;
}
.clp-heat-cell { width: 12px; height: 12px; border-radius: var(--hf-r-hair); background: rgba(255, 255, 255, 0.05); transition: background var(--hf-motion-md) var(--hf-ease-base); }
.clp-heat-cell.clp-heat--future { opacity: 0.4; }
.clp-heat-cell.clp-heat--empty { background: rgba(255, 255, 255, 0.05); }
.clp-heat-legend { display: flex; align-items: center; flex-wrap: wrap; gap: var(--hf-s-xs) var(--hf-s-sm); font-size: var(--hf-f-micro); color: var(--text-secondary); }
.clp-heat-legend-cell { width: 11px; height: 11px; border-radius: var(--hf-r-hair); background: rgba(255, 255, 255, 0.05); }
.clp-heat-legend-cell.clp-heat--empty { background: rgba(255, 255, 255, 0.05); }

/* ---- 专注时段分布（INCR-429） ---- */
.clp-hourly-chart {
  display: flex; align-items: flex-end; gap: var(--hf-s-xxs); height: 64px;
  padding: var(--hf-s-xs) 0 var(--hf-s-xxs); overflow-x: auto; scrollbar-width: thin;
}
.clp-hour-col { display: flex; flex-direction: column; align-items: center; justify-content: flex-end; min-width: 9px; height: 100%; }
.clp-hour-bar {
  width: 7px; border-radius: var(--hf-r-hair) var(--hf-r-hair) 0 0;
  background: linear-gradient(to top, rgba(196, 106, 90, 0.55), rgba(196, 106, 90, 0.85));
  transition: height var(--hf-motion-lg) var(--hf-ease-base);
}
.clp-hour-bar.clp-hour--peak {
  background: linear-gradient(to top, rgba(143, 201, 154, 0.65), rgba(143, 201, 154, 0.95));
}
.clp-hour-tick { font-size: var(--hf-f-micro); color: var(--text-secondary); margin-top: var(--hf-s-xxs); line-height: 1; }
.clp-hourly-summary { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs) var(--hf-s-md); font-size: var(--hf-f-xs); color: var(--text-secondary); margin-top: var(--hf-s-xs); }
.clp-hourly-summary b { color: var(--text-primary); font-weight: var(--hf-fw-semibold); }

.clp-cat-body { display: flex; align-items: center; gap: var(--hf-s-lg); margin-top: var(--hf-s-sm); flex-wrap: wrap; }
.clp-cat-donut {
  position: relative; width: 132px; height: 132px; border-radius: 50%; flex: 0 0 auto;
  box-shadow: 0 4px 18px rgba(0,0,0,0.28), inset 0 0 0 1px rgba(255,255,255,0.06);
}
.clp-cat-hole {
  position: absolute; inset: 26px; border-radius: 50%;
  background: var(--glass-bg, rgba(28,22,18,0.82));
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  box-shadow: inset 0 0 0 1px rgba(255,255,255,0.05);
}
.clp-cat-hole-num { font-size: var(--hf-f-xl); font-weight: var(--hf-fw-bold); color: var(--text-primary); line-height: 1; }
.clp-cat-hole-unit { font-size: var(--hf-f-xs); color: var(--text-secondary); margin-top: var(--hf-s-xxs); }
.clp-cat-legend { list-style: none; margin: 0; padding: 0; flex: 1 1 180px; display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.clp-cat-legend-item { display: flex; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); color: var(--text-secondary); }
.clp-cat-dot { width: 10px; height: 10px; border-radius: 50%; flex: 0 0 auto; }
.clp-cat-icon { width: 16px; text-align: center; }
.clp-cat-name { color: var(--text-primary); font-weight: var(--hf-fw-semibold); }
.clp-cat-min { margin-left: auto; color: var(--text-secondary); }
.clp-cat-pct { color: var(--text-primary); font-weight: var(--hf-fw-semibold); min-width: 42px; text-align: right; }

.clp-goal-set { display: flex; align-items: center; gap: var(--hf-s-sm); margin-top: var(--hf-s-sm); }
.clp-goal-set-label { font-size: var(--hf-f-xs); color: var(--w2-clp-goal-set-label-fg, var(--text-secondary)); flex: 0 0 auto; }
.clp-goal-body { margin-top: var(--hf-s-sm); }
.clp-goal-track { height: 8px; border-radius: var(--hf-r-xs); background: rgba(255,255,255,0.08); overflow: hidden; }
.clp-goal-fill { height: 100%; border-radius: var(--hf-r-xs); background: linear-gradient(90deg, rgba(240,185,90,0.85), rgba(196,106,90,0.85)); transition: width var(--hf-motion-xl) var(--hf-ease-base); }
.clp-goal-fill.clp-goal--done { background: linear-gradient(90deg, rgba(143,201,154,0.85), rgba(143,201,154,0.6)); }
.clp-goal-summary { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs) var(--hf-s-md); font-size: var(--hf-f-xs); color: var(--text-secondary); margin-top: var(--hf-s-xs); }
.clp-goal-summary b { color: var(--text-primary); font-weight: var(--hf-fw-semibold); }

.clp-streak-body { display: flex; flex-wrap: wrap; gap: var(--hf-s-md); margin-top: var(--hf-s-sm); }
.clp-streak-item { flex: 1 1 90px; display: flex; flex-direction: column; gap: var(--hf-s-xxs); padding: var(--hf-s-sm) var(--hf-s-sm); border-radius: var(--hf-r-sm); background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.06); }
.clp-streak-num { font-size: var(--hf-f-lg); font-weight: var(--hf-fw-bold); color: var(--text-primary); }
.clp-streak-cap { font-size: var(--hf-f-xs); color: var(--text-secondary); }

.clp-review-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: var(--hf-s-sm); margin-top: var(--hf-s-sm); }
.clp-review-cell { display: flex; flex-direction: column; gap: var(--hf-s-xxs); padding: var(--hf-s-sm) var(--hf-s-sm); border-radius: var(--hf-r-sm); background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.06); }
.clp-review-cap { font-size: var(--hf-f-xs); color: var(--text-secondary); }
.clp-review-val { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); color: var(--text-primary); }

@keyframes clp-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}


/* W2 第十批-D：浅底提亮/加深（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5 且底色 lum<0.6（深底深字/中灰底深字），
   改用组件级令牌 + 浅底后代选择器调整文字；fallback 取原值 ⇒ 深底渲染不变；
   覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .clp-sub { --w2-clp-sub-fg: rgba(31, 27, 22, 1.00); }
[data-bg="light"] .clp-block-label { --w2-clp-block-label-fg: rgba(31, 27, 22, 1.00); }
[data-bg="light"] .clp-state-name { --w2-clp-state-name-fg: rgba(31, 27, 22, 1.00); }
[data-bg="light"] .clp-btn { --w2-clp-btn-fg: rgb(15,9,56); }
[data-bg="light"] .clp-tab { --w2-clp-tab-fg: rgb(15,9,56); }
[data-bg="light"] .clp-bar-name { --w2-clp-bar-name-fg: rgba(31, 27, 22, 1.00); }
[data-bg="light"] .clp-goal-set-label { --w2-clp-goal-set-label-fg: rgba(31, 27, 22, 1.00); }
[data-bg="light"] .clp-empty { --w2-clp-empty-fg: rgba(31, 27, 22, 1.00); }
/* 第61批：accent 变体（var(--accent)）绕过 base 令牌 ⇒ 补浅底深靛覆写 */
[data-bg="light"] .clp-tab.active, [data-bg="light"] .clp-btn--primary, [data-bg="light"] .clp-cd-status { color: rgb(15,9,56); }
</style>

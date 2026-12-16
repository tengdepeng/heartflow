<!--
  留光阁 · 冥想打卡 + 光痕面板（INCR-653）
  引擎层 light-streak.ts：纯函数聚合 → 连续天数 / 热力图 / 里程碑
  对标 Habitica Streaks — 温和降级，不评价好坏
-->
<template>
  <section data-enter class="ls-section">
    <div class="section-label-row">
      <span class="section-label">🌱 冥想光痕</span>
      <span class="section-note">只呈现事实，不评价好坏</span>
    </div>

    <!-- 统计卡 -->
    <div class="ls-stats">
      <div class="ls-stat-card">
        <span class="ls-stat-value">{{ streak.currentStreak }}</span>
        <span class="ls-stat-label">当前连续天数</span>
      </div>
      <div class="ls-stat-card">
        <span class="ls-stat-value">{{ streak.longestStreak }}</span>
        <span class="ls-stat-label">历史最长连续</span>
      </div>
      <div class="ls-stat-card">
        <span class="ls-stat-value">{{ streak.totalActiveDays }}</span>
        <span class="ls-stat-label">活跃天数</span>
      </div>
    </div>

    <!-- 月度热力图 -->
    <div class="ls-heatmap-wrap" v-if="heatmapRows.length">
      <div class="ls-heatmap-header">
        <span class="ls-heatmap-title">{{ heatmapMonthLabel }} 热力图</span>
      </div>
      <div class="ls-heatmap">
        <!-- 星期标题 -->
        <div class="ls-weekday-row">
          <span v-for="w in weekdayLabels" :key="w" class="ls-weekday">{{ w }}</span>
        </div>
        <!-- 日历矩阵 -->
        <div v-for="(row, ri) in heatmapRows" :key="ri" class="ls-heatmap-row">
          <div
            v-for="(cell, ci) in row"
            :key="ci"
            :class="[
              'ls-cell',
              `ls-cell--${cell.intensity}`,
              { 'ls-cell--empty': cell.dateKey === null },
            ]"
            :title="cell.dateKey ? `${cell.dateKey} · ${cell.minutes} 分钟` : ''"
          ></div>
        </div>
      </div>
      <div class="ls-heatmap-legend">
        <span>少</span>
        <div class="ls-legend-dots">
          <span v-for="i in 5" :key="i" :class="`ls-cell ls-cell--${i - 1}`"></span>
        </div>
        <span>多</span>
      </div>
    </div>

    <!-- 里程碑 -->
    <div class="ls-milestones">
      <div class="ls-milestones-title">里程碑</div>
      <div class="ls-milestone-row">
        <div
          v-for="m in milestones"
          :key="m.days"
          :class="['ls-milestone', { achieved: m.achieved }]"
          :title="m.achieved && m.achievedDate ? `达成于 ${m.achievedDate}` : `${m.days} 天连续`"
        >
          <span class="ls-milestone-icon">{{ m.icon }}</span>
          <span class="ls-milestone-days">{{ m.days }}天</span>
          <span class="ls-milestone-name">{{ m.label }}</span>
          <span v-if="m.achieved" class="ls-milestone-check">✓</span>
        </div>
      </div>
    </div>

    <!-- G2：连续宽容入口（配置主阵地在宽容阁房间） -->
    <div class="ls-grace">
      <div class="ls-grace-head">
        <span class="ls-grace-title">🛡 连续宽容</span>
        <span class="ls-grace-state">{{ grace.config.value.enabled ? '已开启' : '已关闭' }}</span>
      </div>
      <p class="ls-grace-desc">休息日与冻结日不断签；由你决定，不强制、不自动补偿。默认关闭。</p>
      <div v-if="grace.config.value.enabled" class="ls-grace-body">
        <div class="ls-grace-row">
          <span class="ls-grace-label">每周休息日</span>
          <span class="ls-grace-quota">{{ restDayLabel }}</span>
        </div>
        <div class="ls-grace-row">
          <span class="ls-grace-label">本月冻结</span>
          <span class="ls-grace-quota">剩余 {{ remaining }} / {{ grace.config.value.freezeQuota }}</span>
        </div>
      </div>
      <button type="button" class="ls-grace-toggle ls-grace-goto" data-test="go-grace-room" @click="goGraceRoom">
        到宽容阁配置 →
      </button>
    </div>

    <!-- 空数据温和提示 -->
    <div v-if="records.length === 0" class="ls-empty-note">
      还没有冥想记录。开始你的第一次吧——这里会慢慢长出你的光痕。
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  aggregateDailyMeditations,
  buildMonthlyHeatmap,
  checkMilestones,
  computeStreakSnapshot,
} from '../modules/light/light-streak'
import type { MeditationRecord } from '../modules/light/types'
import { useStreakGrace, isGraceDay, remainingFreeze } from '../modules/light/streak-grace'

const props = defineProps<{
  records: MeditationRecord[]
}>()

// 当前查看的年月（默认今天）
const viewYear = ref(new Date().getFullYear())
const viewMonth = ref(new Date().getMonth())

const weekdayLabels = ['日', '一', '二', '三', '四', '五', '六']

const records = computed(() => props.records ?? [])

// ---- 纯函数聚合链 ----

const dailyMap = computed(() => aggregateDailyMeditations(records.value))

// G2：宽容配置注入；关闭时 isGraceDay 恒 false ⇒ 快照走原逻辑，零行为变化
const grace = useStreakGrace()
const router = useRouter()
const streak = computed(() => computeStreakSnapshot(records.value, undefined, {
  isGrace: (key) => isGraceDay(key, grace.config.value),
}))
const remaining = computed(() => remainingFreeze(grace.config.value))
const restDayLabel = computed(() => {
  const days = grace.config.value.restWeekdays
  return days.length ? days.map(d => weekdayLabels[d]).join('、') : '未设置'
})

function goGraceRoom() {
  router.push('/streak-grace')
}

const heatmapRows = computed(() =>
  buildMonthlyHeatmap(dailyMap.value, viewYear.value, viewMonth.value),
)

const milestones = computed(() => checkMilestones(dailyMap.value))

const heatmapMonthLabel = computed(() => {
  const d = new Date(viewYear.value, viewMonth.value, 1)
  return `${d.getFullYear()}年${d.getMonth() + 1}月`
})

// 导出用于未来：也可以暴露上一月/下一月切换
// const prevMonth = () => { ... }
// const nextMonth = () => { ... }
</script>

<style scoped>
.ls-section {
  margin-bottom: var(--hf-s-xl);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb, 12, 10, 8), 0.5);
  border: 1px solid rgba(var(--accent-rgb, 200, 180, 140), 0.08);
  position: relative;
  z-index: var(--hf-z-raised);
}

.section-label-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.section-label {
  font-size: var(--hf-f-sm);
  color: var(--text-secondary, var(--hf-ink-strong-2));
  font-weight: var(--hf-fw-regular);
}
.section-note {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-white-rgb), 0.72);
}

/* ---- 统计卡 ---- */
.ls-stats {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.ls-stat-card {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-sm);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-4);
}
.ls-stat-value {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-light);
  color: var(--accent-text, #c8b48c);
  font-variant-numeric: tabular-nums;
}
.ls-stat-label {
  font-size: var(--hf-f-micro);
  color: var(--w2-ls-stat-label-fg, rgba(var(--hf-ink-white-rgb), 0.6));
  margin-top: var(--hf-s-xxs);
}

/* ---- 热力图 ---- */
.ls-heatmap-wrap {
  margin-bottom: var(--hf-s-md);
}
.ls-heatmap-header {
  margin-bottom: var(--hf-s-sm);
}
.ls-heatmap-title {
  font-size: var(--hf-f-xs);
  color: var(--w2-ls-heatmap-title-fg, rgba(var(--hf-ink-white-rgb), 0.6));
  letter-spacing: 0.05em;
}
.ls-heatmap {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.ls-weekday-row {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: var(--hf-s-xxs);
  margin-bottom: var(--hf-s-xxs);
}
.ls-weekday {
  font-size: var(--hf-f-micro);
  color: var(--w2-ls-weekday-fg, rgba(var(--hf-ink-white-rgb), 0.65));
  text-align: center;
}
.ls-heatmap-row {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: var(--hf-s-xxs);
}
.ls-cell {
  aspect-ratio: 1;
  border-radius: var(--hf-r-hair);
  background: var(--hf-overlay-white-2);
  transition: background var(--hf-motion-md);
}
.ls-cell--empty {
  background: transparent;
}
.ls-cell--1 { background: rgba(var(--accent-rgb, 200, 180, 140), 0.15); }
.ls-cell--2 { background: rgba(var(--accent-rgb, 200, 180, 140), 0.3); }
.ls-cell--3 { background: rgba(var(--accent-rgb, 200, 180, 140), 0.45); }
.ls-cell--4 { background: rgba(var(--accent-rgb, 200, 180, 140), 0.6); }

.ls-heatmap-legend {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-xs);
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-white-rgb), 0.72);
}
.ls-legend-dots {
  display: flex;
  gap: var(--hf-s-xxs);
}
.ls-legend-dots .ls-cell {
  width: 10px;
  height: 10px;
}

/* ---- 里程碑 ---- */
.ls-milestones {
  border-top: 1px solid var(--hf-overlay-white-4);
  padding-top: var(--hf-s-md);
}
.ls-milestones-title {
  font-size: var(--hf-f-xs);
  color: var(--w2-ls-milestones-title-fg, rgba(var(--hf-ink-white-rgb), 0.6));
  margin-bottom: var(--hf-s-sm);
}
.ls-milestone-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-xs);
}
@media (max-width: 480px) {
  .ls-milestone-row { grid-template-columns: repeat(2, 1fr); }
}
.ls-milestone {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: var(--hf-overlay-white-1);
  border: 1px solid var(--hf-overlay-white-4);
}
.ls-milestone.achieved {
  background: rgba(var(--accent-rgb, 200, 180, 140), 0.1);
  border-color: rgba(var(--accent-rgb, 200, 180, 140), 0.25);
}
.ls-milestone-icon {
  font-size: var(--hf-icon-micro);
  margin-bottom: var(--hf-s-xxs);
}
.ls-milestone-days {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  color: var(--hf-ink-strong-3);
}
.ls-milestone-name {
  font-size: var(--hf-f-micro);
  color: var(--w2-ls-milestone-name-fg, rgba(var(--hf-ink-white-rgb), 0.65));
  margin-top: var(--hf-s-xxs);
}
.ls-milestone.achieved .ls-milestone-name {
  color: var(--accent-text, #c8b48c);
}
.ls-milestone-check {
  position: absolute;
  top: 3px;
  right: var(--hf-s-xs);
  font-size: var(--hf-f-micro);
  color: rgba(100, 200, 140, 0.8);
}

/* ---- G2：连续宽容 ---- */
.ls-grace {
  margin-top: var(--hf-s-lg);
  padding: var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb), 0.5);
}
.ls-grace-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}
.ls-grace-title {
  font-size: var(--hf-f-sm);
  color: var(--accent-text);
}
.ls-grace-toggle {
  padding: var(--hf-s-xxs) var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.ls-grace-toggle:hover {
  background: rgba(var(--accent-rgb), 0.2);
}
.ls-grace-state {
  font-size: var(--hf-f-xs);
  color: var(--accent-text);
}
.ls-grace-goto {
  margin-top: var(--hf-s-sm);
}
.ls-grace-desc {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-secondary);
}
.ls-grace-body {
  margin-top: var(--hf-s-md);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.ls-grace-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.ls-grace-label {
  font-size: var(--hf-f-xs);
  color: var(--text-primary);
  min-width: 5em;
}
.ls-grace-weekdays {
  display: flex;
  gap: var(--hf-s-xxs);
}
.ls-grace-day {
  width: 1.9em;
  height: 1.9em;
  padding: 0;
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--text-secondary);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.ls-grace-day.on {
  background: rgba(var(--accent-rgb), 0.25);
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.55);
}
.ls-grace-quota {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  margin-left: auto;
}
.ls-grace-use {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.ls-grace-use:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.ls-grace-frozen {
  font-size: var(--hf-f-xs);
  color: var(--text-faint);
  line-height: 1.5;
  word-break: break-all;
}
[data-bg="light"] .ls-grace-desc,
[data-bg="light"] .ls-grace-label,
[data-bg="light"] .ls-grace-quota { color: var(--text-primary); }
[data-bg="light"] .ls-grace-frozen { color: var(--text-secondary); }

/* ---- 空提示 ---- */
.ls-empty-note {
  text-align: center;
  padding: var(--hf-s-lg);
  font-size: var(--hf-f-xs);
  color: var(--w2-ls-empty-note-fg, rgba(var(--hf-ink-white-rgb), 0.6));
}
/* W2 第八批：浅底主题下的对比度收编（深底渲染逐字节不变）。
   本面板深底实测 0 违规、浅底全败 ⇒ 本段仅在浅底生效。
   浅底段改用达标档位（验算值见各条批注）。 */
[data-bg="light"] .ls-milestone { opacity: 1; } /* 未达成里程碑容器 opacity 0.5→1（浅底 2.82:1）；弱化语义改由字色深浅与边框承担 */
[data-bg="light"] .ls-section { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.72); } /* .ls-section 底 rgba(var(--bg-card-rgb),.5) 用的是**深色**表面令牌（浅底段未翻转）⇒ 浅底叠出中灰 rgb(144,140,134)，压深墨只剩 3.75:1。浅底段改浅色表面（同 --bg-panel 族）⇒ 12.07:1 */
[data-bg="light"] .ls-milestone-name { color: rgb(var(--hf-ink-warm-232-221-208-rgb)); } /* 里程碑名浅底翻墨 @0.35（1.99:1）→ 墨色通道不透明（12.07:1） */


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
/* 第60批 A4/A3：section-note α0.35 / 图例"少/多" α0.3 在浅底下不足 ⇒ 提 α */
[data-bg="light"] .section-note { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 1); }
[data-bg="light"] .ls-heatmap-legend { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 1); }
[data-bg="light"] .ls-heatmap-title { --w2-ls-heatmap-title-fg: rgba(31, 27, 22, 0.9); }
[data-bg="light"] .ls-weekday { --w2-ls-weekday-fg: rgba(31, 27, 22, 0.9); }
[data-bg="light"] .ls-milestones-title { --w2-ls-milestones-title-fg: rgba(31, 27, 22, 0.9); }
[data-bg="light"] .ls-empty-note { --w2-ls-empty-note-fg: rgba(31, 27, 22, 0.9); }
/* 第十九批：ls-stat-label 由全局令牌 --hf-ink-strong-1 改组件级令牌，深底提白 alpha；
   浅底精确回置原实测值 rgba(31,27,22,0.61)，像素不变。 */
[data-bg="light"] .ls-stat-label { --w2-ls-stat-label-fg: rgba(31, 27, 22, 0.61); }
</style>

<template>
  <section class="lmt-panel" aria-label="成就路线">
    <div class="hf-panel-head lmt-head">
      <span class="hf-panel-title lmt-title">🏅 成就路线</span>
      <span class="hf-panel-sub lmt-sub">长期目标的发光轨迹</span>
    </div>

    <!-- 已达成 -->
    <div v-if="achieved.length" class="lmt-group">
      <span class="lmt-group-label">已点亮（{{ achieved.length }}）</span>
      <div class="lmt-trail">
        <div v-for="m in achieved" :key="m.id" class="lmt-node lmt-achieved" :title="m.goalTitle">
          <span class="lmt-dot">✦</span>
          <div class="lmt-node-body">
            <span class="lmt-node-title">{{ m.title }}</span>
            <span class="lmt-node-goal">{{ m.goalTitle }}<span v-if="m.achievedAt" class="lmt-node-date"> · {{ fmtDate(m.achievedAt) }}</span></span>
          </div>
        </div>
      </div>
    </div>

    <!-- 即将达成 -->
    <div v-if="upcoming.length" class="lmt-group">
      <span class="lmt-group-label">即将点亮（{{ upcoming.length }}）</span>
      <div class="lmt-trail">
        <div v-for="m in upcoming" :key="m.id" class="lmt-node lmt-upcoming" :title="m.goalTitle">
          <span class="lmt-dot">○</span>
          <div class="lmt-node-body">
            <span class="lmt-node-title">{{ m.title }}</span>
            <span class="lmt-node-goal">{{ m.goalTitle }} · {{ m.currentProgress }}%</span>
          </div>
        </div>
      </div>
    </div>

    <p v-if="!achieved.length && !upcoming.length" class="lmt-empty">
      尚无里程碑轨迹。点击「同步成就路线」为长期目标自动点亮路标。
    </p>

    <!-- 进度快照趋势 -->
    <div class="lmt-history">
      <div class="lmt-history-head">
        <span class="lmt-group-label">进度快照 · 趋势：{{ trendLabel }}</span>
        <button class="hf-btn lmt-snap-btn" @click="shootSnapshot">拍摄快照</button>
      </div>
      <div v-if="trend.dates.length" class="lmt-trend">
        <div v-for="(d, i) in trend.dates" :key="d" class="lmt-trend-col">
          <div class="lmt-trend-bar" :style="{ height: trendHeight(trend.values[i]) + '%' }"></div>
          <span class="lmt-trend-label">{{ d.slice(5) }}</span>
        </div>
      </div>
      <p v-else class="lmt-empty-sm">暂无进度快照，点击「拍摄快照」记录当前脉络亮度。</p>
    </div>

    <div class="lmt-actions">
      <button class="hf-btn lmt-sync-btn" @click="syncRoute">同步成就路线</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useGoalMilestones, useProgressHistory } from '../modules/goal/goal-visualization'
import type { Goal } from '../modules/goal/types'

const props = defineProps<{ goals: Goal[] }>()

const milestonesApi = useGoalMilestones(() => props.goals)
const historyApi = useProgressHistory(() => props.goals)

const achieved = computed(() => milestonesApi.achievedMilestones.value)
const upcoming = computed(() => milestonesApi.upcomingMilestones.value)
const trend = computed(() => historyApi.getProgressTrend())

const trendLabel = computed(() => {
  const t = historyApi.history.value.trend
  return t === 'improving' ? '上升 ↑' : t === 'declining' ? '下降 ↓' : '平稳 →'
})

const maxTrend = computed(() => {
  const vals = trend.value.values
  return vals.length ? Math.max(...vals, 1) : 1
})

function trendHeight(v: number): number {
  return Math.max(8, Math.round((v / maxTrend.value) * 100))
}

function fmtDate(iso: string): string {
  const d = new Date(iso)
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

function syncRoute() {
  for (const g of props.goals) {
    milestonesApi.autoGenerateMilestones(g.id)
  }
}

function shootSnapshot() {
  historyApi.takeSnapshot()
}
</script>

<style scoped>
.lmt-panel {
  margin-bottom: var(--hf-s-xl);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--bg-card-rgb), 0.5);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  position: relative;
  z-index: var(--hf-z-raised);
}
.lmt-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.lmt-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-high);
}
.lmt-sub {
  font-size: var(--hf-f-xs);
  color: var(--w2-lmt-sub-fg, var(--text-secondary));
}
.lmt-group {
  margin-bottom: var(--hf-s-md);
}
.lmt-group-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: var(--w2-lmt-group-label-fg, var(--text-secondary));
  margin-bottom: var(--hf-s-sm);
  letter-spacing: 0.5px;
}
.lmt-trail {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding-left: var(--hf-s-xs);
  border-left: 2px solid rgba(var(--accent-rgb), 0.15);
}
.lmt-node {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  transition: background var(--hf-motion-sm);
}
.lmt-node:hover {
  background: rgba(var(--accent-rgb), 0.05);
}
.lmt-dot {
  font-size: var(--hf-f-base);
  flex-shrink: 0;
}
.lmt-achieved .lmt-dot {
  color: var(--accent-text);
  filter: drop-shadow(0 0 5px rgba(var(--accent-rgb), 0.6));
  animation: lmt-glow 2.6s var(--hf-ease-in-out) infinite;
}
@keyframes lmt-glow {
  0%, 100% { opacity: 0.7; }
  50% { opacity: 1; }
}
.lmt-upcoming .lmt-dot {
  color: var(--text-dim);
}
.lmt-node-body {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.lmt-node-title {
  font-size: var(--hf-f-sm);
  color: var(--text-high);
}
.lmt-node-goal {
  font-size: var(--hf-f-micro);
  color: var(--text-dim);
}
.lmt-empty {
  font-size: var(--hf-f-xs);
  color: var(--w2-lmt-empty-fg, var(--text-dim));
  margin: var(--hf-s-xs) 0 var(--hf-s-md);
}
.lmt-history {
  margin-top: var(--hf-s-md);
}
.lmt-history-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--hf-s-sm);
}
.lmt-trend {
  display: flex;
  align-items: flex-end;
  gap: var(--hf-s-xs);
  height: 72px;
}
.lmt-trend-col {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  height: 100%;
  gap: var(--hf-s-xxs);
}
.lmt-trend-bar {
  width: 70%;
  border-radius: var(--hf-r-hair) var(--hf-r-hair) 0 0;
  background: linear-gradient(180deg, rgba(var(--accent-rgb), 0.9), rgba(var(--accent-rgb), 0.35));
  transition: height var(--hf-motion-2xl) var(--hf-ease-base);
}
.lmt-trend-label {
  font-size: var(--hf-f-micro);
  color: var(--text-faint);
}
.lmt-empty-sm {
  font-size: var(--hf-f-xs);
  color: var(--w2-lmt-empty-sm-fg, var(--text-faint));
}
.lmt-actions {
  margin-top: var(--hf-s-md);
  display: flex;
  justify-content: flex-end;
}
.lmt-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--w2-lmt-btn-fg, var(--accent-text));
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  white-space: nowrap;
  transition: all var(--hf-motion-md);
}
.lmt-btn:hover {
  background: rgba(var(--accent-rgb), 0.18);
  border-color: rgba(var(--accent-rgb), 0.3);
}


/* W2 第十批-D：浅底提亮/加深（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5 且底色 lum<0.6（深底深字/中灰底深字），
   改用组件级令牌 + 浅底后代选择器调整文字；fallback 取原值 ⇒ 深底渲染不变；
   覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .lmt-sub { --w2-lmt-sub-fg: rgba(31, 27, 22, 1.00); }
[data-bg="light"] .lmt-empty { --w2-lmt-empty-fg: rgba(31, 27, 22, 1.00); }
[data-bg="light"] .lmt-group-label { --w2-lmt-group-label-fg: rgba(31, 27, 22, 1.00); }
[data-bg="light"] .lmt-btn { --w2-lmt-btn-fg: rgb(18, 11, 68); }
[data-bg="light"] .lmt-empty-sm { --w2-lmt-empty-sm-fg: rgba(31, 27, 22, 1.00); }
</style>

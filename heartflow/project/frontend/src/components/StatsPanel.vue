<template>
  <div class="stats-panel" v-if="statsPanelVisible.active.value">
    <!-- 统计卡片 -->
    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-icon">⏱️</div>
        <div class="stat-body">
          <span class="stat-value">{{ formatDuration(stats.totalFocusSeconds) }}</span>
          <span class="stat-label">总专注时间</span>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon">🔥</div>
        <div class="stat-body">
          <span class="stat-value">{{ formatDuration(stats.todayFocusSeconds) }}</span>
          <span class="stat-label">今日专注</span>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon">⚡</div>
        <div class="stat-body">
          <span class="stat-value">{{ stats.streak }}<span class="stat-unit">天</span></span>
          <span class="stat-label">连续天数</span>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon">💎</div>
        <div class="stat-body">
          <span class="stat-value">{{ stats.totalCrystals }}</span>
          <span class="stat-label">结晶总数</span>
        </div>
      </div>
    </div>

    <!-- 今日目标进度 -->
    <div class="trend-section" v-if="config.config.stats.dailyGoal > 0 && dailyProgress !== null">
      <h3 class="trend-title">🎯 今日专注目标</h3>
      <div class="goal-progress-bar">
        <div class="goal-progress-fill" :style="{ width: `${dailyProgress * 100}%` }" />
      </div>
      <div class="goal-progress-label">
        {{ Math.round(stats.todayFocusSeconds / 60) }} / {{ config.config.stats.dailyGoal }} 分钟
        <span v-if="dailyProgress >= 1">✅ 已完成</span>
      </div>
    </div>

    <!-- 近7天趋势 -->
    <div class="trend-section" v-if="config.config.stats.showTrendChart">
      <h3 class="trend-title">📈 近7天专注趋势</h3>
      <div class="trend-chart">
        <div
          v-for="(day, idx) in weekTrend"
          :key="idx"
          class="trend-bar-wrap"
        >
          <div class="trend-bar-container">
            <div
              class="trend-bar"
              :style="{ height: barHeight(day.minutes) }"
              :title="`${day.label}: ${formatDuration(day.minutes * 60)}`"
            />
          </div>
          <span class="trend-label">{{ day.shortLabel }}</span>
        </div>
      </div>
      <div v-if="weekTrend.every(d => d.minutes === 0)" class="trend-empty">
        最近7天还没有专注记录呢 🌙
      </div>
    </div>

    <!-- 专注热力图 -->
    <div class="trend-section">
      <HeatmapGrid :days="7" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { storage, trackStorage } from '../engine/storage'
import { useConfig } from '../resonance/bridges/config'
import { formatDuration, formatDate, getLocalDateKey } from '../utils/time'
import { useEffect } from '../modules/constitution/use-effect'
import HeatmapGrid from './HeatmapGrid.vue'

const config = useConfig()

// A2.3 批3：统计面板是否展示受宪法「统计面板显示」条款门控。
// 条款默认启用 → 默认行为不变；用户关闭后面板整体不渲染（不再消费 stats 数据）。
const statsPanelVisible = useEffect('stats:show-panel')

// ---- 统计数据 ----
const stats = computed(() => {
  trackStorage()
  const sessions = storage.getSessions()
  const completed = sessions.filter(s => s.status === 'completed')

  // 总专注时间（秒）
  const totalFocusSeconds = completed.reduce((sum, s) => sum + Math.floor(s.elapsed / 1000), 0)

  // 今日专注（秒）
  const todayStr = getLocalDateKey()
  const todaySessions = completed.filter(s => !!s.completedAt && getLocalDateKey(new Date(s.completedAt)) === todayStr)
  const todayFocusSeconds = todaySessions.reduce((sum, s) => sum + Math.floor(s.elapsed / 1000), 0)

  // 连续天数
  let streak = 0
  const checkDate = new Date()
  while (true) {
    const dateStr = getLocalDateKey(checkDate)
    const hasSession = completed.some(s => !!s.completedAt && getLocalDateKey(new Date(s.completedAt)) === dateStr)
    if (hasSession) {
      streak++
      checkDate.setDate(checkDate.getDate() - 1)
    } else {
      break
    }
  }

  // 结晶总数
  const totalCrystals = storage.getCrystals().length

  return { totalFocusSeconds, todayFocusSeconds, streak, totalCrystals }
})

// 今日目标进度
const dailyProgress = computed(() => {
  const goal = config.config.stats.dailyGoal * 60 // 秒
  if (goal <= 0) return null
  return Math.min(stats.value.todayFocusSeconds / goal, 1)
})

// 近7天趋势
const weekTrend = computed(() => {
  trackStorage()
  const days: { date: Date; label: string; shortLabel: string; minutes: number }[] = []
  const today = new Date()
  const sessions = storage.getSessions()
  const completed = sessions.filter(s => s.status === 'completed')

  for (let i = 6; i >= 0; i--) {
    const d = new Date(today)
    d.setDate(d.getDate() - i)
    const dayStart = new Date(d)
    dayStart.setHours(0, 0, 0, 0)
    const dayEnd = new Date(d)
    dayEnd.setHours(23, 59, 59, 999)

    const total = completed
      .filter(s => {
        if (!s.completedAt) return false
        const t = new Date(s.completedAt).getTime()
        return t >= dayStart.getTime() && t <= dayEnd.getTime()
      })
      .reduce((sum, s) => sum + Math.floor(s.elapsed / 1000), 0)

    const weekDay = formatDate(d.getTime(), 'weekday')
    days.push({
      date: d,
      label: `${formatDate(d.getTime(), 'short')} ${weekDay}`,
      shortLabel: weekDay.slice(0, 1),
      minutes: Math.round(total / 60),
    })
  }
  return days
})

function barHeight(minutes: number): string {
  const max = Math.max(...weekTrend.value.map(d => d.minutes), 1)
  return `${Math.max((minutes / max) * 100, 2)}%`
}
</script>

<style scoped>
.stats-panel {
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xl);
  overflow-y: auto;
}

/* ── Stats Grid ── */
.stats-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-md);
  flex-shrink: 0;
}

.stat-card {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  background: var(--bg-secondary);
  border-radius: var(--radius-md);
  border: 1px solid var(--border-color);
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}

.stat-card:hover {
  border-color: var(--accent-cyan);
  transform: translateY(-2px);
  box-shadow: var(--shadow);
}

.stat-icon {
  font-size: var(--hf-icon-xl);
  line-height: 1;
  flex-shrink: 0;
}

.stat-body {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  min-width: 0;
}

.stat-value {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-bold);
  color: var(--text-primary);
  line-height: 1.2;
}

.stat-unit {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-regular);
  color: var(--text-secondary);
}

.stat-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}

/* ── Trend Section ── */
.trend-section {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.trend-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  margin-bottom: var(--hf-s-lg);
  color: var(--text-primary);
}

.trend-chart {
  display: flex;
  align-items: flex-end;
  justify-content: space-around;
  gap: var(--hf-s-sm);
  flex: 1;
  min-height: 120px;
  padding: var(--hf-s-sm) 0;
}

.trend-bar-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  flex: 1;
  height: 100%;
}

.trend-bar-container {
  flex: 1;
  width: 100%;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  min-height: 40px;
}

.trend-bar {
  width: 60%;
  max-width: 32px;
  border-radius: var(--hf-r-xs) var(--hf-r-xs) 0 0;
  background: linear-gradient(180deg, var(--accent-cyan), var(--accent-blue));
  transition: height calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-soft);
  min-height: 0;
}

.trend-bar-wrap:nth-child(odd) .trend-bar {
  background: linear-gradient(180deg, var(--accent-purple), var(--accent-blue));
}

.trend-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  text-align: center;
}

.trend-empty {
  text-align: center;
  color: var(--text-secondary);
  font-size: var(--hf-f-base);
  padding: var(--hf-s-4xl) 0;
}

/* Goal Progress Bar */
.goal-progress-bar {
  height: 8px;
  border-radius: var(--hf-r-xs);
  background: var(--hf-overlay-white-4);
  overflow: hidden;
}
.goal-progress-fill {
  height: 100%;
  border-radius: var(--hf-r-xs);
  background: linear-gradient(90deg, var(--accent, #d4a574), var(--success));
  transition: width calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-base);
}
.goal-progress-label {
  font-size: var(--hf-f-xs);
  opacity: 0.5;
  margin-top: var(--hf-s-xs);
  display: flex;
  justify-content: space-between;
}
</style>

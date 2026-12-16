<template>
  <section class="hpap-archive" aria-label="习惯预测档案">
    <!-- 空态（无习惯） -->
    <template v-if="!hasData">
      <div class="hf-panel-head hpap-head">
        <span class="hf-panel-title hpap-title">✨ 习惯预测档案</span>
        <span class="hf-panel-status hpap-badge hpap-badge-neutral">工坊未启</span>
      </div>
      <p class="hpap-empty">
        工坊还空着。立下第一个习惯，每日打卡——预测引擎会为每份坚持把脉：连续、完成、中断风险，逐一显影。
      </p>
    </template>

    <!-- 填充态 -->
    <template v-else>
      <div class="hf-panel-head hpap-head">
        <span class="hf-panel-title hpap-title">✨ 习惯预测档案</span>
        <span class="hf-panel-status hpap-badge hpap-badge-gold">{{ healthGradeLabel(health?.grade) }}</span>
      </div>

      <!-- 健康度评分 -->
      <div class="hpap-block" v-if="health">
        <h3 class="hpap-block-title">健康度评分</h3>
        <div class="hpap-health">
          <div class="hpap-health-score">
            <span class="hpap-health-num">{{ health.overall }}</span>
            <span class="hpap-health-label">{{ healthGradeLabel(health.grade) }}</span>
          </div>
          <div class="hpap-health-bars">
            <div class="hpap-hbar">
              <span class="hpap-hbar-label">连续性</span>
              <div class="hpap-hbar-track"><div class="hpap-hbar-fill" :style="{ width: pct(health.consistency / 100) }"></div></div>
              <span class="hpap-hbar-num">{{ health.consistency }}</span>
            </div>
            <div class="hpap-hbar">
              <span class="hpap-hbar-label">完成率</span>
              <div class="hpap-hbar-track"><div class="hpap-hbar-fill hpap-hbar-fill--sage" :style="{ width: pct(health.completion / 100) }"></div></div>
              <span class="hpap-hbar-num">{{ health.completion }}</span>
            </div>
            <div class="hpap-hbar">
              <span class="hpap-hbar-label">多样性</span>
              <div class="hpap-hbar-track"><div class="hpap-hbar-fill hpap-hbar-fill--rust" :style="{ width: pct(health.diversity / 100) }"></div></div>
              <span class="hpap-hbar-num">{{ health.diversity }}</span>
            </div>
            <div class="hpap-hbar">
              <span class="hpap-hbar-label">成长性</span>
              <div class="hpap-hbar-track"><div class="hpap-hbar-fill" :style="{ width: pct(health.growth / 100) }"></div></div>
              <span class="hpap-hbar-num">{{ health.growth }}</span>
            </div>
            <div class="hpap-hbar">
              <span class="hpap-hbar-label">韧性</span>
              <div class="hpap-hbar-track"><div class="hpap-hbar-fill hpap-hbar-fill--sage" :style="{ width: pct(health.resilience / 100) }"></div></div>
              <span class="hpap-hbar-num">{{ health.resilience }}</span>
            </div>
          </div>
        </div>
        <ul v-if="health.improvements.length" class="hpap-improve">
          <li v-for="imp in health.improvements" :key="imp" class="hpap-improve-item">{{ imp }}</li>
        </ul>
      </div>

      <!-- 连续预测 -->
      <div class="hpap-block" v-if="streakRows.length">
        <h3 class="hpap-block-title">连续预测</h3>
        <div v-for="row in streakRows" :key="row.habit.id" class="hpap-streak">
          <div class="hpap-streak-head">
            <span class="hpap-streak-name">{{ row.habit.icon }} {{ row.habit.title }}</span>
            <span class="hpap-streak-prob">{{ Math.round(row.prediction.breakProbability * 100) }}% 中断概率</span>
          </div>
          <div class="hpap-g3">
            <div class="hpap-cell"><span class="hpap-cell-num">{{ row.prediction.currentStreak }}</span><span class="hpap-cell-label">当前连续</span></div>
            <div class="hpap-cell"><span class="hpap-cell-num">{{ row.prediction.predictedStreak7d }}</span><span class="hpap-cell-label">预测7天</span></div>
            <div class="hpap-cell"><span class="hpap-cell-num">{{ row.prediction.predictedStreak30d }}</span><span class="hpap-cell-label">预测30天</span></div>
          </div>
          <div class="hpap-streak-meta">
            下一里程碑 {{ row.prediction.nextMilestone }} 天 · 还需 {{ row.prediction.daysToNextMilestone }} 天
          </div>
          <div class="hpap-risk-chips" v-if="row.prediction.riskFactors.length">
            <span v-for="f in row.prediction.riskFactors" :key="f" class="hpap-risk-chip">{{ f }}</span>
          </div>
        </div>
      </div>

      <!-- 中断预警 -->
      <div class="hpap-block" v-if="warning">
        <h3 class="hpap-block-title">中断预警</h3>
        <div class="hpap-warn">
          <div class="hpap-warn-head">
            <span class="hpap-warn-name">{{ warning.habit.icon }} {{ warning.habit.title }}</span>
            <span :class="['hpap-warn-badge', `hpap-warn-badge--${warning.warning.riskLevel}`]">{{ riskLabel(warning.warning.riskLevel) }}</span>
          </div>
          <div class="hpap-warn-score">
            <span class="hpap-warn-num">{{ warning.warning.riskScore }}</span>
            <span class="hpap-warn-label">风险评分</span>
          </div>
          <div class="hpap-warn-factors" v-if="warning.warning.factors.length">
            <div v-for="f in warning.warning.factors" :key="f.factor" class="hpap-warn-factor">
              <span class="hpap-warn-factor-name">{{ f.factor }}</span>
              <span class="hpap-warn-factor-val">{{ f.currentValue }} / {{ f.threshold }}</span>
              <span :class="['hpap-warn-factor-state', { 'hpap-warn-factor-state--exceeded': f.exceeded }]">{{ f.exceeded ? '超标' : '正常' }}</span>
            </div>
          </div>
          <ul v-if="warning.warning.preventionTips.length" class="hpap-tips">
            <li v-for="tip in warning.warning.preventionTips" :key="tip" class="hpap-tip">{{ tip }}</li>
          </ul>
        </div>
      </div>

      <!-- 趋势预测 -->
      <div class="hpap-block" v-if="trendRows.length">
        <h3 class="hpap-block-title">趋势预测</h3>
        <div v-for="row in trendRows" :key="row.habit.id" class="hpap-trend">
          <div class="hpap-trend-head">
            <span class="hpap-trend-name">{{ row.habit.icon }} {{ row.habit.title }}</span>
            <span class="hpap-trend-stability">稳定性 {{ Math.round(row.trend.stability * 100) }}%</span>
          </div>
          <div class="hpap-g3">
            <div class="hpap-cell"><span class="hpap-cell-num">{{ trendLabel(row.trend.shortTerm) }}</span><span class="hpap-cell-label">短期</span></div>
            <div class="hpap-cell"><span class="hpap-cell-num">{{ trendLabel(row.trend.mediumTerm) }}</span><span class="hpap-cell-label">中期</span></div>
            <div class="hpap-cell"><span class="hpap-cell-num">{{ trendLabel(row.trend.longTerm) }}</span><span class="hpap-cell-label">长期</span></div>
          </div>
          <div class="hpap-trend-points" v-if="row.trend.turningPoints.length">
            <span v-for="tp in row.trend.turningPoints" :key="tp.type" class="hpap-trend-point">{{ tp.description }}</span>
          </div>
        </div>
      </div>

      <!-- 温和洞察 -->
      <ul v-if="insights.length" class="hpap-insights">
        <li v-for="ins in insights" :key="ins" class="hpap-insight">
          <span class="hpap-insight-mark">✦</span>
          <span class="hpap-insight-text">{{ ins }}</span>
        </li>
      </ul>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useDisciplineBridge } from '../modules/discipline/workshop-bridge'
import { useHabitPredictor } from '../modules/discipline/habit-predictor'
import type { HealthScore, TrendDirection } from '../modules/discipline/habit-predictor'

const bridge = useDisciplineBridge()
const predictor = useHabitPredictor()

const habits = computed(() => bridge.habits.value.filter(h => h.enabled))
const hasData = computed(() => habits.value.length > 0)

const health = computed<HealthScore | null>(() =>
  hasData.value ? predictor.calculateHealthScore(habits.value) : null,
)

const streakRows = computed(() => {
  if (!hasData.value) return []
  return [...habits.value]
    .sort((a, b) => b.streak - a.streak)
    .slice(0, 3)
    .map(habit => ({ habit, prediction: predictor.predictStreak(habit) }))
})

const warning = computed(() => {
  if (!hasData.value) return null
  const ranked = habits.value
    .map(habit => ({ habit, warning: predictor.warnBreak(habit) }))
    .sort((a, b) => b.warning.riskScore - a.warning.riskScore)
  return ranked[0]
})

const trendRows = computed(() => {
  if (!hasData.value) return []
  return [...habits.value]
    .sort((a, b) => b.streak - a.streak)
    .slice(0, 3)
    .map(habit => ({ habit, trend: predictor.predictTrend(habit) }))
})

const insights = computed(() => {
  if (!hasData.value) return []
  const list: string[] = []
  if (health.value) {
    list.push(`健康度 ${health.value.grade} 级（${health.value.overall} 分），${health.value.improvements[0] ?? '整体平稳'}`)
  }
  if (warning.value && warning.value.warning.riskScore >= 30) {
    list.push(`「${warning.value.habit.title}」中断风险${riskLabel(warning.value.warning.riskLevel)}，${warning.value.warning.preventionTips[0] ?? '保持节奏'}`)
  }
  const milestone = streakRows.value.find(r => r.prediction.daysToNextMilestone <= 7)
  if (milestone) {
    list.push(`「${milestone.habit.title}」距下一里程碑（${milestone.prediction.nextMilestone} 天）还需 ${milestone.prediction.daysToNextMilestone} 天`)
  }
  const stable = trendRows.value.filter(r => r.trend.stability >= 0.6)
  if (stable.length > 0) {
    list.push(`${stable.length} 个习惯趋势稳定，保持现有节奏`)
  }
  return list.slice(0, 4)
})

function pct(v: number): string {
  return `${Math.max(0, Math.min(100, Math.round(v * 100)))}%`
}

function healthGradeLabel(grade: HealthScore['grade'] | undefined): string {
  const labels: Record<HealthScore['grade'], string> = {
    A: '优秀', B: '良好', C: '一般', D: '待提升', F: '需起步',
  }
  return grade ? labels[grade] : '—'
}

function riskLabel(level: string): string {
  const labels: Record<string, string> = {
    low: '低风险', medium: '中风险', high: '高风险', critical: '危急',
  }
  return labels[level] ?? level
}

function trendLabel(t: TrendDirection): string {
  const labels: Record<TrendDirection['direction'], string> = {
    improving: '改善', declining: '下降', stable: '稳定', volatile: '波动',
  }
  return labels[t.direction] ?? t.direction
}
</script>

<style scoped>
.hpap-archive {
  display: block;
  width: 100%;
  max-width: 640px;
}
.hpap-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.hpap-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
  letter-spacing: 0.02em;
}
.hpap-badge {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-xs);
  border: 1px solid;
}
.hpap-badge-gold {
  color: var(--accent-warm, #f0c040);
  border-color: color-mix(in srgb, var(--warning) 45%, transparent);
  background: color-mix(in srgb, var(--warning) 12%, transparent);
}
.hpap-badge-neutral {
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  border-color: var(--border-light, #3a332a);
  background: transparent;
}
.hpap-empty {
  font-size: var(--hf-f-base);
  line-height: 1.7;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.hpap-block {
  margin-top: var(--hf-s-lg);
  padding-top: var(--hf-s-md);
  border-top: 1px solid var(--border-light, #3a332a);
}
.hpap-block-title {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  margin-bottom: var(--hf-s-sm);
  letter-spacing: 0.06em;
}
.hpap-g3 {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-sm);
}
.hpap-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: color-mix(in srgb, var(--bg-card, #241f18) 55%, transparent);
}
.hpap-cell-num {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-bold);
  color: var(--text-primary);
}
.hpap-cell-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  text-align: center;
}
.hpap-health {
  display: flex;
  gap: var(--hf-s-xl);
  align-items: center;
}
.hpap-health-score {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  min-width: 88px;
}
.hpap-health-num {
  font-size: var(--hf-f-4xl);
  font-weight: var(--hf-fw-bold);
  color: var(--accent-warm, #f0c040);
  line-height: 1;
}
.hpap-health-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.hpap-health-bars {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.hpap-hbar {
  display: grid;
  grid-template-columns: 44px 1fr 36px;
  align-items: center;
  gap: var(--hf-s-sm);
}
.hpap-hbar-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.hpap-hbar-track {
  height: 6px;
  border-radius: var(--hf-r-pill);
  background: color-mix(in srgb, var(--bg-card, #241f18) 70%, transparent);
  overflow: hidden;
}
.hpap-hbar-fill {
  width: 0;
  height: 100%;
  border-radius: var(--hf-r-pill);
  background: var(--warning);
  transition: width var(--hf-motion-xl) var(--hf-ease-base);
}
.hpap-hbar-fill--sage {
  background: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.hpap-hbar-fill--rust {
  background: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.hpap-hbar-num {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  text-align: right;
}
.hpap-improve {
  margin-top: var(--hf-s-sm);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  list-style: none;
}
.hpap-improve-item {
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  padding-left: var(--hf-s-md);
  position: relative;
}
.hpap-improve-item::before {
  content: '·';
  position: absolute;
  left: var(--hf-s-xxs);
  color: var(--warning);
}
.hpap-streak {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: color-mix(in srgb, var(--bg-card, #241f18) 45%, transparent);
  border: 1px solid var(--border-light, #3a332a);
  margin-bottom: var(--hf-s-sm);
}
.hpap-streak-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--hf-s-sm);
}
.hpap-streak-name {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.hpap-streak-prob {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.hpap-streak-meta {
  margin-top: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.hpap-risk-chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-sm);
}
.hpap-risk-chip {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  background: color-mix(in srgb, var(--bg-card, #241f18) 60%, transparent);
  border: 1px solid var(--border-light, #3a332a);
}
.hpap-warn {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: color-mix(in srgb, var(--bg-card, #241f18) 45%, transparent);
  border: 1px solid var(--border-light, #3a332a);
}
.hpap-warn-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--hf-s-sm);
}
.hpap-warn-name {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.hpap-warn-badge {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-xs);
  border: 1px solid;
}
.hpap-warn-badge--low {
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  border-color: color-mix(in srgb, rgb(var(--hf-ink-moss-138-154-122-rgb)) 45%, transparent);
  background: color-mix(in srgb, rgb(var(--hf-ink-moss-138-154-122-rgb)) 12%, transparent);
}
.hpap-warn-badge--medium {
  color: var(--warning);
  border-color: color-mix(in srgb, var(--warning) 45%, transparent);
  background: color-mix(in srgb, var(--warning) 12%, transparent);
}
.hpap-warn-badge--high {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  border-color: color-mix(in srgb, rgb(var(--hf-ink-warm-196-106-90-rgb)) 45%, transparent);
  background: color-mix(in srgb, rgb(var(--hf-ink-warm-196-106-90-rgb)) 12%, transparent);
}
.hpap-warn-badge--critical {
  color: #e08a7a;
  border-color: color-mix(in srgb, #e08a7a 45%, transparent);
  background: color-mix(in srgb, #e08a7a 12%, transparent);
}
.hpap-warn-score {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.hpap-warn-num {
  font-size: var(--hf-f-2xl);
  font-weight: var(--hf-fw-bold);
  color: var(--text-primary);
  line-height: 1;
}
.hpap-warn-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.hpap-warn-factors {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.hpap-warn-factor {
  display: grid;
  grid-template-columns: 1fr auto auto;
  gap: var(--hf-s-sm);
  align-items: center;
  font-size: var(--hf-f-xs);
}
.hpap-warn-factor-name {
  color: var(--text-primary);
}
.hpap-warn-factor-val {
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.hpap-warn-factor-state {
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.hpap-warn-factor-state--exceeded {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.hpap-tips {
  margin-top: var(--hf-s-sm);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  list-style: none;
}
.hpap-tip {
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  padding-left: var(--hf-s-md);
  position: relative;
}
.hpap-tip::before {
  content: '›';
  position: absolute;
  left: var(--hf-s-xxs);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.hpap-trend {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: color-mix(in srgb, var(--bg-card, #241f18) 45%, transparent);
  border: 1px solid var(--border-light, #3a332a);
  margin-bottom: var(--hf-s-sm);
}
.hpap-trend-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--hf-s-sm);
}
.hpap-trend-name {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.hpap-trend-stability {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.hpap-trend-points {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-sm);
}
.hpap-trend-point {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  background: color-mix(in srgb, var(--bg-card, #241f18) 60%, transparent);
  border: 1px solid var(--border-light, #3a332a);
}
.hpap-insights {
  margin-top: var(--hf-s-lg);
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: color-mix(in srgb, var(--bg-card, #241f18) 40%, transparent);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  list-style: none;
}
.hpap-insight {
  display: flex;
  gap: var(--hf-s-sm);
  align-items: flex-start;
  font-size: var(--hf-f-sm);
  line-height: 1.6;
  color: var(--text-primary);
}
.hpap-insight-mark {
  color: var(--warning);
  flex-shrink: 0;
}
</style>

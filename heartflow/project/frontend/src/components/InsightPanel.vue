<!--
  INCR-659 · 冥想洞察仪表盘

  温和呈现原则：
    - 一次 computed 拿全量，纯呈现无状态
    - 不评价好坏 · 只报数值 / 分布事实
    - gentleFacts 宪法闸门（generateInsightFacts 内置 banned）
    - 空数据温和降级（"还没有足够的冥想数据"）
    - 被动显示，不过 checkTouchGuard（ADR-5）
-->
<script setup lang="ts">
import { computed } from 'vue'
import {
  computeInsightSummary,
  generateInsightFacts,
  formatDiffArrow,
  computePracticeCompletion,
  computeMeditationEmotionCross,
} from '../modules/light'
import type { MeditationRecord } from '../modules/light/types'
import {
  correlateBodySignals,
} from '../modules/light/light-body-sync'
import { useHealthStore } from '../stores/health'
import { useLightPractice } from '../modules/light/light-practice'
import { storage } from '../engine/storage'
import { EMOTION_VALENCE } from '../modules/emotion/types'
import type { EmotionRecord } from '../modules/emotion/types'

const props = defineProps<{
  records: MeditationRecord[]
}>()

const { getPracticeHistory } = useLightPractice()

// ---- 一次 computed 拿全量 ----
const summary = computed(() => computeInsightSummary(props.records))
const facts = computed(() => generateInsightFacts(summary.value))

// ---- 身体信号（桥接 health store → BodySignalRecord[]）----
// ⚠️ healthStore 惰性访问（Pinia 顶层调用会炸 getActivePinia）
const bodySignals = computed(() => {
  const healthStore = useHealthStore()
  const resting = (healthStore.restingHrRecords ?? []) as { date: string; bpm: number; hrv?: number }[]
  return resting.map(r => ({ date: r.date, bpm: r.bpm, hrv: r.hrv }))
})
const bodyCorrelation = computed(() =>
  correlateBodySignals(props.records, bodySignals.value),
)

// ---- INCR-659 二期 · 光行完成率（历史日志 → 引擎）----
const practiceCompletion = computed(() =>
  computePracticeCompletion(getPracticeHistory(), 30),
)

// ---- INCR-659 二期 · 情绪联动（storage.getEmotions → 引擎）----
const emotionRecords = computed<EmotionRecord[]>(() => {
  try { return storage.getEmotions() } catch { return [] }
})
/** 按日期去重 → EmotionLiteRecord（取同一天第一条的 valence） */
const emotionLite = computed(() => {
  const seen = new Set<string>()
  const out: { date: string; valence: number }[] = []
  for (const r of emotionRecords.value) {
    const date = (() => {
      const d = new Date(r.createdAt)
      if (Number.isNaN(d.getTime())) return ''
      const y = d.getFullYear()
      const m = String(d.getMonth() + 1).padStart(2, '0')
      const day = String(d.getDate()).padStart(2, '0')
      return `${y}-${m}-${day}`
    })()
    if (!date || seen.has(date)) continue
    seen.add(date)
    out.push({ date, valence: EMOTION_VALENCE[r.type] ?? 0 })
  }
  return out
})
/** 7 天交叉矩阵：冥想 × 情绪 */
const emotionCross7d = computed(() =>
  computeMeditationEmotionCross(props.records, emotionLite.value, 7),
)
/** 是否有足够情绪数据（≥3 天有情绪记录） */
const hasEnoughEmotion = computed(() =>
  emotionCross7d.value.filter(p => p.hasEmotion).length >= 3,
)

// ---- 时长趋势 SVG 归一化 ----
const maxMinutes7d = computed(() =>
  Math.max(1, ...summary.value.trend7d.map(p => p.minutes)),
)
</script>

<template>
  <section data-enter class="panel insight-panel">
    <header class="hf-panel-head panel-header">
      <h3 class="hf-panel-title panel-title">📊 冥想洞察</h3>
      <p class="hf-panel-sub panel-sub">这些数字记录了你的冥想轨迹</p>
    </header>

    <!-- 空数据温和降级 -->
    <div v-if="summary.totalSessions === 0" class="empty-hint">
      <p>还没有冥想记录。开始第一次，这里就会慢慢长起来。</p>
    </div>

    <template v-else>
      <!-- ① 顶部统计卡 -->
      <div class="stats-grid">
        <div class="stat-card">
          <span class="stat-num">{{ summary.totalMinutes }}</span>
          <span class="stat-label">分钟</span>
        </div>
        <div class="stat-card">
          <span class="stat-num">{{ summary.totalSessions }}</span>
          <span class="stat-label">次</span>
        </div>
        <div class="stat-card">
          <span class="stat-num">{{ summary.activeDays }}</span>
          <span class="stat-label">天</span>
        </div>
        <div class="stat-card">
          <span class="stat-num">{{ summary.avgMinutes }}</span>
          <span class="stat-label">分/次</span>
        </div>
      </div>

      <!-- ② 类型分布（横向条形图） -->
      <div class="section">
        <h4 class="section-title">冥想类型分布</h4>
        <div class="type-dist">
          <div
            v-for="b in summary.typeDistribution"
            :key="b.type"
            class="type-row"
            :class="{ zero: b.count === 0 }"
          >
            <span class="type-icon">{{ b.icon }}</span>
            <span class="type-label">{{ b.label }}</span>
            <div class="type-bar-wrap">
              <div
                class="type-bar"
                :style="{ width: (b.ratio * 100) + '%' }"
              ></div>
            </div>
            <span class="type-count">{{ b.count }} 次</span>
          </div>
        </div>
      </div>

      <!-- ③ 时长趋势（7 天迷你条形图，纯 CSS） -->
      <div class="section">
        <h4 class="section-title">最近 7 天</h4>
        <div class="trend-bars">
          <div
            v-for="p in summary.trend7d"
            :key="p.date"
            class="trend-col"
          >
            <div class="trend-bar-wrap">
              <div
                class="trend-bar"
                :style="{ height: Math.max(2, (p.minutes / maxMinutes7d) * 100) + '%' }"
                :title="p.date + '：' + p.minutes + ' 分钟'"
              ></div>
            </div>
            <span class="trend-label">{{ p.date.slice(-2) }}</span>
          </div>
        </div>
      </div>

      <!-- ④ 连续 + 生长 -->
      <div class="section two-col">
        <div class="col-card">
          <span class="col-num">{{ summary.streak.currentStreak }}</span>
          <span class="col-label">当前连续（天）</span>
          <span class="col-sub">最长 {{ summary.streak.longestStreak }} 天</span>
        </div>
        <div class="col-card">
          <span class="col-num">{{ summary.growth.stageMeta.label }}</span>
          <span class="col-label">光之庭</span>
          <span class="col-sub">
            {{ summary.growth.nextStageMeta
              ? `距 ${summary.growth.nextStageMeta.label} 还需 ${Math.round(100 - summary.growth.progressToNext)}%`
              : '✦ 已满'
            }}
          </span>
        </div>
      </div>

      <!-- ⑤ 温和事实列表 -->
      <div class="section">
        <h4 class="section-title">温和的事实</h4>
        <ul class="facts-list">
          <li v-for="(f, i) in facts" :key="i" class="fact-item">
            · {{ f }}
          </li>
        </ul>
      </div>

      <!-- ⑥ 身体信号关联（可选，有数据才显示） -->
      <div
        v-if="bodyCorrelation.bpm.withSamples >= 3 || bodyCorrelation.hrv.withSamples >= 3 || bodyCorrelation.deepSleep.withSamples >= 3"
        class="section"
      >
        <h4 class="section-title">身体信号</h4>
        <p class="section-note">
          冥想日 vs 非冥想日的数值对比（不代表因果）
        </p>
        <div class="body-cards">
          <div class="body-card" v-if="bodyCorrelation.bpm.withSamples > 0">
            <span class="body-key">静息心率</span>
            <span class="body-val">
              {{ bodyCorrelation.bpm.withMeditation?.toFixed(1) ?? '—' }}
              <span class="body-diff" :class="bodyCorrelation.bpm.diff !== null ? (bodyCorrelation.bpm.diff < 0 ? 'down' : 'up') : ''">
                {{ formatDiffArrow(bodyCorrelation.bpm.diff, 'bpm') }}
              </span>
            </span>
          </div>
          <div class="body-card" v-if="bodyCorrelation.hrv.withSamples > 0">
            <span class="body-key">HRV</span>
            <span class="body-val">
              {{ bodyCorrelation.hrv.withMeditation?.toFixed(1) ?? '—' }} ms
              <span class="body-diff" :class="bodyCorrelation.hrv.diff !== null ? (bodyCorrelation.hrv.diff < 0 ? 'down' : 'up') : ''">
                {{ formatDiffArrow(bodyCorrelation.hrv.diff, 'ms') }}
              </span>
            </span>
          </div>
          <div class="body-card" v-if="bodyCorrelation.deepSleep.withSamples > 0">
            <span class="body-key">深睡时长</span>
            <span class="body-val">
              {{ bodyCorrelation.deepSleep.withMeditation?.toFixed(0) ?? '—' }} 分
              <span class="body-diff" :class="bodyCorrelation.deepSleep.diff !== null ? (bodyCorrelation.deepSleep.diff < 0 ? 'down' : 'up') : ''">
                {{ formatDiffArrow(bodyCorrelation.deepSleep.diff, '分') }}
              </span>
            </span>
          </div>
        </div>
      </div>

      <!-- ⑦ 光行完成率（INCR-659 二期） -->
      <div class="section">
        <h4 class="section-title">光行完成率 · 近 {{ practiceCompletion.windowDays }} 天</h4>
        <div class="practice-completion">
          <div class="practice-ring-wrap">
            <svg class="practice-ring" viewBox="0 0 36 36">
              <circle cx="18" cy="18" r="15.915" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="3"/>
              <circle
                cx="18" cy="18" r="15.915" fill="none"
                stroke="rgba(200,200,255,0.7)"
                stroke-width="3"
                stroke-linecap="round"
                :stroke-dasharray="(practiceCompletion.completionRate * 100).toFixed(2) + ' 100'"
                transform="rotate(-90 18 18)"
              />
            </svg>
            <span class="practice-ring-text">{{ Math.round(practiceCompletion.completionRate * 100) }}%</span>
          </div>
          <div class="practice-meta">
            <span class="practice-stat">
              光行 <strong>{{ practiceCompletion.completedDays }}</strong> 天
              / {{ practiceCompletion.eligibleDays }}
            </span>
            <span class="practice-stat sub">
              共 {{ practiceCompletion.totalCompletions }} 次完成
            </span>
          </div>
        </div>
        <p v-if="practiceCompletion.completedDays === 0" class="section-note">
          还没有光行记录。做一次晨光或暮光，这里就会亮起来。
        </p>
      </div>

      <!-- ⑧ 情绪联动（INCR-659 二期 · 可选，有足够情绪数据才显示） -->
      <div v-if="hasEnoughEmotion" class="section">
        <h4 class="section-title">情绪联动 · 近 7 天</h4>
        <p class="section-note">
          冥想日 vs 情绪价态（蓝色=冥想过 · 暖色=正向情绪 · 冷色=负向情绪 · 空心=都无）
        </p>
        <div class="emotion-heatmap">
          <div
            v-for="p in emotionCross7d"
            :key="p.date"
            class="heat-col"
          >
            <div
              class="heat-cell"
              :class="{
                'has-meditation': p.hasMeditation,
                'has-emotion': p.hasEmotion,
                'emotion-positive': p.emotionValence !== null && p.emotionValence >= 0.3,
                'emotion-negative': p.emotionValence !== null && p.emotionValence <= -0.3,
                'emotion-neutral': p.emotionValence !== null && p.emotionValence > -0.3 && p.emotionValence < 0.3,
              }"
              :title="(() => {
                const bits: string[] = [p.date]
                if (p.hasMeditation) bits.push('冥想过')
                if (p.hasEmotion) bits.push('情绪价态 ' + (p.emotionValence ?? 0).toFixed(2))
                if (!p.hasMeditation && !p.hasEmotion) bits.push('都无')
                return bits.join(' · ')
              })()"
            ></div>
            <span class="heat-label">{{ p.date.slice(-2) }}</span>
          </div>
        </div>
      </div>
    </template>
  </section>
</template>

<style scoped>
.insight-panel {
  padding: var(--hf-s-lg) var(--hf-s-lg);
}

.panel-header { margin-bottom: var(--hf-s-md); }
.panel-title { font-size: 1.05rem; font-weight: var(--hf-fw-semibold); margin: 0 0 var(--hf-s-xxs); }
.panel-sub { font-size: 0.78rem; color: var(--text-muted); margin: 0; }

.empty-hint {
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-5);
  font-size: 0.85rem;
  color: var(--text-muted);
  text-align: center;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.stat-card {
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-6);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-md) var(--hf-s-sm);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
}
.stat-num {
  font-size: 1.3rem;
  font-weight: var(--hf-fw-bold);
  color: var(--text-primary);
  line-height: 1;
}
.stat-label {
  font-size: 0.72rem;
  color: var(--text-muted);
}

.section {
  margin-bottom: var(--hf-s-lg);
}
.section-title {
  font-size: 0.88rem;
  font-weight: var(--hf-fw-semibold);
  margin: 0 0 var(--hf-s-sm);
  color: var(--text-secondary);
}
.section-note {
  font-size: 0.72rem;
  color: var(--text-muted);
  margin: -6px 0 var(--hf-s-sm);
}

/* 类型分布 */
.type-dist {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.type-row {
  display: grid;
  grid-template-columns: 20px 60px 1fr 50px;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: 0.8rem;
}
.type-row.zero { opacity: 0.4; }
.type-icon { text-align: center; }
.type-label { color: var(--text-secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.type-bar-wrap {
  height: 6px;
  background: var(--hf-overlay-white-3);
  border-radius: var(--hf-r-hair);
  overflow: hidden;
}
.type-bar {
  height: 100%;
  background: linear-gradient(90deg, rgba(180, 180, 255, 0.6), rgba(180, 180, 255, 0.9));
  border-radius: var(--hf-r-hair);
  transition: width var(--hf-motion-xl);
}
.type-count {
  text-align: right;
  color: var(--text-muted);
  font-size: 0.75rem;
}

/* 时长趋势 */
.trend-bars {
  display: flex;
  align-items: flex-end;
  gap: var(--hf-s-xs);
  height: 80px;
  padding-top: var(--hf-s-xs);
}
.trend-col {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  height: 100%;
}
.trend-bar-wrap {
  flex: 1;
  width: 100%;
  background: var(--hf-overlay-white-2);
  border-radius: var(--hf-r-xs);
  display: flex;
  align-items: flex-end;
  overflow: hidden;
}
.trend-bar {
  width: 100%;
  background: linear-gradient(to top, rgba(180, 180, 255, 0.5), rgba(180, 180, 255, 0.85));
  border-radius: var(--hf-r-xs) var(--hf-r-xs) 0 0;
  transition: height var(--hf-motion-xl);
  min-height: 2px;
}
.trend-label {
  font-size: 0.65rem;
  color: var(--text-muted);
}

/* 两列卡 */
.two-col {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--hf-s-sm);
}
.col-card {
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-6);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-md);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.col-num {
  font-size: 1.15rem;
  font-weight: var(--hf-fw-bold);
  color: var(--text-primary);
}
.col-label {
  font-size: 0.75rem;
  color: var(--text-muted);
}
.col-sub {
  font-size: 0.7rem;
  color: var(--text-muted);
  margin-top: var(--hf-s-xxs);
}

/* 事实 */
.facts-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.fact-item {
  font-size: 0.82rem;
  color: var(--text-secondary);
  line-height: 1.6;
}

/* 身体信号 */
.body-cards {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.body-card {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: var(--hf-s-sm) var(--hf-s-md);
  background: var(--bg-surface);
  border-radius: var(--hf-r-sm);
  font-size: 0.82rem;
}
.body-key { color: var(--text-muted); }
.body-val {
  color: var(--text-primary);
  font-weight: var(--hf-fw-medium);
}
.body-diff {
  font-size: 0.72rem;
  margin-left: var(--hf-s-xs);
  color: var(--text-muted);
}
.body-diff.up { color: #f5a623; }
.body-diff.down { color: #7ec8a0; }

/* 光行完成率（INCR-659 二期） */
.practice-completion {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
  background: var(--bg-surface);
  border-radius: var(--hf-r-md);
  border: 1px solid var(--hf-overlay-white-5);
}
.practice-ring-wrap {
  position: relative;
  width: 56px;
  height: 56px;
  flex-shrink: 0;
}
.practice-ring {
  width: 100%;
  height: 100%;
  transform-origin: center;
}
.practice-ring-text {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.82rem;
  font-weight: var(--hf-fw-bold);
  color: var(--text-primary);
}
.practice-meta {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.practice-stat {
  font-size: 0.82rem;
  color: var(--text-secondary);
}
.practice-stat strong {
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.practice-stat.sub {
  font-size: 0.72rem;
  color: var(--text-muted);
}

/* 情绪联动热力图（INCR-659 二期） */
.emotion-heatmap {
  display: flex;
  gap: var(--hf-s-xs);
  justify-content: space-between;
}
.heat-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
}
.heat-cell {
  width: 32px;
  height: 32px;
  border-radius: var(--hf-r-xs);
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-6);
  position: relative;
  transition: background var(--hf-motion-md), border-color var(--hf-motion-md);
}
.heat-cell.has-meditation {
  box-shadow: inset 0 0 0 2px rgba(180, 180, 255, 0.55);
}
.heat-cell.emotion-positive {
  background: rgba(255, 200, 120, 0.35);
  border-color: rgba(255, 200, 120, 0.55);
}
.heat-cell.emotion-negative {
  background: rgba(140, 160, 230, 0.3);
  border-color: rgba(140, 160, 230, 0.5);
}
.heat-cell.emotion-neutral {
  background: rgba(200, 200, 200, 0.15);
  border-color: rgba(200, 200, 200, 0.3);
}
.heat-label {
  font-size: 0.6rem;
  color: var(--text-muted);
}
</style>

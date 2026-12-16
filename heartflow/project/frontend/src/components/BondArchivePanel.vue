<template>
  <section class="bap-panel" aria-label="羁绊档案">
    <header class="hf-panel-head bap-head">
      <span class="hf-panel-title bap-title">🧶 羁绊档案</span>
      <span class="hf-panel-sub bap-sub">档案概览 · 羁绊健康 · 类型分布 · 互动节律 · 温和洞察</span>
    </header>

    <!-- 档案概览 -->
    <div class="bap-stats">
      <div class="bap-stat"><span>总人数</span><b>{{ ov.total }}</b></div>
      <div class="bap-stat"><span>本月新增</span><b>{{ ov.thisMonthAdded }}</b></div>
      <div class="bap-stat"><span>有互动</span><b>{{ ov.withInteraction }}</b></div>
      <div class="bap-stat"><span>沉伏</span><b>{{ ov.dormantCount }}</b></div>
      <div class="bap-stat"><span>从未互动</span><b>{{ ov.neverInteracted }}</b></div>
      <div class="bap-stat"><span>留座</span><b>{{ ov.memorialCount }}</b></div>
    </div>

    <div v-if="ov.total > 0 && ov.closest" class="bap-closest">
      <span class="bap-closest-label">最亲密</span>
      <span class="bap-closest-name">{{ ov.closest.name }}</span>
      <span class="bap-closest-val">{{ Math.round(ov.closest.closeness * 100) }}%</span>
      <span class="bap-closest-sep">·</span>
      <span class="bap-closest-label">平均亲密度</span>
      <span class="bap-closest-val">{{ Math.round(ov.avgCloseness * 100) }}%</span>
    </div>

    <!-- 最久未联系（INCR-446） -->
    <div v-if="mostNeglected && mostNeglected.days >= 30" class="bap-neglected">
      <span class="bap-neglected-label">最久未联系</span>
      <span class="bap-neglected-name">{{ mostNeglected.p.name }}</span>
      <span class="bap-neglected-sep">·</span>
      <span class="bap-neglected-val">已 {{ mostNeglected.days }} 天</span>
    </div>

    <!-- 羁绊健康 -->
    <div class="bap-health">
      <div class="bap-health-main">
        <div class="bap-health-ring" :style="healthRing">
          <span class="bap-health-score">{{ health.score }}</span>
        </div>
        <span class="bap-health-label">{{ health.label }}</span>
      </div>
      <div class="bap-health-metrics">
        <div class="bap-hm-row">
          <span class="bap-hm-label">广度</span>
          <div class="bap-hm-track"><div class="bap-hm-fill" :style="{ width: health.breadth + '%', background: healthColor }" /></div>
          <span class="bap-hm-val">{{ health.breadth }}</span>
        </div>
        <div class="bap-hm-row">
          <span class="bap-hm-label">频率</span>
          <div class="bap-hm-track"><div class="bap-hm-fill" :style="{ width: health.cadence + '%', background: healthColor }" /></div>
          <span class="bap-hm-val">{{ health.cadence }}</span>
        </div>
        <div class="bap-hm-row">
          <span class="bap-hm-label">维系</span>
          <div class="bap-hm-track"><div class="bap-hm-fill" :style="{ width: health.sustain + '%', background: healthColor }" /></div>
          <span class="bap-hm-val">{{ health.sustain }}</span>
        </div>
      </div>
    </div>

    <!-- 类型分布 -->
    <div v-if="typeRows.length" class="bap-types">
      <span class="bap-types-t">按关系类型分布</span>
      <div v-for="r in typeRows" :key="r.type" class="bap-type-row">
        <span class="bap-type-label">{{ r.label }}</span>
        <div class="bap-type-track"><div class="bap-type-fill" :style="{ width: r.pct + '%', background: r.color }" /></div>
        <span class="bap-type-val">{{ r.count }} 人 · {{ r.pct }}%</span>
      </div>
    </div>

    <!-- 互动节律 -->
    <div class="bap-rhythm">
      <span class="bap-rhythm-t">互动节律</span>
      <div class="bap-rhythm-grid">
        <div class="bap-rt-cell"><span>总互动</span><b>{{ rhythm.totalInteractions }}</b></div>
        <div class="bap-rt-cell"><span>近 7 天</span><b>{{ rhythm.weeklyCount }}</b></div>
        <div class="bap-rt-cell"><span>近 30 天</span><b>{{ rhythm.monthlyCount }}</b></div>
        <div class="bap-rt-cell"><span>有互动天数</span><b>{{ rhythm.activeDays }}</b></div>
        <div class="bap-rt-cell"><span>连续天数</span><b>{{ rhythm.streakDays }}</b></div>
        <div class="bap-rt-cell"><span>日均</span><b>{{ rhythm.avgPerDay }}</b></div>
      </div>
    </div>

    <!-- 变冷预警（INCR-542） -->
    <div v-if="decayAlerts.length" class="bap-decay">
      <div class="bap-decay-head">
        <span class="bap-decay-t">变冷预警</span>
        <span class="bap-decay-sub">{{ decaySummary.atRiskCount }} 段关系正在变冷</span>
      </div>
      <div v-for="d in decayAlerts" :key="d.personId" class="bap-decay-row">
        <span class="bap-decay-dot" :style="{ background: levelMeta(d.level).color }" />
        <span class="bap-decay-name">{{ d.personName }}</span>
        <span class="bap-decay-reason">{{ d.reason }}</span>
        <span class="bap-decay-level" :style="{ color: levelMeta(d.level).color }">{{ levelMeta(d.level).label }}</span>
      </div>
      <div v-if="trendNote" class="bap-decay-trend">{{ trendNote }}</div>
    </div>

    <!-- 温和洞察 -->
    <div v-if="insights.length" class="bap-insights">
      <span class="bap-insights-t">温和洞察</span>
      <ul class="bap-insights-list">
        <li v-for="(t, i) in insights" :key="i">💡 {{ t }}</li>
      </ul>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import type { Person } from '../modules/relation/types'
import { useInteractionJournal } from '../modules/relation/interaction-journal'
import {
  relationOverview,
  relationTypeRows,
  relationRhythm,
  relationHealth,
  relationInsights,
  daysSinceLast,
} from '../modules/relation/relation-analytics'
import {
  buildDecayBoard,
  summarizeDecay,
  decayTrend,
  DECAY_LEVEL_META,
  type DecayLevel,
} from '../modules/relation/relation-decay'

const props = defineProps<{ persons: Person[] }>()

const journal = useInteractionJournal()
onMounted(() => journal.loadInteractions())
const interactions = computed(() => journal.interactions.value)

const ov = computed(() =>
  relationOverview(props.persons, interactions.value),
)
const health = computed(() =>
  relationHealth(props.persons, interactions.value),
)
const rhythm = computed(() =>
  relationRhythm(interactions.value),
)
const typeRows = computed(() =>
  relationTypeRows(props.persons).filter((r) => r.count > 0),
)
const insights = computed(() => relationInsights(props.persons, interactions.value))

// ---- 变冷预警（INCR-542）----
const decayBoard = computed(() => buildDecayBoard(props.persons, interactions.value))
const decaySummary = computed(() => summarizeDecay(decayBoard.value))
/** 只上盘「正在变冷 / 已冷落」，最多 5 条 */
const decayAlerts = computed(() =>
  decayBoard.value.filter((d) => d.level === 'at-risk' || d.level === 'cold').slice(0, 5),
)
const levelMeta = (level: DecayLevel) => DECAY_LEVEL_META[level]
const trendNote = computed(() => {
  const t = decayTrend(interactions.value)
  if (t.trend === 'cooling') return `近 30 天互动 ${t.recent} 次，比前一月少 ${Math.abs(t.deltaPct)}%`
  if (t.trend === 'warming') return `近 30 天互动 ${t.recent} 次，比前一月多 ${t.deltaPct}%`
  return ''
})

// INCR-446: 揭示「最久未联系的人」——洞察只给沉寂计数不给具体人，这里补上具名提醒。
// daysSinceLast 此前是 relation-analytics 唯一未被任何 UI 消费的纯函数（仅 relationHealth 内部用 + 测试）。
const mostNeglected = computed<{ p: Person; days: number } | null>(() => {
  const now = new Date()
  const candidates = props.persons
    .filter((p) => !p.deceased && !p.isSeat)
    .map((p) => ({ p, days: daysSinceLast(p, interactions.value, now) }))
    .filter((x): x is { p: Person; days: number } => x.days !== null)
  if (!candidates.length) return null
  candidates.sort((a, b) => b.days - a.days)
  return candidates[0]
})

const healthColor = computed(() =>
  health.value.score >= 70 ? '#8aca70' : health.value.score >= 45 ? '#e8c060' : health.value.score >= 20 ? '#e0a96d' : '#c46a5a',
)
// 羁绊健康弧线环（并入自 RelationArchivePanel）：score 0~100 映射为弧线
const healthRing = computed(() =>
  `conic-gradient(${healthColor.value} ${health.value.score * 3.6}deg, rgba(255,255,255,0.06) ${health.value.score * 3.6}deg)`,
)
</script>

<style scoped>
.bap-panel { background: rgb(var(--hf-ink-moss-32-36-31-rgb)); border: 1px solid #333a33; border-radius: var(--hf-r-md); padding: var(--hf-s-md); margin-bottom: var(--hf-s-md); color: rgb(var(--hf-ink-moss-217-222-207-rgb)); }
.bap-head { display: flex; gap: var(--hf-s-sm); align-items: baseline; margin-bottom: var(--hf-s-sm); flex-wrap: wrap; }
.bap-title { font-weight: var(--hf-fw-semibold); }
.bap-sub { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); flex: 1; min-width: 160px; }

.bap-stats { display: grid; grid-template-columns: repeat(6, 1fr); gap: var(--hf-s-sm); margin-bottom: var(--hf-s-sm); }
.bap-stat { background: rgb(var(--hf-ink-moss-22-26-21-rgb)); border-radius: var(--hf-r-md); padding: var(--hf-s-sm); display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.bap-stat span { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.bap-stat b { font-size: var(--hf-f-base); font-variant-numeric: tabular-nums; }

.bap-closest { display: flex; align-items: baseline; gap: var(--hf-s-sm); background: rgb(var(--hf-ink-moss-22-26-21-rgb)); border-radius: var(--hf-r-md); padding: var(--hf-s-sm) var(--hf-s-md); margin-bottom: var(--hf-s-sm); font-size: var(--hf-f-xs); flex-wrap: wrap; }
.bap-closest-label { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.bap-closest-name { color: rgb(var(--hf-ink-warm-232-192-96-rgb)); font-weight: var(--hf-fw-semibold); }
.bap-closest-val { color: rgb(var(--hf-ink-moss-217-222-207-rgb)); font-variant-numeric: tabular-nums; }
.bap-closest-sep { color: #4a4f44; }

.bap-neglected { display: flex; align-items: baseline; gap: var(--hf-s-sm); background: rgb(var(--hf-ink-moss-22-26-21-rgb)); border-radius: var(--hf-r-md); padding: var(--hf-s-sm) var(--hf-s-md); margin-bottom: var(--hf-s-sm); font-size: var(--hf-f-xs); flex-wrap: wrap; border: 1px solid rgba(var(--hf-ink-warm-196-106-90-rgb), 0.2); }
.bap-neglected-label { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.bap-neglected-name { color: rgb(var(--hf-ink-warm-232-192-96-rgb)); font-weight: var(--hf-fw-semibold); }
.bap-neglected-sep { color: #4a4f44; }
.bap-neglected-val { color: rgb(var(--hf-ink-moss-217-222-207-rgb)); font-variant-numeric: tabular-nums; }

.bap-health { background: rgb(var(--hf-ink-moss-22-26-21-rgb)); border-radius: var(--hf-r-md); padding: var(--hf-s-md); margin-bottom: var(--hf-s-sm); display: flex; gap: var(--hf-s-lg); align-items: center; }
.bap-health-main { display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs); min-width: 64px; }
.bap-health-ring { width: 60px; height: 60px; border-radius: 50%; display: flex; align-items: center; justify-content: center; position: relative; }
.bap-health-ring::before { content: ''; position: absolute; inset: 6px; border-radius: 50%; background: rgb(var(--hf-ink-moss-22-26-21-rgb)); }
.bap-health-score { position: relative; font-size: var(--hf-f-xl); font-weight: var(--hf-fw-semibold); color: rgb(var(--hf-ink-warm-232-192-96-rgb)); font-variant-numeric: tabular-nums; line-height: 1; }
.bap-health-label { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.bap-health-metrics { flex: 1; display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.bap-hm-row { display: flex; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); }
.bap-hm-label { width: 36px; color: rgb(var(--hf-ink-moss-183-192-168-rgb)); }
.bap-hm-track { flex: 1; height: 6px; border-radius: var(--hf-r-hair); background: var(--hf-overlay-white-3); overflow: hidden; }
.bap-hm-fill { height: 100%; border-radius: var(--hf-r-hair); transition: width var(--hf-motion-2xl); }
.bap-hm-val { width: 30px; text-align: right; color: rgb(var(--hf-ink-moss-183-192-168-rgb)); font-variant-numeric: tabular-nums; }

.bap-types { background: rgb(var(--hf-ink-moss-22-26-21-rgb)); border-radius: var(--hf-r-md); padding: var(--hf-s-sm); margin-bottom: var(--hf-s-sm); display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.bap-types-t, .bap-rhythm-t, .bap-insights-t { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-warm-232-192-96-rgb)); }
.bap-type-row { display: flex; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); }
.bap-type-label { width: 44px; color: rgb(var(--hf-ink-moss-217-222-207-rgb)); }
.bap-type-track { flex: 1; height: 6px; border-radius: var(--hf-r-hair); background: var(--hf-overlay-white-3); overflow: hidden; }
.bap-type-fill { height: 100%; border-radius: var(--hf-r-hair); transition: width var(--hf-motion-2xl); }
.bap-type-val { width: 74px; text-align: right; color: rgb(var(--hf-ink-moss-183-192-168-rgb)); font-variant-numeric: tabular-nums; white-space: nowrap; }

.bap-rhythm { background: rgb(var(--hf-ink-moss-22-26-21-rgb)); border-radius: var(--hf-r-md); padding: var(--hf-s-sm); margin-bottom: var(--hf-s-sm); }
.bap-rhythm-grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: var(--hf-s-sm); margin-top: var(--hf-s-sm); }
.bap-rt-cell { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.bap-rt-cell span { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.bap-rt-cell b { font-size: var(--hf-f-base); font-variant-numeric: tabular-nums; }

.bap-insights { background: rgb(var(--hf-ink-moss-22-26-21-rgb)); border-radius: var(--hf-r-md); padding: var(--hf-s-sm); }
.bap-insights-list { margin: var(--hf-s-xs) 0 0; padding-left: var(--hf-s-xxs); list-style: none; display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.bap-insights-list li { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-183-192-168-rgb)); line-height: 1.5; }

/* ---- 变冷预警（INCR-542） ---- */
.bap-decay { background: rgb(var(--hf-ink-moss-22-26-21-rgb)); border-radius: var(--hf-r-md); padding: var(--hf-s-sm); margin-bottom: var(--hf-s-sm); display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.bap-decay-head { display: flex; align-items: baseline; gap: var(--hf-s-sm); flex-wrap: wrap; }
.bap-decay-t { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-warm-224-169-109-rgb)); }
.bap-decay-sub { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.bap-decay-row { display: flex; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); }
.bap-decay-dot { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }
.bap-decay-name { color: rgb(var(--hf-ink-moss-217-222-207-rgb)); font-weight: var(--hf-fw-semibold); flex-shrink: 0; }
.bap-decay-reason { flex: 1; min-width: 0; color: rgb(var(--hf-ink-moss-183-192-168-rgb)); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bap-decay-level { flex-shrink: 0; font-size: var(--hf-f-xs); }
.bap-decay-trend { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); padding-top: var(--hf-s-xs); border-top: 1px solid var(--hf-overlay-white-3); }

@media (max-width: 720px) {
  .bap-stats { grid-template-columns: repeat(3, 1fr); }
  .bap-rhythm-grid { grid-template-columns: repeat(3, 1fr); }
}
@media (max-width: 520px) {
  .bap-health { flex-direction: column; }
}
</style>
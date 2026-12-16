<template>
  <section class="opp">
    <div class="hf-panel-head opp-head">
      <div class="opp-title-wrap">
        <span class="hf-panel-title opp-title">🌌 今夜观测计划</span>
        <span class="hf-panel-sub opp-sub">月相 · 时段 · 深空 · 行星</span>
      </div>
      <button v-if="plan" class="hf-btn" @click="refresh">重新生成</button>
    </div>

    <template v-if="plan">
      <!-- 开场摘要 -->
      <p class="opp-summary">{{ plan.summary }}</p>

      <!-- 今夜概况 -->
      <div class="opp-overview">
        <div class="opp-cell">
          <span class="opp-cell-icon">{{ plan.moon.icon }}</span>
          <b>{{ plan.moon.label }}</b>
          <span>月相</span>
        </div>
        <div class="opp-cell">
          <span class="opp-cell-icon">⭐</span>
          <b>{{ plan.score.total }}</b>
          <span>观星指数</span>
        </div>
        <div class="opp-cell">
          <span class="opp-cell-icon">🔭</span>
          <b>{{ plan.magnitudeLimit }}</b>
          <span>星等上限</span>
        </div>
      </div>

      <!-- 分时段建议 -->
      <div class="opp-block">
        <span class="opp-block-title">分时段建议</span>
        <div v-for="ph in plan.phases" :key="ph.label" class="opp-phase">
          <div class="opp-phase-head">
            <span class="opp-phase-label">{{ ph.icon }} {{ ph.label }}</span>
            <span v-if="ph.planets.length" class="opp-phase-planets">
              <span
                v-for="p in ph.planets"
                :key="p.label"
                class="opp-planet-chip"
                :class="{ 'is-sel': selectedBody === p.label }"
                role="button"
                tabindex="0"
                :title="`查看${p.label}档案`"
                :data-test="`opp-planet-${p.label}`"
                @click="toggleBody(p.label)"
                @keydown.enter.prevent="toggleBody(p.label)"
                @keydown.space.prevent="toggleBody(p.label)"
              >{{ p.icon }} {{ p.label }}</span>
            </span>
          </div>
          <div class="opp-phase-targets">
            <span v-for="t in ph.targets" :key="t.id" class="opp-target-chip">{{ t.name }}</span>
            <span v-if="!ph.targets.length" class="opp-phase-empty">该时段无达标深空目标</span>
          </div>
          <p class="opp-phase-tip">{{ ph.tip }}</p>
        </div>
        <!-- 行星档案（弹性条款：不点选则不渲染，与旧版逐字节一致） -->
        <div v-if="bodyInfo" class="opp-body" data-test="opp-body-detail">
          <div class="opp-body-head">
            <b>{{ bodyInfo.name }}</b>
            <em>{{ bodyInfo.en }}</em>
            <span class="opp-body-close" role="button" tabindex="0" aria-label="关闭档案" data-test="opp-body-close" @click="closeBody" @keydown.enter.prevent="closeBody">×</span>
          </div>
          <p v-if="bodyFacts.length" class="opp-body-facts" data-test="opp-body-facts">{{ bodyFacts }}</p>
          <p v-for="(d, i) in bodyLines" :key="i" class="opp-body-para">{{ d }}</p>
        </div>
      </div>

      <!-- 今夜最值得看 -->
      <div class="opp-block">
        <span class="opp-block-title">今夜最值得看</span>
        <div v-for="b in plan.bestTargets" :key="b.target.id" class="opp-best">
          <span class="opp-best-icon">{{ b.typeIcon }}</span>
          <div class="opp-best-info">
            <span class="opp-best-name">{{ b.target.name }} <em>{{ b.target.id }}</em></span>
            <span class="opp-best-meta">{{ b.typeLabel }} · {{ b.vision }} · 高度 {{ b.altDeg }}°</span>
          </div>
        </div>
      </div>

      <!-- 温和洞察 -->
      <ul v-if="insights.length" class="opp-insights">
        <li v-for="(s, i) in insights" :key="i">{{ s }}</li>
      </ul>
    </template>

    <div v-else class="opp-empty">正在生成今夜观测计划…</div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useObserving } from '../modules/observing'
import { buildObservationPlan, observationPlanInsights } from '../modules/observing/observation-plan'
import type { ObservationPlan } from '../modules/observing/observation-plan'
import { solarSystemOf, solarSystemDescLines } from '../modules/sky/solar-system'

const observing = useObserving()
const plan = ref<ObservationPlan | null>(null)

function refresh() {
  const cfg = observing.config.value
  plan.value = buildObservationPlan(new Date(), {
    lightPollution: cfg.lightPollution,
    boostOnEvents: cfg.boostOnEvents,
  })
}

const insights = computed(() => (plan.value ? observationPlanInsights(plan.value) : []))

/**
 * 行星档案（弹性条款 · 宪法：只呈现不评判）：
 * 默认 `selectedBody` 为 null ⇒ 档案块不渲染，面板与旧版逐字节一致（零行为变化）；
 * 点选某颗行星后才就地展开该天体的科普档案（来自 APK Data_SolarSystem，10 条）。
 */
const selectedBody = ref<string | null>(null)
const bodyInfo = computed(() => (selectedBody.value ? solarSystemOf(selectedBody.value) : null))
const bodyLines = computed(() => (bodyInfo.value ? solarSystemDescLines(bodyInfo.value) : []))
/** 物理参数串：取前 4 项（半径/相对半径/体积/质量一类），避免档案过长 */
const bodyFacts = computed(() =>
  (bodyInfo.value?.facts ?? [])
    .slice(0, 4)
    .map(([k, v]) => `${k} ${v}`)
    .join(' · '),
)
function toggleBody(label: string) {
  selectedBody.value = selectedBody.value === label ? null : label
}
function closeBody() {
  selectedBody.value = null
}

onMounted(refresh)
</script>

<style scoped>
.opp {
  margin: var(--hf-s-sm) auto 0;
  max-width: 520px;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg, rgba(15, 13, 20, 0.6));
  border: 1px solid var(--border, var(--hf-overlay-white-6));
}
.opp-head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--hf-s-md); margin-bottom: var(--hf-s-md); }
.opp-title-wrap { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.opp-title { font-size: var(--hf-f-sm); letter-spacing: 2px; color: var(--text-high, rgba(var(--text-primary-rgb), 0.88)); }
.opp-sub { font-size: var(--hf-f-xs); color: var(--accent-text); }
.opp-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  flex-shrink: 0; padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-md); border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.3);
  /* W2 第八批：--warning 浅底不翻转（浅态恒 #f0c040，本组实测 1.02~1.62）
     ⇒ 改暖金 ink 通道（深态 = #f0c040 逐字节值守恒；浅态翻保色相深版 #5a4209） */
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08); color: rgb(var(--hf-ink-warm-240-192-64-rgb)); font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer;

  min-height: var(--hf-ctrl-mini);
}
.opp-summary { margin: 0 0 var(--hf-s-md); font-size: var(--hf-f-xs); line-height: 1.7; color: var(--w2-opp-summary-fg, rgba(var(--hf-ink-warm-232-221-200-rgb), 0.65)); }

.opp-overview { display: flex; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); }
.opp-cell {
  flex: 1; display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs); border-radius: var(--hf-r-md); background: var(--bg-card, var(--bg-surface));
}
.opp-cell-icon { font-size: var(--hf-icon-micro); }
.opp-cell b { font-size: var(--hf-f-base); font-weight: var(--hf-fw-medium); color: var(--warning); }
.opp-cell span:last-child { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-200-rgb), 0.65); }

.opp-block { display: flex; flex-direction: column; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); }
.opp-block-title { font-size: var(--hf-f-xs); color: var(--w2-opp-block-title-fg, rgba(var(--hf-ink-warm-232-221-200-rgb), 0.6)); }
.opp-phase {
  display: flex; flex-direction: column; gap: var(--hf-s-xs); padding: var(--hf-s-sm) var(--hf-s-sm); border-radius: var(--hf-r-sm);
  background: var(--bg-card, var(--bg-surface));
}
.opp-phase-head { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-sm); }
.opp-phase-label { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-200-rgb), 0.8); }
.opp-phase-planets { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.opp-planet-chip { cursor: pointer; border-bottom: 1px dashed transparent; }
.opp-planet-chip.is-sel { color: var(--warning); border-bottom-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.5); }

.opp-body {
  display: flex; flex-direction: column; gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm); border-radius: var(--hf-r-sm);
  background: var(--bg-card, var(--bg-surface));
  border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.16);
}
.opp-body-head { display: flex; align-items: baseline; gap: var(--hf-s-xs); }
.opp-body-head b { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-200-rgb), 0.88); }
.opp-body-head em { font-style: normal; font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-200-rgb), 0.4); }
.opp-body-close { margin-left: auto; cursor: pointer; font-size: var(--hf-f-sm); color: rgba(var(--hf-ink-warm-232-221-200-rgb), 0.45); }
.opp-body-facts { margin: 0; font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.7); }
.opp-body-para { margin: 0; font-size: var(--hf-f-micro); line-height: 1.7; color: rgba(var(--hf-ink-warm-232-221-200-rgb), 0.6); }
.opp-phase-targets { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); }
.opp-target-chip {
  font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-md); color: rgba(var(--hf-ink-warm-232-221-200-rgb), 0.75);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08); border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.16);
}
.opp-phase-empty { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-200-rgb), 0.35); }
.opp-phase-tip { margin: 0; font-size: var(--hf-f-xs); line-height: 1.6; color: var(--w2-opp-phase-tip-fg, rgba(var(--hf-ink-warm-232-221-200-rgb), 0.6)); }

.opp-best { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-sm); background: var(--bg-card, var(--bg-surface)); }
.opp-best-icon { font-size: var(--hf-icon-micro); flex-shrink: 0; }
.opp-best-info { display: flex; flex-direction: column; gap: var(--hf-s-xxs); min-width: 0; }
.opp-best-name { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-200-rgb), 0.8); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.opp-best-name em { font-style: normal; font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-200-rgb), 0.65); margin-left: var(--hf-s-xs); }
.opp-best-meta { font-size: var(--hf-f-micro); color: var(--w2-opp-best-meta-fg, rgba(var(--hf-ink-warm-232-221-200-rgb), 0.8)); }

.opp-insights { list-style: none; margin: 0; padding: var(--hf-s-md) 0 0; border-top: 1px dashed rgba(var(--accent-rgb), 0.14); display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.opp-insights li { font-size: var(--hf-f-xs); line-height: 1.65; color: rgba(var(--hf-ink-warm-232-221-200-rgb), 0.6); }
.opp-insights li::before { content: '· '; color: rgba(var(--accent-rgb), 0.85); }

.opp-empty { margin: 0; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-200-rgb), 0.45); text-align: center; padding: var(--hf-s-sm) 0; }


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .opp-summary { --w2-opp-summary-fg: rgba(64, 55, 38, 0.9); }
[data-bg="light"] .opp-block-title { --w2-opp-block-title-fg: rgba(64, 55, 38, 0.9); }
[data-bg="light"] .opp-phase-tip { --w2-opp-phase-tip-fg: rgba(64, 55, 38, 0.9); }
[data-bg="light"] .opp-best-meta { --w2-opp-best-meta-fg: rgba(64, 55, 38, 0.9); }
[data-bg="light"] .opp-cell span:last-child { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); } /* α0.4→0.9，2.18→8.6 */
[data-bg="light"] .opp-best-name em { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); } /* α0.4→0.9 */
[data-bg="light"] .opp-insights li { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); } /* α0.6→0.9，3.52→8.6 */
</style>

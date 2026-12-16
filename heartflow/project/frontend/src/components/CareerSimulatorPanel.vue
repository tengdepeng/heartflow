<template>
  <section class="csp">
    <div class="hf-panel-head csp-head">
      <div class="csp-title-wrap">
        <span class="hf-panel-title csp-title">🎲 职业模拟器</span>
        <span class="hf-panel-sub csp-sub">在行动之前，先看一步棋的路况与岔口</span>
      </div>
      <span v-if="activePresetName" class="csp-tag">{{ activePresetName }}</span>
    </div>

    <!-- 场景选择 -->
    <div class="csp-scenarios">
      <button
        v-for="p in presets"
        :key="p.id"
        class="csp-scenario"
        :class="{ active: activeScenarioId === p.id }"
        :style="{ '--scn-color': scenarioColor(p.type) }"
        @click="runPreset(p)"
      >
        <span class="csp-scn-icon">{{ scenarioIcon(p.type) }}</span>
        <div class="csp-scn-body">
          <b class="csp-scn-name">{{ p.name }}</b>
          <span class="csp-scn-desc">{{ p.description }}</span>
          <em class="csp-scn-type">{{ scenarioLabel(p.type) }}</em>
        </div>
      </button>
    </div>
    <p class="csp-hint">点击场景，基于当前技能与人脉模拟决策路径</p>

    <!-- 结果 -->
    <template v-if="result">
      <!-- 总分 + 综合评分 -->
      <div class="csp-result-head">
        <div class="csp-score" :style="{ background: scoreRing }">
          <b>{{ result.overallScore }}</b>
          <span>综合评分</span>
        </div>
        <div class="csp-ev">
          <span class="csp-ev-label">期望值</span>
          <b>{{ result.expectedValue }}</b>
          <span v-if="scenarioMeta" class="csp-ev-type">{{ scenarioMeta.icon }} {{ scenarioMeta.label }}路径</span>
        </div>
      </div>

      <!-- 建议 -->
      <div class="csp-reco">
        <span class="csp-reco-label">💡 建议</span>
        <p>{{ result.recommendation }}</p>
      </div>

      <!-- 决策路径 -->
      <div v-if="result.decisionPath.length" class="csp-block">
        <span class="csp-block-label">决策路径</span>
        <div class="csp-path">
          <div v-for="(step, i) in result.decisionPath" :key="step.nodeId" class="csp-path-step">
            <div class="csp-path-head">
              <span class="csp-path-idx">{{ i + 1 }}</span>
              <b>{{ step.title }}</b>
              <span class="csp-cum">累计 {{ step.cumulativeScore }}</span>
            </div>
            <p class="csp-path-outcome">{{ step.chosenOutcome.description }}
              <span v-if="step.chosenOutcome.isOptimal" class="csp-badge-is-best">最优</span>
              <span v-if="step.chosenOutcome.isWorst" class="csp-badge-is-worst">最差</span>
            </p>
            <div class="csp-path-meta">
              <span>概率 {{ pct(step.chosenOutcome.probability) }}</span>
              <span>收入 {{ signed(step.chosenOutcome.incomeImpact) }}%</span>
              <span>满意度 {{ step.chosenOutcome.satisfactionImpact }}</span>
              <span>人脉 {{ signed(step.chosenOutcome.networkGrowth * 100) }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 技能变化 -->
      <div v-if="result.skillChanges.length" class="csp-block">
        <span class="csp-block-label">技能变化</span>
        <div class="csp-skills">
          <div v-for="sc in result.skillChanges" :key="sc.skillName" class="csp-skill">
            <span class="csp-skill-name">{{ sc.skillName }}</span>
            <div class="csp-skill-bar">
              <i :style="{ width: pct(sc.before / 100) }" class="is-before"></i>
              <i :style="{ width: pct(sc.after / 100) }" class="is-after"></i>
            </div>
            <span class="csp-skill-delta">{{ signed(sc.delta) }}</span>
          </div>
        </div>
        <div class="csp-skill-hint"><i class="is-before"></i>初始<i class="is-after"></i>模拟后</div>
      </div>

      <!-- 风险评估 -->
      <div v-if="result.riskAssessment" class="csp-block">
        <span class="csp-block-label">风险评估</span>
        <div class="csp-risk-head">
          <span class="csp-risk-overall">总体风险
            <b :style="{ color: riskColor(result.riskAssessment.overallRisk) }">{{ result.riskAssessment.overallRisk }} / 5</b>
          </span>
        </div>
        <div class="csp-risks">
          <div class="csp-risk-row">
            <span>财务</span><i :style="{ width: riskPct(result.riskAssessment.financialRisk) }"></i>
          </div>
          <div class="csp-risk-row">
            <span>职业</span><i :style="{ width: riskPct(result.riskAssessment.careerRisk) }"></i>
          </div>
          <div class="csp-risk-row">
            <span>技能</span><i :style="{ width: riskPct(result.riskAssessment.skillRisk) }"></i>
          </div>
          <div class="csp-risk-row">
            <span>人脉</span><i :style="{ width: riskPct(result.riskAssessment.networkRisk) }"></i>
          </div>
        </div>
        <div v-for="f in result.riskAssessment.factors" :key="f.name" class="csp-factor">
          <div class="csp-factor-head">
            <b>{{ f.name }}</b>
            <span class="csp-factor-sev" :style="{ color: riskColor(f.severity) }">{{ '★'.repeat(f.severity) }}</span>
          </div>
          <ul class="csp-factor-mit">
            <li v-for="m in f.mitigations" :key="m">{{ m }}</li>
          </ul>
        </div>
      </div>

      <!-- 备选方案 -->
      <div v-if="result.alternatives.length" class="csp-block">
        <span class="csp-block-label">备选方案对比</span>
        <div class="csp-alts">
          <div v-for="alt in result.alternatives" :key="alt.name" class="csp-alt">
            <div class="csp-alt-head">
              <b>{{ alt.name }}</b>
              <span class="csp-alt-ev">期望 {{ alt.expectedValue }}</span>
            </div>
            <p>{{ alt.description }}</p>
          </div>
        </div>
      </div>
    </template>

    <!-- 未开始 -->
    <div v-else class="csp-empty">
      <span class="csp-empty-icon">🎬</span>
      <p>选择一个场景开始模拟，据此预演你的职业选择</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import {
  useCareerSimulator,
  SCENARIO_TYPE_META,
} from '../modules/career/career-simulator'
import type { CareerContact, CareerConnection } from '../modules/career/career'
import type { Contact as SimContact, CareerConnection as SimConn } from '../modules/career/types'
import type { SkillNode, CareerMilestone } from '../modules/career/skill-map'

const props = defineProps<{
  skills: SkillNode[]
  contacts: CareerContact[]
  connections: CareerConnection[]
  milestones: CareerMilestone[]
}>()

const sim = useCareerSimulator()

// 组合式函数返回对象内的 ref 不会自动解包
const result = computed(() => sim.result.value)

const presets = sim.getPresetScenarios()
const activeScenarioId = ref<string | null>(null)
const activePresetName = ref<string | null>(null)

// createFromPreset 会生成随机的 scenario id，无法据 result.scenarioId 反推类型，
// 故在点击预设时直接记录所选场景类型
const activeType = ref<string>('promotion')

const scenarioMeta = computed(() => SCENARIO_TYPE_META[activeType.value as keyof typeof SCENARIO_TYPE_META] ?? null)

function scenarioLabel(type: string) {
  return SCENARIO_TYPE_META[type as keyof typeof SCENARIO_TYPE_META]?.label ?? type
}
function scenarioIcon(type: string) {
  return SCENARIO_TYPE_META[type as keyof typeof SCENARIO_TYPE_META]?.icon ?? '🎯'
}
function scenarioColor(type: string) {
  return SCENARIO_TYPE_META[type as keyof typeof SCENARIO_TYPE_META]?.color ?? '#8a9a7a'
}

// 视图层 CareerContact(CareerConnection) 与 types.ts Contact 结构不完全相同，
// 但模拟器只读取 id/tier/nodeType 等重叠字段，故做安全转换
function toSimContacts(): SimContact[] {
  return props.contacts as unknown as SimContact[]
}
function toSimConns(): SimConn[] {
  return props.connections as unknown as SimConn[]
}

function runPreset(p: { id: string; name: string; type: string }) {
  const scenario = sim.createFromPreset(
    p.id,
    props.skills,
    toSimContacts(),
    toSimConns(),
    props.milestones,
  )
  if (scenario) {
    activeScenarioId.value = p.id
    activePresetName.value = p.name
    activeType.value = p.type
    sim.quickSimulate(scenario)
  }
}

function pct(v: number) {
  return Math.round(v * 100) + '%'
}
function signed(v: number) {
  return (v > 0 ? '+' : '') + v
}
function riskPct(v: number) {
  return Math.round((Math.min(v, 5) / 5) * 100) + '%'
}
function riskColor(v: number) {
  if (v >= 4) return '#c46a5a'
  if (v >= 3) return '#d89a5a'
  return '#8a9a7a'
}

const scoreRing = computed(() => {
  const s = result.value?.overallScore || 0
  const hue = s >= 80 ? 150 : s >= 60 ? 130 : s >= 40 ? 38 : 22
  return `conic-gradient(hsl(${hue} 50% 55%) ${s * 3.6}deg, rgba(var(--accent-rgb), 0.08) ${s * 3.6}deg)`
})
</script>

<style scoped>
.csp {
  margin: var(--hf-s-sm) 0 0;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg, rgba(18, 14, 11, 0.6));
  border: 1px solid var(--border, rgba(255, 255, 255, 0.08));
}
.csp-head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--hf-s-md); margin-bottom: var(--hf-s-md); }
.csp-title-wrap { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.csp-title { font-size: var(--hf-f-sm); letter-spacing: 2px; color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.csp-sub { font-size: var(--hf-f-xs); color: rgba(var(--accent-text-rgb), 0.85); } /* W2: accent-rgb 3.53 on deep -> accent-text-rgb; light override below */
.csp-tag { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-md); background: rgba(var(--accent-rgb), 0.12); color: #e0b88a; white-space: nowrap; }

.csp-scenarios { display: grid; grid-template-columns: repeat(2, 1fr); gap: var(--hf-s-sm); }
.csp-scenario { display: flex; align-items: flex-start; gap: var(--hf-s-sm); padding: var(--hf-s-md); border-radius: var(--hf-r-md); border: 1px solid var(--border, rgba(255,255,255,0.08)); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.02); color: inherit; text-align: left; cursor: pointer; transition: all var(--hf-motion-lg) var(--hf-ease-base); font-family: inherit; }
.csp-scenario:hover { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05); border-color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.16); transform: translateY(-2px); }
.csp-scenario.active { border-color: var(--scn-color, rgb(var(--hf-ink-moss-138-154-122-rgb))); background: rgba(var(--accent-rgb), 0.1); }
.csp-scn-icon { font-size: var(--hf-icon-md); flex-shrink: 0; }
.csp-scn-body { display: flex; flex-direction: column; gap: var(--hf-s-xxs); min-width: 0; }
.csp-scn-name { font-size: var(--hf-f-sm); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
/* W2 第46批：alpha 0.5 ⇒ 深底 4.12（差 0.38）；提到 0.65（实测 6.03）。浅底已有覆写 ⇒ 零变化。 */
.csp-scn-desc { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.65); line-height: 1.5; }
.csp-scn-type { font-size: var(--hf-f-micro); color: var(--w2-csp-scn-type-fg, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.9)); font-style: normal; }

.csp-hint { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); margin: var(--hf-s-sm) 0 0; }

.csp-empty { display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-3xl) 0; text-align: center; }
.csp-empty-icon { font-size: var(--hf-icon-xl); opacity: 0.5; }
.csp-empty p { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); margin: 0; }
/* 浅底：暖墨 0.5 压白卡仅 1.13 ⇒ 深墨 0.9 抬到 8.66；深底 base 不动 */
[data-bg="light"] .csp-empty p { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }

.csp-result-head { display: flex; align-items: center; gap: var(--hf-s-xl); padding: var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--bg-surface); margin-bottom: var(--hf-s-md); }
.csp-score { width: 84px; height: 84px; border-radius: 50%; display: flex; flex-direction: column; align-items: center; justify-content: center; position: relative; flex-shrink: 0; }
.csp-score::before { content: ''; position: absolute; inset: 7px; border-radius: 50%; background: rgba(18,14,11,0.9); }
.csp-score b { position: relative; font-size: var(--hf-f-xl); font-weight: var(--hf-fw-medium); color: #ecd6b5; }
.csp-score span { position: relative; font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5); }
.csp-ev { display: flex; flex-direction: column; align-items: flex-start; gap: var(--hf-s-xxs); }
.csp-ev-label { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.45); }
.csp-ev b { font-size: var(--hf-f-xl); font-weight: var(--hf-fw-medium); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.csp-ev-type { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); }

.csp-reco { padding: var(--hf-s-md) var(--hf-s-md); border-radius: var(--hf-r-md); background: rgba(var(--accent-rgb), 0.08); margin-bottom: var(--hf-s-md); }
.csp-reco-label { font-size: var(--hf-f-xs); letter-spacing: 1px; color: rgba(var(--accent-rgb), 0.85); }
.csp-reco p { font-size: var(--hf-f-xs); line-height: 1.65; color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.7); margin: var(--hf-s-xs) 0 0; }

.csp-block { display: flex; flex-direction: column; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-lg); padding-top: var(--hf-s-md); border-top: 1px solid rgba(var(--accent-rgb), 0.1); }
.csp-block-label { font-size: var(--hf-f-xs); letter-spacing: 1px; color: rgba(var(--accent-rgb), 0.85); }

.csp-path { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.csp-path-step { padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--bg-surface); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05); }
.csp-path-head { display: flex; align-items: center; gap: var(--hf-s-sm); }
.csp-path-idx { width: 20px; height: 20px; border-radius: 50%; background: rgba(var(--accent-rgb), 0.14); display: flex; align-items: center; justify-content: center; font-size: var(--hf-f-xs); color: var(--text-high); flex-shrink: 0; }
.csp-path-head b { font-size: var(--hf-f-xs); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); font-weight: var(--hf-fw-medium); }
.csp-cum { margin-left: auto; font-size: var(--hf-f-micro); color: rgba(var(--accent-rgb), 0.85); }
.csp-path-outcome { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.65); margin: var(--hf-s-xs) 0 var(--hf-s-xs); }
.csp-badge-is-best { font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-xs); border-radius: var(--hf-r-xs); background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.18); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); margin-left: var(--hf-s-xs); }
.csp-badge-is-worst { font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-xs); border-radius: var(--hf-r-xs); background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.16); color: rgb(var(--hf-ink-warm-196-106-90-rgb)); margin-left: var(--hf-s-xs); }
.csp-path-meta { display: flex; flex-wrap: wrap; gap: var(--hf-s-sm); font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.4); }

.csp-skills { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.csp-skill { display: flex; align-items: center; gap: var(--hf-s-sm); }
.csp-skill-name { width: 88px; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.65); flex-shrink: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.csp-skill-bar { flex: 1; height: 7px; border-radius: var(--hf-r-pill); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05); position: relative; overflow: hidden; }
.csp-skill-bar i { position: absolute; top: 0; left: 0; height: 100%; border-radius: var(--hf-r-pill); }
.csp-skill-bar .is-before { background: rgba(216,154,90,0.45); }
.csp-skill-bar .is-after { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.85); }
.csp-skill-delta { width: 32px; text-align: right; font-size: var(--hf-f-xs); color: #8ab87a; font-variant-numeric: tabular-nums; flex-shrink: 0; }
.csp-skill-hint { display: flex; align-items: center; gap: var(--hf-s-xs); font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.35); }
.csp-skill-hint i { width: 10px; height: 5px; border-radius: var(--hf-r-hair); }
.csp-skill-hint .is-before { background: rgba(216,154,90,0.45); }
.csp-skill-hint .is-after { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.85); }

.csp-risk-head { margin-bottom: var(--hf-s-xs); }
.csp-risk-overall { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); display: flex; align-items: baseline; gap: var(--hf-s-sm); }
.csp-risk-overall b { font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); }
.csp-risks { display: flex; flex-direction: column; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-sm); }
.csp-risk-row { display: flex; align-items: center; gap: var(--hf-s-sm); }
.csp-risk-row span { width: 34px; font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.55); flex-shrink: 0; }
.csp-risk-row i { height: 6px; border-radius: var(--hf-r-pill); background: linear-gradient(90deg, rgb(var(--hf-ink-moss-138-154-122-rgb)), rgb(var(--hf-ink-warm-196-106-90-rgb))); }
.csp-factor { padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--bg-surface); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05); }
.csp-factor + .csp-factor { margin-top: var(--hf-s-sm); }
.csp-factor-head { display: flex; align-items: center; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-xs); }
.csp-factor-head b { font-size: var(--hf-f-xs); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); font-weight: var(--hf-fw-medium); }
.csp-factor-sev { font-size: var(--hf-f-micro); letter-spacing: 2px; }
.csp-factor-mit { margin: 0; padding-left: var(--hf-s-lg); display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.csp-factor-mit li { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.55); }

.csp-alts { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.csp-alt { padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--bg-surface); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05); }
.csp-alt-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: var(--hf-s-xs); }
.csp-alt-head b { font-size: var(--hf-f-xs); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); font-weight: var(--hf-fw-medium); }
.csp-alt-ev { font-size: var(--hf-f-micro); color: rgba(var(--accent-rgb), 0.85); }
.csp-alt p { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.55); margin: 0; line-height: 1.5; }

@media (max-width: 639px) {
  .csp-scenarios { grid-template-columns: 1fr; }
  .csp { padding: var(--hf-s-md) var(--hf-s-md); }
}
/* W2 第十三批：浅底对比度翻深（深底基准色不变，覆写限定 [data-bg="light"]） */
[data-bg="light"] .csp-sub { color: var(--accent-text, #1a4fb0); }
[data-bg="light"] .csp-scn-desc { color: var(--text-secondary); }
[data-bg="light"] .csp-scn-type { color: #3f5a35; }
[data-bg="light"] .csp-hint { color: var(--text-secondary); }
</style>
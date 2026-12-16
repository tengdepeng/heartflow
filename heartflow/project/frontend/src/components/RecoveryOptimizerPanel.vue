<template>
  <section class="rop" aria-label="恢复优化">
    <div class="hf-panel-head rop-head">
      <span class="hf-panel-title rop-title">🧘 恢复优化</span>
      <span class="hf-panel-sub rop-sub">恢复评分 · 过度训练 · 恢复计划 · 周期化训练</span>
    </div>

    <div v-if="records.length === 0" class="rop-empty">
      <span>⚡</span>
      <p>还没有运动记录，记录运动后这里会生成你的恢复评分与周期化训练建议。</p>
    </div>

    <template v-else>
      <!-- 恢复评分 -->
      <div class="rop-score">
        <div class="rop-ring" :style="{ background: ringStyle }">
          <div class="rop-ring-inner">
            <b class="rop-ring-num">{{ recovery.overall ?? 0 }}</b>
            <span class="rop-ring-label">恢复评分</span>
          </div>
        </div>
        <div class="rop-dims">
          <div class="rop-dim">
            <span class="rop-dim-label">肌肉</span>
            <div class="rop-dim-bar"><i class="rop-m" :style="{ width: recovery.muscleRecovery + '%' }"></i></div>
            <span class="rop-dim-val">{{ recovery.muscleRecovery }}</span>
          </div>
          <div class="rop-dim">
            <span class="rop-dim-label">神经</span>
            <div class="rop-dim-bar"><i class="rop-n" :style="{ width: recovery.nervousRecovery + '%' }"></i></div>
            <span class="rop-dim-val">{{ recovery.nervousRecovery }}</span>
          </div>
          <div class="rop-dim">
            <span class="rop-dim-label">心血管</span>
            <div class="rop-dim-bar"><i class="rop-c" :style="{ width: recovery.cardiovascularRecovery + '%' }"></i></div>
            <span class="rop-dim-val">{{ recovery.cardiovascularRecovery }}</span>
          </div>
          <div class="rop-dim">
            <span class="rop-dim-label">心理</span>
            <div class="rop-dim-bar"><i class="rop-p" :style="{ width: recovery.mentalRecovery + '%' }"></i></div>
            <span class="rop-dim-val">{{ recovery.mentalRecovery }}</span>
          </div>
        </div>
        <div class="rop-rest">
          <span>距上次高强度 {{ recovery.hoursSinceIntense }}h</span>
          <span>建议休息 <b>{{ recovery.recommendedRestHours }}</b>h</span>
          <span class="rop-state" :class="'st-' + stateKey">{{ stateLabel }}</span>
        </div>
        <div class="rop-patterns" v-if="patterns.pattern">
          <span class="rop-pattern-tag">{{ patterns.pattern }}</span>
          <span>规律度 {{ patterns.consistency }}%</span>
          <span>偏好 {{ patterns.preferredTime }}</span>
          <span v-if="patterns.preferredDays.length">常练 {{ patterns.preferredDays.join('、') }}</span>
        </div>
      </div>

      <!-- 过度训练信号 -->
      <div class="rop-block" v-if="signals.length > 0">
        <span class="rop-block-label">过度训练信号 <em v-if="signals.length" class="rop-count">{{ signals.length }}</em></span>
        <div class="rop-signals">
          <div v-for="s in signals" :key="s.type" class="rop-signal">
            <div class="rop-sig-head">
              <b class="rop-sig-type">{{ SIG_LABEL[s.type] ?? s.type }}</b>
              <span class="rop-sig-sev">{{ Math.round(s.severity * 100) }}%</span>
            </div>
            <div class="rop-sig-sev-bar"><i :style="{ width: s.severity * 100 + '%' }" :class="sevClass(s.severity)"></i></div>
            <p class="rop-sig-desc">{{ s.description }}</p>
            <span class="rop-sig-sug">💡 {{ s.suggestion }}</span>
          </div>
        </div>
      </div>

      <!-- 恢复建议 -->
      <div class="rop-block" v-if="recommended.length > 0">
        <span class="rop-block-label">今日恢复建议</span>
        <div class="rop-recs">
          <div v-for="a in recommended" :key="a.id" class="rop-rec">
            <span class="rop-rec-icon">{{ typeIcon(a.type) }}</span>
            <div class="rop-rec-main">
              <b class="rop-rec-name">{{ a.name }}</b>
              <span class="rop-rec-benefit">{{ a.expectedBenefit }}</span>
            </div>
            <span class="rop-rec-dur">{{ a.duration }} 分</span>
          </div>
        </div>
      </div>

      <!-- 周期化训练 -->
      <div class="rop-block">
        <div class="rop-block-head">
          <span class="rop-block-label">周期化训练 · {{ phaseLabel }}</span>
          <span class="rop-phase-goal">{{ periodization.phaseGoal }}</span>
        </div>
        <div class="rop-week">
          <div v-for="d in periodization.weeklySchedule" :key="d.dayOfWeek" class="rop-day" :class="'wt-' + d.workoutType">
            <span class="rop-day-name">{{ d.dayOfWeek }}</span>
            <span class="rop-day-focus">{{ d.focus }}</span>
            <span v-if="d.suggestedActivity" class="rop-day-act">{{ d.suggestedActivity.duration }} 分{{ INTENSITY_LABEL[d.suggestedActivity.intensity] }}</span>
          </div>
        </div>
        <div class="rop-mix">
          <span v-for="m in periodization.intensityDistribution" :key="m.intensity" class="rop-mix-item" :class="'im-' + m.intensity">
            {{ INTENSITY_LABEL[m.intensity] }} {{ m.percentage }}%
          </span>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useMovement, movesToRecords } from '../modules/movement'
import { useRecoveryOptimizer } from '../modules/movement'
import type { PeriodizationPhase } from '../modules/movement'

const movement = useMovement()
const optimizer = useRecoveryOptimizer()

onMounted(() => movement.load())

const records = computed(() => movesToRecords(movement.items.value))
const recovery = computed(() => optimizer.computeRecoveryScore(records.value))
const signals = computed(() => optimizer.detectOvertraining(records.value))
const recommended = computed(() => optimizer.getActiveRecoveryRecommendations(records.value, recovery.value, 3))
const periodization = computed(() => optimizer.generatePeriodizationPlan(records.value))
const patterns = computed(() => optimizer.identifyMovementPatterns(records.value))

const SIG_LABEL: Record<string, string> = {
  performance_drop: '表现下滑',
  fatigue_accumulation: '疲劳累积',
  mood_decline: '情绪低落',
  sleep_disturbance: '睡眠受扰',
  injury_risk: '受伤风险',
}
const PHASE_LABEL: Record<PeriodizationPhase, string> = {
  preparation: '准备期', build: '建设期', peak: '巅峰期', taper: '减量期', recovery: '恢复期',
}
const INTENSITY_LABEL: Record<string, string> = {
  light: '轻', moderate: '中', vigorous: '强', extreme: '极限',
}
const TYPE_ICONS: Record<string, string> = {
  walking: '🚶', stretching: '🧘', yoga: '🧘', tai_chi: '☯️', swimming: '🏊', cycling: '🚴',
  running: '🏃', strength: '🏋️', meditation: '🪷',
}

const ringStyle = computed(() => `conic-gradient(var(--accent) ${(recovery.value.overall ?? 0) * 3.6}deg, rgba(240,192,64,0.14) 0deg)`)
const stateKey = computed(() => {
  const o = recovery.value.overall ?? 0
  return o >= 80 ? 'good' : o >= 60 ? 'ok' : o < 40 ? 'bad' : 'mid'
})
const stateLabel = computed(() => {
  const o = recovery.value.overall ?? 0
  return o >= 80 ? '状态优异' : o >= 60 ? '恢复良好' : o < 40 ? '需要深度休息' : '适度恢复中'
})
const phaseLabel = computed(() => PHASE_LABEL[periodization.value.currentPhase])

function sevClass(sev: number) { return sev >= 0.6 ? 'sev-high' : sev >= 0.4 ? 'sev-mid' : 'sev-low' }
function typeIcon(t: string) { return TYPE_ICONS[t] ?? '💪' }
</script>

<style scoped>
.rop {
  padding: var(--hf-s-lg); border-radius: var(--hf-r-lg);
  background: var(--card-bg); border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.16);
  display: flex; flex-direction: column; gap: var(--hf-s-lg);
}
.rop-head { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.rop-title { font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); color: rgb(var(--hf-ink-warm-232-182-76-rgb)); letter-spacing: 1px; }
.rop-sub { font-size: var(--hf-f-xs); color: rgba(232, 182, 76, 0.75); } /* W2: 0.5 deep 3.29 -> 0.75; light override below */
.rop-empty { text-align: center; padding: var(--hf-s-3xl) var(--hf-s-lg); color: rgba(232, 182, 76, 0.75); }
.rop-empty span { font-size: var(--hf-f-3xl); display: block; margin-bottom: var(--hf-s-sm); }
.rop-empty p { font-size: var(--hf-f-xs); }

/* 评分 */
.rop-score { display: flex; align-items: center; gap: var(--hf-s-lg); padding: var(--hf-s-md); border-radius: var(--hf-r-md); background: rgba(232, 182, 76, 0.05); border: 1px solid rgba(232, 182, 76, 0.09); }
.rop-ring { width: 92px; height: 92px; border-radius: 50%; flex: 0 0 92px; display: flex; align-items: center; justify-content: center; }
.rop-ring-inner { width: 70px; height: 70px; border-radius: 50%; background: var(--card-bg); display: flex; flex-direction: column; align-items: center; justify-content: center; }
.rop-ring-num { font-size: var(--hf-f-2xl); color: rgb(var(--hf-ink-warm-232-182-76-rgb)); font-weight: var(--hf-fw-bold); }
.rop-ring-label { font-size: var(--hf-f-micro); color: rgba(232, 182, 76, 0.5); }
.rop-dims { flex: 1; display: flex; flex-direction: column; gap: var(--hf-s-sm); min-width: 0; }
.rop-dim { display: grid; grid-template-columns: 32px 1fr 24px; align-items: center; gap: var(--hf-s-sm); }
.rop-dim-label { font-size: var(--hf-f-micro); color: rgba(240, 210, 150, 0.7); }
.rop-dim-bar { height: 6px; border-radius: var(--hf-r-hair); background: rgba(232, 182, 76, 0.12); overflow: hidden; }
.rop-dim-bar i { display: block; height: 100%; transition: width var(--hf-motion-2xl); }
.rop-dim-bar .rop-m { background: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.rop-dim-bar .rop-n { background: var(--accent-blue); }
.rop-dim-bar .rop-c { background: rgb(var(--hf-ink-warm-232-182-76-rgb)); }
.rop-dim-bar .rop-p { background: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.rop-dim-val { font-size: var(--hf-f-micro); color: rgba(232, 182, 76, 0.6); text-align: right; }
.rop-rest { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs) var(--hf-s-md); font-size: var(--hf-f-micro); color: rgba(232, 182, 76, 0.5); }
.rop-rest b { color: rgb(var(--hf-ink-warm-232-182-76-rgb)); }
.rop-state { padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-xs); }
.rop-state.st-good { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.15); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.rop-state.st-ok { background: rgba(107,159,196,0.15); color: var(--accent-text); }
.rop-state.st-mid { background: rgba(232,182,76,0.15); color: rgb(var(--hf-ink-warm-232-182-76-rgb)); }
.rop-state.st-bad { background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.18); color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.rop-patterns { display: flex; flex-wrap: wrap; align-items: center; gap: var(--hf-s-xs) var(--hf-s-md); font-size: var(--hf-f-micro); color: rgba(232,182,76,0.55); }
.rop-pattern-tag { padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-xs); background: rgba(107,159,196,0.15); color: var(--accent-text); }

/* 区块 */
.rop-block { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.rop-block-head { display: flex; align-items: baseline; justify-content: space-between; gap: var(--hf-s-sm); }
.rop-block-label { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); color: rgba(232, 182, 76, 0.7); letter-spacing: 1px; }
.rop-count { font-style: normal; font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-xs); border-radius: var(--hf-r-xs); background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.2); color: rgb(var(--hf-ink-warm-196-106-90-rgb)); margin-left: var(--hf-s-xs); }
.rop-phase-goal { font-size: var(--hf-f-xs); color: rgba(232, 182, 76, 0.6); text-align: right; }

/* 信号 */
.rop-signals { display: grid; grid-template-columns: 1fr 1fr; gap: var(--hf-s-sm); }
.rop-signal { padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-md); background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.05); border: 1px solid rgba(var(--hf-ink-warm-196-106-90-rgb), 0.14); display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.rop-sig-head { display: flex; justify-content: space-between; align-items: center; }
.rop-sig-type { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.rop-sig-sev { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.7); }
.rop-sig-sev-bar { height: 5px; border-radius: var(--hf-r-hair); background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.12); overflow: hidden; }
.rop-sig-sev-bar i { display: block; height: 100%; }
.rop-sig-sev-bar .sev-high { background: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.rop-sig-sev-bar .sev-mid { background: rgb(var(--hf-ink-warm-232-182-76-rgb)); }
.rop-sig-sev-bar .sev-low { background: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.rop-sig-desc { font-size: var(--hf-f-xs); color: rgba(232, 182, 76, 0.65); margin: 0; line-height: 1.45; }
.rop-sig-sug { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.85); }

/* 恢复建议 */
.rop-recs { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.rop-rec { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-md); background: rgba(107,159,196,0.05); border: 1px solid rgba(107,159,196,0.12); }
.rop-rec-icon { font-size: var(--hf-icon-sm); }
.rop-rec-main { flex: 1; display: flex; flex-direction: column; gap: var(--hf-s-xxs); min-width: 0; }
.rop-rec-name { font-size: var(--hf-f-xs); color: rgba(240,210,150,0.85); }
.rop-rec-benefit { font-size: var(--hf-f-micro); color: rgba(107,159,196,0.7); }
.rop-rec-dur { font-size: var(--hf-f-xs); color: rgba(107,159,196,0.9); font-weight: var(--hf-fw-semibold); }

/* 周期化 */
.rop-week { display: grid; grid-template-columns: repeat(7, 1fr); gap: var(--hf-s-xs); }
.rop-day { display: flex; flex-direction: column; gap: var(--hf-s-xxs); padding: var(--hf-s-sm) var(--hf-s-xs); border-radius: var(--hf-r-sm); background: rgba(232,182,76,0.05); border: 1px solid rgba(232,182,76,0.08); text-align: center; }
.rop-day-name { font-size: var(--hf-f-micro); color: rgba(232,182,76,0.7); }
.rop-day-focus { font-size: var(--hf-f-micro); color: rgba(240,210,150,0.7); }
.rop-day-act { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.9); }
.rop-day.wt-primary { border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.3); }
.rop-day.wt-secondary { border-color: rgba(107,159,196,0.3); }
.rop-day.wt-active_recovery { border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.3); }
.rop-mix { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); }
.rop-mix-item { font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-sm); background: rgba(232,182,76,0.08); border: 1px solid rgba(232,182,76,0.12); color: rgba(232,182,76,0.7); }
.rop-mix-item.im-light { border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.35); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.rop-mix-item.im-vigorous { border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.35); color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.rop-mix-item.im-extreme { border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.5); color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }

/* W2 movement 浅底对比度：深底 base 不动，浅底低 α 金 → 深金 #7a5916（保色相）
   .rop-empty 为 <p> 的 color 来源（子元素继承），改父即改 p */
[data-bg="light"] .rop-sub { color: rgb(var(--hf-ink-warm-122-89-22-rgb)); }
[data-bg="light"] .rop-empty { color: rgb(var(--hf-ink-warm-122-89-22-rgb)); }
</style>
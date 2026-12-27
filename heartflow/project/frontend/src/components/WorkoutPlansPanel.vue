<template>
  <section class="wpp">
    <div class="hf-panel-head wpp-head">
      <div class="wpp-title-wrap">
        <span class="hf-panel-title wpp-title">🗓 运动计划</span>
        <span class="hf-panel-sub wpp-sub">预设计划 · 今日训练 · 自定义计划</span>
      </div>
      <span class="wpp-tag">{{ activePlan ? activePlan.name : '未激活' }}</span>
    </div>

    <!-- 今日训练 -->
    <div v-if="todayWorkout" class="wpp-today">
      <span class="wpp-block-label">今日训练 · {{ dayName }}</span>
      <div v-for="(a, i) in todayWorkout.activities" :key="i" class="wpp-today-item">
        <span class="wpp-today-icon">{{ typeIcon(a.type) }}</span>
        <span class="wpp-today-name">{{ typeLabel(a.type) }}</span>
        <span class="wpp-today-meta">{{ a.duration }} 分钟 · {{ intensityLabel(a.intensity) }}</span>
        <span v-if="a.description" class="wpp-today-desc">{{ a.description }}</span>
      </div>
      <p v-if="todayWorkout.note" class="wpp-today-note">{{ todayWorkout.note }}</p>
    </div>
    <p v-else-if="activePlan" class="wpp-hint">今天是休息日，好好恢复。</p>
    <p v-else class="wpp-hint">激活一个计划后，这里会显示今日训练安排。</p>

    <!-- 计划列表 -->
    <div class="wpp-list">
      <span class="wpp-block-label">计划列表</span>
      <div v-for="p in plans" :key="p.id" class="wpp-plan" :class="{ active: p.active }">
        <div class="wpp-plan-head">
          <span class="wpp-plan-icon">{{ planIcon(p.planType) }}</span>
          <div class="wpp-plan-info">
            <span class="wpp-plan-name">{{ p.name }}</span>
            <span class="wpp-plan-desc">{{ p.description || planDesc(p.planType) }}</span>
          </div>
          <span v-if="p.active" class="wpp-plan-badge">进行中</span>
        </div>
        <div class="wpp-plan-meta">
          <span>{{ planLabel(p.planType) }}</span>
          <span>每周 {{ p.weeklyTarget }} 分</span>
          <span>{{ difficultyLabel(p.difficulty) }}</span>
          <span>第 {{ p.currentWeek }}/{{ p.durationWeeks }} 周</span>
        </div>
        <div class="wpp-plan-actions">
          <button v-if="!p.active" class="hf-btn" @click="activate(p.id)">激活</button>
          <template v-else>
            <button class="hf-btn hf-btn--ghost" @click="advance(p.id)" :disabled="p.currentWeek >= p.durationWeeks">推进一周</button>
            <button class="hf-btn hf-btn--ghost" @click="deactivate">停用</button>
          </template>
        </div>
      </div>
    </div>

    <!-- 自定义计划 -->
    <div class="wpp-custom">
      <span class="wpp-block-label">自定义计划</span>
      <form class="wpp-form" @submit.prevent="createCustom">
        <input v-model="custom.name" class="wpp-input" placeholder="计划名称" required />
        <div class="wpp-form-row">
          <select v-model="custom.planType" class="wpp-select">
            <option v-for="(m, k) in PLAN_TYPE_META" :key="k" :value="k">{{ m.label }}</option>
          </select>
          <select v-model="custom.difficulty" class="wpp-select">
            <option value="easy">轻松</option>
            <option value="moderate">适中</option>
            <option value="hard">困难</option>
            <option value="extreme">极限</option>
          </select>
        </div>
        <div class="wpp-form-row">
          <input v-model.number="custom.weeklyTarget" type="number" min="30" max="600" class="wpp-input" placeholder="每周目标(分)" />
          <input v-model.number="custom.durationWeeks" type="number" min="1" max="16" class="wpp-input" placeholder="持续周数" />
        </div>
        <button type="submit" class="hf-btn wpp-btn--solid" :disabled="!custom.name || !custom.weeklyTarget">创建计划</button>
      </form>
    </div>
  </section>
</template>

<script setup lang="ts">
import { reactive, computed } from 'vue'
import { useWorkoutPlans, PLAN_TYPE_META, DAY_NAMES } from '../modules/movement'
import { MOVEMENT_TYPE_META } from '../modules/movement'
import type { PlanType, MovementType } from '../modules/movement'

const wp = useWorkoutPlans()
const plans = wp.plans

const activePlan = computed(() => wp.getActivePlan())
const todayWorkout = computed(() => wp.getTodayWorkout())
const dayName = computed(() => DAY_NAMES[new Date().getDay()])

const custom = reactive({
  name: '',
  planType: 'general_health' as PlanType,
  difficulty: 'moderate' as 'easy' | 'moderate' | 'hard' | 'extreme',
  weeklyTarget: 150,
  durationWeeks: 4,
})

const PLAN_TYPE_DEFAULT_ACTIVITY: Record<PlanType, string> = {
  weight_loss: 'hiit',
  muscle_build: 'strength',
  endurance: 'running',
  flexibility: 'yoga',
  general_health: 'walking',
  stress_relief: 'tai_chi',
  custom: 'custom',
}

function activate(id: string) { wp.activatePlan(id) }
function deactivate() { wp.deactivatePlan() }
function advance(id: string) { wp.advanceWeek(id) }

function createCustom() {
  const activityType = PLAN_TYPE_DEFAULT_ACTIVITY[custom.planType]
  wp.createPlan(
    custom.name.trim(),
    custom.planType,
    custom.weeklyTarget,
    custom.difficulty,
    custom.durationWeeks,
    [
      { dayOfWeek: 1, activities: [{ type: activityType as MovementType, duration: Math.round(custom.weeklyTarget / 3), intensity: 'moderate' }] },
      { dayOfWeek: 3, activities: [{ type: activityType as MovementType, duration: Math.round(custom.weeklyTarget / 3), intensity: 'moderate' }] },
      { dayOfWeek: 5, activities: [{ type: activityType as MovementType, duration: Math.round(custom.weeklyTarget / 3), intensity: 'moderate' }] },
    ],
    ['自定义'],
  )
  custom.name = ''
}

function planLabel(t: string) { return PLAN_TYPE_META[t as PlanType]?.label ?? t }
function planIcon(t: string) { return PLAN_TYPE_META[t as PlanType]?.icon ?? '🎯' }
function planDesc(t: string) { return PLAN_TYPE_META[t as PlanType]?.desc ?? '' }
function typeLabel(t: string) { return MOVEMENT_TYPE_META[t as keyof typeof MOVEMENT_TYPE_META]?.label ?? t }
function typeIcon(t: string) { return MOVEMENT_TYPE_META[t as keyof typeof MOVEMENT_TYPE_META]?.icon ?? '🎯' }
function intensityLabel(i: string) {
  const map: Record<string, string> = { light: '轻度', moderate: '中度', vigorous: '激烈', extreme: '极限' }
  return map[i] ?? i
}
function difficultyLabel(d: string) {
  const map: Record<string, string> = { easy: '轻松', moderate: '适中', hard: '困难', extreme: '极限' }
  return map[d] ?? d
}
</script>

<style scoped>
.wpp {
  margin: var(--hf-s-sm) 0 0;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg, rgba(18, 14, 11, 0.6));
  border: 1px solid var(--border, var(--hf-overlay-white-6));
}
.wpp-head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--hf-s-md); margin-bottom: var(--hf-s-md); }
.wpp-title-wrap { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.wpp-title { font-size: var(--hf-f-sm); letter-spacing: 2px; color: var(--text-high, rgba(var(--text-primary-rgb), 0.88)); }
.wpp-sub { font-size: var(--hf-f-xs); color: rgba(var(--accent-text-rgb), 0.85); }
.wpp-tag { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-md); background: rgba(var(--accent-rgb), 0.12); color: #e3c08a; white-space: nowrap; }
.wpp-block-label { display: block; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); letter-spacing: 1px; margin-bottom: var(--hf-s-sm); }
.wpp-hint { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); margin: 0 0 var(--hf-s-md); line-height: 1.7; }

.wpp-today { padding: var(--hf-s-md); border-radius: var(--hf-r-md); background: rgba(var(--accent-rgb), 0.06); margin-bottom: var(--hf-s-md); }
.wpp-today-item { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-xs) 0; }
.wpp-today-icon { font-size: var(--hf-icon-micro); }
.wpp-today-name { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.7); width: 44px; }
.wpp-today-meta { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.45); }
.wpp-today-desc { font-size: var(--hf-f-xs); color: rgba(var(--accent-rgb), 0.85); margin-left: auto; }
.wpp-today-note { margin: var(--hf-s-xs) 0 0; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.4); }

.wpp-list { display: flex; flex-direction: column; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); }
.wpp-plan { padding: var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--bg-card, var(--bg-surface)); border: 1px solid var(--hf-overlay-white-4); }
.wpp-plan.active { border-color: rgba(var(--accent-rgb), 0.35); background: rgba(var(--accent-rgb), 0.05); }
.wpp-plan-head { display: flex; align-items: flex-start; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-sm); }
.wpp-plan-icon { font-size: var(--hf-icon-sm); flex-shrink: 0; }
.wpp-plan-info { flex: 1; display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.wpp-plan-name { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-medium); color: var(--text-high, rgba(var(--text-primary-rgb), 0.88)); }
.wpp-plan-desc { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); line-height: 1.5; }
.wpp-plan-badge { font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-md); background: rgba(var(--accent-rgb), 0.16); color: #e3c08a; white-space: nowrap; flex-shrink: 0; }
.wpp-plan-meta { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs) var(--hf-s-md); font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.72); margin-bottom: var(--hf-s-sm); }
.wpp-plan-actions { display: flex; gap: var(--hf-s-xs); }
.wpp-btn {
  padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--accent-rgb), 0.3);
  background: rgba(var(--accent-rgb), 0.12); color: var(--accent-text); font-size: var(--hf-f-xs); font-family: inherit;
  cursor: pointer; transition: all var(--hf-motion-md);
}
.wpp-btn:hover { background: rgba(var(--accent-rgb), 0.2); }
.wpp-btn:disabled { opacity: 0.35; cursor: not-allowed; }
.wpp-btn--ghost { background: transparent; color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5); }
.wpp-btn--ghost:hover { background: rgba(var(--accent-rgb), 0.08); color: var(--accent-text); }
.wpp-btn--solid { width: 100%; padding: var(--hf-s-sm); }

.wpp-form { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.wpp-form-row { display: flex; gap: var(--hf-s-sm); }
.wpp-input {
  flex: 1; padding: var(--hf-s-sm) var(--hf-s-sm); border: 1px solid rgba(var(--accent-rgb), 0.12); border-radius: var(--hf-r-sm);
  background: var(--bg-card, var(--bg-surface)); color: var(--text-high, rgba(var(--text-primary-rgb), 0.88)); font-size: var(--hf-f-xs); font-family: inherit; outline: none;
}
.wpp-input::placeholder { color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.3); }
.wpp-input:focus { border-color: rgba(var(--accent-rgb), 0.35); }
.wpp-select {
  flex: 1; padding: var(--hf-s-sm) var(--hf-s-sm); border: 1px solid rgba(var(--accent-rgb), 0.12); border-radius: var(--hf-r-sm);
  background: var(--bg-card, var(--bg-surface)); color: var(--text-high, rgba(var(--text-primary-rgb), 0.88)); font-size: var(--hf-f-xs); font-family: inherit; outline: none; cursor: pointer;
}

/* W2 movement 浅底对比度：深底 base 原样不动，仅浅底覆写压深
   暖墨低 α(0.4~0.5) → 0.9；金色 #e3c08a → 深金 #7a5916（保色相） */
[data-bg="light"] .wpp-plan-meta { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
[data-bg="light"] .wpp-plan-desc { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
[data-bg="light"] .wpp-block-label { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
[data-bg="light"] .wpp-hint { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
[data-bg="light"] .wpp-tag { color: rgb(var(--hf-ink-warm-122-89-22-rgb)); }
[data-bg="light"] .wpp-btn { color: rgb(var(--hf-ink-warm-122-89-22-rgb)); }
</style>

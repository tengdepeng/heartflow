<template>
  <section class="ba2-panel" aria-label="预算进阶">
    <header class="hf-panel-head ba2-head">
      <span class="hf-panel-title ba2-title">📊 预算进阶</span>
      <span class="hf-panel-sub ba2-sub">总 / 年度预算 · 日均动态 · 滚动结余</span>
      <label class="ba2-mode">
        <select v-model="mode">
          <option value="expense">仅支出</option>
          <option value="withTransfer">含转账</option>
        </select>
      </label>
    </header>

    <!-- 本月总预算 -->
    <div class="ba2-card">
      <div class="ba2-card-head">
        <span class="ba2-card-title">本月总预算</span>
        <span class="ba2-rule" :class="month.status">{{ statusLabel(month.status) }}</span>
        <label class="ba2-toggle" :title="'未用结余滚动到下月'">
          <input type="checkbox" v-model="rollover" /> 结余结转
        </label>
      </div>
      <div class="ba2-big">
        <span class="ba2-big-val" :class="{ neg: month.remaining < 0 }">{{ fmtSigned(month.remaining) }}</span>
        <span class="ba2-big-label">本月剩余</span>
      </div>
      <div class="ba2-row">
        <span>已支出 <b>¥{{ fmt(month.spent) }}</b></span>
        <span class="ba2-muted">预算 ¥{{ fmt(month.baseLimit) }}<template v-if="month.rolledIn > 0"> + 结转 ¥{{ fmt(month.rolledIn) }}</template></span>
      </div>
      <div class="ba2-bar"><i class="ba2-fill" :class="month.status" :style="{ width: pct(month.ratio) + '%' }"></i></div>
      <div class="ba2-hint" v-if="month.rolledIn > 0">↳ 上月未用结余 <b>¥{{ fmt(month.rolledIn) }}</b> 已滚动计入本月</div>

      <!-- 日均动态 -->
      <div class="ba2-daily">
        <div class="ba2-daily-item">
          <span class="ba2-daily-label">剩余日均可用</span>
          <span class="ba2-daily-val">¥{{ fmt(month.dailyAvailable) }}</span>
          <span class="ba2-daily-sub">剩 {{ month.daysRemaining }} 天</span>
        </div>
        <div class="ba2-daily-item">
          <span class="ba2-daily-label">本月日均已花</span>
          <span class="ba2-daily-val">¥{{ fmt(month.dailySpentSoFar) }}</span>
          <span class="ba2-daily-sub">已 {{ month.daysElapsed }} 天</span>
        </div>
      </div>

      <form class="ba2-form" @submit.prevent="saveMonthly">
        <input v-model.number="monthlyInput" type="number" min="0" class="ba2-input" placeholder="月度总预算" />
        <button class="hf-btn ba2-btn" :disabled="!(monthlyInput > 0)">{{ month.baseLimit > 0 ? '更新月度' : '设定月度' }}</button>
      </form>
    </div>

    <!-- 年度总预算 -->
    <div class="ba2-card">
      <div class="ba2-card-head">
        <span class="ba2-card-title">本年度预算</span>
        <span class="ba2-rule" :class="year.status">{{ statusLabel(year.status) }}</span>
      </div>
      <div class="ba2-big">
        <span class="ba2-big-val" :class="{ neg: year.remaining < 0 }">{{ fmtSigned(year.remaining) }}</span>
        <span class="ba2-big-label">全年剩余</span>
      </div>
      <div class="ba2-row">
        <span>已支出 <b>¥{{ fmt(year.spent) }}</b></span>
        <span class="ba2-muted">年度 ¥{{ fmt(year.limit) }} · 月均 ¥{{ fmt(year.monthlyAvg) }}</span>
      </div>
      <div class="ba2-bar"><i class="ba2-fill" :class="year.status" :style="{ width: pct(year.ratio) + '%' }"></i></div>

      <form class="ba2-form" @submit.prevent="saveAnnual">
        <input v-model.number="annualInput" type="number" min="0" class="ba2-input" placeholder="年度总预算" />
        <button class="hf-btn ba2-btn" :disabled="!(annualInput > 0)">{{ config.annualLimit > 0 ? '更新年度' : '设定年度' }}</button>
      </form>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  monthBudgetAdvance,
  yearBudgetAdvance,
  useBudgetAdvance,
} from '../modules/reward/budget-advance'
import type { OutflowMode, BudgetStatus } from '../modules/reward/budget-alert'
import type { RewardRecord } from '../modules/reward/reward-list'
import type { Transfer } from '../modules/reward/accounts'
import { getLocalMonthKey, getLocalDateKey } from '../utils/time'

const props = defineProps<{ records: RewardRecord[]; transfers: Transfer[]; month?: string; today?: string }>()

const advance = useBudgetAdvance()
const config = ref(advance.load())
const mode = ref<OutflowMode>('expense')
const monthlyInput = ref(0)
const annualInput = ref(0)

const monthKey = computed(() => props.month ?? getLocalMonthKey())
const today = computed(() => props.today ?? getLocalDateKey())
const yearKey = computed(() => monthKey.value.slice(0, 4))

const rollover = computed<boolean>({
  get: () => config.value.rollover,
  set: (v: boolean) => {
    config.value = { ...config.value, rollover: v }
    advance.save(config.value)
  },
})

const month = computed(() => monthBudgetAdvance(props.records, props.transfers, monthKey.value, today.value, config.value, mode.value))
const year = computed(() => yearBudgetAdvance(props.records, props.transfers, yearKey.value, config.value, mode.value))

function saveMonthly(): void {
  if (!(monthlyInput.value > 0)) return
  config.value = { ...config.value, monthlyLimit: monthlyInput.value }
  advance.save(config.value)
  monthlyInput.value = 0
}
function saveAnnual(): void {
  if (!(annualInput.value > 0)) return
  config.value = { ...config.value, annualLimit: annualInput.value }
  advance.save(config.value)
  annualInput.value = 0
}

function pct(ratio: number): number {
  return Math.min(100, Math.round(ratio * 100))
}
function statusLabel(s: BudgetStatus): string {
  return s === 'over' ? '超支' : s === 'warn' ? '接近' : '达标'
}
function fmt(n: number): string {
  return Math.round(Math.abs(n)).toLocaleString()
}
function fmtSigned(n: number): string {
  return (n < 0 ? '-¥' : '¥') + Math.round(Math.abs(n)).toLocaleString()
}
</script>

<style scoped>
.ba2-panel {
  background: rgb(var(--hf-ink-moss-32-36-31-rgb));
  border: 1px solid #333a33;
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-md);
  margin-top: var(--hf-s-md);
  color: rgb(var(--hf-ink-moss-217-222-207-rgb));
}
.ba2-head { display: flex; gap: var(--hf-s-sm); align-items: center; margin-bottom: var(--hf-s-md); flex-wrap: wrap; }
.ba2-title { font-weight: var(--hf-fw-semibold); }
.ba2-sub { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); flex: 1; }
.ba2-mode select {
  background: rgb(var(--hf-ink-moss-22-26-21-rgb)); border: 1px solid rgb(var(--hf-ink-moss-55-65-54-rgb)); border-radius: var(--hf-r-sm);
  color: rgb(var(--hf-ink-moss-217-222-207-rgb)); padding: var(--hf-s-xs) var(--hf-s-sm); font-size: var(--hf-f-xs); color-scheme: dark;
}
.ba2-card { background: rgb(var(--hf-ink-moss-22-26-21-rgb)); border-radius: var(--hf-r-md); padding: var(--hf-s-md); margin-bottom: var(--hf-s-md); }
.ba2-card:last-child { margin-bottom: 0; }
.ba2-card-head { display: flex; align-items: center; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-sm); }
.ba2-card-title { font-size: var(--hf-f-sm); color: rgb(var(--hf-ink-moss-183-192-168-rgb)); font-weight: var(--hf-fw-semibold); }
.ba2-rule { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-xs); border-radius: var(--hf-r-xs); }
.ba2-rule.ok { background: rgb(var(--hf-ink-moss-138-154-122-rgb)); color: rgb(var(--hf-ink-moss-23-26-21-rgb)); }
.ba2-rule.warn { background: var(--warning); color: rgb(var(--hf-ink-moss-23-26-21-rgb)); }
.ba2-rule.over { background: rgb(var(--hf-ink-warm-196-106-90-rgb)); color: rgb(var(--hf-ink-moss-23-26-21-rgb)); }
.ba2-toggle { margin-left: auto; font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); display: flex; align-items: center; gap: var(--hf-s-xs); }
.ba2-toggle input { accent-color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.ba2-big { display: flex; align-items: baseline; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-xs); }
.ba2-big-val { font-size: var(--hf-f-3xl); font-weight: var(--hf-fw-bold); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.ba2-big-val.neg { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.ba2-big-label { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.ba2-row { display: flex; justify-content: space-between; font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); margin-bottom: var(--hf-s-xs); }
.ba2-row b { color: rgb(var(--hf-ink-moss-217-222-207-rgb)); }
.ba2-muted { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.ba2-bar { background: #101310; border-radius: var(--hf-r-xs); height: 10px; overflow: hidden; margin-bottom: var(--hf-s-xs); }
.ba2-fill { display: block; height: 100%; border-radius: var(--hf-r-xs); }
.ba2-fill.ok { background: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.ba2-fill.warn { background: var(--warning); }
.ba2-fill.over { background: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.ba2-hint { font-size: var(--hf-f-xs); color: var(--warning); margin-bottom: var(--hf-s-sm); }
.ba2-hint b { color: var(--warning); }
.ba2-daily { display: flex; gap: var(--hf-s-md); margin-bottom: var(--hf-s-sm); }
.ba2-daily-item { flex: 1; background: #101310; border-radius: var(--hf-r-sm); padding: var(--hf-s-sm) var(--hf-s-sm); }
.ba2-daily-label { display: block; font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.ba2-daily-val { display: block; font-size: var(--hf-f-lg); font-weight: var(--hf-fw-bold); color: rgb(var(--hf-ink-moss-217-222-207-rgb)); }
.ba2-daily-sub { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.ba2-form { display: flex; gap: var(--hf-s-xs); align-items: center; }
.ba2-input {
  background: #101310; border: 1px solid rgb(var(--hf-ink-moss-55-65-54-rgb)); border-radius: var(--hf-r-sm);
  color: rgb(var(--hf-ink-moss-217-222-207-rgb)); padding: var(--hf-s-xs) var(--hf-s-sm); font-size: var(--hf-f-sm); flex: 1; min-width: 0;
}
.ba2-btn {
  background: rgb(var(--hf-ink-moss-138-154-122-rgb)); color: rgb(var(--hf-ink-moss-23-26-21-rgb)); border: none; border-radius: var(--hf-r-sm);
  padding: var(--hf-s-xs) var(--hf-s-md); cursor: pointer; font-weight: var(--hf-fw-semibold); flex-shrink: 0;
}
.ba2-btn:disabled { opacity: 0.4; cursor: not-allowed; }
</style>
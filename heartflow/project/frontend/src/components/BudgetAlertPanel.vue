<template>
  <section class="ba-panel" aria-label="预算预警">
    <header class="hf-panel-head ba-head">
      <span class="hf-panel-title ba-title">🎯 预算预警</span>
      <span class="hf-panel-sub ba-sub">按类别看本月预算达成</span>
      <label class="ba-mode">
        <select v-model="mode">
          <option value="expense">仅支出</option>
          <option value="withTransfer">含转账</option>
        </select>
      </label>
    </header>

    <div class="ba-outflow">
      <span>本月支出 <b>¥{{ fmt(outflow.expense) }}</b></span>
      <span>账户转出 <b>¥{{ fmt(outflow.turnedOver) }}</b></span>
      <span class="ba-outflow-total">总流出 <b>¥{{ fmt(outflow.total) }}</b></span>
    </div>

    <div v-if="progressRows.length" class="ba-rows">
      <div v-for="p in progressRows" :key="p.budget.id" class="ba-row">
        <span class="ba-name">{{ p.label }}</span>
        <span class="ba-bar"><i class="ba-fill" :class="p.status" :style="{ width: pct(p) + '%' }"></i></span>
        <span class="ba-val">¥{{ fmt(p.spent) }}/¥{{ fmt(p.limit) }}</span>
        <span class="hf-panel-status ba-status" :class="p.status">{{ statusLabel(p.status) }}</span>
      </div>
    </div>
    <p v-else class="ba-empty">本月还没有预算 —— 在下方为支出类别设置一个预算吧。</p>

    <form class="ba-form" @submit.prevent="saveBudget">
      <select v-model="form.category" class="ba-cat">
        <option v-for="c in categories" :key="c.value" :value="c.value">{{ c.icon }} {{ c.label }}</option>
      </select>
      <input v-model.number="form.limit" type="number" min="0" class="ba-limit" placeholder="月度预算金额" />
      <button class="hf-btn" :disabled="!(form.limit > 0)">{{ hasBudget(form.category) ? '更新预算' : '设置预算' }}</button>
    </form>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { storage } from '../engine/storage'
import {
  categorizeExpense,
  computeBudgetProgress,
  monthOutflow,
  budgetsForMonth,
  type OutflowMode,
  type BudgetProgress,
  type MonthOutflow,
} from '../modules/reward/budget-alert'
import { REWARD_STORAGE_KEYS } from '../modules/reward/types'
import type { Budget } from '../modules/reward/types'
import { categoryOptionsFor, categoryLabelAny } from '../modules/reward/custom-category'
import type { RewardRecord } from '../modules/reward/reward-list'
import type { Transfer } from '../modules/reward/accounts'
import { getLocalMonthKey } from '../utils/time'

const props = defineProps<{ records: RewardRecord[]; transfers: Transfer[]; month?: string }>()

const BUDGETS_KEY = REWARD_STORAGE_KEYS.BUDGETS

const budgets = ref<Budget[]>(storage.getKV<Budget[]>(BUDGETS_KEY, []))
const mode = ref<OutflowMode>('expense')

const month = computed(() => props.month ?? getLocalMonthKey())

const categories = computed(() => categoryOptionsFor('expense'))

const form = ref({ category: 'tools', limit: 0 })

const catSpent = computed(() => categorizeExpense(props.records, month.value))
const outflow = computed<MonthOutflow>(() => monthOutflow(props.records, props.transfers, month.value, mode.value))

interface ProgressRow extends BudgetProgress {
  budget: Budget
  label: string
}
const progressRows = computed<ProgressRow[]>(() =>
  budgetsForMonth(budgets.value, month.value).map(b => ({
    budget: b,
    label: categoryLabelAny(b.category),
    ...computeBudgetProgress(b, catSpent.value),
  })),
)

function hasBudget(category: string): boolean {
  return budgetsForMonth(budgets.value, month.value).some(b => b.category === category)
}

function saveBudget(): void {
  const { category, limit } = form.value
  if (!(limit > 0)) return
  const existing = budgetsForMonth(budgets.value, month.value).find(b => b.category === category)
  if (existing) {
    existing.monthlyLimit = limit
  } else {
    budgets.value.push({
      id: `b${Date.now().toString(36)}`,
      category,
      monthlyLimit: limit,
      currentSpent: 0,
      month: month.value,
    })
  }
  storage.setKV(BUDGETS_KEY, budgets.value)
  form.value.limit = 0
}

function pct(p: ProgressRow): number {
  return Math.min(100, Math.round(p.ratio * 100))
}
function statusLabel(s: BudgetProgress['status']): string {
  return s === 'over' ? '超支' : s === 'warn' ? '接近' : '达标'
}
function fmt(n: number): string {
  return Math.round(Math.abs(n)).toLocaleString()
}
</script>

<style scoped>
.ba-panel {
  background: rgb(var(--hf-ink-moss-32-36-31-rgb));
  border: 1px solid #333a33;
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-md);
  margin-top: var(--hf-s-md);
  color: rgb(var(--hf-ink-moss-217-222-207-rgb));
}
.ba-head { display: flex; gap: var(--hf-s-sm); align-items: center; margin-bottom: var(--hf-s-sm); flex-wrap: wrap; }
.ba-title { font-weight: var(--hf-fw-semibold); }
.ba-sub { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); flex: 1; }
.ba-mode select {
  background: rgb(var(--hf-ink-moss-22-26-21-rgb));
  border: 1px solid rgb(var(--hf-ink-moss-55-65-54-rgb));
  border-radius: var(--hf-r-sm);
  color: rgb(var(--hf-ink-moss-217-222-207-rgb));
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color-scheme: dark;
}
.ba-outflow {
  display: flex;
  gap: var(--hf-s-lg);
  font-size: var(--hf-f-sm);
  background: rgb(var(--hf-ink-moss-22-26-21-rgb));
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
  margin-bottom: var(--hf-s-sm);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.ba-outflow b { color: rgb(var(--hf-ink-moss-217-222-207-rgb)); }
.ba-outflow-total b { color: var(--warning); }
.ba-rows { display: flex; flex-direction: column; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); }
.ba-row { display: flex; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); }
.ba-name { width: 56px; color: rgb(var(--hf-ink-moss-183-192-168-rgb)); }
.ba-bar { flex: 1; background: rgb(var(--hf-ink-moss-22-26-21-rgb)); border-radius: var(--hf-r-xs); height: 10px; overflow: hidden; }
.ba-fill { display: block; height: 100%; border-radius: var(--hf-r-xs); }
.ba-fill.ok { background: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.ba-fill.warn { background: var(--warning); }
.ba-fill.over { background: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.ba-val { width: 110px; text-align: right; color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.ba-status { width: 40px; text-align: center; font-size: var(--hf-f-xs); }
.ba-status.ok { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.ba-status.warn { color: var(--warning); }
.ba-status.over { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.ba-empty { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.ba-form {
  display: flex;
  gap: var(--hf-s-xs);
  align-items: center;
  margin-top: var(--hf-s-xs);
}
.ba-cat, .ba-limit {
  background: rgb(var(--hf-ink-moss-22-26-21-rgb));
  border: 1px solid rgb(var(--hf-ink-moss-55-65-54-rgb));
  border-radius: var(--hf-r-sm);
  color: rgb(var(--hf-ink-moss-217-222-207-rgb));
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-sm);
}
.ba-limit { width: 140px; }
.ba-btn {
  background: rgb(var(--hf-ink-moss-138-154-122-rgb));
  color: rgb(var(--hf-ink-moss-23-26-21-rgb));
  border: none;
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-xs) var(--hf-s-md);
  cursor: pointer;
  font-weight: var(--hf-fw-semibold);
}
.ba-btn:disabled { opacity: 0.4; cursor: not-allowed; }
</style>
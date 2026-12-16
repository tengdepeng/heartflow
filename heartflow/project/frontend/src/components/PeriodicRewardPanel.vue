<template>
  <section v-if="records.length" class="prp-panel" aria-label="周期性收支分析">
    <header class="hf-panel-head prp-head">
      <span class="hf-panel-title prp-title">📊 周期性收支</span>
      <span class="hf-panel-sub prp-sub">按日·周·月·季·年看收支节奏</span>
    </header>

    <!-- 收支对比总览 -->
    <div class="prp-compare">
      <div class="prp-comp-card">
        <span class="prp-comp-label">收入</span>
        <span class="prp-comp-val prp-inc">¥{{ fmt(comparison.income) }}</span>
      </div>
      <div class="prp-comp-card">
        <span class="prp-comp-label">支出</span>
        <span class="prp-comp-val prp-exp">¥{{ fmt(comparison.expense) }}</span>
      </div>
      <div class="prp-comp-card">
        <span class="prp-comp-label">结余</span>
        <span class="prp-comp-val" :class="comparison.balance >= 0 ? 'prp-inc' : 'prp-exp'">{{ fmt(comparison.balance) }}</span>
      </div>
      <div class="prp-comp-card">
        <span class="prp-comp-label">收支比</span>
        <span class="prp-comp-val">{{ comparison.ratio >= 0 ? comparison.ratio : '∞' }}</span>
      </div>
    </div>

    <!-- 周期切换 -->
    <div class="prp-tabs">
      <button
        v-for="p in periodOptions"
        :key="p.key"
        :class="['prp-tab', { active: periodType === p.key }]"
        @click="periodType = p.key"
      >{{ p.label }}</button>
    </div>

    <!-- 周期总览 -->
    <div class="prp-total">
      <span class="prp-total-item">总收 <b>¥{{ fmt(analysis.totalIncome) }}</b></span>
      <span class="prp-total-item">总支 <b>¥{{ fmt(analysis.totalExpense) }}</b></span>
      <span class="prp-total-item" :class="{ pos: analysis.totalBalance >= 0, neg: analysis.totalBalance < 0 }">
        结余 <b>¥{{ fmt(analysis.totalBalance) }}</b>
      </span>
      <span class="prp-total-item">趋势 <b class="prp-trend" :class="'prp-trend--' + analysis.trend">{{ trendLabel(analysis.trend) }}</b></span>
    </div>

    <!-- 最佳 / 最差周期 -->
    <div v-if="analysis.bestPeriod || analysis.worstPeriod" class="prp-extreme">
      <p v-if="analysis.bestPeriod" class="prp-extreme-item">
        🏆 结余最好的 {{ periodName }}：<b>{{ analysis.bestPeriod.period }}</b>（¥{{ fmt(analysis.bestPeriod.balance) }}）
      </p>
      <p v-if="analysis.worstPeriod" class="prp-extreme-item">
        📉 结余最紧的 {{ periodName }}：<b>{{ analysis.worstPeriod.period }}</b>（¥{{ fmt(analysis.worstPeriod.balance) }}）
      </p>
    </div>

    <!-- 周期明细 -->
    <div class="prp-list">
      <div v-for="p in analysis.periods" :key="p.period" class="prp-row">
        <span class="prp-row-per">{{ p.period }}</span>
        <span class="prp-row-count">{{ p.recordCount }}笔</span>
        <span class="prp-row-inc">+¥{{ fmt(p.income) }}</span>
        <span class="prp-row-exp">-¥{{ fmt(p.expense) }}</span>
        <span class="prp-row-bal" :class="p.balance >= 0 ? 'pos' : 'neg'">{{ signed(p.balance) }}</span>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { usePeriodicAnalysis, useChartData } from '../modules/reward/finance-analysis'
import type { PeriodType } from '../modules/reward/finance-analysis'
import type { WorkRewardRecord } from '../modules/reward/types'

const props = defineProps<{ records: WorkRewardRecord[] }>()

const periodOptions: { key: PeriodType; label: string }[] = [
  { key: 'daily', label: '日' },
  { key: 'weekly', label: '周' },
  { key: 'monthly', label: '月' },
  { key: 'quarterly', label: '季' },
  { key: 'yearly', label: '年' },
]

const pa = usePeriodicAnalysis(() => props.records)
const chart = useChartData(() => props.records)

const periodType = ref<PeriodType>('monthly')

const analysis = computed(() => pa.computeAnalysis(periodType.value))
const comparison = computed(() => chart.getIncomeExpenseComparison())

const periodName = computed(() => periodOptions.find(o => o.key === periodType.value)?.label ?? '周期')

function fmt(n: number): string {
  return Math.round(Math.abs(n)).toLocaleString()
}

function signed(n: number): string {
  return (n >= 0 ? '+' : '') + '¥' + fmt(n)
}

function trendLabel(t: string): string {
  const map: Record<string, string> = { up: '上升', down: '下降', stable: '平稳' }
  return map[t] || t
}
</script>

<style scoped>
.prp-panel {
  width: 100%;
  padding: var(--hf-s-md) var(--hf-s-lg);
  margin-bottom: var(--hf-s-2xl);
  border-radius: var(--hf-r-lg);
  border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.08);
  background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.03);
  box-sizing: border-box;
  position: relative;
  z-index: var(--hf-z-raised);
}
.prp-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: var(--hf-s-md);
}
.prp-title { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.85); }
.prp-sub { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.4); }

.prp-compare {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.prp-comp-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-black-6);
}
.prp-comp-label { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.45); }
.prp-comp-val { font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); }
.prp-inc { color: #80c080; }
.prp-exp { color: #c08080; }

.prp-tabs { display: flex; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-md); }
.prp-tab {
  flex: 1;
  padding: var(--hf-s-xs) 0;
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.1);
  background: transparent;
  color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.35);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md);
  font-family: inherit;
}
.prp-tab.active {
  background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.12);
  color: rgb(var(--hf-ink-warm-232-192-96-rgb));
  border-color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.25);
}
.prp-tab:hover { border-color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.25); }

.prp-total {
  display: flex;
  gap: var(--hf-s-md);
  flex-wrap: wrap;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-black-6);
  margin-bottom: var(--hf-s-md);
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.5);
}
.prp-total-item b { color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.9); font-weight: var(--hf-fw-semibold); }
.prp-total-item.pos b { color: #80c080; }
.prp-total-item.neg b { color: #c08080; }
.prp-trend--up { color: #80c080; }
.prp-trend--down { color: #c08080; }
.prp-trend--stable { color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.8); }

.prp-extreme {
  margin-bottom: var(--hf-s-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.04);
}
.prp-extreme-item {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.5);
  line-height: 1.7;
}
.prp-extreme-item b { color: rgb(var(--hf-ink-warm-232-192-96-rgb)); font-weight: var(--hf-fw-semibold); }

.prp-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  max-height: 220px;
  overflow-y: auto;
}
.prp-row {
  display: grid;
  grid-template-columns: 1fr auto auto auto auto;
  gap: var(--hf-s-sm);
  align-items: center;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  font-size: var(--hf-f-xs);
}
.prp-row:nth-child(odd) { background: rgba(var(--hf-white-rgb), 0.015); }
.prp-row-per { font-weight: var(--hf-fw-medium); color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.85); }
.prp-row-count { color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.3); }
.prp-row-inc { color: #80c080; }
.prp-row-exp { color: #c08080; }
.prp-row-bal { font-weight: var(--hf-fw-semibold); color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.85); }
.prp-row-bal.pos { color: #80c080; }
.prp-row-bal.neg { color: #c08080; }

@media (max-width: 480px) {
  .prp-compare { grid-template-columns: repeat(2, 1fr); }
  .prp-row { grid-template-columns: 1fr auto; }
  .prp-row-inc, .prp-row-exp { display: none; }
}
</style>
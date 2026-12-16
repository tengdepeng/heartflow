<template>
  <section class="msp-panel" aria-label="月结单">
    <header class="hf-panel-head msp-head">
      <span class="hf-panel-title msp-title">📄 月结单</span>
      <span class="hf-panel-sub msp-sub">月度收支汇总 · 可导出 Markdown / CSV</span>
    </header>

    <div class="msp-toolbar">
      <input type="month" v-model="month" class="msp-month" />
      <span class="msp-date-hint">{{ monthLabel }} 共 {{ st.count }} 笔</span>
    </div>

    <div v-if="hasData" class="msp-cards">
      <div class="msp-card">
        <span class="msp-k">收入</span>
        <span class="msp-v pos">¥{{ fmt(st.income) }}</span>
      </div>
      <div class="msp-card">
        <span class="msp-k">支出</span>
        <span class="msp-v neg">¥{{ fmt(st.expense) }}</span>
      </div>
      <div class="msp-card">
        <span class="msp-k">净结余</span>
        <span class="msp-v" :class="st.balance >= 0 ? 'pos' : 'neg'">¥{{ fmt(st.balance) }}</span>
      </div>
    </div>

    <div v-if="hasData && st.categoryTop.length" class="msp-top">
      <div class="msp-sec-h">支出类别 TOP</div>
      <ol class="msp-toplist">
        <li v-for="c in st.categoryTop" :key="c.category" class="msp-top-it">
          <span>{{ categoryLabel(c.category) }}</span>
          <b>¥{{ fmt(c.amount) }}</b>
        </li>
      </ol>
    </div>

    <p v-if="!hasData" class="msp-empty">该月份暂无记录。</p>

    <div v-if="hasData" class="msp-actions">
      <button class="hf-btn" @click="exportMd">导出 Markdown</button>
      <button class="hf-btn msp-btn--alt" @click="exportCsv">导出 CSV</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { monthStatement, toMarkdown, toCsv } from '../modules/reward/statement'
import { categoryLabelAny } from '../modules/reward/custom-category'
import type { RewardRecord } from '../modules/reward/reward-list'
import { getLocalMonthKey } from '../utils/time'

const props = defineProps<{ records: RewardRecord[] }>()

const month = ref(getLocalMonthKey())

const st = computed(() => monthStatement(props.records, month.value))
const hasData = computed(() => st.value.count > 0)
const monthLabel = computed(() => month.value.replace('-', ' 年 ') + ' 月')

function categoryLabel(cat: string): string {
  return categoryLabelAny(cat)
}
function fmt(n: number): string {
  return Math.round(Math.abs(n)).toLocaleString()
}
function download(name: string, text: string, mime: string): void {
  const blob = new Blob([text], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}
function exportMd(): void {
  download(`${month.value}.md`, toMarkdown(st.value), 'text/markdown;charset=utf-8')
}
function exportCsv(): void {
  download(`${month.value}.csv`, toCsv(st.value), 'text/csv;charset=utf-8')
}
</script>

<style scoped>
.msp-panel {
  background: rgb(var(--hf-ink-moss-32-36-31-rgb));
  border: 1px solid #333a33;
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-md);
  margin-top: var(--hf-s-md);
  color: rgb(var(--hf-ink-moss-217-222-207-rgb));
}
.msp-head { display: flex; gap: var(--hf-s-sm); align-items: baseline; margin-bottom: var(--hf-s-sm); flex-wrap: wrap; }
.msp-title { font-weight: var(--hf-fw-semibold); }
.msp-sub { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); flex: 1; }

.msp-toolbar {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
  flex-wrap: wrap;
}
.msp-month {
  background: rgb(var(--hf-ink-moss-22-26-21-rgb));
  border: 1px solid rgb(var(--hf-ink-moss-55-65-54-rgb));
  border-radius: var(--hf-r-sm);
  color: rgb(var(--hf-ink-moss-217-222-207-rgb));
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-sm);
  color-scheme: dark;
}
.msp-date-hint { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }

.msp-cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); }
.msp-card {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  background: rgb(var(--hf-ink-moss-22-26-21-rgb));
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
}
.msp-k { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.msp-v { font-size: var(--hf-f-md); font-weight: var(--hf-fw-semibold); }
.msp-v.pos { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.msp-v.neg { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }

.msp-top { margin-bottom: var(--hf-s-md); }
.msp-sec-h { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); font-size: var(--hf-f-sm); margin-bottom: var(--hf-s-xs); }
.msp-toplist { margin: 0; padding-left: var(--hf-s-lg); display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.msp-top-it { font-size: var(--hf-f-sm); color: rgb(var(--hf-ink-moss-183-192-168-rgb)); }
.msp-top-it b { float: right; color: rgb(var(--hf-ink-moss-217-222-207-rgb)); }

.msp-empty { font-size: var(--hf-f-xs); color: rgba(190, 205, 180, 0.95); } /* W2: #6b7563 3.26 on deep green card -> light-green */
/* W2 reward A 类：深底卡灰绿字提亮（3.26 → 8.65），深底 base 不动 */
[data-bg="light"] .msp-empty { color: rgba(190, 205, 180, 0.95); }

.msp-actions { display: flex; gap: var(--hf-s-sm); }
.msp-btn {
  background: rgb(var(--hf-ink-moss-138-154-122-rgb));
  color: rgb(var(--hf-ink-moss-23-26-21-rgb));
  border: none;
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-xs) var(--hf-s-md);
  cursor: pointer;
  font-weight: var(--hf-fw-semibold);
  font-size: var(--hf-f-xs);
}
.msp-btn--alt { background: var(--accent-blue); }
</style>
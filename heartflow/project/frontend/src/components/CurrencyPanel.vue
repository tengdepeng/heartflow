<template>
  <section class="cu-panel" aria-label="多币种/汇率">
    <header class="hf-panel-head cu-head">
      <span class="hf-panel-title cu-title">💱 多币种/汇率</span>
      <span class="hf-panel-sub cu-sub">基准记账币种 · 汇率表 · 快速换算</span>
    </header>

    <!-- 基准币种 -->
    <div class="cu-row cu-base">
      <span class="cu-label">记账基准币种</span>
      <select v-model="baseSel" class="cu-input" @change="onBaseChange">
        <option v-for="c in CURRENCY_LIST" :key="c.code" :value="c.code">{{ c.symbol }} {{ c.label }} ({{ c.code }})</option>
      </select>
      <button class="hf-btn hf-btn--ghost" @click="resetRates">恢复默认汇率</button>
    </div>

    <!-- 汇率表 -->
    <div class="cu-table">
      <div v-for="c in rateRows" :key="c.code" class="cu-trow">
        <span class="cu-ccode">{{ c.symbol }} {{ c.label }}</span>
        <span class="cu-crate" :title="`1 ${c.code} = ${fmt(c.rate)} ${baseSel}`">
          {{ fmt(c.rate) }} <i>{{ baseSel }}</i>
        </span>
        <input :value="c.rate" type="number" step="0.0001" min="0" class="cu-input cu-edit"
          @change="onRateChange(c.code, ($event.target as HTMLInputElement).value)" />
      </div>
    </div>
    <p class="cu-note">汇率为参考值，可手动调整；不同币种持仓与换算将按此折算到基准币。</p>

    <!-- 快速换算 -->
    <div class="cu-convert">
      <span class="cu-label">快速换算</span>
      <div class="cu-row">
        <input v-model.number="convAmount" type="number" min="0" class="cu-input" placeholder="金额" />
        <select v-model="convFrom" class="cu-input"><option v-for="c in CURRENCY_LIST" :key="c.code" :value="c.code">{{ c.code }}</option></select>
        <span class="cu-eq">=</span>
        <strong class="cu-result">{{ converted }}</strong>
      </div>
      <p v-if="convAmount > 0" class="cu-subresult">{{ convFrom }} {{ fmt(convAmount) }} → 基准 {{ base }} {{ converted }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  useMultiCurrency,
  CURRENCY_LIST,
  toBase,
  formatMoney,
} from '../modules/reward/multi-currency'

const mc = useMultiCurrency()
const config = mc.config
const rates = mc.rates

const baseSel = ref(config.value.base)
const convAmount = ref<number>(0)
const convFrom = ref('USD')

const base = computed(() => baseSel.value)

/** 可编辑汇率行：排除基准币本身 */
const rateRows = computed<{ code: string; symbol: string; label: string; rate: number }[]>(() =>
  CURRENCY_LIST.filter(c => c.code !== base.value).map(c => ({
    code: c.code,
    symbol: c.symbol,
    label: c.label,
    rate: rates.value[c.code] ?? 0,
  })),
)

const converted = computed(() => {
  if (!(convAmount.value > 0)) return '—'
  return formatMoney(toBase(convAmount.value, convFrom.value, rates.value, base.value), 2)
})

function onBaseChange(): void {
  mc.setBase(baseSel.value)
  if (convFrom.value === baseSel.value) convFrom.value = 'USD'
  convAmount.value = 0
}
function onRateChange(code: string, v: string): void {
  const n = parseFloat(v)
  if (isNaN(n) || n <= 0) return
  mc.setRate(code, n)
}
function resetRates(): void {
  mc.resetRates()
  convAmount.value = 0
}
function fmt(n: number): string {
  return formatMoney(n, n < 0.01 ? 6 : 4)
}
</script>

<style scoped>
.cu-panel { background: rgb(var(--hf-ink-moss-32-36-31-rgb)); border: 1px solid #333a33; border-radius: var(--hf-r-md); padding: var(--hf-s-md); margin-top: var(--hf-s-md); color: rgb(var(--hf-ink-moss-217-222-207-rgb)); }
.cu-head { display: flex; gap: var(--hf-s-sm); align-items: baseline; margin-bottom: var(--hf-s-sm); flex-wrap: wrap; }
.cu-title { font-weight: var(--hf-fw-semibold); }
.cu-sub { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); flex: 1; min-width: 120px; }

.cu-label { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.cu-row { display: flex; gap: var(--hf-s-sm); align-items: center; flex-wrap: wrap; margin-bottom: var(--hf-s-sm); }
.cu-base { margin-bottom: var(--hf-s-md); }
.cu-input { flex: 1; min-width: 120px; background: #101310; border: 1px solid rgb(var(--hf-ink-moss-55-65-54-rgb)); border-radius: var(--hf-r-sm); color: rgb(var(--hf-ink-moss-217-222-207-rgb)); padding: var(--hf-s-xs) var(--hf-s-sm); font-size: var(--hf-f-xs); font-family: inherit; }
.cu-btn { border-radius: var(--hf-r-sm); padding: var(--hf-s-xs) var(--hf-s-md); font-size: var(--hf-f-xs); cursor: pointer; font-family: inherit; }
.cu-btn--ghost { background: transparent; border: 1px solid #4a5243; color: rgb(var(--hf-ink-moss-217-222-207-rgb)); }
.cu-btn--ghost:hover { border-color: var(--accent-blue); color: var(--accent-text); }
[data-bg="light"] .cu-btn--ghost:hover { color: color-mix(in srgb, var(--accent) 35%, white); }

.cu-table { display: flex; flex-direction: column; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-sm); }
.cu-trow { display: grid; grid-template-columns: 1fr 90px 120px; gap: var(--hf-s-sm); align-items: center; background: rgb(var(--hf-ink-moss-22-26-21-rgb)); border-radius: var(--hf-r-sm); padding: var(--hf-s-xs) var(--hf-s-sm); }
.cu-ccode { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-183-192-168-rgb)); }
.cu-crate { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-warm-232-192-96-rgb)); text-align: right; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cu-crate i { color: rgb(var(--hf-ink-moss-107-117-99-rgb)); font-style: normal; font-size: var(--hf-f-micro); }
.cu-edit { min-width: 0; text-align: right; }
.cu-note { font-size: var(--hf-f-xs); color: rgba(190, 205, 180, 0.95); margin: 0 0 var(--hf-s-sm); } /* W2: #6b7563 3.26 on deep green card -> light-green */
/* W2 reward A 类：深底卡灰绿字提亮（3.26 → 8.65），深底 base 不动 */
[data-bg="light"] .cu-note { color: rgba(190, 205, 180, 0.95); }

.cu-convert { background: rgb(var(--hf-ink-moss-22-26-21-rgb)); border-radius: var(--hf-r-md); padding: var(--hf-s-sm); display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.cu-eq { color: rgb(var(--hf-ink-moss-107-117-99-rgb)); }
.cu-result { color: rgb(var(--hf-ink-warm-232-192-96-rgb)); font-size: var(--hf-f-md); }
.cu-subresult { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); margin: 0; }
</style>
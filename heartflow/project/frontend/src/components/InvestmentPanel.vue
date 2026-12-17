<template>
  <section class="iv-panel" aria-label="投资持仓收益">
    <header class="hf-panel-head iv-head">
      <span class="hf-panel-title iv-title">📈 投资持仓收益</span>
      <span class="hf-panel-sub iv-sub">股票 · 基金 · 加密 · 其他 → 市值盈亏 · 按 {{ base }} 计价</span>
    </header>

    <!-- 组合汇总 -->
    <div class="iv-stats">
      <div class="iv-stat"><span>总市值</span><b>{{ money(summary.totalValue) }}</b></div>
      <div class="iv-stat"><span>总成本</span><b>{{ money(summary.totalCost) }}</b></div>
      <div class="iv-stat" :class="pnlClass(summary.totalPnl)"><span>浮动盈亏</span><b>{{ signed(summary.totalPnl) }}</b></div>
      <div class="iv-stat" :class="pnlClass(summary.totalPnl)"><span>收益率</span><b>{{ summary.yield }}%</b></div>
    </div>
    <div class="iv-tally">
      <span>共 {{ summary.count }} 笔</span>
      <span class="iv-win">盈利 {{ summary.winCount }}</span>
      <span class="iv-loss">亏损 {{ summary.lossCount }}</span>
      <span class="iv-even">持平 {{ summary.evenCount }}</span>
    </div>

    <!-- 按种类 -->
    <div v-if="kindBreak.length" class="iv-kinds">
      <div v-for="k in kindBreak" :key="k.kind" class="iv-kind">
        <span class="iv-kind-ico">{{ k.icon }}</span>
        <span class="iv-kind-name">{{ k.label }}</span>
        <span class="iv-kind-mv">{{ money(k.value) }}</span>
        <span class="iv-kind-pnl" :class="pnlClass(k.pnl)">{{ signed(k.pnl) }}</span>
      </div>
    </div>

    <!-- 新增表单 -->
    <div class="iv-toolbar">
      <button class="iv-add" @click="showCreate = !showCreate">{{ showCreate ? '收起' : '＋ 新建持仓' }}</button>
    </div>
    <form v-if="showCreate" class="iv-create" @submit.prevent="createHolding">
      <div class="iv-row">
        <input v-model="form.name" class="iv-input" placeholder="名称（如 茅台/沪深300/比特币）" />
        <select v-model="form.kind" class="iv-input"><option v-for="k in KINDS" :key="k.value" :value="k.value">{{ k.label }}</option></select>
        <select v-model="form.currency" class="iv-input"><option v-for="c in CURRENCY_LIST" :key="c.code" :value="c.code">{{ c.code }}</option></select>
      </div>
      <div class="iv-row">
        <input v-model.number="form.quantity" type="number" min="0" step="any" class="iv-input" placeholder="数量" />
        <input v-model.number="form.costPrice" type="number" min="0" step="any" class="iv-input" placeholder="成本价" />
        <input v-model.number="form.currentPrice" type="number" min="0" step="any" class="iv-input" placeholder="最新价" />
      </div>
      <button class="hf-btn" :disabled="!createValid">添加</button>
    </form>

    <!-- 持仓列表 -->
    <div v-if="holdings.length" class="iv-list">
      <article v-for="h in holdings" :key="h.id" class="iv-card">
        <div class="iv-card-head">
          <span class="iv-kind-tag" :style="{ background: meta(h.kind).color + '22', color: meta(h.kind).color }">{{ meta(h.kind).icon }} {{ meta(h.kind).label }}</span>
          <span class="iv-name">{{ h.name }}</span>
          <span class="iv-cur">{{ h.currency || base }}</span>
          <button class="iv-del" @click="onRemove(h.id)" title="删除持仓"><UiIcon name="close" /></button>
        </div>
        <div class="iv-rows">
          <div class="iv-rmeta"><span>数量</span><b>{{ fmt(h.quantity) }}</b></div>
          <div class="iv-rmeta"><span>成本价</span><b>{{ h.currency || base }} {{ fmt(h.costPrice) }}</b></div>
          <div class="iv-rmeta iv-price"><span>最新价</span><b>{{ h.currency || base }} {{ fmt(h.currentPrice) }}</b><button class="iv-edit-price" @click="promptPrice(h)">改</button></div>
        </div>
        <div class="iv-rows iv-rows--fn">
          <div class="iv-rmeta"><span>市值</span><b>{{ money(hld(h).valueBase) }}</b></div>
          <div class="iv-rmeta"><span>盈亏</span><b :class="pnlClass(hld(h).pnlBase)">{{ signed(hld(h).pnlBase) }}</b></div>
          <div class="iv-rmeta"><span>收益率</span><b :class="pnlClass(hld(h).pnl)">{{ hld(h).yield }}%</b></div>
        </div>
      </article>
    </div>
    <p v-else class="iv-empty">还没有持仓，添加一笔开始追踪投资收益。</p>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, ref } from 'vue'
import {
  useHoldings,
  HOLDING_KIND_META,
  holdingSummary,
  portfolioSummary,
  type Holding,
  type HoldingKind,
} from '../modules/reward/investment'
import { useMultiCurrency, CURRENCY_LIST } from '../modules/reward/multi-currency'
import { askConfirm } from '../composables/useConfirm'
import { askPrompt } from '../composables/usePrompt'

const KINDS: { value: HoldingKind; label: string }[] = [
  { value: 'stock', label: '股票' },
  { value: 'fund', label: '基金' },
  { value: 'crypto', label: '加密' },
  { value: 'other', label: '其他' },
]

const store = useHoldings()
const mc = useMultiCurrency()
const rates = mc.rates
const base = mc.config.value.base
const holdings = computed(() => store.holdings.value)

const showCreate = ref(false)
const form = ref<{ name: string; kind: HoldingKind; currency: string; quantity: number; costPrice: number; currentPrice: number }>({
  name: '',
  kind: 'stock',
  currency: base,
  quantity: 0,
  costPrice: 0,
  currentPrice: 0,
})

const summary = computed(() => portfolioSummary(holdings.value, rates.value, base))
const hld = (h: Holding) => holdingSummary(h, rates.value, base)

const kindBreak = computed(() =>
  (['stock', 'fund', 'crypto', 'other'] as HoldingKind[])
    .map(kind => ({
      kind,
      label: meta(kind).label,
      icon: meta(kind).icon,
      value: summary.value.byKind[kind].value,
      pnl: summary.value.byKind[kind].pnl,
    }))
    .filter(k => k.value > 0 || k.pnl !== 0),
)

const createValid = computed(() =>
  form.value.name.trim() && (form.value.quantity > 0) && (form.value.currentPrice >= 0),
)

function meta(k: HoldingKind) {
  return HOLDING_KIND_META[k]
}
function money(n: number): string {
  return `¥${fmt(n)}`
}
function fmt(n: number): string {
  return Math.round(Math.abs(n) * 100) / 100 % 1 === 0
    ? Math.round(n).toLocaleString()
    : n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })
}
function signed(n: number): string {
  const sign = n > 0 ? '+' : n < 0 ? '-' : ''
  return `${sign}¥${fmt(n)}`
}
function pnlClass(n: number): string {
  return n > 0 ? 'iv-pos' : n < 0 ? 'iv-neg' : 'iv-even'
}
function createHolding(): void {
  store.create({
    name: form.value.name.trim(),
    kind: form.value.kind,
    currency: form.value.currency || base,
    quantity: form.value.quantity,
    costPrice: form.value.costPrice,
    currentPrice: form.value.currentPrice,
  })
  form.value = { name: '', kind: 'stock', currency: base, quantity: 0, costPrice: 0, currentPrice: 0 }
  showCreate.value = false
}
async function promptPrice(h: Holding): Promise<void> {
  const cur = h.currentPrice || h.costPrice || 0
  const input = await askPrompt('更新最新价', { title: '更新最新价', defaultValue: String(cur) })
  if (input === null) return
  const n = parseFloat(input)
  if (isNaN(n) || n < 0) return
  store.updatePrice(h.id, n)
}
async function onRemove(id: string): Promise<void> {
  if (await askConfirm('删除该持仓？', { danger: true })) store.remove(id)
}
</script>

<style scoped>
.iv-panel { background: rgb(var(--hf-ink-moss-32-36-31-rgb)); border: 1px solid #333a33; border-radius: var(--hf-r-md); padding: var(--hf-s-md); margin-top: var(--hf-s-md); color: rgb(var(--hf-ink-moss-217-222-207-rgb)); }
.iv-head { display: flex; gap: var(--hf-s-sm); align-items: baseline; margin-bottom: var(--hf-s-sm); flex-wrap: wrap; }
.iv-title { font-weight: var(--hf-fw-semibold); }
.iv-sub { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); flex: 1; min-width: 120px; }

.iv-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--hf-s-sm); margin-bottom: var(--hf-s-xs); }
.iv-stat { background: rgb(var(--hf-ink-moss-22-26-21-rgb)); border-radius: var(--hf-r-md); padding: var(--hf-s-sm); display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.iv-stat span { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.iv-stat b { font-size: var(--hf-f-md); color: rgb(var(--hf-ink-warm-232-192-96-rgb)); }
.iv-stat.iv-pos b { color: #8aca70; }
.iv-stat.iv-neg b { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.iv-tally { display: flex; gap: var(--hf-s-md); font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); margin-bottom: var(--hf-s-sm); flex-wrap: wrap; }
.iv-win { color: #8aca70; }
.iv-loss { color: #e88a76; }
/* W2 reward A 类：深底卡文字提亮，深底 base 不动。
   .iv-tally 是「共 0 笔」无类名 span 的 color 来源；红字 #c46a5a → #e88a76（4.17 → 6.25） */
[data-bg="light"] .iv-tally,
[data-bg="light"] .iv-empty { color: rgba(190, 205, 180, 0.95); }
[data-bg="light"] .iv-loss { color: #e88a76; }
.iv-even { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }

.iv-kinds { display: flex; flex-direction: column; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-sm); }
.iv-kind { display: grid; grid-template-columns: 24px 1fr 90px 90px; gap: var(--hf-s-xs); align-items: center; background: rgb(var(--hf-ink-moss-22-26-21-rgb)); border-radius: var(--hf-r-sm); padding: var(--hf-s-xs) var(--hf-s-sm); font-size: var(--hf-f-xs); }
.iv-kind-ico { }
.iv-kind-name { color: rgb(var(--hf-ink-moss-183-192-168-rgb)); }
.iv-kind-mv { color: rgb(var(--hf-ink-warm-232-192-96-rgb)); text-align: right; }
.iv-kind-pnl { text-align: right; }
.iv-kind-pnl.iv-pos { color: #8aca70; }
.iv-kind-pnl.iv-neg { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }

.iv-toolbar { display: flex; justify-content: flex-end; margin-bottom: var(--hf-s-sm); }
.iv-add { background: rgb(var(--hf-ink-moss-138-154-122-rgb)); color: rgb(var(--hf-ink-moss-23-26-21-rgb)); border: none; border-radius: var(--hf-r-sm); padding: var(--hf-s-xs) var(--hf-s-md); font-weight: var(--hf-fw-semibold); cursor: pointer; font-size: var(--hf-f-xs); font-family: inherit; }
.iv-create { background: rgb(var(--hf-ink-moss-22-26-21-rgb)); border-radius: var(--hf-r-md); padding: var(--hf-s-sm); margin-bottom: var(--hf-s-sm); display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.iv-row { display: flex; gap: var(--hf-s-sm); flex-wrap: wrap; }
.iv-input { flex: 1; min-width: 80px; background: #101310; border: 1px solid rgb(var(--hf-ink-moss-55-65-54-rgb)); border-radius: var(--hf-r-sm); color: rgb(var(--hf-ink-moss-217-222-207-rgb)); padding: var(--hf-s-xs) var(--hf-s-sm); font-size: var(--hf-f-xs); font-family: inherit; }
.iv-btn { background: rgb(var(--hf-ink-moss-138-154-122-rgb)); color: rgb(var(--hf-ink-moss-23-26-21-rgb)); border: none; border-radius: var(--hf-r-sm); padding: var(--hf-s-xs) var(--hf-s-md); font-weight: var(--hf-fw-semibold); font-size: var(--hf-f-xs); cursor: pointer; white-space: nowrap; font-family: inherit; }
.iv-btn:disabled { opacity: 0.4; cursor: not-allowed; }

.iv-list { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.iv-card { background: rgb(var(--hf-ink-moss-22-26-21-rgb)); border-radius: var(--hf-r-md); padding: var(--hf-s-sm); }
.iv-card-head { display: flex; align-items: center; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-xs); flex-wrap: wrap; }
.iv-kind-tag { font-size: var(--hf-f-xs); border-radius: var(--hf-r-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); }
.iv-name { font-weight: var(--hf-fw-semibold); font-size: var(--hf-f-sm); }
.iv-cur { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-107-117-99-rgb)); }
.iv-del { margin-left: auto; background: transparent; border: none; color: rgb(var(--hf-ink-moss-107-117-99-rgb)); cursor: pointer; font-size: var(--hf-f-sm); }
.iv-del:hover { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.iv-rows { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--hf-s-sm); margin-bottom: var(--hf-s-xs); }
.iv-rows--fn { border-top: 1px solid #262b24; padding-top: var(--hf-s-xs); }
.iv-rmeta { display: flex; flex-direction: column; gap: var(--hf-s-xxs); font-size: var(--hf-f-xs); }
.iv-rmeta span { color: rgb(var(--hf-ink-moss-107-117-99-rgb)); }
.iv-rmeta b { color: rgb(var(--hf-ink-moss-183-192-168-rgb)); font-weight: var(--hf-fw-semibold); }
.iv-rmeta.iv-pos b { color: #8aca70; }
.iv-rmeta.iv-neg b { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.iv-edit-price { background: none; border: 1px solid #4a5243; color: var(--accent-text); border-radius: var(--hf-r-xs); font-size: var(--hf-f-micro); padding: 0 var(--hf-s-xs); cursor: pointer; width: fit-content; }
[data-bg="light"] .iv-edit-price { color: color-mix(in srgb, var(--accent) 35%, white); }
.iv-empty { font-size: var(--hf-f-xs); color: rgba(190, 205, 180, 0.95); } /* W2: #6b7563 3.26 on deep green card -> light-green */
</style>
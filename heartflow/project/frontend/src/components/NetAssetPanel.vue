<template>
  <section class="na-panel" aria-label="资产负债净资产">
    <header class="hf-panel-head na-head">
      <span class="hf-panel-title na-title">🏠 资产负债净资产</span>
      <span class="hf-panel-sub na-sub">资产 − 负债 = 净资产 · 仪表盘 + 趋势</span>
    </header>

    <!-- 净资产仪表盘 -->
    <div class="na-dash">
      <div class="na-dash-main" :class="{ neg: sum.negative }">
        <span class="na-dash-label">净资产</span>
        <span class="na-dash-val">¥{{ fmt(sum.netAssets) }}</span>
        <span v-if="sum.negative" class="na-dash-tag">⚠ 资不抵债</span>
      </div>
      <div class="na-dash-item">
        <span class="na-dash-mini-label">资产总额</span>
        <span class="na-dash-mini-val na-dash--asset">¥{{ fmt(sum.totalAssets) }}</span>
      </div>
      <div class="na-dash-item">
        <span class="na-dash-mini-label">负债总额</span>
        <span class="na-dash-mini-val na-dash--liab">¥{{ fmt(sum.totalLiabilities) }}</span>
      </div>
      <div class="na-dash-item">
        <span class="na-dash-mini-label">资产覆盖</span>
        <span class="na-dash-mini-val">{{ sum.coverage === null ? '—' : fmt(sum.coverage) + '%' }}</span>
      </div>
      <div v-if="sum.negativeAssets || sum.negative" class="na-dash-alert">
        <span v-if="sum.negativeAssets" class="na-alert-tag">⚠ {{ sum.negativeAssets }} 个账户为负</span>
      </div>
    </div>

    <!-- 资产 / 负债 明细 -->
    <div class="na-cols">
      <div class="na-col">
        <h4 class="na-col-title na-col-title--asset">资产 · {{ sum.assetItems.length }} 账户</h4>
        <div v-if="sum.assetItems.length" class="na-list">
          <div v-for="it in sum.assetItems" :key="'a' + it.id" class="na-item" :class="{ neg: it.negative }">
            <span class="na-item-icon">{{ it.icon || '🧾' }}</span>
            <span class="na-item-name">{{ it.name }}</span>
            <span class="na-item-sub">{{ it.sub }}</span>
            <span class="na-item-val">{{ fmt(it.value) }}</span>
          </div>
        </div>
        <p v-else class="na-empty">暂无资产账户，可到上方「多账户」新建。</p>
      </div>
      <div class="na-col">
        <h4 class="na-col-title na-col-title--liab">负债 · {{ sum.liabilityItems.length }} 笔</h4>
        <div v-if="sum.liabilityItems.length" class="na-list">
          <div v-for="it in sum.liabilityItems" :key="'l' + it.id" class="na-item">
            <span class="na-item-icon">{{ it.icon || '📉' }}</span>
            <span class="na-item-name">{{ it.name }}</span>
            <span class="na-item-sub">{{ it.sub }}</span>
            <span class="na-item-val na-item-val--liab">{{ fmt(it.value) }}</span>
          </div>
        </div>
        <p v-else class="na-empty">暂无负债，可到上方「信用卡/负债」添加。</p>
      </div>
    </div>

    <!-- 净资产月度趋势 -->
    <h4 class="na-col-title">净资产趋势 · 近 {{ trend.length }} 月</h4>
    <div v-if="trend.length" class="na-trend">
      <div v-for="p in trend" :key="p.month" class="na-trend-col">
        <span class="na-trend-net" :class="{ neg: p.net < 0 }">¥{{ fmt(p.net) }}</span>
        <div class="na-trend-bar">
          <div class="na-trend-asset" :style="{ height: barH(p.assets) }" :title="'资产 ¥' + fmt(p.assets)"></div>
          <div class="na-trend-liab" :style="{ height: barH(p.liabilities) }" :title="'负债 ¥' + fmt(p.liabilities)"></div>
        </div>
        <span class="na-trend-label">{{ p.label }}</span>
      </div>
    </div>
    <p v-else class="na-empty">暂无趋势数据。</p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { netAssetSummary, netAssetTrend } from '../modules/reward/net-asset'
import type { Account } from '../modules/reward/accounts'
import type { Transfer } from '../modules/reward/accounts'
import type { CreditCardRecord } from '../modules/reward/credit-card'
import type { RewardRecord } from '../modules/reward/reward-list'

const props = defineProps<{
  accounts: Account[]
  records: RewardRecord[]
  transfers: Transfer[]
  cards: CreditCardRecord[]
  /** 基准日期（缺省本地今天），便于测试注入 */
  today?: string
  /** 趋势月数 */
  months?: number
}>()

function localToday(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const today = computed(() => props.today || localToday())
const months = computed(() => props.months ?? 6)

function fmt(n: number): string {
  return n.toLocaleString('zh-CN', { maximumFractionDigits: 0 })
}

const sum = computed(() => netAssetSummary(props.accounts, props.records, props.transfers, props.cards, today.value))
const trend = computed(() => netAssetTrend(props.accounts, props.records, props.transfers, props.cards, today.value, months.value))

/** 趋势柱最大刻度（取资产/净资产最大值，保证柱不溢出） */
const trendMax = computed(() => {
  let m = 0
  for (const p of trend.value) m = Math.max(m, p.assets, p.net)
  return m || 100
})

function barH(v: number): string {
  if (trendMax.value <= 0) return '0%'
  return `${Math.max(0, Math.floor((v / trendMax.value) * 100))}%`
}
</script>

<style scoped>
.na-panel {
  background: rgb(var(--hf-ink-moss-32-36-31-rgb));
  border: 1px solid #333a33;
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-md);
  margin-top: var(--hf-s-md);
  color: rgb(var(--hf-ink-moss-217-222-207-rgb));
}
.na-head { display: flex; gap: var(--hf-s-sm); align-items: baseline; margin-bottom: var(--hf-s-sm); flex-wrap: wrap; }
.na-title { font-weight: var(--hf-fw-semibold); }
.na-sub { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); flex: 1; }

.na-dash { display: flex; gap: var(--hf-s-lg); align-items: center; flex-wrap: wrap; margin-bottom: var(--hf-s-md); }
.na-dash-main { display: flex; align-items: baseline; gap: var(--hf-s-sm); }
.na-dash-label { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.na-dash-val { font-size: var(--hf-f-xl); font-weight: var(--hf-fw-extrabold); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.na-dash-main.neg .na-dash-val { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.na-dash-tag { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-warm-196-106-90-rgb)); border: 1px solid #7a4538; border-radius: var(--hf-r-xs); padding: var(--hf-s-xxs) var(--hf-s-xs); }
.na-dash-item { display: flex; align-items: baseline; gap: var(--hf-s-xs); }
.na-dash-mini-label { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.na-dash-mini-val { font-weight: var(--hf-fw-bold); font-size: var(--hf-f-sm); }
.na-dash--asset { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.na-dash--liab { color: #e88a76; }
.na-dash-alert { display: flex; gap: var(--hf-s-xs); margin-left: auto; }
.na-alert-tag { font-size: var(--hf-f-xs); color: var(--warning); border: 1px solid #7a6a2a; border-radius: var(--hf-r-xs); padding: var(--hf-s-xxs) var(--hf-s-xs); }

.na-cols { display: grid; grid-template-columns: 1fr 1fr; gap: var(--hf-s-md); margin-bottom: var(--hf-s-md); }
@media (max-width: 639px) { .na-cols { grid-template-columns: 1fr; } }
.na-col { min-width: 0; }
.na-col-title { margin: 0 0 var(--hf-s-xs); font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); color: rgb(var(--hf-ink-moss-183-192-168-rgb)); }
.na-col-title--asset { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.na-col-title--liab { color: #e88a76; }
/* W2 reward A 类：深底卡红字 #c46a5a 提亮（4.17 → 6.25），深底 base 不动 */
[data-bg="light"] .na-dash--liab,
[data-bg="light"] .na-col-title--liab { color: #e88a76; }
.na-list { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.na-item {
  display: flex; align-items: center; gap: var(--hf-s-xs); font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-xs); border-bottom: 1px dashed #2c312b;
}
.na-item.neg { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.na-item-icon { flex: 0 0 auto; }
.na-item-name { font-weight: var(--hf-fw-semibold); }
.na-item-sub { color: rgb(var(--hf-ink-moss-107-117-99-rgb)); font-size: var(--hf-f-xs); }
.na-item-val { margin-left: auto; font-weight: var(--hf-fw-bold); }
.na-item-val--liab { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.na-empty { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }

.na-trend { display: flex; gap: var(--hf-s-sm); align-items: flex-end; min-height: 120px; padding-top: var(--hf-s-xs); }
.na-trend-col { display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xs); flex: 1; min-width: 0; }
.na-trend-net { font-size: var(--hf-f-micro); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); white-space: nowrap; }
.na-trend-net.neg { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.na-trend-bar {
  display: flex; align-items: flex-end; gap: var(--hf-s-xxs); width: 100%;
  height: 80px; background: rgb(var(--hf-ink-moss-22-26-21-rgb)); border-radius: var(--hf-r-xs); overflow: hidden; padding: var(--hf-s-xxs);
}
.na-trend-asset { background: rgb(var(--hf-ink-moss-138-154-122-rgb)); border-radius: var(--hf-r-hair) var(--hf-r-hair) 0 0; flex: 1; }
.na-trend-liab { background: rgb(var(--hf-ink-warm-196-106-90-rgb)); border-radius: var(--hf-r-hair) var(--hf-r-hair) 0 0; flex: 1; }
.na-trend-label { font-size: var(--hf-f-micro); color: rgb(var(--hf-ink-moss-183-192-168-rgb)); }
</style>
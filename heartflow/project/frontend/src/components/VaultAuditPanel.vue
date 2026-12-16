<template>
  <section class="va-panel" aria-label="保险库安全审计">
    <header class="hf-panel-head va-head">
      <span class="hf-panel-title va-title">🛡️ 安全审计</span>
      <span class="hf-panel-sub va-sub">资产集中度 · 完整度 · 陈旧记录 · 温和洞察</span>
    </header>

    <!-- 概览卡 -->
    <div class="va-stats">
      <div class="va-stat"><span>资产条目</span><b>{{ ov.totalAssets }}</b></div>
      <div class="va-stat"><span>总价值</span><b>{{ money(ov.totalValue) }}</b></div>
      <div class="va-stat"><span>档案</span><b>{{ ov.archiveCount }}</b></div>
      <div class="va-stat"><span>分类</span><b>{{ ov.categoryCount }}</b></div>
    </div>

    <!-- 风险清单 -->
    <div v-if="hasRisk" class="va-risks">
      <div class="va-risk va-risk--warn" v-if="ov.largest && ov.largest.pct >= 50">
        <span class="va-risk-icon">⚖️</span>
        <span>「{{ ov.largest.name }}」占总价值 <b>{{ ov.largest.pct }}%</b>，集中度偏高</span>
      </div>
      <div class="va-risk" v-if="ov.missingValueCount > 0">
        <span class="va-risk-icon">🚫</span><span>{{ ov.missingValueCount }} 条资产价值为 0</span>
      </div>
      <div class="va-risk" v-if="ov.missingNoteCount > 0">
        <span class="va-risk-icon">📝</span><span>{{ ov.missingNoteCount }} 条资产未填备注</span>
      </div>
      <div class="va-risk" v-if="ov.staleCount > 0">
        <span class="va-risk-icon">⏳</span><span>{{ ov.staleCount }} 条资产超过半年未更新</span>
      </div>
      <div class="va-risk" v-if="ov.archiveMissingDetailCount > 0">
        <span class="va-risk-icon">🗂️</span><span>{{ ov.archiveMissingDetailCount }} 个档案未填详情</span>
      </div>
    </div>
    <div v-else class="va-allclear">✅ 未发现集中度或完整度风险，守备良好</div>

    <!-- 集中度 -->
    <div v-if="ov.totalAssets > 1" class="va-conc">
      <div class="va-conc-row">
        <span class="va-conc-label">最大单项占比</span>
        <div class="va-conc-track"><div class="va-conc-fill" :style="{ width: concPct + '%', background: concColor }" /></div>
        <span class="va-conc-val">{{ concPct }}%</span>
      </div>
      <div class="va-conc-row">
        <span class="va-conc-label">前 3 项合计</span>
        <div class="va-conc-track"><div class="va-conc-fill" :style="{ width: ov.top3Pct + '%' }" /></div>
        <span class="va-conc-val">{{ ov.top3Pct }}%</span>
      </div>
    </div>

    <!-- 分类分布 -->
    <div v-if="catRows.length" class="va-cats">
      <span class="va-cats-t">按分类资产分布</span>
      <div v-for="r in catRows" :key="r.cat" class="va-cat-row">
        <span class="va-cat-label">{{ r.icon }} {{ r.label }}</span>
        <div class="va-cat-track"><div class="va-cat-fill" :style="{ width: r.pct + '%', background: r.color }" /></div>
        <span class="va-cat-val">{{ money(r.total) }}（{{ r.count }}）</span>
      </div>
    </div>

    <!-- 温和洞察 -->
    <div v-if="insights.length" class="va-insights">
      <span class="va-insights-t">温和洞察</span>
      <ul class="va-insights-list">
        <li v-for="(t, i) in insights" :key="i">💡 {{ t }}</li>
      </ul>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Asset, Archive } from '../modules/vault'
import {
  assetAuditOverview,
  assetCategoryDistribution,
  vaultAssetInsights,
} from '../modules/vault/vault-analytics'

const props = defineProps<{ assets: Asset[]; archives: Archive[] }>()

const ov = computed(() =>
  assetAuditOverview(props.assets, props.archives),
)
const catRows = computed(() => assetCategoryDistribution(props.assets))
const insights = computed(() => vaultAssetInsights(props.assets, props.archives))
const hasRisk = computed(
  () =>
    (ov.value.largest && ov.value.largest.pct >= 50) ||
    ov.value.missingValueCount > 0 ||
    ov.value.missingNoteCount > 0 ||
    ov.value.staleCount > 0 ||
    ov.value.archiveMissingDetailCount > 0,
)
const concPct = computed(() => ov.value.largest?.pct ?? 0)
const concColor = computed(() =>
  concPct.value >= 50 ? '#e0a96d' : concPct.value >= 30 ? '#e8c060' : '#8a9a7a',
)

function money(n: number): string {
  const abs = Math.round(Math.abs(n) * 100) / 100
  let s = abs.toLocaleString('zh-CN', { minimumFractionDigits: abs % 1 ? 2 : 0, maximumFractionDigits: 2 })
  return (n < 0 ? '-' : '') + s
}
</script>

<style scoped>
.va-panel { background: rgb(var(--hf-ink-moss-32-36-31-rgb)); border: 1px solid #333a33; border-radius: var(--hf-r-md); padding: var(--hf-s-md); margin-bottom: var(--hf-s-md); color: rgb(var(--hf-ink-moss-217-222-207-rgb)); }
.va-head { display: flex; gap: var(--hf-s-sm); align-items: baseline; margin-bottom: var(--hf-s-sm); flex-wrap: wrap; }
.va-title { font-weight: var(--hf-fw-semibold); }
.va-sub { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); flex: 1; min-width: 120px; }

.va-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--hf-s-sm); margin-bottom: var(--hf-s-sm); }
.va-stat { background: rgb(var(--hf-ink-moss-22-26-21-rgb)); border-radius: var(--hf-r-md); padding: var(--hf-s-sm); display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.va-stat span { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.va-stat b { font-size: var(--hf-f-md); font-variant-numeric: tabular-nums; }

.va-risks { display: flex; flex-direction: column; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-sm); }
.va-risk { display: flex; gap: var(--hf-s-sm); align-items: center; font-size: var(--hf-f-xs); background: rgb(var(--hf-ink-moss-22-26-21-rgb)); border-radius: var(--hf-r-sm); padding: var(--hf-s-sm) var(--hf-s-sm); color: #e0b36a; }
.va-risk b { color: rgb(var(--hf-ink-warm-232-192-96-rgb)); }
.va-risk-icon { font-size: var(--hf-icon-micro); }
.va-allclear { font-size: var(--hf-f-xs); color: #8aca70; background: rgb(var(--hf-ink-moss-22-26-21-rgb)); border-radius: var(--hf-r-sm); padding: var(--hf-s-sm) var(--hf-s-sm); margin-bottom: var(--hf-s-sm); }

.va-conc { background: rgb(var(--hf-ink-moss-22-26-21-rgb)); border-radius: var(--hf-r-md); padding: var(--hf-s-sm); margin-bottom: var(--hf-s-sm); display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.va-conc-row { display: flex; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); }
.va-conc-label { width: 96px; color: rgb(var(--hf-ink-moss-183-192-168-rgb)); }
.va-conc-track { flex: 1; height: 6px; border-radius: var(--hf-r-hair); background: var(--hf-overlay-white-3); overflow: hidden; }
.va-conc-fill { height: 100%; border-radius: var(--hf-r-hair); transition: width var(--hf-motion-2xl); }
.va-conc-val { width: 44px; text-align: right; color: rgb(var(--hf-ink-warm-232-192-96-rgb)); font-variant-numeric: tabular-nums; }

.va-cats { background: rgb(var(--hf-ink-moss-22-26-21-rgb)); border-radius: var(--hf-r-md); padding: var(--hf-s-sm); margin-bottom: var(--hf-s-sm); display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.va-cats-t, .va-insights-t { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-warm-232-192-96-rgb)); }
.va-cat-row { display: flex; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); }
.va-cat-label { width: 96px; color: rgb(var(--hf-ink-moss-217-222-207-rgb)); }
.va-cat-track { flex: 1; height: 6px; border-radius: var(--hf-r-hair); background: var(--hf-overlay-white-3); overflow: hidden; }
.va-cat-fill { height: 100%; border-radius: var(--hf-r-hair); transition: width var(--hf-motion-2xl); }
.va-cat-val { width: 88px; text-align: right; color: rgb(var(--hf-ink-moss-183-192-168-rgb)); font-variant-numeric: tabular-nums; white-space: nowrap; }

.va-insights { background: rgb(var(--hf-ink-moss-22-26-21-rgb)); border-radius: var(--hf-r-md); padding: var(--hf-s-sm); }
.va-insights-list { margin: var(--hf-s-xs) 0 0; padding-left: var(--hf-s-xxs); list-style: none; display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.va-insights-list li { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-183-192-168-rgb)); line-height: 1.5; }

@media (max-width: 560px) {
  .va-stats { grid-template-columns: repeat(2, 1fr); }
}
</style>
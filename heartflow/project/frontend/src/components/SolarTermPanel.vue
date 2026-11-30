<template>
  <section class="stp" data-enter>
    <header class="stp-head">
      <h3>节气知识 <em class="stp-total">{{ total }}</em></h3>
      <label class="stp-toggle">
        <input v-model="enabled" type="checkbox" data-test="stp-toggle" />
        {{ enabled ? '收起' : '展开' }}
      </label>
      <label class="stp-toggle">
        <input v-model="brief" type="checkbox" data-test="stp-brief" />
        {{ brief ? '全部 24 条' : '只看当前' }}
      </label>
    </header>

    <div v-if="enabled" class="stp-body">
      <input
        v-model="query"
        class="stp-search"
        type="search"
        placeholder="搜索节气 / 释义 / 民俗"
        aria-label="搜索节气知识"
        data-test="stp-search"
      />

      <div class="stp-chips" role="group" aria-label="按季节筛选">
        <button
          v-for="c in chips"
          :key="c.id"
          type="button"
          class="stp-chip"
          :class="{ 'stp-chip--on': active === c.id }"
          :aria-pressed="active === c.id"
          :data-test="'stp-season-' + c.id"
          @click="active = c.id"
        >
          {{ c.label }}<span class="stp-chip-num">{{ c.count }}</span>
        </button>
      </div>

      <p v-if="brief && !query.trim() && active === 'all'" class="stp-brief-hint">
        精简视图：只显示当前与下一节气，勾选「全部 24 条」可查看完整知识。
      </p>

      <ul v-if="shown.length" class="stp-list">
        <li v-for="t in shown" :key="t.name" class="stp-item">
          <div class="stp-top">
            <span class="stp-name">{{ t.name }}</span>
            <span class="stp-en">{{ t.en }}</span>
            <span class="stp-season">{{ SEASON_LABEL[seasonOf(t.order)] }}</span>
          </div>
          <div class="stp-meta">
            <span>交节 {{ fmt(t.rangeStart) }}–{{ fmt(t.rangeEnd) }}</span>
            <span v-if="momentOf(t)" class="stp-moment" data-test="stp-moment">
              交节时刻 {{ momentOf(t) }} · 北京时
            </span>
            <span>黄经 {{ t.solarLongitude }}°</span>
            <span>赤经 {{ t.ra }}° · 赤纬 {{ t.dec }}°</span>
          </div>
          <p class="stp-desc">{{ t.desc }}</p>
          <button
            type="button"
            class="stp-more"
            :aria-expanded="opened === t.name"
            :data-test="'stp-more-' + t.name"
            @click="toggle(t.name)"
          >
            {{ opened === t.name ? '收起民俗要点' : '民俗要点' }}
          </button>
          <p v-if="opened === t.name" class="stp-custom">{{ t.custom }}</p>
        </li>
      </ul>
      <p v-else class="stp-empty">没有匹配的节气</p>

      <p class="stp-note">
        数据为现代科普转述（非古籍原文），源自第三方黄历表，仅作知识呈现，不作判断依据。
      </p>
    </div>
    <p v-else class="stp-off">节气知识已收起，勾选右上「展开」可重新展开。</p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { getKV, setKV } from '../engine/storage/kv'
import {
  SOLAR_TERMS_BY_ORDER,
  seasonOf,
  SEASON_LABEL,
  termsBySeason,
  seasonCounts,
  searchTerms,
  type TSeason,
} from '../modules/almanac/solar-term-knowledge'
import { solarTermOf, solarTermMomentOf } from '../modules/almanac/solar-term'
import type { SolarTermExact } from '../modules/almanac/solar-term-data'

const KEY = 'hf:almanac:term-on'

const enabled = ref(getKV<boolean>(KEY, true))
watch(enabled, (v) => setKV(KEY, v))

// 排版精简：24 条各约 102px（列表共约 2627px），默认只显示当前 + 下一节气，
// 需要完整知识勾选「全部 24 条」；搜索或季节筛选时自动按条件显示不受精简限制。
const BRIEF_KEY = 'hf:almanac:term-brief'
const brief = ref(getKV<boolean>(BRIEF_KEY, true))
watch(brief, (v) => setKV(BRIEF_KEY, v))

const total = computed(() => SOLAR_TERMS_BY_ORDER.length)
const counts = computed(() => seasonCounts())

type TChipId = TSeason | 'all'

const chips = computed<{ id: TChipId; label: string; count: number }[]>(() => [
  { id: 'all', label: '全部', count: total.value },
  ...(Object.keys(SEASON_LABEL) as TSeason[]).map((k) => ({
    id: k as TChipId,
    label: SEASON_LABEL[k],
    count: counts.value[k],
  })),
])

const active = ref<TChipId>('all')
const query = ref('')
const opened = ref<string | null>(null)

const shown = computed(() => {
  if (query.value.trim()) return searchTerms(query.value)
  const all = termsBySeason(active.value)
  if (!brief.value || active.value !== 'all') return all
  // 精简视图：当前节气 + 下一个（跨年回环），共 2 条。
  const nowName = solarTermOf(new Date())?.name
  const idx = SOLAR_TERMS_BY_ORDER.findIndex((t) => t.name === nowName)
  if (idx < 0) return all.slice(0, 2)
  return [
    SOLAR_TERMS_BY_ORDER[idx]!,
    SOLAR_TERMS_BY_ORDER[(idx + 1) % SOLAR_TERMS_BY_ORDER.length]!,
  ]
})

function fmt(d: { month: number; day: number }): string {
  return `${d.month}月${d.day}日`
}

// 精确交节时刻（完整 VSOP87D）：按年份缓存，避免每次重渲染重算 1080 项级数。
// 只缓存呈现文本，不把复杂对象类型带进 SFC 的类型展开（vue-tsc 内存敏感）。
const momentCache = new Map<string, string>()
function momentOf(t: SolarTermExact): string {
  const key = `${t.name}|${new Date().getFullYear()}`
  if (!momentCache.has(key)) {
    momentCache.set(key, solarTermMomentOf(t, new Date())?.text ?? '')
  }
  return momentCache.get(key) ?? ''
}

function toggle(name: string): void {
  opened.value = opened.value === name ? null : name
}
</script>

<style scoped>
.stp {
  margin: var(--hf-s-md) 0;
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  border: 1px solid rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.1);
}

.stp-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}

.stp-brief-hint {
  margin: var(--hf-s-sm) 0 0;
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.stp-head h3 {
  margin: 0;
  font-size: 1rem;
  color: var(--text-primary);
}

.stp-total {
  margin-left: var(--hf-s-xs);
  font-style: normal;
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.stp-toggle {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xxs);
  font-size: 0.75rem;
  color: var(--text-secondary);
  cursor: pointer;
}

.stp-body {
  margin-top: var(--hf-s-sm);
}

.stp-search {
  width: 100%;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.16);
  background: rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.04);
  color: var(--text-primary);
  font-size: 0.875rem;
}

.stp-chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-sm);
}

.stp-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.14);
  background: transparent;
  color: var(--text-secondary);
  font-size: 0.75rem;
  cursor: pointer;
}

.stp-chip--on {
  border-color: rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.5);
  color: var(--sr-accent-text, var(--accent-text));
  background: rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.1);
}

.stp-chip-num {
  color: var(--w2-stp-chip-num-fg, var(--text-medium));
  font-size: 0.6875rem;
}

/* 选中态：数字继承强调色，深底强调色实色不足 4.5:1 ⇒ 用提亮后的强调色文字通道
   （组件级令牌 --w2-stp-accent-fg：深底取更亮同色相陶土红过 4.5，浅底由下方覆写精确回置原值）。 */
.stp-chip--on .stp-chip-num {
  color: var(--w2-stp-accent-fg, rgb(235, 135, 112));
}

.stp-list {
  list-style: none;
  margin: var(--hf-s-sm) 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.stp-item {
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.04);
  border: 1px solid transparent;
}

.stp-item:hover {
  border-color: rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.22);
}

.stp-top {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-xs);
}

.stp-name {
  font-size: 0.95rem;
  font-weight: 600;
  color: var(--text-primary);
}

.stp-en {
  flex: none;
  font-size: 0.6875rem;
  color: var(--text-secondary);
}

.stp-season {
  margin-left: auto;
  font-size: 0.6875rem;
  color: var(--w2-stp-accent-fg, rgb(235, 135, 112));
  background: rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.1);
  border-radius: var(--hf-r-pill);
  padding: 0 var(--hf-s-xs);
}

.stp-meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs) var(--hf-s-sm);
  margin-top: var(--hf-s-xxs);
  font-size: 0.6875rem;
  color: var(--text-muted);
}

/* 精确到分的交节时刻：用已过对比度门的次要文字通道，勿另造低 α 值 */
.stp-moment {
  color: var(--text-secondary);
}

.stp-desc {
  margin: var(--hf-s-xs) 0 0;
  color: var(--text-secondary);
  font-size: 0.8125rem;
  line-height: 1.65;
}

.stp-more {
  margin-top: var(--hf-s-xs);
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--w2-stp-accent-fg, rgb(235, 135, 112));
  font-size: 0.75rem;
  cursor: pointer;
}

.stp-more:hover {
  text-decoration: underline;
}

.stp-custom {
  margin: var(--hf-s-xs) 0 0;
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.05);
  color: var(--text-secondary);
  font-size: 0.8125rem;
  line-height: 1.7;
}

.stp-empty,
.stp-off {
  margin: var(--hf-s-sm) 0 0;
  color: var(--text-muted);
  font-size: 0.8125rem;
}

.stp-note {
  margin: var(--hf-s-sm) 0 0;
  color: var(--text-secondary);
  font-size: 0.6875rem;
  line-height: 1.5;
}

@media (prefers-reduced-motion: reduce) {
  .stp-chip,
  .stp-more {
    transition: none;
  }
}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .stp-chip-num { --w2-stp-chip-num-fg: rgba(32, 20, 123, 0.9); }

/* 第十九批（深底 lane）：stp-season / stp-more / stp-chip--on .stp-chip-num 原用全局节气强调令牌
   --sr-accent-text（陶土红 rgb(206,95,79)），深底暖背景上 4.03~4.37 略低于 4.5。
   不改全局令牌（中式氛围线已收口稳定），本组件内用 --w2-stp-accent-fg 提亮同色相陶土红过 4.5；
   浅底精确回置原实测值 rgb(185,60,43)，像素逐字节不变。 */
[data-bg="light"] .stp-season,
[data-bg="light"] .stp-more,
[data-bg="light"] .stp-chip--on .stp-chip-num { --w2-stp-accent-fg: rgb(185, 60, 43); }
</style>

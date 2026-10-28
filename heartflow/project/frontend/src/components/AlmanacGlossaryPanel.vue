<template>
  <section class="agp" data-enter>
    <header class="agp-head">
      <h3>黄历术语 <em class="agp-total">{{ total }}</em></h3>
      <label class="agp-toggle">
        <input v-model="enabled" type="checkbox" data-test="agp-toggle" />
        {{ enabled ? '收起词典' : '展开词典' }}
      </label>
    </header>

    <div v-if="enabled" class="agp-body">
      <input
        v-model="query"
        class="agp-search"
        type="search"
        placeholder="搜索术语或释义"
        aria-label="搜索黄历术语"
        data-test="agp-search"
      />

      <div class="agp-chips" role="group" aria-label="术语分类">
        <button
          v-for="c in chips"
          :key="c.id"
          type="button"
          class="agp-chip"
          :class="{ 'agp-chip--on': active === c.id }"
          :aria-pressed="active === c.id"
          :data-test="'agp-cat-' + c.id"
          @click="active = c.id"
        >
          {{ c.label }}<span class="agp-chip-num">{{ c.count }}</span>
        </button>
      </div>

      <ul v-if="shown.length" class="agp-list">
        <li v-for="e in shown" :key="e.category + '|' + e.term" class="agp-item">
          <button
            type="button"
            class="agp-term"
            :aria-expanded="opened === e.term"
            :data-test="'agp-term-' + e.term"
            @click="toggle(e.term)"
          >
            <span class="agp-name">{{ e.term }}</span>
            <span class="agp-kind">{{ e.categoryLabel }}</span>
          </button>
          <p v-if="opened === e.term" class="agp-text">{{ e.text }}</p>
        </li>
      </ul>
      <p v-else class="agp-empty">没有匹配的术语</p>

      <p class="agp-note">释义为民俗口径转述（非古籍原文），只呈现传统说法，不作判断依据。</p>
    </div>
    <p v-else class="agp-off">词典已收起，勾选右上「展开词典」可重新展开。</p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { getKV, setKV } from '../engine/storage/kv'
import {
  glossaryEntries,
  searchGlossary,
  filterByCategory,
  categoryCounts,
  CATEGORY_LABEL,
  type TGlossCategory,
} from '../modules/almanac/glossary'

const GLOSS_KEY = 'hf:almanac:gloss-on'

const enabled = ref(getKV<boolean>(GLOSS_KEY, true))
watch(enabled, (v) => setKV(GLOSS_KEY, v))

const entries = computed(() => glossaryEntries())
const counts = computed(() => categoryCounts(entries.value))
const total = computed(() => entries.value.length)

type TChipId = TGlossCategory | 'all'

const chips = computed<{ id: TChipId; label: string; count: number }[]>(() => [
  { id: 'all', label: '全部', count: total.value },
  ...(Object.keys(CATEGORY_LABEL) as TGlossCategory[]).map((k) => ({
    id: k as TChipId,
    label: CATEGORY_LABEL[k],
    count: counts.value[k],
  })),
])

const active = ref<TChipId>('building')
const query = ref('')
const opened = ref<string | null>(null)

const shown = computed(() => {
  if (query.value.trim()) return searchGlossary(entries.value, query.value)
  if (active.value === 'all') return entries.value
  return filterByCategory(entries.value, [active.value])
})

function toggle(term: string): void {
  opened.value = opened.value === term ? null : term
}
</script>

<style scoped>
.agp {
  margin: var(--hf-s-md) 0;
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  border: 1px solid rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.1);
}

.agp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}

.agp-head h3 {
  margin: 0;
  font-size: 1rem;
  color: var(--text-primary);
}

.agp-total {
  margin-left: var(--hf-s-xs);
  font-style: normal;
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.agp-toggle {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xxs);
  font-size: 0.75rem;
  color: var(--text-secondary);
  cursor: pointer;
}

.agp-body {
  margin-top: var(--hf-s-sm);
}

.agp-search {
  width: 100%;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.16);
  background: rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.04);
  color: var(--text-primary);
  font-size: 0.875rem;
}

.agp-chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-sm);
}

.agp-chip {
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

.agp-chip--on {
  border-color: rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.5);
  color: var(--sr-accent-text, var(--accent));
  background: rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.1);
}

.agp-chip-num {
  color: var(--w2-agp-chip-num-fg, var(--text-medium));
  font-size: 0.6875rem;
}

/* 选中态：数字继承强调色，深底强调色实色不足 4.5:1 ⇒ 用提亮后的强调色文字通道 */
.agp-chip--on .agp-chip-num {
  color: var(--sr-accent-text, var(--accent-text));
}

.agp-list {
  list-style: none;
  margin: var(--hf-s-sm) 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.agp-term {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  width: 100%;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid transparent;
  background: rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.04);
  color: var(--text-primary);
  font-size: 0.875rem;
  text-align: left;
  cursor: pointer;
}

.agp-term:hover {
  border-color: rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.28);
}

.agp-kind {
  flex: none;
  margin-left: var(--hf-s-sm);
  font-size: 0.6875rem;
  color: var(--text-secondary);
}

.agp-text {
  margin: var(--hf-s-xxs) 0 var(--hf-s-xs);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.05);
  color: var(--text-secondary);
  font-size: 0.8125rem;
  line-height: 1.65;
}

.agp-empty,
.agp-off {
  margin: var(--hf-s-sm) 0 0;
  color: var(--text-muted);
  font-size: 0.8125rem;
}

.agp-note {
  margin: var(--hf-s-sm) 0 0;
  color: var(--text-secondary);
  font-size: 0.6875rem;
  line-height: 1.5;
}

@media (prefers-reduced-motion: reduce) {
  .agp-term,
  .agp-chip {
    transition: none;
  }
}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .agp-chip-num { --w2-agp-chip-num-fg: rgba(31, 27, 22, 0.9); }
</style>

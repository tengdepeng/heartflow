<template>
  <section class="enp">
    <div class="hf-panel-head enp-head">
      <div class="enp-title-wrap">
        <span class="hf-panel-title enp-title">🔍 词源网络</span>
        <span class="hf-panel-sub enp-sub">追溯每一个字的来处，看见它如何生长</span>
      </div>
      <span v-if="dictionarySize" class="enp-size">词典 {{ dictionarySize }} 条</span>
    </div>

    <!-- 搜索 -->
    <div class="enp-search">
      <input
        v-model="query"
        class="enp-input"
        type="text"
        placeholder="输入字或词，追溯词源…"
        @keyup.enter="selectFirst"
      />
      <button class="enp-go" :disabled="!query" @click="selectFirst">追溯</button>
    </div>

    <!-- 搜索结果 -->
    <div v-if="query && results.length" class="enp-results">
      <button
        v-for="r in results"
        :key="r.word"
        class="enp-result"
        :class="{ active: selected?.word === r.word }"
        @click="select(r.word)"
      >
        <span class="enp-result-word">{{ r.word }}</span>
        <span class="enp-result-origin">{{ r.origin }}</span>
      </button>
    </div>
    <p v-else-if="query && !results.length" class="enp-none">未找到「{{ query }}」的词源，试试其他字词</p>

    <!-- 词源详情 -->
    <div v-if="selected" class="enp-detail">
      <div class="enp-detail-head">
        <span class="enp-word">{{ selected.word }}</span>
        <span class="enp-lang">{{ selected.language }}</span>
      </div>
      <p class="enp-origin">{{ selected.origin }}</p>

      <div v-if="selected.components.length" class="enp-block">
        <span class="enp-block-label">字根分解</span>
        <div class="enp-chips">
          <span v-for="c in selected.components" :key="c" class="enp-chip">{{ c }}</span>
        </div>
      </div>

      <div v-if="selected.cognates.length" class="enp-block">
        <span class="enp-block-label">同源词</span>
        <div class="enp-cognates">
          <button
            v-for="c in selected.cognates"
            :key="c"
            class="enp-cognate"
            @click="select(c)"
          >{{ c }}</button>
        </div>
      </div>

      <!-- 词根关联 -->
      <div v-if="relatives.length" class="enp-block">
        <span class="enp-block-label">共享词根</span>
        <div class="enp-relatives">
          <button
            v-for="r in relatives"
            :key="r.word"
            class="enp-relative"
            @click="select(r.word)"
          >
            <b>{{ r.word }}</b>
            <span>{{ r.origin }}</span>
          </button>
        </div>
      </div>
    </div>

    <!-- 词典统计 -->
    <div v-if="languageGroups.length" class="enp-block enp-stats">
      <span class="enp-block-label">词源分布</span>
      <div class="enp-langs">
        <div v-for="g in languageGroups" :key="g.language" class="enp-lang-row">
          <span class="enp-lang-name">{{ g.language }}</span>
          <div class="enp-lang-bar"><i :style="{ width: langPct(g.count) }"></i></div>
          <span class="enp-lang-count">{{ g.count }}</span>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useEtymologyNetwork } from '../modules/word-mirror/etymology'
import type { EtymologyNode } from '../modules/word-mirror/types'

const en = useEtymologyNetwork()

const query = ref('')
const selected = ref<EtymologyNode | null>(null)

const etymologies = computed(() => en.etymologies.value)
const dictionarySize = computed(() => en.getDictionarySize())
const results = computed(() => (query.value ? en.searchEtymologies(query.value).slice(0, 8) : []))
const relatives = computed(() => (selected.value ? en.getRootRelatives(selected.value.word) : []))
const languageGroups = computed(() => {
  const grouped = en.getEtymologiesByLanguage()
  return Object.entries(grouped)
    .map(([language, items]) => ({ language, count: items.length }))
    .sort((a, b) => b.count - a.count)
})

function select(word: string) {
  const node = en.getEtymology(word)
  if (node) {
    selected.value = node
    query.value = ''
  }
}

function selectFirst() {
  if (results.value.length) select(results.value[0].word)
}

function langPct(count: number) {
  return Math.round((count / Math.max(dictionarySize.value, 1)) * 100) + '%'
}

onMounted(() => {
  if (etymologies.value.length && !selected.value) {
    selected.value = etymologies.value[0]
  }
})
</script>

<style scoped>
.enp {
  margin: var(--hf-s-sm) 0 0;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg, rgba(18, 14, 11, 0.6));
  border: 1px solid var(--border, rgba(255, 255, 255, 0.08));
}
.enp-head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--hf-s-md); margin-bottom: var(--hf-s-md); }
.enp-title-wrap { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.enp-title { font-size: var(--hf-f-sm); letter-spacing: 2px; color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.enp-sub { font-size: var(--hf-f-xs); color: rgba(var(--accent-text-rgb), 0.85); } /* W2: accent-rgb 3.53 on deep -> accent-text-rgb; light unchanged */
.enp-size { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-md); background: rgba(var(--accent-rgb), 0.12); color: rgba(var(--accent-text-rgb), 0.85); white-space: nowrap; } /* W2: accent-rgb -> accent-text-rgb */

.enp-search { display: flex; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-sm); }
.enp-input { flex: 1; padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-md); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); font-size: var(--hf-f-sm); font-family: inherit; outline: none; transition: border-color var(--hf-motion-md); }
.enp-input:focus { border-color: rgba(var(--accent-rgb), 0.85); }
.enp-input::placeholder { color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.35); }
.enp-go { padding: var(--hf-s-sm) var(--hf-s-lg); border-radius: var(--hf-r-md); border: 1px solid rgba(var(--accent-rgb), 0.3); background: rgba(var(--accent-rgb), 0.1); color: var(--accent); font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer; transition: all var(--hf-motion-md); }
.enp-go:hover:not(:disabled) { background: rgba(var(--accent-rgb), 0.18); border-color: rgba(var(--accent-rgb), 0.85); }
.enp-go:disabled { opacity: 0.35; cursor: not-allowed; }

.enp-results { display: flex; flex-direction: column; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-sm); }
.enp-result { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-sm); border: 1px solid transparent; background: var(--bg-surface); color: inherit; text-align: left; font-family: inherit; cursor: pointer; transition: all var(--hf-motion-md); }
.enp-result:hover { background: rgba(var(--accent-rgb), 0.08); }
.enp-result.active { border-color: rgba(var(--accent-rgb), 0.85); background: rgba(var(--accent-rgb), 0.1); }
.enp-result-word { font-size: var(--hf-f-base); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); flex-shrink: 0; }
.enp-result-origin { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.enp-none { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.45); margin: var(--hf-s-xs) 0 var(--hf-s-sm); }

.enp-detail { padding: var(--hf-s-lg); border-radius: var(--hf-r-md); background: var(--bg-surface); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06); }
.enp-detail-head { display: flex; align-items: center; gap: var(--hf-s-md); margin-bottom: var(--hf-s-sm); }
.enp-word { font-size: var(--hf-f-3xl); font-weight: var(--hf-fw-semibold); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); letter-spacing: 6px; }
.enp-lang { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-md); background: rgba(var(--accent-rgb), 0.14); color: rgba(var(--accent-rgb), 0.85); }
.enp-origin { font-size: var(--hf-f-sm); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.7); line-height: 1.7; margin: 0 0 var(--hf-s-md); }

.enp-block { display: flex; flex-direction: column; gap: var(--hf-s-sm); margin-top: var(--hf-s-md); padding-top: var(--hf-s-md); border-top: 1px dashed rgba(var(--accent-rgb), 0.14); }
.enp-block-label { font-size: var(--hf-f-micro); letter-spacing: 1px; color: rgba(var(--accent-text-rgb), 0.85); } /* W2: accent-rgb -> accent-text-rgb */
.enp-chips { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); }
.enp-chip { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-sm); background: rgba(var(--accent-rgb), 0.12); color: rgba(var(--accent-rgb), 0.85); }
.enp-cognates { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); }
.enp-cognate { font-size: var(--hf-f-xs); padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1); background: var(--bg-surface); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); font-family: inherit; cursor: pointer; transition: all var(--hf-motion-md); }
.enp-cognate:hover { border-color: rgba(var(--accent-rgb), 0.85); background: rgba(var(--accent-rgb), 0.08); }

.enp-relatives { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.enp-relative { display: flex; align-items: baseline; gap: var(--hf-s-sm); padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-sm); border: 1px solid transparent; background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.02); color: inherit; text-align: left; font-family: inherit; cursor: pointer; transition: all var(--hf-motion-md); }
.enp-relative:hover { background: rgba(var(--accent-rgb), 0.06); border-color: rgba(var(--accent-rgb), 0.2); }
.enp-relative b { font-size: var(--hf-f-base); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); flex-shrink: 0; }
.enp-relative span { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5); }

.enp-langs { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.enp-lang-row { display: flex; align-items: center; gap: var(--hf-s-sm); }
.enp-lang-name { width: 52px; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); flex-shrink: 0; }
.enp-lang-bar { flex: 1; height: 7px; border-radius: var(--hf-r-pill); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05); overflow: hidden; }
.enp-lang-bar i { display: block; height: 100%; border-radius: var(--hf-r-pill); background: linear-gradient(90deg, rgb(var(--hf-ink-moss-138-154-122-rgb)), var(--accent-blue)); }
.enp-lang-count { width: 30px; text-align: right; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); font-variant-numeric: tabular-nums; }

@media (max-width: 639px) {
  .enp { padding: var(--hf-s-md) var(--hf-s-md); }
}
/* W2 dictionary 路由浅底对比度收编（深底 base 逐字节不变）。
   rgba(232,221,208,.6/.5) 压浅白卡仅 1.16/1.13 → 深墨 0.9 保层级。 */
[data-bg="light"] .enp-lang-name,
[data-bg="light"] .enp-lang-count { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
</style>
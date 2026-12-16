<template>
  <section class="hgp">
    <div class="hf-panel-head hgp-head">
      <span class="hf-panel-title hgp-title">🔍 查字台</span>
      <span class="hf-panel-sub hgp-sub">拼音 / 部首 / 笔画，一字三入口 · 本地离线</span>
    </div>

    <!-- 查询方式切换 -->
    <div class="hgp-tabs">
      <button
        v-for="t in TABS"
        :key="t.key"
        class="hgp-tab"
        :class="{ active: tab === t.key }"
        @click="tab = t.key"
      >{{ t.label }}</button>
    </div>

    <!-- 拼音 -->
    <div v-if="tab === 'pinyin'" class="hgp-body">
      <input class="hgp-input" v-model="pinyinQuery" placeholder="键入拼音，如 xin / shan / a…" />
      <div v-if="pinyinResult.length" class="hgp-grid">
        <button
          v-for="e in pinyinResult"
          :key="e.char"
          class="hgp-char"
          :class="{ active: selected?.char === e.char }"
          @click="select(e)"
        >
          <b>{{ e.char }}</b>
          <span>{{ e.pinyin }}</span>
        </button>
      </div>
      <p v-else class="hgp-empty">输入拼音开始查字（支持声调，如 xīn 或 xin）</p>
    </div>

    <!-- 部首 -->
    <div v-if="tab === 'radical'" class="hgp-body">
      <div class="hgp-radical-grid">
        <button
          v-for="g in radicalGroups"
          :key="g.radical"
          class="hgp-radical"
          :class="{ active: activeRadical === g.radical }"
          @click="toggleRadical(g.radical)"
        >
          <span class="hgp-radical-ch">{{ g.radical }}</span>
          <span class="hgp-radical-n">{{ g.count }}</span>
        </button>
      </div>
      <div v-if="activeRadical" class="hgp-grid">
        <button
          v-for="e in byRadical(activeRadical, library)"
          :key="e.char"
          class="hgp-char"
          :class="{ active: selected?.char === e.char }"
          @click="select(e)"
        >
          <b>{{ e.char }}</b>
          <span>{{ e.strokes }}画</span>
        </button>
      </div>
    </div>

    <!-- 笔画 -->
    <div v-if="tab === 'stroke'" class="hgp-body">
      <div class="hgp-range">
        <span>{{ strokeMin }}画</span>
        <input type="range" class="hgp-slider" min="1" :max="maxStroke" v-model.number="strokeMin" />
        <input type="range" class="hgp-slider" min="1" :max="maxStroke" v-model.number="strokeMax" />
        <span>{{ strokeMax }}画</span>
      </div>
      <div v-if="strokeResult.length" class="hgp-grid">
        <button
          v-for="e in strokeResult"
          :key="e.char"
          class="hgp-char"
          :class="{ active: selected?.char === e.char }"
          @click="select(e)"
        >
          <b>{{ e.char }}</b>
          <span>{{ e.strokes }}画</span>
        </button>
      </div>
      <p v-else class="hgp-empty">拖动滑块设定笔画区间</p>
    </div>

    <!-- 汉字详情 -->
    <div v-if="selected" class="hgp-detail">
      <div class="hgp-detail-head">
        <span class="hgp-detail-char">{{ selected.char }}</span>
        <div class="hgp-detail-basic">
          <span class="hgp-detail-py">{{ selected.pinyin || '—' }}</span>
          <span class="hgp-detail-meta">
            部首 {{ selected.radical }} · {{ selected.radicalStrokes }}画 · 总 {{ selected.strokes }}画
          </span>
          <span v-if="selected.structure" class="hgp-detail-st">{{ selected.structure }}</span>
        </div>
      </div>
      <p v-if="selected.meaning" class="hgp-detail-meaning">{{ selected.meaning }}</p>
      <div v-if="selected.words && selected.words.length" class="hgp-detail-words">
        <span v-for="w in selected.words" :key="w" class="hgp-word">{{ w }}</span>
      </div>
      <button v-if="collectable" class="hgp-collect" @click="emitCollect(selected)">＋ 收录到殿堂词库</button>
    </div>

    <!-- 档案概览 -->
    <div class="hgp-archive">
      <h4>📚 汉字档案</h4>
      <div class="hgp-metrics">
        <div class="hgp-metric"><b>{{ ov.total }}</b><span>总字</span></div>
        <div class="hgp-metric"><b>{{ ov.radicalCount }}</b><span>部首</span></div>
        <div class="hgp-metric"><b>{{ ov.avgStrokes }}</b><span>均画</span></div>
        <div class="hgp-metric"><b>{{ ov.simpleRatio }}%</b><span>简字</span></div>
      </div>
      <div class="hgp-arch-rows">
        <div v-for="row in radicalRows" :key="row.initial" class="hgp-arch-row">
          <span class="hgp-arch-label">「{{ row.initial }}」</span>
          <span class="hgp-arch-bar"><i :style="{ width: rowPct(row.count) }"></i></span>
          <span class="hgp-arch-n">{{ row.count }}</span>
        </div>
      </div>
      <ul class="hgp-insights">
        <li v-for="(s, i) in insights" :key="i">{{ s }}</li>
      </ul>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { loadHanziAll } from '../modules/hanzi'
import type { HanziEntry } from '../modules/hanzi'
import { byPinyin, byRadical, byStrokeRange, listRadicals } from '../modules/hanzi'
import { hanziOverview, radicalDistribution, hanziInsights } from '../modules/hanzi'

const props = defineProps<{
  /** 传入完整字库（缺省用内置字库） */
  library?: HanziEntry[]
  /** 是否允许「收录到殿堂词库」 */
  collectable?: boolean
}>()

const emit = defineEmits<{ (e: 'collect', entry: HanziEntry): void }>()

const library = computed(() => props.library || loadHanziAll())

type TabKey = 'pinyin' | 'radical' | 'stroke'

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'pinyin', label: '拼音' },
  { key: 'radical', label: '部首' },
  { key: 'stroke', label: '笔画' },
]

const tab = ref<TabKey>('pinyin')
const pinyinQuery = ref('')
const selected = ref<HanziEntry | null>(null)
const activeRadical = ref('')
const strokeMin = ref(1)
const strokeMax = ref(13)

const maxStroke = computed(() =>
  library.value.reduce((m, e) => Math.max(m, e.strokes), 13)
)

const pinyinResult = computed(() => byPinyin(pinyinQuery.value, library.value).slice(0, 24))
const radicalGroups = computed(() => listRadicals(library.value).slice(0, 48))
const strokeResult = computed(() =>
  byStrokeRange(strokeMin.value, strokeMax.value, library.value).slice(0, 30)
)

function toggleRadical(r: string) {
  activeRadical.value = activeRadical.value === r ? '' : r
  if (selected.value?.radical !== r) selected.value = null
}

function select(e: HanziEntry) {
  selected.value = e
}

function emitCollect(e: HanziEntry) {
  emit('collect', e)
}

// ---- 档案 ----
const ov = computed(() => hanziOverview(library.value))
const radicalRows = computed(() => radicalDistribution(library.value, 6))
const insights = computed(() => hanziInsights(library.value, 4))

function rowPct(count: number): string {
  const max = Math.max(...radicalRows.value.map((r) => r.count), 1)
  return `${Math.round((count / max) * 100)}%`
}
</script>

<style scoped>
.hgp {
  margin-bottom: var(--hf-s-2xl);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--bg-card-rgb), 0.5);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
}
.hgp-head { margin-bottom: var(--hf-s-md); }
.hgp-title { font-size: var(--hf-f-sm); letter-spacing: 2px; color: var(--text-high); display: block; }
.hgp-sub { font-size: var(--hf-f-xs); color: var(--text-faint); }

.hgp-tabs { display: flex; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-md); }
.hgp-tab {
  padding: var(--hf-s-xs) var(--hf-s-lg); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: transparent; color: var(--text-dim); font-size: var(--hf-f-xs); cursor: pointer; font-family: inherit;
  transition: all var(--hf-motion-md);
}
.hgp-tab.active { background: rgba(var(--accent-rgb), 0.12); color: var(--accent-text); border-color: rgba(var(--accent-rgb), 0.2); } /* W2: accent 3.68 on deep -> accent-text; light override unchanged */

.hgp-body { margin-bottom: var(--hf-s-xs); }
.hgp-input {
  width: 100%; box-sizing: border-box; padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12); background: var(--bg-card); color: var(--text-high);
  font-size: var(--hf-f-sm); font-family: inherit; outline: none; margin-bottom: var(--hf-s-sm);
}

.hgp-grid { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); }
.hgp-char {
  display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs); width: 52px; padding: var(--hf-s-xs) var(--hf-s-xs);
  border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--accent-rgb), 0.08); background: rgba(var(--accent-rgb), 0.04);
  color: var(--text-sign-row, var(--text-high)); cursor: pointer; font-family: inherit; transition: all var(--hf-motion-sm);
}
.hgp-char b { font-size: var(--hf-f-lg); font-weight: var(--hf-fw-medium); }
.hgp-char span { font-size: var(--hf-f-micro); color: var(--text-faint); }
.hgp-char.active { border-color: rgba(var(--accent-rgb), 0.85); background: rgba(var(--accent-rgb), 0.14); }

.hgp-radical-grid { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-sm); }
.hgp-radical {
  display: flex; align-items: center; gap: var(--hf-s-xs); padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.1); background: transparent; color: var(--text-dim);
  cursor: pointer; font-family: inherit; font-size: var(--hf-f-xs); transition: all var(--hf-motion-sm);
}
.hgp-radical-ch { font-size: var(--hf-f-base); color: var(--text-high); }
.hgp-radical-n { font-size: var(--hf-f-micro); color: var(--text-faint); }
.hgp-radical.active { border-color: rgba(var(--accent-rgb), 0.35); background: rgba(var(--accent-rgb), 0.1); color: var(--accent); }

.hgp-range { display: flex; align-items: center; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); font-size: var(--hf-f-xs); color: var(--text-dim); }
.hgp-slider { flex: 1; accent-color: var(--accent); }

/* 详情 */
.hgp-detail {
  margin-top: var(--hf-s-md); padding: var(--hf-s-md) var(--hf-s-lg); border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.14); background: rgba(var(--accent-rgb), 0.05);
}
.hgp-detail-head { display: flex; align-items: center; gap: var(--hf-s-md); }
.hgp-detail-char { font-size: var(--hf-f-6xl); line-height: 1; color: var(--text-high); font-family: var(--font-heading-zh); }
.hgp-detail-basic { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.hgp-detail-py { font-size: var(--hf-f-md); color: var(--accent); }
.hgp-detail-meta { font-size: var(--hf-f-xs); color: var(--text-dim); }
.hgp-detail-st { display: inline-block; width: fit-content; font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-xs); background: rgba(var(--accent-rgb), 0.1); color: var(--accent); }
.hgp-detail-meaning { font-size: var(--hf-f-sm); color: var(--text-low); margin: var(--hf-s-sm) 0 var(--hf-s-sm); line-height: 1.6; }
.hgp-detail-words { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-sm); }
.hgp-word { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-xs); background: var(--hf-overlay-white-4); color: var(--text-sign-row, var(--text-dim)); }
.hgp-collect {
  padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--accent-rgb), 0.25);
  background: rgba(var(--accent-rgb), 0.12); color: var(--accent); font-size: var(--hf-f-xs); cursor: pointer; font-family: inherit;
}

/* 档案 */
.hgp-archive { margin-top: var(--hf-s-lg); border-top: 1px dashed rgba(var(--accent-rgb), 0.1); padding-top: var(--hf-s-md); }
.hgp-archive h4 { font-size: var(--hf-f-xs); margin: 0 0 var(--hf-s-sm); color: var(--text-low); font-weight: var(--hf-fw-medium); }
.hgp-metrics { display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--hf-s-xs); margin-bottom: var(--hf-s-md); }
.hgp-metric { display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs); padding: var(--hf-s-sm) var(--hf-s-xs); border-radius: var(--hf-r-sm); background: rgba(var(--accent-rgb), 0.05); border: 1px solid rgba(var(--accent-rgb), 0.07); }
.hgp-metric b { font-size: var(--hf-f-md); font-weight: var(--hf-fw-light); color: rgba(var(--text-primary-rgb), 0.85); }
.hgp-metric span { font-size: var(--hf-f-micro); color: var(--text-faint); }
.hgp-arch-row { display: flex; align-items: center; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-xs); }
.hgp-arch-label { width: 40px; font-size: var(--hf-f-xs); color: var(--text-dim); }
.hgp-arch-bar { flex: 1; height: 7px; border-radius: var(--hf-r-xs); background: var(--hf-overlay-white-4); overflow: hidden; }
.hgp-arch-bar i { display: block; height: 100%; border-radius: var(--hf-r-xs); background: var(--accent); transition: width var(--hf-motion-xl); }
.hgp-arch-n { font-size: var(--hf-f-xs); color: var(--text-dim); width: 18px; text-align: right; }
.hgp-insights { margin: var(--hf-s-sm) 0 0; padding-left: var(--hf-s-lg); }
.hgp-insights li { font-size: var(--hf-f-xs); color: var(--text-dim); line-height: 1.7; margin-bottom: var(--hf-s-xxs); }
.hgp-empty { font-size: var(--hf-f-xs); color: rgba(var(--text-primary-rgb), 0.6); padding: var(--hf-s-md) 0; text-align: center; }

@media (max-width: 480px) {
  .hgp-metrics { grid-template-columns: repeat(2, 1fr); }
}

/* 第54批 A4：.hgp 根卡 rgba(--bg-card-rgb,0.5) 浅底叠出 rgb(146,145,145) 中灰卡，
   text-dim/faint α 文字 4.01~4.30 不足、hgp-empty α0.15 灾难。浅底翻卡底为浅面 + 文字提 α/翻深墨；深底值守恒。 */
[data-bg="light"] .hgp { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.85); border-color: rgba(43, 38, 32, 0.14); }
[data-bg="light"] .hgp-sub { color: rgba(43, 38, 32, 0.85); }
[data-bg="light"] .hgp-tab { color: rgba(43, 38, 32, 0.85); }
[data-bg="light"] .hgp-tab.active { color: #2b2620; }
[data-bg="light"] .hgp-arch-label,
[data-bg="light"] .hgp-arch-n,
[data-bg="light"] .hgp-insights li { color: rgba(43, 38, 32, 0.85); }
[data-bg="light"] .hgp-empty { color: rgba(43, 38, 32, 0.85); }
</style>
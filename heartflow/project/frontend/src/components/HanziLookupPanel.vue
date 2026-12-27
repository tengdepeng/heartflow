<template>
  <section data-enter class="hz-panel">
    <header class="hz-head">
      <span class="hz-title">📖 字源随手查</span>
      <span class="hz-count">{{ db.length }} 字</span>
    </header>

    <!-- 模式切换 -->
    <div class="hz-modes">
      <button :class="['hz-mode', { on: mode === 'search' }]" @click="pickMode('search')">查找</button>
      <button :class="['hz-mode', { on: mode === 'pinyin' }]" @click="pickMode('pinyin')">拼音</button>
      <button :class="['hz-mode', { on: mode === 'radical' }]" @click="pickMode('radical')">部首</button>
      <button :class="['hz-mode', { on: mode === 'stroke' }]" @click="pickMode('stroke')">笔画</button>
    </div>

    <!-- 搜索 / 拼音输入框 -->
    <div class="hz-inputbox" v-if="mode === 'search' || mode === 'pinyin'">
      <input
        v-model="query"
        class="hz-input"
        type="text"
        :placeholder="mode === 'pinyin' ? '输入拼音，如 xin / xīn / x（首字母）' : '输入汉字 / 拼音 / 部首 / 释义 / 组词…'"
      />
    </div>

    <!-- 部首选项 -->
    <div v-if="mode === 'radical'" class="hz-ox">
      <button v-for="g in radicals" :key="g.radical" :class="['hz-o', { on: selRadical === g.radical }]" @click="selRadical = (selRadical === g.radical ? '' : g.radical)">
        {{ g.radical }} <span class="hz-o-c">{{ g.count }}</span>
      </button>
    </div>

    <!-- 笔画：分布直方图 + 快捷分桶 + 双端范围 -->
    <div v-if="mode === 'stroke'" class="hz-stroke">
      <div class="hz-hist" role="img" aria-label="笔画分布与当前选区">
        <span
          v-for="b in hist"
          :key="b.n"
          :class="['hz-bar', { on: b.n >= strokeRange[0] && b.n <= strokeRange[1] }]"
          :style="{ height: b.h + '%' }"
          :title="`${b.n} 画 · ${b.count} 字`"
        />
      </div>
      <div class="hz-ox">
        <button v-for="b in buckets" :key="b.key" class="hz-o" @click="applyBucket(b.key)">
          {{ b.label }} <span class="hz-o-c">{{ b.count }}</span>
        </button>
      </div>
      <label class="hz-range">
        <span class="hz-range-lab">起 {{ strokeRange[0] }} 画</span>
        <input type="range" class="hz-slider" :min="1" :max="cap" v-model.number="strokeMin" />
      </label>
      <label class="hz-range">
        <span class="hz-range-lab">止 {{ strokeRange[1] }} 画</span>
        <input type="range" class="hz-slider" :min="1" :max="cap" v-model.number="strokeMax" />
      </label>
      <p class="hz-stroke-count">{{ results.length }} 字命中</p>
    </div>

    <!-- 拼音模式：同音字分组 -->
    <template v-if="mode === 'pinyin'">
      <div v-if="pinyinGroups.length" class="hz-groups">
        <div v-for="g in pinyinGroups" :key="g.pinyin" class="hz-group">
          <p class="hz-group-head">
            <span class="hz-group-py">{{ g.pinyin }}</span>
            <span class="hz-group-c">{{ g.chars.length }} 字同音</span>
          </p>
          <div class="hz-results">
            <button
              v-for="e in g.chars"
              :key="e.char"
              :class="['hz-card', 'hz-card-btn', { 'solo': g.chars.length === 1, on: openChar === e.char }]"
              type="button"
              @click="toggle(e)"
            >
              <span class="hz-char">{{ e.char }}</span>
              <span class="hz-info">
                <span class="hz-pinyin">{{ e.pinyin }}</span>
                <span class="hz-meta">{{ e.radical }} · {{ e.strokes }}画 · {{ e.structure }}</span>
              </span>
            </button>
          </div>
        </div>
      </div>
      <p v-else-if="query" class="hz-empty">没有匹配的汉字。</p>
    </template>

    <!-- 其他模式：扁平结果 -->
    <template v-else>
      <div v-if="results.length" class="hz-results">
        <div
          v-for="e in results"
          :key="e.char"
          class="hz-card"
          role="button"
          tabindex="0"
          :aria-expanded="openChar === e.char"
          :aria-label="'查看 ' + e.char + ' 的详情'"
          @click="toggle(e)"
          @keydown.enter.self.prevent="toggle(e)"
          @keydown.space.self.prevent="toggle(e)"
        >
          <span class="hz-char">{{ e.char }}</span>
          <div class="hz-info">
            <span class="hz-pinyin">{{ e.pinyin }}</span>
            <span class="hz-meta">{{ e.radical }} · {{ e.strokes }}画 · {{ e.structure }}</span>
            <span class="hz-meaning">{{ e.meaning }}</span>
          </div>
          <span class="hz-expand">{{ openChar === e.char ? '▾' : '▸' }}</span>
        </div>
      </div>
      <p v-else-if="mode !== 'search' || query" class="hz-empty">没有匹配的汉字。</p>
    </template>

    <!-- 单字详解 -->
    <div v-if="detail" class="hz-detail">
      <div class="hz-detail-head">
        <p class="hz-detail-char">{{ detail.char }} <span class="hz-detail-py">{{ detail.pinyin }}</span></p>
        <button
          type="button"
          class="hz-review-btn"
          data-test="hz-to-review"
          :disabled="detailPushed"
          @click="pushDetailToReview"
        >
          {{ detailPushed ? '已加入复习' : '生成复习卡' }}
        </button>
      </div>
      <p class="hz-detail-line">部首 <b>{{ detail.radical }}</b>（{{ detail.radicalStrokes }}画）· 总 {{ detail.strokes }} 画 · 构字 <b>{{ detail.structure }}</b></p>
      <p class="hz-detail-line">释义：{{ detail.meaning }}</p>
      <p class="hz-detail-line" v-if="detail.words.length">组词：{{ detail.words.join('、') }}</p>
      <button
        type="button"
        class="hz-sources-toggle"
        data-test="hz-sources-toggle"
        :aria-pressed="showSources"
        @click="showSources = !showSources"
      >{{ showSources ? '收起来源对照' : '释义来源对照' }}</button>
      <MeaningSourcesPanel v-if="detail && showSources" :entry="detail" />
      <StrokeOrderPlayer v-if="detail" :char="detail.char" class="hz-stroke-order" />
      <GlyphEvolutionTimeline v-if="detail" :char="detail.char" :etymology="detail.etymology" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { loadHanziAll, type HanziEntry } from '../modules/hanzi/hanzi-data'
import { searchHanzi, byPinyin, byRadical, byStrokeRange, listRadicals, strokeBuckets } from '../modules/hanzi/lookup'
import StrokeOrderPlayer from './StrokeOrderPlayer.vue'
import GlyphEvolutionTimeline from './GlyphEvolutionTimeline.vue'
import MeaningSourcesPanel from './MeaningSourcesPanel.vue'
import { useFlashcards } from '../modules/knowledge/spaced-repetition'
import {
  isHanziPushedToReview, pushHanziToReview,
} from '../modules/hanzi/hanzi-review-card'

const flashcards = useFlashcards()
const showSources = ref(false)
const cardVersion = ref(0)
const cardList = computed(() => {
  void cardVersion.value
  return flashcards.load()
})

const db = loadHanziAll()
/** 笔画快捷分桶预设（与 strokeBuckets 的 key 对齐） */
const BUCKETS: Record<string, [number, number]> = { lo: [1, 5], mid: [6, 10], hi: [11, 15], xh: [16, 99] }

type Mode = 'search' | 'pinyin' | 'radical' | 'stroke'
const mode = ref<Mode>('search')
const query = ref('')
const selRadical = ref('')

/** 笔画双端范围（第04类：笔画数查字——双端设定范围） */
const strokeMin = ref(1)
const strokeMax = ref(20)
const cap = computed(() => Math.max(1, ...db.map((e) => e.strokes)))
/** 端点可能被拖反，排序后喂给 byStrokeRange */
const strokeRange = computed<[number, number]>(() => [
  Math.min(strokeMin.value, strokeMax.value),
  Math.max(strokeMin.value, strokeMax.value),
])

const radicals = computed(() => listRadicals(db))
const buckets = computed(() => strokeBuckets(db))

/** 笔画分布直方图：1..cap 每画一根柱，高度按该画数字数归一（%），选区内高亮 */
const hist = computed(() => {
  const counts = new Map<number, number>()
  for (const e of db) counts.set(e.strokes, (counts.get(e.strokes) ?? 0) + 1)
  const max = Math.max(1, ...counts.values())
  const out: { n: number; count: number; h: number }[] = []
  for (let n = 1; n <= cap.value; n++) {
    const c = counts.get(n) ?? 0
    out.push({ n, count: c, h: c === 0 ? 0 : Math.max(8, Math.round((c / max) * 100)) })
  }
  return out
})

/** 拼音查字 → 同音字分组（第04类：拼音查字——同音字分组列表）
 *  组内按笔画升序：查字动线是「由简到难」找字；拼音头取带调首字，无则用去调 */
const pinyinGroups = computed(() => {
  if (mode.value !== 'pinyin') return []
  const map = new Map<string, HanziEntry[]>()
  for (const e of byPinyin(query.value, db)) {
    const key = e.noTone || e.pinyin
    const arr = map.get(key)
    if (arr) arr.push(e)
    else map.set(key, [e])
  }
  return [...map.entries()]
    .map(([key, chars]) => {
      const sorted = [...chars].sort((a, b) => a.strokes - b.strokes || a.char.localeCompare(b.char, 'zh'))
      return { pinyin: sorted[0]?.pinyin ?? key, chars: sorted }
    })
    .sort((a, b) => a.pinyin.localeCompare(b.pinyin, 'zh')) // 按拼音序，贴近「输入前缀→顺读」直觉
})

const results = computed<HanziEntry[]>(() => {
  if (mode.value === 'radical') return selRadical.value ? byRadical(selRadical.value, db) : []
  if (mode.value === 'stroke') return byStrokeRange(strokeRange.value[0], strokeRange.value[1], db)
  if (mode.value === 'pinyin') return pinyinGroups.value.flatMap((g) => g.chars)
  return searchHanzi(query.value, db)
})

const openChar = ref('')
const detail = computed(() => results.value.find((e) => e.char === openChar.value) ?? null)

/** 查字 → 复习卡（复用经略阁 SM-2 闪卡，独立牌组，幂等） */
const detailPushed = computed(() =>
  detail.value ? isHanziPushedToReview(detail.value.char, cardList.value) : false,
)
function pushDetailToReview() {
  if (!detail.value) return
  const res = pushHanziToReview(detail.value, cardList.value)
  if (res.added) flashcards.save(res.cards)
  cardVersion.value++
}

function pickMode(m: Mode) {
  mode.value = m
  openChar.value = ''
}
function applyBucket(key: string) {
  const r = BUCKETS[key]
  if (!r) return
  strokeMin.value = r[0]
  strokeMax.value = Math.min(r[1], cap.value)
}
function toggle(e: HanziEntry) {
  openChar.value = openChar.value === e.char ? '' : e.char
}
</script>

<style scoped>
.hz-panel { padding: var(--hf-s-lg); border-radius: var(--hf-r-md); background: var(--bg-card); border: 1px solid rgba(var(--accent-rgb), 0.08); }
.hz-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: var(--hf-s-md); }
.hz-title { font-size: var(--hf-f-base); letter-spacing: 2px; color: rgba(var(--accent-rgb), 0.85); }
.hz-count { font-size: var(--hf-f-xs); opacity: 0.85; }

.hz-modes { display: flex; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-md); flex-wrap: wrap; }
.hz-mode {
  display: inline-flex;
  align-items: center;
  justify-content: center;
   padding: var(--hf-s-xxs) var(--hf-s-md); border-radius: var(--hf-r-pill); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.14); background: transparent; color: inherit; font-size: var(--hf-f-xs); cursor: pointer; 
  min-height: var(--hf-ctrl-mini);
}
.hz-mode.on { background: rgba(var(--accent-rgb), 0.22); border-color: rgba(var(--accent-rgb), 0.85); }

.hz-inputbox { margin-bottom: var(--hf-s-md); }
.hz-input { width: 100%; padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-md); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.12); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04); color: inherit; font-size: var(--hf-f-sm); }

.hz-ox { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-md); }
.hz-o { padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-pill); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1); background: transparent; color: inherit; font-size: var(--hf-f-sm); cursor: pointer; }
.hz-o.on { background: rgba(var(--accent-rgb), 0.2); border-color: rgba(var(--accent-rgb), 0.85); }
.hz-o-c { font-size: var(--hf-f-micro); opacity: 0.5; margin-left: var(--hf-s-xxs); }

.hz-stroke { margin-bottom: var(--hf-s-md); }
.hz-hist { display: flex; align-items: flex-end; gap: var(--hf-s-xxs); height: 44px; margin-bottom: var(--hf-s-sm); padding: 0 var(--hf-s-xxs); }
.hz-bar { flex: 1; min-width: 2px; background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.12); border-radius: var(--hf-r-hair) var(--hf-r-hair) 0 0; transition: background var(--hf-motion-sm) var(--hf-ease-base); }
.hz-bar.on { background: rgba(var(--accent-rgb), 0.55); }
.hz-range { display: flex; align-items: center; gap: var(--hf-s-sm); margin: var(--hf-s-xs) 0; }
.hz-range-lab { font-size: var(--hf-f-xs); opacity: 0.7; min-width: 56px; }
.hz-slider { flex: 1; accent-color: var(--accent); }
.hz-stroke-count { font-size: var(--hf-f-xs); opacity: 0.5; margin: var(--hf-s-xs) 0 0; }

.hz-groups { display: flex; flex-direction: column; gap: var(--hf-s-md); }
.hz-group-head { display: flex; align-items: baseline; gap: var(--hf-s-sm); margin: 0 0 var(--hf-s-xs); }
.hz-group-py { font-size: var(--hf-f-base); color: rgba(var(--accent-rgb), 0.95); letter-spacing: 1px; }
.hz-group-c { font-size: var(--hf-f-micro); opacity: 0.5; letter-spacing: 0; }
/* 拼音组内卡片：按钮态、单行紧凑，聚焦/选中态明确 */
.hz-card-btn { width: 100%; text-align: left; font: inherit; color: inherit; }
.hz-card-btn .hz-info { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.hz-card-btn.on { border-color: rgba(var(--accent-rgb), 0.85); background: rgba(var(--accent-rgb), 0.1); }
/* 单字组视觉减重，避免前缀查询时一堆单字组刷屏 */
.hz-card-btn.solo { padding: var(--hf-s-xs) var(--hf-s-sm); }
.hz-card-btn.solo .hz-char { font-size: var(--hf-f-xl); width: 34px; }

.hz-results { display: flex; flex-direction: column; gap: var(--hf-s-sm); max-height: 320px; overflow: auto; }
.hz-card { display: flex; align-items: center; gap: var(--hf-s-md); padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-md); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.07); background: var(--bg-surface); cursor: pointer; }
.hz-card:hover { background: rgba(var(--accent-rgb), 0.08); }
.hz-card:active { transform: translateY(1px); }
.hz-char { font-size: var(--hf-f-3xl); color: #e8dcc8; width: 44px; text-align: center; flex-shrink: 0; }
.hz-info { flex: 1; display: flex; flex-direction: column; gap: var(--hf-s-xxs); min-width: 0; }
.hz-pinyin { font-size: var(--hf-f-sm); color: rgba(var(--accent-rgb), 0.85); }
.hz-meta { font-size: var(--hf-f-xs); opacity: 0.5; }
.hz-meaning { font-size: var(--hf-f-xs); opacity: 0.7; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hz-expand { opacity: 0.4; }
.hz-empty { font-size: var(--hf-f-xs); opacity: 0.5; padding: var(--hf-s-sm) 0; }

.hz-detail { margin-top: var(--hf-s-md); padding: var(--hf-s-md); border-radius: var(--hf-r-md); border: 1px solid rgba(var(--accent-rgb), 0.15); background: rgba(var(--accent-rgb), 0.05); }
.hz-detail-head { display: flex; align-items: baseline; justify-content: space-between; gap: var(--hf-s-md); flex-wrap: wrap; }
.hz-detail-char { font-size: var(--hf-f-4xl); color: #e8dcc8; margin: 0; }
.hz-detail-py { font-size: var(--hf-f-base); color: rgba(var(--accent-rgb), 0.85); margin-left: var(--hf-s-sm); }
.hz-review-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.hz-review-btn:disabled { opacity: 0.5; cursor: default; }
.hz-sources-toggle {
  margin-top: var(--hf-s-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border: 1px solid var(--border);
  border-radius: var(--hf-r-xs);
  background: transparent;
  color: var(--text-medium);
  font-size: var(--hf-f-xxs);
  font-family: inherit;
  cursor: pointer;
}
.hz-sources-toggle:hover { border-color: var(--accent); color: var(--text-high); }
.hz-detail-line { margin: var(--hf-s-xs) 0; font-size: var(--hf-f-sm); line-height: 1.8; opacity: 0.8; }
/* W2 dictionary 路由浅底对比度收编（深底 base 逐字节不变）。
   hz-count 是 opacity 稀释型：α.95 文字 × 父 opacity.45 ⇒ opTotal.45 仅 2.65；
   浅底给深墨 + opacity:.85，合成有效 α≈.77 实测 ~7:1。 */
[data-bg="light"] .hz-count { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.9); opacity: 0.85; }
</style>

<template>
  <section class="wroot hf-paper">
    <div class="hf-panel-head wroot-head">
      <span class="hf-panel-title wroot-title">🔍 词根词缀拆解</span>
      <span class="hf-panel-sub wroot-sub">不背单词 / 无痛单词 借鉴</span>
    </div>

    <!-- 输入 -->
    <div class="wroot-input-row">
      <input
        v-model="wordInput"
        class="wroot-input"
        placeholder="输入一个英文单词，如 transport…"
        @keyup.enter="analyze"
      />
      <button class="hf-btn" @click="analyze" :disabled="!wordInput.trim()">拆解</button>
    </div>

    <!-- 拆解结果 -->
    <div v-if="result" class="wroot-result">
      <div class="wroot-segments">
        <span
          v-for="(p, i) in result.parts"
          :key="i"
          class="wroot-seg"
          :class="`seg-${p.type}`"
          :title="`${p.text}：${p.meaning}`"
        >
          {{ p.text }}
        </span>
        <span v-if="result.residual" class="wroot-seg seg-unknown">{{ result.residual }}</span>
      </div>

      <!-- 部件释义 -->
      <div v-if="result.parts.length" class="wroot-legend">
        <div v-for="(p, i) in result.parts" :key="i" class="wroot-legend-row">
          <span class="wroot-legend-text" :class="`seg-${p.type}`">{{ p.text }}</span>
          <span class="wroot-legend-type">{{ typeLabel(p.type) }}</span>
          <span class="wroot-legend-mean">{{ p.meaning }}</span>
        </div>
      </div>

      <!-- 洞察 -->
      <ul v-if="insights.length" class="wroot-insights">
        <li v-for="(s, i) in insights" :key="i">{{ s }}</li>
      </ul>
    </div>

    <!-- 词根树：一个词根带出的一族词 -->
    <div class="wroot-tree">
      <div class="wroot-tree-head">
        <span class="wroot-tree-title">🌳 词根树</span>
        <span v-if="family" class="wroot-tree-sub">
          树干「{{ family.root.text }}」{{ family.root.meaning }} · 共 {{ family.total }} 词
        </span>
      </div>

      <div class="wroot-root-row">
        <button
          v-for="f in familyRoots"
          :key="f.root.text"
          type="button"
          class="wroot-root-chip"
          :class="{ active: family && family.root.text === f.root.text }"
          :title="`${f.root.meaning} · ${f.count} 词`"
          @click="pickRoot(f.root.text)"
        >{{ f.root.text }}<span class="wroot-root-count">{{ f.count }}</span></button>
      </div>

      <div v-if="family" class="wroot-branches">
        <div class="wroot-trunk">
          <span class="wroot-trunk-text">{{ family.root.text }}</span>
          <span class="wroot-trunk-mean">{{ family.root.meaning }}</span>
        </div>
        <div v-for="g in familyGroups" :key="g.key" class="wroot-branch">
          <span class="wroot-branch-label">{{ g.label }} · {{ g.words.length }}</span>
          <div class="wroot-branch-words">
            <button
              v-for="w in g.words"
              :key="w.word"
              type="button"
              class="wroot-word"
              :title="wordTitle(w)"
              @click="openWord(w.word)"
            >
              <span v-for="(p, i) in w.parts" :key="i" class="wroot-word-seg" :class="`seg-${p.type}`">{{ p.text }}</span>
            </button>
          </div>
        </div>
      </div>
      <p v-else class="wroot-tree-empty">输入一个单词，或点上面的词根，看它带出的同族词。</p>
    </div>

    <!-- 常用词根速查 -->
    <details class="wroot-ref">
      <summary>常用词根速查</summary>
      <div class="wroot-ref-grid">
        <div v-for="r in commonRoots" :key="r.text" class="wroot-ref-item">
          <span class="wroot-ref-text">{{ r.text }}</span>
          <span class="wroot-ref-mean">{{ r.meaning }}</span>
        </div>
      </div>
    </details>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import {
  decomposeWord,
  wordRootInsights,
  buildRootFamily,
  findRootOf,
  listRootFamilies,
} from '../modules/wisdom/word-roots'
import type { DecomposedWord, WordPartType, IRootFamily, IFamilyWord } from '../modules/wisdom/word-roots'

const wordInput = ref('')
const result = ref<DecomposedWord | null>(null)
const insights = ref<string[]>([])

/** 手动点选的词根（null 时跟随当前拆解结果） */
const pickedRoot = ref<string | null>(null)

/** 当前拆解出的词根 */
const currentRoot = computed(() => {
  if (!result.value) return null
  return findRootOf(result.value.word)?.text ?? null
})

/** 树上显示哪个词根：手动点选优先，否则跟当前拆解 */
const treeRoot = computed(() => pickedRoot.value ?? currentRoot.value)

/** 能成族的词根入口（内置种子池，≥2 词） */
const familyRoots = computed(() => listRootFamilies().slice(0, 12))

const family = computed<IRootFamily | null>(() => {
  const root = treeRoot.value
  if (!root) return null
  return buildRootFamily(root)
})

const familyGroups = computed(() => {
  const f = family.value
  if (!f) return []
  return [
    { key: 'prefixed', label: '加前缀', words: f.prefixed },
    { key: 'suffixed', label: '加后缀', words: f.suffixed },
    { key: 'both', label: '前缀 + 后缀', words: f.both },
    { key: 'base', label: '词根本身', words: f.base },
  ].filter((g) => g.words.length > 0)
})

function analyze() {
  const w = wordInput.value.trim()
  if (!w) return
  pickedRoot.value = null
  result.value = decomposeWord(w)
  insights.value = wordRootInsights(w)
}

function pickRoot(text: string) {
  pickedRoot.value = text
}

/** 点树上的词：把词填回输入框并重新拆解（同时回到跟随模式） */
function openWord(word: string) {
  wordInput.value = word
  pickedRoot.value = null
  result.value = decomposeWord(word)
  insights.value = wordRootInsights(word)
}

function wordTitle(w: IFamilyWord) {
  return w.parts.map((p) => `${p.text}（${p.meaning}）`).join(' + ')
}

function typeLabel(t: WordPartType) {
  return t === 'prefix' ? '前缀' : t === 'root' ? '词根' : '后缀'
}

const commonRoots = [
  { text: 'dict', meaning: '说' },
  { text: 'duc/duct', meaning: '引导' },
  { text: 'graph', meaning: '写，画' },
  { text: 'ject', meaning: '投掷' },
  { text: 'log', meaning: '话语，学问' },
  { text: 'mit/miss', meaning: '送' },
  { text: 'path', meaning: '感情，疾病' },
  { text: 'port', meaning: '搬运' },
  { text: 'scrib/script', meaning: '写' },
  { text: 'spec/spect', meaning: '看' },
  { text: 'struct', meaning: '建造' },
  { text: 'tract', meaning: '拉，拖' },
  { text: 'ven/vent', meaning: '来' },
  { text: 'vid/vis', meaning: '看' },
  { text: 'voc/vok', meaning: '呼唤' },
  { text: 'chron', meaning: '时间' },
  { text: 'cred', meaning: '相信' },
  { text: 'geo', meaning: '地球' },
  { text: 'bio', meaning: '生命' },
  { text: 'phon', meaning: '声音' },
]
</script>

<style scoped>
.wroot {
  position: relative;
  z-index: var(--hf-z-raised);
  margin-bottom: var(--hf-s-2xl);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: 20px;
  background: rgba(250, 247, 240, 0.97);
  border: 1px solid rgba(47, 42, 36, 0.1);
  box-shadow: 0 10px 30px rgba(47, 42, 36, 0.16), 0 1px 0 rgba(255, 255, 255, 0.8) inset;
  color: #2f2a24;
}
.wroot-head { margin-bottom: var(--hf-s-md); }
.wroot-title { font-size: var(--hf-f-sm); letter-spacing: 2px; color: var(--text-high); display: block; }
.wroot-sub { font-size: var(--hf-f-xs); color: var(--text-faint); }

.wroot-input-row { display: flex; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); }
.wroot-input {
  flex: 1;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: 10px;
  border: 1px solid rgba(47, 42, 36, 0.14);
  background: #fffdf9;
  color: #2f2a24;
  font-size: var(--hf-f-sm);
  font-family: inherit;
  outline: none;
}
.wroot-input:focus { border-color: rgba(196, 106, 90, 0.5); }
.wroot-input::placeholder { color: rgba(47, 42, 36, 0.42); }
.wroot-btn {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: 10px;
  border: 1px solid rgba(196, 106, 90, 0.3);
  background: rgba(196, 106, 90, 0.1);
  color: #a34c3e;
  font-size: var(--hf-f-xs);
  font-family: inherit;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.wroot-btn:hover:not(:disabled) { background: rgba(196, 106, 90, 0.18); }
.wroot-btn:disabled { opacity: 0.3; cursor: not-allowed; }

/* 拆解结果 */
.wroot-result { margin-bottom: var(--hf-s-md); }
.wroot-segments {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-md);
}
.wroot-seg {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: default;
}
.seg-prefix { background: rgba(75, 127, 168, 0.12); color: #2f5d8a; border: 1px solid rgba(75, 127, 168, 0.26); }
.seg-root { background: rgba(31, 122, 86, 0.1); color: #1f7a56; border: 1px solid rgba(31, 122, 86, 0.26); }
.seg-suffix { background: rgba(140, 96, 20, 0.1); color: #8a5a00; border: 1px solid rgba(140, 96, 20, 0.24); }
.seg-unknown { background: rgba(47, 42, 36, 0.05); color: #7a6e60; border: 1px dashed rgba(47, 42, 36, 0.24); }

.wroot-legend { display: flex; flex-direction: column; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-sm); }
.wroot-legend-row { display: flex; align-items: baseline; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); }
.wroot-legend-text { flex: 0 0 70px; padding: var(--hf-s-xxs) var(--hf-s-xs); border-radius: var(--hf-r-xs); text-align: center; }
.wroot-legend-type { flex: 0 0 36px; color: var(--text-faint); }
.wroot-legend-mean { color: var(--text-dim); }

.wroot-insights { margin: 0; padding-left: var(--hf-s-lg); }
.wroot-insights li { font-size: var(--hf-f-xs); color: var(--text-dim); line-height: 1.7; margin-bottom: var(--hf-s-xxs); }

/* 速查 */
.wroot-ref { margin-top: var(--hf-s-xs); }
.wroot-ref summary {
  font-size: var(--hf-f-xs);
  color: var(--text-dim);
  cursor: pointer;
  user-select: none;
}
.wroot-ref-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-sm);
}
.wroot-ref-item {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: rgba(47, 42, 36, 0.04);
  font-size: var(--hf-f-micro);
}
.wroot-ref-text { color: #1f7a56; }
.wroot-ref-mean { color: var(--text-faint); }

/* 词根树 */
.wroot-tree { margin: 0 0 var(--hf-s-md); }
.wroot-tree-head { display: flex; align-items: baseline; gap: var(--hf-s-sm); flex-wrap: wrap; margin-bottom: var(--hf-s-sm); }
.wroot-tree-title { font-size: var(--hf-f-xs); color: var(--text-high); letter-spacing: 1px; }
.wroot-tree-sub { font-size: var(--hf-f-micro); color: var(--text-faint); }
.wroot-root-row { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-sm); }
.wroot-root-chip {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: 8px;
  border: 1px solid rgba(31, 122, 86, 0.22);
  background: rgba(31, 122, 86, 0.06);
  color: #1f7a56;
  font-size: var(--hf-f-micro);
  font-family: inherit;
  cursor: pointer;
}
.wroot-root-chip.active { background: rgba(31, 122, 86, 0.16); border-color: rgba(31, 122, 86, 0.5); }
.wroot-root-count { color: var(--text-faint); font-size: var(--hf-f-micro); }
.wroot-branches { position: relative; padding-left: var(--hf-s-md); }
.wroot-branches::before {
  content: '';
  position: absolute;
  left: 6px;
  top: 12px;
  bottom: 12px;
  width: 1px;
  background: rgba(31, 122, 86, 0.24);
}
.wroot-trunk {
  display: inline-flex;
  align-items: baseline;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: 10px;
  border: 1px solid rgba(31, 122, 86, 0.34);
  background: rgba(31, 122, 86, 0.09);
}
.wroot-trunk-text { font-size: var(--hf-f-sm); color: #1f7a56; letter-spacing: 1px; font-weight: 600; }
.wroot-trunk-mean { font-size: var(--hf-f-micro); color: var(--text-dim); }
.wroot-branch { position: relative; margin-bottom: var(--hf-s-sm); }
.wroot-branch::before {
  content: '';
  position: absolute;
  left: calc(-1 * var(--hf-s-md) + 6px);
  top: 9px;
  width: var(--hf-s-xs);
  height: 1px;
  background: rgba(31, 122, 86, 0.24);
}
.wroot-branch-label { display: block; font-size: var(--hf-f-micro); color: var(--text-faint); margin-bottom: var(--hf-s-xxs); }
.wroot-branch-words { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); }
.wroot-word {
  display: inline-flex;
  align-items: baseline;
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: 8px;
  border: 1px solid rgba(47, 42, 36, 0.12);
  background: #fffdf9;
  font-size: var(--hf-f-micro);
  font-family: inherit;
  cursor: pointer;
}
.wroot-word:hover { border-color: rgba(196, 106, 90, 0.45); background: #fff; }
.wroot-word-seg { padding: 0 1px; border-radius: 2px; background: transparent; border: none; }
.wroot-tree-empty { margin: 0; font-size: var(--hf-f-micro); color: var(--text-faint); }
</style>

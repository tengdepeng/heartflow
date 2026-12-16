<template>
  <section class="wroot">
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
import { ref } from 'vue'
import { decomposeWord, wordRootInsights } from '../modules/wisdom/word-roots'
import type { DecomposedWord, WordPartType } from '../modules/wisdom/word-roots'

const wordInput = ref('')
const result = ref<DecomposedWord | null>(null)
const insights = ref<string[]>([])

function analyze() {
  const w = wordInput.value.trim()
  if (!w) return
  result.value = decomposeWord(w)
  insights.value = wordRootInsights(w)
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
  border-radius: var(--hf-r-lg);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
}
.wroot-head { margin-bottom: var(--hf-s-md); }
.wroot-title { font-size: var(--hf-f-sm); letter-spacing: 2px; color: var(--text-high); display: block; }
.wroot-sub { font-size: var(--hf-f-xs); color: var(--text-faint); }

.wroot-input-row { display: flex; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); }
.wroot-input {
  flex: 1;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  background: var(--hf-overlay-black-7);
  color: rgba(var(--text-primary-rgb), 0.85);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  outline: none;
}
.wroot-input:focus { border-color: rgba(var(--accent-rgb), 0.35); }
.wroot-btn {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  white-space: nowrap;
}
.wroot-btn:hover:not(:disabled) { background: rgba(var(--accent-rgb), 0.18); }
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
.seg-prefix { background: rgba(96, 165, 250, 0.15); color: #93c5fd; border: 1px solid rgba(96, 165, 250, 0.25); }
.seg-root { background: rgba(var(--success-rgb), 0.15); color: #6ee7b7; border: 1px solid rgba(var(--success-rgb), 0.25); }
.seg-suffix { background: rgba(251, 191, 36, 0.15); color: #fcd34d; border: 1px solid rgba(251, 191, 36, 0.25); }
.seg-unknown { background: rgba(148, 163, 184, 0.12); color: #94a3b8; border: 1px dashed rgba(148, 163, 184, 0.3); }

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
  background: var(--hf-overlay-black-4);
  font-size: var(--hf-f-micro);
}
.wroot-ref-text { color: #6ee7b7; }
.wroot-ref-mean { color: var(--text-faint); }
</style>

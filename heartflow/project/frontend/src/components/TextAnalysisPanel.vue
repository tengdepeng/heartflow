<template>
  <section class="ta-panel" aria-label="文字分析">
    <div class="hf-panel-head ta-panel-head">
      <span class="hf-panel-title ta-panel-title">🔍 文字分析</span>
      <span class="hf-panel-sub ta-panel-sub">词频 · 情绪 · 节奏 · 风格</span>
    </div>

    <div class="ta-block">
      <textarea v-model="text" class="ta-textarea" placeholder="粘贴一段文字，分析词频、情绪、节奏与写作风格…" rows="4"></textarea>
      <button class="hf-btn hf-btn--primary" :disabled="!text.trim()" @click="analyze">分析</button>
    </div>

    <template v-if="analysis">
      <div class="ta-block">
        <span class="ta-block-label">词频 · Top 15</span>
        <div class="ta-freq">
          <span v-for="w in analysis.wordFreq.slice(0, 15)" :key="w.word" class="ta-freq-chip">
            {{ w.word }} <b>{{ w.count }}</b>
          </span>
        </div>
      </div>

      <div class="ta-block">
        <span class="ta-block-label">情绪基调 · {{ analysis.mood }}</span>
        <div class="ta-rhythm">
          <span
            v-for="(seg, i) in analysis.rhythm"
            :key="i"
            class="ta-rhythm-seg"
            :class="`pace-${seg.pace}`"
            :title="seg.segment"
          >{{ seg.segment }}</span>
        </div>
        <p class="ta-meta">平均句长 {{ analysis.avgSentenceLength }} 字 · 平均间距 {{ analysis.avgSpacing }}</p>
      </div>
    </template>

    <template v-if="style">
      <div class="ta-block">
        <span class="ta-block-label">写作风格 · {{ STYLE_META[style.style].label }}</span>
        <div class="ta-style-grid">
          <div class="ta-style-item">
            <span class="ta-style-num">{{ Math.round(style.styleScore * 100) }}%</span>
            <span class="ta-style-label">风格得分</span>
          </div>
          <div class="ta-style-item">
            <span class="ta-style-num">{{ Math.round(style.vocabularyRichness * 100) }}%</span>
            <span class="ta-style-label">词汇丰富度</span>
          </div>
          <div class="ta-style-item">
            <span class="ta-style-num">{{ style.avgSentenceLength }}</span>
            <span class="ta-style-label">平均句长</span>
          </div>
          <div class="ta-style-item">
            <span class="ta-style-num">{{ Math.round(style.sentenceVariation * 100) }}%</span>
            <span class="ta-style-label">句长变化</span>
          </div>
          <div class="ta-style-item">
            <span class="ta-style-num">{{ SENTIMENT_META[style.sentiment].label }}</span>
            <span class="ta-style-label">情感倾向</span>
          </div>
        </div>
        <ul v-if="style.suggestions.length" class="ta-suggestions">
          <li v-for="(s, i) in style.suggestions" :key="i">{{ s }}</li>
        </ul>
      </div>
    </template>

    <p v-if="!analysis && !style" class="ta-hint">输入文字并点击「分析」，查看词频、情绪、节奏与风格洞察。</p>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useTextAnalysisEngine, useStyleAnalysis } from '../modules/word-mirror/text-analysis'
import type { StyleAnalysis } from '../modules/word-mirror/text-analysis'
import type { TextAnalysis, WordEntry } from '../modules/word-mirror/types'

const props = defineProps<{ words: WordEntry[] }>()

const STYLE_META: Record<StyleAnalysis['style'], { label: string }> = {
  narrative: { label: '叙事' },
  descriptive: { label: '描写' },
  argumentative: { label: '议论' },
  lyrical: { label: '抒情' },
  conversational: { label: '口语' },
  technical: { label: '技术' },
}

const SENTIMENT_META: Record<StyleAnalysis['sentiment'], { label: string }> = {
  positive: { label: '积极' },
  neutral: { label: '中性' },
  negative: { label: '消极' },
}

const engine = useTextAnalysisEngine()
const styleEngine = useStyleAnalysis()

const text = ref('')
const analysis = ref<TextAnalysis | null>(null)
const style = ref<StyleAnalysis | null>(null)

function analyze() {
  const knownWords = props.words
  analysis.value = engine.analyze(text.value, knownWords)
  style.value = styleEngine.analyzeStyle(text.value, knownWords)
}
</script>

<style scoped>
.ta-panel {
  background: linear-gradient(135deg, rgba(60, 70, 90, 0.35), rgba(40, 48, 64, 0.25));
  border: 1px solid rgba(140, 160, 190, 0.18);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg);
  margin: var(--hf-s-md) 0;
}
.ta-panel-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.ta-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
}
.ta-panel-sub {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-138-151-173-rgb));
}
.ta-block { margin-bottom: var(--hf-s-md); }
.ta-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-138-151-173-rgb));
  margin-bottom: var(--hf-s-sm);
}
.ta-textarea {
  width: 100%;
  box-sizing: border-box;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.2);
  background: rgba(20, 26, 38, 0.6);
  color: #c6d0e0;
  font-size: var(--hf-f-sm);
  resize: vertical;
  margin-bottom: var(--hf-s-sm);
}
.ta-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.25);
  background: transparent;
  color: rgb(var(--hf-ink-azure-170-182-201-rgb));
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.ta-btn-primary {
  background: rgba(var(--accent-rgb), .2);
  border-color: rgba(var(--accent-rgb), .5);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
}
.ta-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.ta-freq {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}
.ta-freq-chip {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-170-182-201-rgb));
  background: rgba(120, 150, 200, 0.1);
  border: 1px solid rgba(140, 160, 190, 0.15);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
}
.ta-freq-chip b {
  color: #9fc4e8;
  margin-left: var(--hf-s-xs);
}
.ta-rhythm {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}
.ta-rhythm-seg {
  font-size: var(--hf-f-xs);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
}
.ta-rhythm-seg.pace-fast { background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.2); color: #d98c7a; }
.ta-rhythm-seg.pace-normal { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2); color: #a8b89a; }
.ta-rhythm-seg.pace-slow { background: rgba(107, 159, 196, 0.2); color: #9fc4e8; }
.ta-meta {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-122-135-156-rgb));
  margin: var(--hf-s-sm) 0 0;
}
.ta-style-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(90px, 1fr));
  gap: var(--hf-s-sm);
}
.ta-style-item {
  background: rgba(20, 26, 38, 0.45);
  border: 1px solid rgba(140, 160, 190, 0.12);
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-sm);
  text-align: center;
}
.ta-style-num {
  display: block;
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
}
.ta-style-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-138-151-173-rgb));
  margin-top: var(--hf-s-xxs);
}
.ta-suggestions {
  margin: var(--hf-s-sm) 0 0;
  padding-left: var(--hf-s-lg);
}
.ta-suggestions li {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-170-182-201-rgb));
  margin-bottom: var(--hf-s-xs);
}
.ta-hint {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-122-135-156-rgb));
  margin: var(--hf-s-sm) 0 0;
}
</style>

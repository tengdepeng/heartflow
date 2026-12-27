<template>
  <div class="get" data-test="glyph-timeline">
    <header class="get-head">
      <span class="get-title">字源字形演变</span>
      <span class="get-badge">{{ hasData ? '本地示意字形' : '文字简述' }}</span>
    </header>
    <div class="get-track" :class="{ 'get-track--fallback': !hasData }">
      <div v-for="(s, i) in stages" :key="s.stage" class="get-step" :data-test="`glyph-stage-${s.stage}`">
        <div class="get-glyph">
          <svg v-if="s.paths.length" viewBox="0 0 100 100" class="get-svg" aria-hidden="true">
            <path v-for="(d, j) in s.paths" :key="j" :d="d" fill="none"
              stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          <span v-else class="get-empty">{{ i === 0 ? char : '—' }}</span>
        </div>
        <div class="get-label">{{ s.label }} <small>{{ s.era }}</small></div>
        <p class="get-note">{{ s.note }}</p>
        <span v-if="i < stages.length - 1" class="get-arrow" aria-hidden="true">→</span>
      </div>
    </div>
    <p class="get-disclaimer">{{ hasData ? '示意轮廓用于呈现演变脉络，非古文字考据摹本；全程本地，无联网。' : '该字暂无本地字形轮廓，回退至字源文字简述。' }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { buildGlyphTimeline, hasGlyphEvolution } from '../modules/hanzi/glyph-evolution'

const props = defineProps<{ char: string; etymology?: string }>()
const hasData = computed(() => hasGlyphEvolution(props.char))
const stages = computed(() => buildGlyphTimeline(props.char, props.etymology))
</script>

<style scoped>
.get { margin-top: var(--hf-s-sm); padding: var(--hf-s-sm); border-top: 1px solid rgba(var(--accent-rgb), 0.15); }
.get-head { display: flex; align-items: center; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-xs); }
.get-title { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); opacity: 0.9; }
.get-badge { font-size: var(--hf-f-micro); padding: 1px 6px; border-radius: 999px; background: rgba(var(--accent-rgb), 0.14); opacity: 0.85; }
.get-track { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: var(--hf-s-xs); }
.get-step { position: relative; display: flex; flex-direction: column; align-items: center; text-align: center; min-width: 0; }
.get-glyph { width: 100%; aspect-ratio: 1; max-width: 72px; display: grid; place-items: center; border: 1px solid rgba(var(--accent-rgb), 0.18); border-radius: var(--hf-r-sm); color: rgba(var(--accent-rgb), 0.95); }
.get-svg { width: 82%; height: 82%; }
.get-empty { font-size: var(--hf-f-xl); opacity: 0.7; }
.get-label { font-size: var(--hf-f-micro); margin-top: 4px; white-space: nowrap; }
.get-label small { opacity: 0.55; }
.get-note { font-size: var(--hf-f-micro); line-height: 1.4; opacity: 0.6; margin: 2px 0 0; }
.get-arrow { position: absolute; right: calc(var(--hf-s-xs) * -1 - 2px); top: 34%; opacity: 0.4; font-size: 0.75rem; }
.get-track--fallback .get-glyph { border-style: dashed; }
.get-disclaimer { margin: var(--hf-s-xs) 0 0; font-size: var(--hf-f-micro); opacity: 0.55; line-height: 1.5; }
@media (max-width: 640px) {
  .get-track { grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 2px; }
  .get-note { display: none; }
  .get-arrow { display: none; }
}
</style>

<template>
  <section class="msp" aria-label="本地释义来源对照" data-test="meaning-sources-panel">
    <div class="msp-head">
      <span class="msp-title">释义来源对照</span>
      <span class="msp-note">仅并列本地已有来源，不联网抓取、不虚构词典</span>
    </div>
    <div class="msp-grid" data-test="msp-grid">
      <div v-for="s in sources" :key="s.id" class="msp-card" :data-test="'msp-' + s.id">
        <span class="msp-label">{{ s.label }}</span>
        <p class="msp-text">{{ s.text }}</p>
      </div>
    </div>
    <p v-if="sources.length < 2" class="msp-fallback">该字本地仅收录单一来源，已按原样呈现。</p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { buildMeaningSources } from '../modules/hanzi/meaning-sources'
import type { HanziEntry } from '../modules/hanzi/hanzi-data'

const props = defineProps<{ entry: HanziEntry }>()
const sources = computed(() => buildMeaningSources(props.entry))
</script>

<style scoped>
.msp { margin-top: var(--hf-s-md); }
.msp-head { display: flex; align-items: baseline; gap: var(--hf-s-sm); flex-wrap: wrap; }
.msp-title { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); color: var(--text-high); }
.msp-note { font-size: var(--hf-f-xxs); color: var(--text-dim); }
.msp-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-sm);
}
.msp-card {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border: 1px solid var(--border);
  border-radius: var(--hf-r-sm);
  background: var(--bg-surface);
}
.msp-label {
  display: inline-block;
  font-size: var(--hf-f-xxs);
  padding: 0 var(--hf-s-xs);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--text-high);
}
.msp-text {
  margin: var(--hf-s-xs) 0 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-medium);
}
.msp-fallback { margin: var(--hf-s-xs) 0 0; font-size: var(--hf-f-xxs); color: var(--text-dim); }
</style>

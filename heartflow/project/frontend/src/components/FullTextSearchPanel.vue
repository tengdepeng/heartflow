<template>
  <section class="fts-panel" aria-label="全文搜索">
    <div class="hf-panel-head fts-panel-head">
      <span class="hf-panel-title fts-panel-title">🔍 全文搜索</span>
      <span class="hf-panel-sub fts-panel-sub">倒排索引 · 模糊匹配 · 高亮</span>
    </div>

    <!-- 搜索框 -->
    <div class="fts-block">
      <div class="fts-row">
        <input v-model="query" class="fts-input" placeholder="搜索时间线内容…" @keyup.enter="doSearch" />
        <button class="hf-btn hf-btn--primary" :disabled="!query.trim()" @click="doSearch">搜索</button>
      </div>
      <p v-if="searchIndex" class="fts-index-note">已索引 {{ searchIndex.entryCount }} 条 · {{ Object.keys(searchIndex.wordToIds).length }} 个词</p>
    </div>

    <!-- 结果 -->
    <div v-if="results.length" class="fts-block">
      <span class="fts-block-label">搜索结果（{{ results.length }}）</span>
      <div v-for="r in results" :key="r.entry.indexId" class="fts-result">
        <div class="fts-result-head">
          <span class="fts-result-type">{{ typeLabel(r.entry.type) }}</span>
          <span class="fts-result-score">{{ r.score.toFixed(2) }} 分</span>
        </div>
        <p class="fts-result-snippet">{{ r.entry.summary.snippet || '（无摘要）' }}</p>
        <p v-if="r.highlights.length" class="fts-result-highlight">
          <span v-for="(h, i) in r.highlights" :key="i" class="fts-highlight">{{ h }}</span>
        </p>
        <div class="fts-result-meta">
          <span>{{ r.entry.roomSource }}</span>
          <span>{{ formatTime(r.entry.timestamp) }}</span>
          <span v-if="r.matchedFields.length">命中：{{ r.matchedFields.join('、') }}</span>
        </div>
      </div>
    </div>

    <p v-else-if="searched" class="fts-hint">没有找到匹配「{{ query }}」的条目。</p>
    <p v-else-if="props.entries.length === 0" class="fts-hint">暂无索引条目可搜索。</p>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useFullTextSearch } from '../modules/timeline-index/aggregation'
import type { SearchResult } from '../modules/timeline-index/aggregation'
import type { IndexEntry } from '../modules/timeline-index'

const props = defineProps<{ entries: IndexEntry[] }>()

const searchApi = useFullTextSearch(() => props.entries)
const query = ref('')
const results = ref<SearchResult[]>([])
const searched = ref(false)

const searchIndex = searchApi.searchIndex

function doSearch() {
  const q = query.value.trim()
  if (!q) return
  results.value = searchApi.search(q, props.entries)
  searched.value = true
}

function typeLabel(type: string): string {
  const map: Record<string, string> = {
    crystal: '💎 结晶', note: '📝 笔记', emotion: '🌷 情绪',
    session: '⏱ 专注', anchor: '⚓ 心锚', output: '📤 输出',
  }
  return map[type] || type
}

function formatTime(iso: string) {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
</script>

<style scoped>
.fts-panel {
  border: 1px solid rgba(139, 155, 122, 0.25);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  background: rgba(20, 24, 20, 0.35);
  margin-top: var(--hf-s-lg);
}
.fts-panel-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.fts-panel-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
}
.fts-panel-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.55);
}
.fts-block {
  margin-bottom: var(--hf-s-md);
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid rgba(139, 155, 122, 0.14);
}
.fts-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
  margin-bottom: var(--hf-s-sm);
  letter-spacing: 0.05em;
}
.fts-row {
  display: flex;
  gap: var(--hf-s-sm);
}
.fts-input {
  flex: 1;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(139, 155, 122, 0.3);
  background: rgba(10, 12, 10, 0.5);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
  font-size: var(--hf-f-sm);
}
.fts-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid transparent;
  font-size: var(--hf-f-sm);
  cursor: pointer;
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
  background: rgba(139, 155, 122, 0.2);
}
.fts-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.fts-btn-primary {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.35);
}
.fts-index-note {
  margin-top: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.45);
}
.fts-result {
  padding: var(--hf-s-sm) 0;
  border-bottom: 1px dashed rgba(139, 155, 122, 0.15);
}
.fts-result:last-child {
  border-bottom: none;
}
.fts-result-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.fts-result-type {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
}
.fts-result-score {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.8);
}
.fts-result-snippet {
  margin-top: var(--hf-s-xs);
  font-size: var(--hf-f-sm);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.8);
}
.fts-result-highlight {
  margin-top: var(--hf-s-xs);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.fts-highlight {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.85);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
}
.fts-result-meta {
  margin-top: var(--hf-s-xs);
  display: flex;
  gap: var(--hf-s-md);
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.4);
}
.fts-hint {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
}

/* W2 A4 第72批：与 AggregationPanel 同构中灰簇 —— 深底卡 rgba(20,24,20,0.35) 在浅底
   泄漏叠成 rgb(166,166,162)，卡上低 α 暖墨压中灰物理无解。浅底翻浅面 + 同卡前景逐一翻深墨；
   深底 base 一字不改（值守恒）。 */
[data-bg="light"] .fts-panel { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.92); }
[data-bg="light"] .fts-block { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.92); }
[data-bg="light"] .fts-input { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.92); }

[data-bg="light"] .fts-panel-title,
[data-bg="light"] .fts-panel-sub,
[data-bg="light"] .fts-block-label,
[data-bg="light"] .fts-input,
[data-bg="light"] .fts-btn,
[data-bg="light"] .fts-index-note,
[data-bg="light"] .fts-result-type,
[data-bg="light"] .fts-result-score,
[data-bg="light"] .fts-result-snippet,
[data-bg="light"] .fts-result-meta,
[data-bg="light"] .fts-hint { color: rgba(43, 38, 32, 0.82); }

/* 高亮语义保留但按浅面翻深棕（暖黄 #f0c040 压白仅约 1.6:1）。 */
[data-bg="light"] .fts-highlight { color: #8a5916; }
</style>

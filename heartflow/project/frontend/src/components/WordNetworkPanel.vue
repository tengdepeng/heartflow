<template>
  <section class="wnp" aria-label="词源与语义网络">
    <div class="hf-panel-head wnp-head">
      <span class="hf-panel-title wnp-title">🌐 词源与语义网络</span>
      <span class="hf-panel-sub wnp-sub">词源追溯 · 同根发现 · 语义关联</span>
    </div>

    <!-- 统计 -->
    <div class="wnp-stats">
      <div class="wnp-stat">
        <span class="wnp-stat-value">{{ dictionarySize }}</span>
        <span class="wnp-stat-label">词典规模</span>
      </div>
      <div class="wnp-stat">
        <span class="wnp-stat-value">{{ languageCount }}</span>
        <span class="wnp-stat-label">语言覆盖</span>
      </div>
      <div class="wnp-stat">
        <span class="wnp-stat-value">{{ networks.length }}</span>
        <span class="wnp-stat-label">已存网络</span>
      </div>
    </div>

    <!-- 词源查询 -->
    <div class="wnp-block">
      <div class="wnp-block-title">🔍 词源查询</div>
      <div class="wnp-row">
        <input v-model="queryWord" class="wnp-input" placeholder="输入一个字或词，如「心」" @keyup.enter="lookup" />
        <button class="hf-btn hf-btn--primary" :disabled="!queryWord.trim()" @click="lookup">查询</button>
      </div>
      <div v-if="etymologyResult" class="wnp-etymology">
        <div class="wnp-etymology-word">{{ etymologyResult.word }}</div>
        <div class="wnp-etymology-origin">{{ etymologyResult.origin }}</div>
        <div class="wnp-etymology-meta">语言 · {{ etymologyResult.language }}</div>
        <div v-if="etymologyResult.cognates.length" class="wnp-tags">
          <span class="wnp-tag">同源 · {{ etymologyResult.cognates.join('、') }}</span>
        </div>
        <div v-if="etymologyResult.components.length" class="wnp-tags">
          <span class="wnp-tag">构词 · {{ etymologyResult.components.join(' · ') }}</span>
        </div>
        <div v-if="rootRelatives.length" class="wnp-relatives">
          <span class="wnp-relatives-label">同根词</span>
          <div class="wnp-chips">
            <span v-for="r in rootRelatives" :key="r.word" class="wnp-chip">{{ r.word }}</span>
          </div>
        </div>
      </div>
      <div v-else-if="lookedUp" class="wnp-empty">未找到该词的词源。</div>
    </div>

    <!-- 词源搜索 -->
    <div class="wnp-block">
      <div class="wnp-block-title">🔎 词源搜索</div>
      <input v-model="searchQuery" class="wnp-input" placeholder="按字 / 词源 / 同源词 / 构词搜索" />
      <div v-if="searchResults.length" class="wnp-search-list">
        <div v-for="e in searchResults" :key="e.word" class="wnp-search-item">
          <span class="wnp-search-word">{{ e.word }}</span>
          <span class="wnp-search-origin">{{ e.origin }}</span>
        </div>
      </div>
      <div v-else-if="searchQuery" class="wnp-empty">无匹配结果。</div>
    </div>

    <!-- 词源建议 -->
    <div v-if="suggestions.length" class="wnp-block">
      <div class="wnp-block-title">💡 词源建议</div>
      <div v-for="s in suggestions" :key="s.word" class="wnp-suggestion">
        <span class="wnp-suggestion-word">{{ s.word }}</span>
        <span class="wnp-suggestion-origin">{{ s.suggestion.origin }}</span>
      </div>
    </div>

    <!-- 添加词源 -->
    <div class="wnp-block">
      <div class="wnp-block-title">➕ 添加词源</div>
      <div class="wnp-row">
        <input v-model="formWord" class="wnp-input" placeholder="字 / 词" />
        <input v-model="formOrigin" class="wnp-input" placeholder="词源解释" />
      </div>
      <div class="wnp-row">
        <input v-model="formLanguage" class="wnp-input" placeholder="语言（如 说文）" />
        <input v-model="formCognates" class="wnp-input" placeholder="同源词（逗号分隔）" />
      </div>
      <div class="wnp-row">
        <input v-model="formComponents" class="wnp-input" placeholder="构词（逗号分隔）" />
        <button class="hf-btn hf-btn--primary" :disabled="!canAdd" @click="addCustom">添加</button>
      </div>
    </div>

    <!-- 语义网络 -->
    <div class="wnp-block">
      <div class="wnp-block-title">🕸️ 语义网络</div>
      <div class="wnp-row">
        <input v-model="centerWord" class="wnp-input" placeholder="输入中心词，如「思考」" @keyup.enter="build" />
        <button class="hf-btn hf-btn--primary" :disabled="!centerWord.trim()" @click="build">构建</button>
      </div>
      <div v-if="builtNetwork" class="wnp-network">
        <div class="wnp-network-nodes">
          <span v-for="n in builtNetwork.nodes" :key="n" class="wnp-node">{{ n }}</span>
        </div>
        <div class="wnp-network-edges">
          <div v-for="(e, i) in builtNetwork.edges" :key="i" class="wnp-edge">{{ describeRelation(e) }}</div>
        </div>
        <button class="hf-btn" @click="saveBuilt">保存网络</button>
      </div>
    </div>

    <!-- 关联推荐 -->
    <div class="wnp-block">
      <div class="wnp-block-title">🧩 关联推荐</div>
      <div class="wnp-row">
        <input v-model="relWord" class="wnp-input" placeholder="输入词汇，如「专注」" @keyup.enter="suggest" />
        <button class="hf-btn hf-btn--primary" :disabled="!relWord.trim()" @click="suggest">推荐</button>
      </div>
      <div v-if="relatedSuggestions.length" class="wnp-suggest-list">
        <div v-for="(s, i) in relatedSuggestions" :key="i" class="wnp-suggest-item">
          <span class="wnp-suggest-word">{{ s.word }}</span>
          <span class="wnp-suggest-rel">{{ relationLabel(s.relation) }}</span>
          <span class="wnp-suggest-reason">{{ s.reason }}</span>
        </div>
      </div>
    </div>

    <!-- 已保存网络 -->
    <div v-if="networks.length" class="wnp-block">
      <div class="wnp-block-title">📚 已保存网络</div>
      <div v-for="n in networks" :key="n.center" class="wnp-saved">
        <span class="wnp-saved-center">{{ n.center }}</span>
        <span class="wnp-saved-meta">{{ n.nodes.length }} 节点 · {{ n.edges.length }} 边</span>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useEtymologyNetwork } from '../modules/word-mirror/etymology'
import { useSemanticNetwork } from '../modules/word-mirror/semantic-network'
import { SEMANTIC_RELATION_META } from '../modules/word-mirror/types'
import type { WordEntry, EtymologyNode, SemanticNetwork, SemanticRelation } from '../modules/word-mirror/types'

const props = defineProps<{
  words?: WordEntry[]
}>()

const {
  getEtymology,
  getRootRelatives,
  addEtymology,
  suggestEtymologies,
  getDictionarySize,
  getEtymologiesByLanguage,
  searchEtymologies,
} = useEtymologyNetwork()

const {
  networks,
  buildNetwork,
  describeRelation,
  suggestRelatedWords,
  saveNetwork,
} = useSemanticNetwork()

const wordPool = computed<WordEntry[]>(() => props.words ?? [])

// ---- 统计 ----
const dictionarySize = computed(() => getDictionarySize())
const languageCount = computed(() => Object.keys(getEtymologiesByLanguage()).length)

// ---- 词源查询 ----
const queryWord = ref('')
const etymologyResult = ref<EtymologyNode | null>(null)
const lookedUp = ref(false)
const rootRelatives = ref<EtymologyNode[]>([])

function lookup() {
  const q = queryWord.value.trim()
  if (!q) return
  etymologyResult.value = getEtymology(q)
  rootRelatives.value = getRootRelatives(q)
  lookedUp.value = true
}

// ---- 词源搜索 ----
const searchQuery = ref('')
const searchResults = computed(() => (searchQuery.value.trim() ? searchEtymologies(searchQuery.value.trim()) : []))

// ---- 词源建议 ----
const suggestions = computed(() => suggestEtymologies(wordPool.value))

// ---- 添加词源 ----
const formWord = ref('')
const formOrigin = ref('')
const formLanguage = ref('')
const formCognates = ref('')
const formComponents = ref('')
const canAdd = computed(() => Boolean(formWord.value.trim() && formOrigin.value.trim()))
function addCustom() {
  if (!canAdd.value) return
  addEtymology({
    word: formWord.value.trim(),
    origin: formOrigin.value.trim(),
    language: formLanguage.value.trim() || '未知',
    cognates: formCognates.value.split(/[,，]/).map((s) => s.trim()).filter(Boolean),
    components: formComponents.value.split(/[,，]/).map((s) => s.trim()).filter(Boolean),
  })
  formWord.value = ''
  formOrigin.value = ''
  formLanguage.value = ''
  formCognates.value = ''
  formComponents.value = ''
}

// ---- 语义网络 ----
const centerWord = ref('')
const builtNetwork = ref<SemanticNetwork | null>(null)
function build() {
  const c = centerWord.value.trim()
  if (!c) return
  builtNetwork.value = buildNetwork(c, wordPool.value)
}
function saveBuilt() {
  if (builtNetwork.value) saveNetwork(builtNetwork.value)
}

// ---- 关联推荐 ----
const relWord = ref('')
const relatedSuggestions = ref<{ word: string; relation: SemanticRelation; reason: string }[]>([])
function suggest() {
  const w = relWord.value.trim()
  if (!w) return
  relatedSuggestions.value = suggestRelatedWords(w, wordPool.value)
}
function relationLabel(r: SemanticRelation): string {
  return SEMANTIC_RELATION_META[r]?.label ?? r
}
</script>

<style scoped>
.wnp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-md);
  border: 1px solid var(--border-color, var(--hf-overlay-white-6));
  border-radius: var(--hf-r-md);
  background: var(--bg-panel, #1a1612);
}
.wnp-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
}
.wnp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.wnp-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.wnp-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-sm);
}
.wnp-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-1);
  border: 1px solid var(--border-color, var(--hf-overlay-white-4));
}
.wnp-stat-value {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-bold);
  color: var(--warning);
}
.wnp-stat-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.wnp-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.06);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.16);
}
.wnp-block-title {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.wnp-row {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
  align-items: center;
}
.wnp-input {
  flex: 1;
  min-width: 120px;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid var(--border-color, var(--hf-overlay-white-7));
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: var(--hf-f-xs);
  outline: none;
}
.wnp-input::placeholder {
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.wnp-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid var(--border-color, var(--hf-overlay-white-7));
  border-radius: var(--hf-r-md);
  background: transparent;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.wnp-btn:hover:not(:disabled) {
  border-color: var(--warning);
  color: var(--warning);
}
.wnp-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.wnp-btn--primary {
  border-color: var(--warning);
  color: var(--warning);
}
.wnp-etymology {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--border-color, var(--hf-overlay-white-6));
}
.wnp-etymology-word {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-bold);
  color: var(--warning);
}
.wnp-etymology-origin {
  font-size: var(--hf-f-sm);
  color: var(--text-primary);
}
.wnp-etymology-meta {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.wnp-tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}
.wnp-tag {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.12);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.25);
}
.wnp-relatives {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.wnp-relatives-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.wnp-chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}
.wnp-chip {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.1);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.3);
}
.wnp-search-list,
.wnp-suggest-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.wnp-search-item,
.wnp-suggestion,
.wnp-suggest-item {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-1);
  border: 1px solid var(--border-color, var(--hf-overlay-white-5));
}
.wnp-search-word,
.wnp-suggestion-word,
.wnp-suggest-word {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.wnp-search-origin,
.wnp-suggestion-origin {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.wnp-suggest-rel {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.1);
}
.wnp-suggest-reason {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.wnp-network {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.wnp-network-nodes {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}
.wnp-node {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  font-size: var(--hf-f-xs);
  color: var(--accent-text);
  background: rgba(107, 159, 196, 0.1);
  border: 1px solid rgba(107, 159, 196, 0.3);
}
.wnp-network-edges {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.wnp-edge {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.wnp-saved {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-1);
  border: 1px solid var(--border-color, var(--hf-overlay-white-5));
}
.wnp-saved-center {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.wnp-saved-meta {
  margin-left: auto;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.wnp-empty {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
</style>

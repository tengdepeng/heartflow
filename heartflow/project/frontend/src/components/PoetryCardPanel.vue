<script setup lang="ts">
import { ref, computed } from 'vue'
import {
  listPoems,
  poemById,
  searchPoems,
  poemsByDynasty,
  poemsByTag,
  dynasties,
  tags,
  poemOfTheDay,
  randomPoem,
  usePoetryFavorites,
  type Poem,
} from '../modules/wisdom/poetry'

const fav = usePoetryFavorites()
const favoriteIds = computed(() => fav.favoriteIds.value)

const currentPoem = ref<Poem>(poemOfTheDay())
const searchQuery = ref('')
const dynastyFilter = ref('')
const tagFilter = ref('')
const showDetail = ref(false)

const dynastyOptions = computed(() => dynasties())
const tagOptions = computed(() => tags())

const searchResults = computed(() => {
  let list = listPoems()
  if (dynastyFilter.value) list = poemsByDynasty(dynastyFilter.value)
  if (tagFilter.value) list = poemsByTag(tagFilter.value)
  if (searchQuery.value.trim()) list = searchPoems(searchQuery.value)
  return list
})

const favoritePoems = computed(() =>
  favoriteIds.value
    .map((id) => poemById(id))
    .filter((p): p is Poem => !!p),
)

function showToday() {
  currentPoem.value = poemOfTheDay()
  showDetail.value = false
}

function showRandom() {
  currentPoem.value = randomPoem()
  showDetail.value = false
}

function selectPoem(p: Poem) {
  currentPoem.value = p
  showDetail.value = false
}

function toggleFav(id: string) {
  fav.toggleFavorite(id)
}

function isFav(id: string): boolean {
  return fav.isFavorite(id)
}
</script>

<template>
  <section class="pcp-panel" data-enter aria-label="诗词卡片">
    <header class="hf-panel-head pcp-header">
      <h4 class="hf-panel-title pcp-title">📜 诗词卡片</h4>
      <p class="hf-panel-sub pcp-subtitle">今日一诗 · 检索 · 收藏</p>
    </header>

    <!-- 今日一诗 / 当前展示 -->
    <div class="pcp-today">
      <div class="pcp-today-head">
        <span class="pcp-today-label">今日一诗</span>
        <button class="hf-btn pcp-btn-mini" @click="showToday">今日</button>
        <button class="hf-btn pcp-btn-mini" @click="showRandom">随机一首</button>
      </div>
      <div class="pcp-poem-card">
        <div class="pcp-poem-head">
          <div class="pcp-poem-id">
            <span class="pcp-poem-title">{{ currentPoem.title }}</span>
            <span class="pcp-poem-meta">{{ currentPoem.author }} · {{ currentPoem.dynasty }} · {{ currentPoem.form }}</span>
          </div>
          <button class="pcp-fav" :class="{ 'is-fav': isFav(currentPoem.id) }" @click="toggleFav(currentPoem.id)">
            {{ isFav(currentPoem.id) ? '♥ 已收藏' : '♡ 收藏' }}
          </button>
        </div>
        <div class="pcp-poem-lines">
          <p v-for="(line, i) in currentPoem.lines" :key="i" class="pcp-poem-line">{{ line }}</p>
        </div>
        <div class="pcp-poem-tags">
          <span v-for="t in currentPoem.tags" :key="t" class="pcp-tag">{{ t }}</span>
        </div>
        <button class="hf-btn pcp-btn-mini pcp-detail-toggle" @click="showDetail = !showDetail">
          {{ showDetail ? '收起译文赏析' : '查看译文赏析' }}
        </button>
        <div v-if="showDetail" class="pcp-detail">
          <p v-if="currentPoem.translation" class="pcp-detail-item">
            <span class="pcp-detail-label">译文</span>{{ currentPoem.translation }}
          </p>
          <p v-if="currentPoem.appreciation" class="pcp-detail-item">
            <span class="pcp-detail-label">赏析</span>{{ currentPoem.appreciation }}
          </p>
        </div>
      </div>
    </div>

    <!-- 检索 -->
    <div class="pcp-search">
      <span class="pcp-block-label">检索</span>
      <input v-model="searchQuery" class="pcp-input" placeholder="篇名 / 作者 / 朝代 / 体裁 / 题材 / 正文…" />
      <div class="pcp-filter-row">
        <select v-model="dynastyFilter" class="pcp-select">
          <option value="">全部朝代</option>
          <option v-for="d in dynastyOptions" :key="d" :value="d">{{ d }}</option>
        </select>
        <select v-model="tagFilter" class="pcp-select">
          <option value="">全部题材</option>
          <option v-for="t in tagOptions" :key="t" :value="t">{{ t }}</option>
        </select>
      </div>
      <div v-if="searchResults.length" class="pcp-results">
        <button
          v-for="p in searchResults"
          :key="p.id"
          class="pcp-result"
          :class="{ 'is-active': p.id === currentPoem.id }"
          @click="selectPoem(p)"
        >
          <span class="pcp-result-title">{{ p.title }}</span>
          <span class="pcp-result-meta">{{ p.author }} · {{ p.dynasty }}</span>
        </button>
      </div>
      <p v-else class="pcp-hint">没有匹配的诗词。</p>
    </div>

    <!-- 收藏 -->
    <div class="pcp-favs">
      <span class="pcp-block-label">我的收藏（{{ favoriteIds.length }}）</span>
      <div v-if="favoritePoems.length" class="pcp-fav-list">
        <button
          v-for="p in favoritePoems"
          :key="p.id"
          class="pcp-result"
          :class="{ 'is-active': p.id === currentPoem.id }"
          @click="selectPoem(p)"
        >
          <span class="pcp-result-title">{{ p.title }}</span>
          <span class="pcp-result-meta">{{ p.author }} · {{ p.dynasty }}</span>
        </button>
      </div>
      <p v-else class="pcp-hint">还没有收藏。遇到喜欢的诗，点「♡ 收藏」收进自己的诗单。</p>
    </div>
  </section>
</template>

<style scoped>
.pcp-panel {
  margin-top: var(--hf-s-lg);
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  background: rgba(var(--bg-card-rgb), 0.45);
}

.pcp-header {
  margin-bottom: var(--hf-s-sm);
}

.pcp-title {
  margin: 0;
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  letter-spacing: 1px;
}

.pcp-subtitle {
  margin: var(--hf-s-xxs) 0 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.45);
}

.pcp-today-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}

.pcp-today-label {
  flex: 1;
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.5);
}

.pcp-poem-card {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.05);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  margin-bottom: var(--hf-s-md);
}

.pcp-poem-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}

.pcp-poem-id {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.pcp-poem-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--text-primary-rgb), 0.9);
}

.pcp-poem-meta {
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.45);
}

.pcp-fav {
  flex-shrink: 0;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  border-radius: var(--hf-r-pill);
  background: transparent;
  color: rgba(var(--text-primary-rgb), 0.6);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.pcp-fav:hover {
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.4);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}

.pcp-fav.is-fav {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.4);
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.08);
}

.pcp-poem-lines {
  margin-bottom: var(--hf-s-sm);
}

.pcp-poem-line {
  margin: 0 0 var(--hf-s-xs);
  font-size: var(--hf-f-base);
  line-height: 1.8;
  color: rgba(var(--text-primary-rgb), 0.8);
}

.pcp-poem-tags {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
  margin-bottom: var(--hf-s-sm);
}

.pcp-tag {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.14);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.25);
  font-size: var(--hf-f-micro);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}

.pcp-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.pcp-btn:hover:not(:disabled) {
  background: rgba(var(--accent-rgb), 0.2);
}

.pcp-btn-mini {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);

  min-height: var(--hf-ctrl-mini);
}

.pcp-detail-toggle {
  margin-top: var(--hf-s-xxs);
}

.pcp-detail {
  margin-top: var(--hf-s-sm);
  padding-top: var(--hf-s-sm);
  border-top: 1px dashed rgba(var(--accent-rgb), 0.14);
}

.pcp-detail-item {
  margin: 0 0 var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  line-height: 1.7;
  color: rgba(var(--text-primary-rgb), 0.65);
}

.pcp-detail-label {
  display: inline-block;
  margin-right: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: #d9a441;
  letter-spacing: 1px;
}

.pcp-block-label {
  display: block;
  margin-bottom: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.5);
}

.pcp-search {
  margin-bottom: var(--hf-s-md);
}

.pcp-input {
  width: 100%;
  box-sizing: border-box;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.16);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--bg-card-rgb), 0.6);
  color: rgba(var(--text-primary-rgb), 0.85);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  margin-bottom: var(--hf-s-sm);
}

.pcp-input:focus {
  outline: none;
  border-color: rgba(var(--accent-rgb), 0.35);
}

.pcp-filter-row {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}

.pcp-select {
  flex: 1;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.16);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--bg-card-rgb), 0.6);
  color: rgba(var(--text-primary-rgb), 0.8);
  font-size: var(--hf-f-xs);
  font-family: inherit;
}

.pcp-results {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  max-height: 220px;
  overflow-y: auto;
}

.pcp-result {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border: 1px solid transparent;
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: rgba(var(--text-primary-rgb), 0.7);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.pcp-result:hover {
  background: rgba(var(--accent-rgb), 0.06);
}

.pcp-result.is-active {
  border-color: rgba(var(--accent-rgb), 0.25);
  background: rgba(var(--accent-rgb), 0.08);
}

.pcp-result-title {
  color: rgba(var(--text-primary-rgb), 0.85);
}

.pcp-result-meta {
  font-size: var(--hf-f-xs);
  color: var(--w2-pcp-meta-fg, rgba(var(--text-primary-rgb), 0.65));
  white-space: nowrap;
}

.pcp-hint {
  margin: var(--hf-s-xs) 0 0;
  font-size: var(--hf-f-xs);
  color: var(--w2-pcp-hint-fg, rgba(var(--text-primary-rgb), 0.65));
}

.pcp-fav-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

/* W2 浅底对比度：.pcp-btn 用 var(--accent-text)（浅底解析为深靛 rgb(32,20,123)），
   压 rgb(139,136,150) 仅 4.18:1。浅底覆写更深藏蓝 rgb(15,9,56) ⇒ 5.3+:1；深底不动（值守恒）。 */
[data-bg="light"] .pcp-btn { color: rgb(15,9,56); }

/* W2 对比度：.pcp-result-meta 原 rgba(--text-primary-rgb,0.4)——
   深底暖白叠 rgb(34,33,48) 仅 3.13:1（未达标，故改 base），alpha 提至 0.65 ⇒ ≈5.9:1；
   浅底深墨叠中灰 rgb(146,144,151) 仅 1.94:1，覆写实心深墨 rgb(31,27,22) ⇒ ≈5.4:1。 */
[data-bg="light"] .pcp-result-meta { --w2-pcp-meta-fg: rgb(31,27,22); }

/* W2 对比度：.pcp-hint 与 .pcp-result-meta 同根因（rgba(--text-primary-rgb,0.4)）。
   深底暖白叠 rgb(27,27,31) 仅 3.2:1（未达标，故改 base），alpha 提至 0.65 ⇒ ≈6.2:1；
   浅底深墨叠中灰 rgb(156,155,154) 仅 2.0:1，覆写实心深墨 rgb(31,27,22) ⇒ ≈6.2:1。
   独立令牌 --w2-pcp-hint-fg，与 --w2-pcp-meta-fg 隔离，避免浅底覆写互相串味。 */
[data-bg="light"] .pcp-hint { --w2-pcp-hint-fg: rgb(31,27,22); }

/* 第64批 A4：.pcp-panel rgba(--bg-card-rgb,0.45) 浅底叠中灰 ⇒ 翻浅面；
   卡上低α深墨/苔绿状态色逐类加深；已有 hint/result-meta/btn 覆写不动 */
[data-bg="light"] .pcp-panel { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.88); }
[data-bg="light"] .pcp-subtitle,
[data-bg="light"] .pcp-poem-line,
[data-bg="light"] .pcp-poem-meta,
[data-bg="light"] .pcp-block-label,
[data-bg="light"] .pcp-fav { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.92); }
[data-bg="light"] .pcp-tag { color: #3a5a2a; }
[data-bg="light"] .pcp-result-title { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 1); }
[data-bg="light"] .pcp-today-label { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.92); }

/* 第64批：深底既有低α暖白（0.45~0.5 压深卡 3.6~4.25）⇒ 提至 0.7；苔绿原色 4.39 ⇒ accent-text */
html:not([data-bg="light"]) .pcp-subtitle,
html:not([data-bg="light"]) .pcp-today-label,
html:not([data-bg="light"]) .pcp-poem-meta,
html:not([data-bg="light"]) .pcp-block-label { color: rgba(var(--hf-ink-warm-232-224-216-rgb), 0.7); }
html:not([data-bg="light"]) .pcp-tag { color: var(--accent-text); }
</style>

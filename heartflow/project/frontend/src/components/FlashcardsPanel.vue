<template>
  <section class="fc-panel" aria-label="间隔复习">
    <div class="hf-panel-head fc-panel-head">
      <span class="hf-panel-title fc-panel-title">🃏 间隔复习</span>
      <button
        type="button"
        class="fc-algo-toggle"
        :aria-pressed="algorithm === 'fsrs'"
        :title="algorithm === 'fsrs' ? '当前 FSRS 调度，点击切回 SM-2' : '当前 SM-2 调度，点击启用 FSRS'"
        @click="toggleAlgorithm"
      >{{ algorithm === 'fsrs' ? 'FSRS' : 'SM-2' }} ⚙</button>
    </div>
    <!-- 概览 -->
    <div class="fc-block">
      <span class="fc-block-label">复习概览</span>
      <div class="fc-stats">
        <div class="fc-stat">
          <span class="fc-stat-num">{{ stats.total }}</span>
          <span class="fc-stat-label">卡片</span>
        </div>
        <div class="fc-stat">
          <span class="fc-stat-num">{{ stats.due }}</span>
          <span class="fc-stat-label">待复习</span>
        </div>
        <div class="fc-stat">
          <span class="fc-stat-num">{{ stats.newCards }}</span>
          <span class="fc-stat-label">新卡</span>
        </div>
      </div>
      <p class="fc-easiness">平均易度因子 {{ stats.avgEasiness.toFixed(2) }}</p>
    </div>
    <!-- 添加卡片 -->
    <div class="fc-block">
      <span class="fc-block-label">添加卡片</span>
      <input v-model="form.front" class="fc-input" placeholder="正面（问题/提示）" />
      <input v-model="form.back" class="fc-input" placeholder="背面（答案/要点）" />
      <div class="fc-row">
        <input v-model="form.deck" class="fc-input" placeholder="牌组（默认）" />
        <input v-model="form.tags" class="fc-input" placeholder="标签，逗号分隔" />
      </div>
      <button class="hf-btn hf-btn--primary" :disabled="!form.front.trim() || !form.back.trim()" @click="doAdd">添加</button>
    </div>
    <!-- 待复习 -->
    <div v-if="due.length" class="fc-block">
      <span class="fc-block-label">待复习（{{ due.length }}）</span>
      <div v-for="card in due" :key="card.id" class="fc-card">
        <div class="fc-card-front">{{ card.front }}</div>
        <div v-if="revealed === card.id" class="fc-card-back">{{ card.back }}</div>
        <div v-else class="fc-card-hint">点击下方评分后显示答案</div>
        <div class="fc-card-actions">
          <button class="hf-btn fc-btn-again" @click="reveal(card.id); review(card.id, 0)">重来</button>
          <button class="hf-btn fc-btn-hard" @click="reveal(card.id); review(card.id, 3)">困难</button>
          <button class="hf-btn fc-btn-good" @click="reveal(card.id); review(card.id, 4)">良好</button>
          <button class="hf-btn fc-btn-easy" @click="reveal(card.id); review(card.id, 5)">简单</button>
        </div>
      </div>
    </div>
    <div v-else-if="stats.total" class="fc-block">
      <span class="fc-block-label">待复习</span>
      <p class="fc-empty">🎉 当前没有到期的卡片</p>
    </div>
    <!-- 牌组与卡片管理 -->
    <div v-if="deckList.length" class="fc-block">
      <span class="fc-block-label">牌组与卡片</span>
      <div class="fc-decks">
        <button
          v-for="d in deckList"
          :key="d"
          class="fc-deck-chip"
          :class="{ active: deckFilter === d }"
          @click="deckFilter = d"
        >{{ d }}<span class="fc-deck-count">{{ cardsInDeck(d).length }}</span></button>
      </div>
      <div v-if="visibleCards.length" class="fc-manage-list">
        <div v-for="c in visibleCards" :key="c.id" class="fc-manage-item">
          <div class="fc-manage-text">
            <span class="fc-manage-front">{{ c.front }}</span>
            <span class="fc-manage-back">{{ c.back }}</span>
          </div>
          <span class="fc-manage-meta">
            <span class="fc-manage-deck">{{ c.deck }}</span>
            <span class="fc-manage-interval">{{ c.sm2.interval }}天</span>
          </span>
          <button class="fc-del-btn" @click="removeCard(c.id)" title="删除"><UiIcon name="close" /></button>
        </div>
      </div>
      <p v-else class="fc-empty">还没有卡片，添加一张吧。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, reactive, ref, withDefaults } from 'vue'
import {
  useFlashcards,
  getSrsAlgorithm,
  setSrsAlgorithm,
  type SrsAlgorithm,
} from '../modules/knowledge/spaced-repetition'
import type { Flashcard, Sm2Quality } from '../modules/knowledge/spaced-repetition'

const flashcards = useFlashcards()

/** 调度算法：默认 SM-2（零行为变化）；用户显式切换 FSRS 可更少复习次数 */
const algorithm = ref<SrsAlgorithm>(getSrsAlgorithm())
function toggleAlgorithm() {
  const next: SrsAlgorithm = algorithm.value === 'fsrs' ? 'sm2' : 'fsrs'
  setSrsAlgorithm(next)
  algorithm.value = next
}

/**
 * 初始牌组筛选（OCTA 对标候选 C：跨房间接线用）。
 * 默认 '全部' = 改造前行为完全不变（向后兼容）；传牌组名则进房即锁定该牌组，
 * 但用户仍可点击 chip 切到其它牌组。
 */
const props = withDefaults(defineProps<{ initialDeck?: string }>(), { initialDeck: '全部' })

// 模块 API 每次从 storage 读取，非响应式；用版本号触发 computed 重算
const version = ref(0)
function bump() {
  version.value++
}

const stats = computed(() => {
  void version.value
  return flashcards.stats()
})
const due = computed(() => {
  void version.value
  return flashcards.dueCards()
})
const deckList = computed(() => {
  void version.value
  return ['全部', ...flashcards.decks()]
})
// 卡片管理（并入自 FlashcardPanel）：牌组筛选 + 卡片列表删除
const deckFilter = ref(props.initialDeck)
const allCards = computed<Flashcard[]>(() => {
  void version.value
  return flashcards.load()
})
const visibleCards = computed<Flashcard[]>(() =>
  deckFilter.value === '全部'
    ? allCards.value
    : allCards.value.filter(c => c.deck === deckFilter.value),
)
function cardsInDeck(deck: string) {
  return deck === '全部' ? allCards.value : allCards.value.filter(c => c.deck === deck)
}
function removeCard(id: string) {
  flashcards.remove(id)
  bump()
}

const form = reactive({ front: '', back: '', deck: '默认', tags: '' })
const revealed = ref('')

function doAdd() {
  const tags = form.tags.split(/[,，]/).map(t => t.trim()).filter(Boolean)
  flashcards.add(form.front, form.back, form.deck.trim() || '默认', tags)
  form.front = ''
  form.back = ''
  form.tags = ''
  bump()
}

function reveal(id: string) {
  revealed.value = id
}

function review(cardId: string, q: Sm2Quality) {
  flashcards.review(cardId, q)
  bump()
}
</script>

<style scoped>
.fc-panel {
  border: 1px solid rgba(139, 155, 122, 0.25);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  background: rgba(20, 24, 20, 0.35);
  margin-top: var(--hf-s-lg);
}
.fc-panel-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.fc-panel-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
}
.fc-panel-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.55);
}
/* 调度算法切换：默认 SM-2，用户可显式启用 FSRS（宪法第2条超级自定义） */
.fc-algo-toggle {
  font-size: var(--hf-f-xs);
  color: var(--accent-text, rgba(var(--hf-ink-warm-232-228-216-rgb), 0.72));
  background: rgba(var(--accent-rgb, 180, 160, 120), 0.12);
  border: 1px solid rgba(var(--accent-rgb, 180, 160, 120), 0.28);
  border-radius: var(--hf-radius-sm, 6px);
  padding: 2px 10px;
  cursor: pointer;
  transition: background 160ms var(--hf-ease-base, ease);
}
.fc-algo-toggle:hover { background: rgba(var(--accent-rgb, 180, 160, 120), 0.2); }
.fc-algo-toggle[aria-pressed="true"] {
  background: rgba(var(--accent-rgb, 180, 160, 120), 0.24);
  border-color: rgba(var(--accent-rgb, 180, 160, 120), 0.5);
}
.fc-algo-toggle:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
[data-bg="light"] .fc-algo-toggle { color: rgba(var(--hf-ink-warm-232-228-216-rgb), 1); }
.fc-block {
  margin-bottom: var(--hf-s-md);
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid rgba(139, 155, 122, 0.14);
}
.fc-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
  margin-bottom: var(--hf-s-sm);
  letter-spacing: 0.05em;
}
.fc-stats {
  display: flex;
  gap: var(--hf-s-xl);
}
.fc-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
}
.fc-stat-num {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-bold);
  color: rgb(var(--hf-ink-moss-201-214-184-rgb));
}
.fc-stat-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
}
.fc-easiness {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
  margin-top: var(--hf-s-sm);
}
.fc-input {
  width: 100%;
  box-sizing: border-box;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(139, 155, 122, 0.3);
  background: rgba(10, 12, 10, 0.5);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
  font-size: var(--hf-f-sm);
  margin-bottom: var(--hf-s-sm);
}
.fc-row {
  display: flex;
  gap: var(--hf-s-sm);
}
.fc-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid transparent;
  font-size: var(--hf-f-sm);
  cursor: pointer;
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
  background: rgba(139, 155, 122, 0.2);
}
.fc-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.fc-btn-primary {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.35);
}
.fc-btn-again {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.28);
}
.fc-btn-hard {
  background: rgba(var(--hf-ink-warm-224-169-109-rgb), 0.28);
}
.fc-btn-good {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.35);
}
.fc-btn-easy {
  background: rgba(107, 159, 196, 0.3);
}
.fc-card {
  padding: var(--hf-s-sm) 0;
  border-bottom: 1px dashed rgba(139, 155, 122, 0.15);
}
.fc-card:last-child {
  border-bottom: none;
}
.fc-card-front {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
}
.fc-card-back {
  font-size: var(--hf-f-sm);
  color: rgb(var(--hf-ink-moss-201-214-184-rgb));
  margin-top: var(--hf-s-xs);
}
.fc-card-hint {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.35);
  margin-top: var(--hf-s-xs);
}
.fc-card-actions {
  display: flex;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-sm);
}
.fc-empty {
  font-size: var(--hf-f-sm);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
}
.fc-decks {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-sm);
}
.fc-deck-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(139, 155, 122, 0.15);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.7);
  border: 1px solid transparent;
  cursor: pointer;
  font-family: inherit;
  transition: all var(--hf-motion-sm);
}
.fc-deck-chip:hover {
  background: rgba(139, 155, 122, 0.22);
}
.fc-deck-chip.active {
  background: rgba(139, 155, 122, 0.3);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
  border-color: rgba(139, 155, 122, 0.5);
}
.fc-deck-count {
  font-size: var(--hf-f-micro);
  opacity: 1;
}
.fc-manage-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.fc-manage-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(139, 155, 122, 0.14);
  background: rgba(10, 12, 10, 0.35);
}
.fc-manage-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.fc-manage-front {
  font-size: var(--hf-f-sm);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.fc-manage-back {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.5);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.fc-manage-meta {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  flex-shrink: 0;
}
.fc-manage-deck {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.55);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-pill);
  background: rgba(139, 155, 122, 0.15);
}
.fc-manage-interval {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.4);
}
.fc-del-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.4);
  font-size: var(--hf-f-base);
  line-height: 1;
  cursor: pointer;
  transition: all var(--hf-motion-sm);
}
.fc-del-btn:hover {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.18);
  color: #e0a096;
}

/* W2 A4 第76批：.fc-panel-sub 暖墨 α0.55 压浅底中灰卡 rgb(166,166,162) 仅 2.26:1。
   浅底把暖墨提到不透明（rgb(59,55,43)）⇒ 4.87:1；深底 base 不动（值守恒）。
   本组件在 knowledge / morphology 两路由共用，修一次两路由同达标。 */
[data-bg="light"] .fc-panel-sub { color: rgba(var(--hf-ink-warm-232-228-216-rgb), 1); }

/* W2 knowledge：暖墨 α0.5~0.6 压浅底中灰卡 rgb(211,211,208) 仅 2.46~3.05:1；浅底提到不透明深墨。
   浅绿 #c9d6b8 大数字压同底仅 1.01:1（need=3）⇒ 浅底改深绿 #1f6b42。
   .fc-deck-count 在 active 徽标内继承浅色 #e8e4d8 且自身 opacity:0.6（opTotal<1 换色无效）⇒ 浅底深墨并取消稀释。 */
[data-bg="light"] .fc-block-label,
[data-bg="light"] .fc-stat-label,
[data-bg="light"] .fc-easiness,
[data-bg="light"] .fc-empty { color: rgba(var(--hf-ink-warm-232-228-216-rgb), 1); }
[data-bg="light"] .fc-stat-num { color: #1f6b42; }
[data-bg="light"] .fc-deck-count { color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.85); opacity: 1; }
</style>

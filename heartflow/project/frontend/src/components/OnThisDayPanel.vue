<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
// ============================================================
// 时间长廊 · 历史上的今天面板（INCR-510）
// 展示「今日历史事件」，支持分类筛选 / 关键词搜索 / 按日期浏览 /
// 随机一桩 / 收藏。数据纯本地静态库，零网络。
// ============================================================
import { ref, computed } from 'vue'
import {
  eventsOn,
  eventsByCategory,
  searchEvents,
  pickRandom,
  formatYear,
  useOnThisDay,
  HISTORY_EVENTS,
  HISTORY_CATEGORIES,
} from '../modules/on-this-day/on-this-day'
import type { HistoryEvent } from '../modules/on-this-day/on-this-day'

const { isFav, toggleFav, favEvents } = useOnThisDay()

const now = new Date()
const month = ref(now.getMonth() + 1)
const day = ref(now.getDate())
const category = ref('')
const query = ref('')
const randomPick = ref<HistoryEvent | null>(null)
const showFavs = ref(false)

const isToday = computed(() => {
  const n = new Date()
  return month.value === n.getMonth() + 1 && day.value === n.getDate()
})

const monthOptions = Array.from({ length: 12 }, (_, i) => i + 1)
const dayOptions = computed(() => {
  const days = new Date(2024, month.value, 0).getDate()
  return Array.from({ length: days }, (_, i) => i + 1)
})

const list = computed<HistoryEvent[]>(() => {
  if (randomPick.value) return [randomPick.value]
  if (category.value) return eventsByCategory(category.value as never)
  if (query.value.trim()) return searchEvents(query.value)
  return eventsOn(month.value, day.value)
})

const listTitle = computed(() => {
  if (randomPick.value) return '随机一桩'
  if (category.value) return `分类 · ${category.value}`
  if (query.value.trim()) return `搜索 · ${query.value.trim()}`
  return isToday.value ? '今日历史事件' : `${month.value} 月 ${day.value} 日`
})

function onDayChange(): void {
  randomPick.value = null
}

function clearFilters(): void {
  category.value = ''
  query.value = ''
  randomPick.value = null
  const n = new Date()
  month.value = n.getMonth() + 1
  day.value = n.getDate()
}

function rollRandom(): void {
  category.value = ''
  query.value = ''
  randomPick.value = pickRandom(HISTORY_EVENTS)
}
</script>

<template>
  <section class="otd-panel">
    <header class="hf-panel-head otd-head">
      <div>
        <span class="otd-kicker">时间长廊 · 今日</span>
        <h3 class="hf-panel-title otd-title">历史上的今天</h3>
      </div>
      <span class="otd-date">{{ now.getFullYear() }} 年 {{ month }} 月 {{ day }} 日</span>
    </header>

    <div class="otd-controls">
      <select class="otd-select" :value="month" aria-label="月份" @change="month = Number(($event.target as HTMLSelectElement).value); onDayChange()">
        <option v-for="m in monthOptions" :key="m" :value="m">{{ m }} 月</option>
      </select>
      <select class="otd-select" :value="day" aria-label="日期" @change="day = Number(($event.target as HTMLSelectElement).value); onDayChange()">
        <option v-for="d in dayOptions" :key="d" :value="d">{{ d }} 日</option>
      </select>
      <button class="hf-btn" type="button" @click="rollRandom">🎲 随机一桩</button>
      <button class="hf-btn" type="button" :class="{ 'is-active': showFavs }" @click="showFavs = !showFavs">
        ★ 收藏 {{ favEvents.length }}
      </button>
    </div>

    <div class="otd-chips">
      <button class="otd-chip" :class="{ 'is-active': !category }" type="button" @click="category = ''; randomPick = null">全部</button>
      <button
        v-for="c in HISTORY_CATEGORIES"
        :key="c"
        class="otd-chip"
        :class="{ 'is-active': category === c }"
        type="button"
        @click="category = c; randomPick = null"
      >{{ c }}</button>
    </div>

    <input
      v-model="query"
      class="otd-search"
      type="search"
      placeholder="搜索历史事件关键词…"
      @input="randomPick = null"
    />

    <!-- 收藏夹 -->
    <div v-if="showFavs" class="otd-favs">
      <p v-if="favEvents.length === 0" class="otd-empty">还没有收藏的历史事件。</p>
      <div v-for="e in favEvents" :key="'fav-' + e.id" class="otd-item is-fav">
        <span class="otd-year">{{ formatYear(e.year) }}</span>
        <span class="otd-text">{{ e.title }}</span>
        <button class="otd-star is-on" type="button" aria-label="取消收藏" @click="toggleFav(e.id)"><UiIcon name="star" /></button>
      </div>
    </div>

    <!-- 事件列表 -->
    <div v-else class="otd-list">
      <div class="otd-list-head">
        <span>{{ listTitle }}</span>
        <button v-if="category || query || randomPick" class="otd-clear" type="button" @click="clearFilters">清除筛选</button>
      </div>
      <p v-if="list.length === 0" class="otd-empty">这一天暂未收录历史事件，换个日期或试试「随机一桩」。</p>
      <div v-for="e in list" :key="e.id" class="otd-item">
        <span class="otd-year">{{ formatYear(e.year) }}</span>
        <span class="otd-text">{{ e.title }}</span>
        <span class="otd-cat">{{ e.category }}</span>
        <button
          class="otd-star"
          :class="{ 'is-on': isFav(e.id) }"
          type="button"
          :aria-label="isFav(e.id) ? '取消收藏' : '收藏'"
          @click="toggleFav(e.id)"
        >★</button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.otd-panel {
  margin: var(--hf-s-lg) var(--hf-s-2xl) 0;
  padding: var(--hf-s-md) var(--hf-s-lg) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}

.otd-head { display: flex; align-items: flex-end; justify-content: space-between; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); }
.otd-kicker { font-size: var(--hf-f-xs); letter-spacing: 0.14em; color: var(--text-bright); }
.otd-title { margin: var(--hf-s-xxs) 0 0; font-size: var(--hf-f-base); font-weight: var(--hf-fw-medium); color: var(--text-bright); letter-spacing: 1px; }
.otd-date { font-size: var(--hf-f-xs); color: var(--text-bright); font-variant-numeric: tabular-nums; }
[data-bg="light"] .otd-title { color: var(--accent); }
[data-bg="light"] .otd-date { color: rgba(var(--accent-rgb), 0.85); }
[data-bg="light"] .otd-chip { color: rgba(var(--accent-text-rgb), 0.85); }
[data-bg="light"] .otd-chip.is-active { color: var(--accent); }

.otd-controls { display: flex; flex-wrap: wrap; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-sm); }
.otd-select {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  background: var(--hf-overlay-black-7);
  color: var(--text, #e8e0d8);
  font-size: var(--hf-f-xs);
  font-family: inherit;
}
.otd-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  background: rgba(var(--accent-rgb), 0.06);
  color: rgba(var(--accent-text-rgb), 0.9);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.otd-btn:hover { border-color: rgba(var(--accent-rgb), 0.35); }
.otd-btn.is-active { background: rgba(var(--accent-rgb), 0.14); border-color: var(--accent); }

.otd-chips { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-sm); }
.otd-chip {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-badge);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: transparent;
  color: var(--text-bright);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.otd-chip:hover { border-color: rgba(var(--accent-rgb), 0.3); }
.otd-chip.is-active { background: rgba(var(--accent-rgb), 0.12); border-color: var(--accent); color: var(--text-bright); }

.otd-search {
  width: 100%;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: var(--hf-overlay-black-7);
  color: var(--text, #e8e0d8);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  box-sizing: border-box;
  margin-bottom: var(--hf-s-sm);
}
.otd-search:focus { outline: none; border-color: rgba(var(--accent-rgb), 0.35); }

.otd-list-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.9);
  letter-spacing: 1px;
  margin-bottom: var(--hf-s-sm);
}
.otd-clear {
  font-size: var(--hf-f-xs);
  font-family: inherit;
  border: none;
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.9);
  cursor: pointer;
}
.otd-clear:hover { color: var(--accent); }

/* W2 第八批：rgba(var(--accent-rgb),0.4) 探针报 4.4 同为高估（字色 alpha 被丢弃），
   真实深底仅约 1.9 ⇒ 改 --accent-text（深底提亮版实测 6.55 / 浅底加深版）。 */
.otd-empty { font-size: var(--hf-f-xs); color: var(--accent-text); padding: var(--hf-s-sm) 0; margin: 0; }

.otd-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-1);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
  margin-bottom: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
}
.otd-item.is-fav { border-color: rgba(var(--accent-rgb), 0.2); }
.otd-year {
  flex-shrink: 0;
  min-width: 76px;
  color: var(--accent-text);
  font-variant-numeric: tabular-nums;
  font-size: var(--hf-f-xs);
}
.otd-text { flex: 1; color: rgba(var(--hf-ink-white-rgb), 0.72); line-height: 1.5; }
.otd-cat {
  flex-shrink: 0;
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.1);
  color: rgba(var(--accent-text-rgb), 0.9);
}
.otd-star {
  flex-shrink: 0;
  border: none;
  background: transparent;
  color: rgba(var(--hf-ink-white-rgb), 0.6);
  font-size: var(--hf-f-base);
  cursor: pointer;
  line-height: 1;
  padding: 0 var(--hf-s-xxs);
  transition: color var(--hf-motion-md);
}
.otd-star:hover { color: rgba(var(--accent-rgb), 0.85); }
.otd-star.is-on { color: #d4b872; }

.otd-favs { display: flex; flex-direction: column; }
</style>

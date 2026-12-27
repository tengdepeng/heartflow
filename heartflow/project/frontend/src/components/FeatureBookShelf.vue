<template>
  <div class="fbs">
    <div class="fbs-head">
      <div>
        <h3 class="fbs-title">功能书 · 全部纳入</h3>
        <p class="fbs-sub">
          {{ stats.books }} 册 · {{ stats.chapters }} 章 ·
          P0 {{ stats.byPriority.P0 }} / P1 {{ stats.byPriority.P1 }} /
          P2 {{ stats.byPriority.P2 }} / P3 {{ stats.byPriority.P3 }}
        </p>
      </div>
      <button v-if="opened" class="fbs-close" data-test="feature-book-close" @click="closeBook">收起书页</button>
    </div>

    <div v-if="!opened" class="fbs-walls">
      <section v-for="g in groups" :key="g.key" class="fbs-group">
        <h4 class="fbs-group-title">{{ g.label }}（{{ booksOf(g.key).length }} 册）</h4>
        <div class="fbs-shelf">
          <button
            v-for="b in booksOf(g.key)"
            :key="b.id"
            class="fbs-book"
            :style="{ background: spineColor(b) }"
            :title="`${b.prefix} ${b.title} · ${b.chapters.length} 章`"
            :data-test="`feature-book-${b.id}`"
            @click="openBook(b)"
          >
            <span class="fbs-spine"></span>
            <span class="fbs-book-prefix">{{ b.prefix }}</span>
            <span class="fbs-book-title">{{ b.title }}</span>
            <span class="fbs-book-meta">{{ b.chapters.length }} 章</span>
          </button>
        </div>
        <div class="fbs-wood"></div>
      </section>
    </div>

    <article v-else class="fbs-page" data-test="feature-book-page">
      <header class="fbs-page-head">
        <span class="fbs-page-badge">{{ opened.prefix }}</span>
        <div>
          <h4 class="fbs-page-title">{{ opened.title }}</h4>
          <p class="fbs-page-sub">{{ opened.subtitle }} · {{ opened.chapters.length }} 章</p>
        </div>
      </header>
      <ol class="fbs-chapters">
        <li v-for="c in opened.chapters" :key="c.id" class="fbs-chapter" data-test="feature-chapter">
          <span class="fbs-chapter-id">{{ c.id }}</span>
          <span class="fbs-chapter-title">{{ c.title }}</span>
          <span v-if="c.note" class="fbs-chapter-note">{{ c.note }}</span>
          <span class="fbs-prio" :class="`prio-${c.priority.toLowerCase()}`">{{ c.priority }}</span>
          <button class="fbs-go" :data-test="`feature-go-${c.id}`" @click="goRoom(c.room)">{{ roomLabel(c.room) }}</button>
        </li>
      </ol>
    </article>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  FEATURE_BOOKS,
  featureBookStats,
  type FeatureBook,
  type FeatureGroup,
  type FeatureRoom,
} from '../modules/reading/feature-books'

const router = useRouter()
const stats = featureBookStats()
const opened = ref<FeatureBook | null>(null)
const groups: Array<{ key: FeatureGroup; label: string }> = [
  { key: 'photo', label: '相册' },
  { key: 'tcm', label: '中医' },
]

const PHOTO_SPINES = ['#6b4a3a', '#7a5a3c', '#4e5a45', '#5b4a63', '#6a5442']
const TCM_SPINES = ['#3f5a56', '#4b4a6b', '#6b4f5e', '#405568', '#57543f']

function booksOf(group: FeatureGroup): FeatureBook[] {
  return FEATURE_BOOKS.filter(b => b.group === group)
}

function spineColor(b: FeatureBook): string {
  const palette = b.group === 'photo' ? PHOTO_SPINES : TCM_SPINES
  const idx = FEATURE_BOOKS.indexOf(b) % palette.length
  return palette[idx]
}

function openBook(b: FeatureBook): void {
  opened.value = b
}

function closeBook(): void {
  opened.value = null
}

function roomLabel(room: FeatureRoom): string {
  return room === 'anchor' ? '逐日心锚' : '藏象阁'
}

function goRoom(room: FeatureRoom): void {
  void router.push(room === 'anchor' ? '/anchor' : '/body-wisdom')
}
</script>

<style scoped>
.fbs {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}

.fbs-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-md);
}

.fbs-title {
  margin: 0 0 var(--hf-s-xxs);
  font-size: var(--hf-f-base);
  color: var(--accent-text);
  letter-spacing: 1px;
}

.fbs-sub {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}

.fbs-close {
  flex: 0 0 auto;
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.25);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--accent-text);
  font-family: inherit;
  font-size: var(--hf-f-xs);
  cursor: pointer;
}

.fbs-walls {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-lg);
}

.fbs-group-title {
  margin: 0 0 var(--hf-s-sm);
  font-size: var(--hf-f-sm);
  color: var(--accent-text);
}

.fbs-shelf {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(148px, 1fr));
  gap: 10px;
  padding: 4px 0 10px;
}

.fbs-book {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 3px;
  min-height: 82px;
  padding: 12px 12px 12px 20px;
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.22);
  border-radius: 4px 10px 8px 4px;
  cursor: pointer;
  text-align: left;
  box-shadow: inset -4px 0 8px rgba(0, 0, 0, 0.22), 2px 3px 8px rgba(0, 0, 0, 0.2);
  transition: transform var(--hf-motion-sm);
}

.fbs-book:hover {
  transform: translateY(-2px);
}

.fbs-spine {
  position: absolute;
  top: 10px;
  bottom: 10px;
  left: 7px;
  width: 2px;
  border-radius: 1px;
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.42);
}

.fbs-book-prefix {
  font-size: var(--hf-f-micro);
  font-weight: var(--hf-fw-medium);
  letter-spacing: 0.5px;
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.72);
}

.fbs-book-title {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  line-height: 1.35;
  color: rgb(var(--hf-ink-gray-255-255-255-rgb));
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.fbs-book-meta {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.62);
}

.fbs-wood {
  height: 7px;
  border-radius: 2px;
  background: var(--card-bg);
  border-top: 2px solid rgba(var(--accent-rgb), 0.3);
}

.fbs-page {
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  background: var(--card-bg);
}

.fbs-page-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  padding-bottom: var(--hf-s-sm);
  border-bottom: 1px solid rgba(var(--accent-rgb), 0.12);
}

.fbs-page-badge {
  flex: 0 0 auto;
  min-width: 42px;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.18);
  color: var(--accent-text);
  font-size: var(--hf-f-sm);
  text-align: center;
}

.fbs-page-title {
  margin: 0 0 var(--hf-s-xxs);
  font-size: var(--hf-f-base);
  color: var(--text-bright);
}

.fbs-page-sub {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}

.fbs-chapters {
  list-style: none;
  margin: var(--hf-s-sm) 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.fbs-chapter {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--bg-card-rgb), 0.5);
}

.fbs-chapter-id {
  flex: 0 0 auto;
  min-width: 36px;
  font-size: var(--hf-f-xs);
  color: var(--accent-text);
}

.fbs-chapter-title {
  flex: 1 1 160px;
  font-size: var(--hf-f-sm);
  color: var(--text-bright);
}

.fbs-chapter-note {
  flex: 0 0 auto;
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
}

.fbs-prio {
  flex: 0 0 auto;
  min-width: 30px;
  padding: 1px 5px;
  border-radius: var(--hf-r-xs);
  color: rgb(var(--hf-ink-gray-255-255-255-rgb));
  font-size: var(--hf-f-micro);
  text-align: center;
}

.prio-p0 { background: #8d3f35; }
.prio-p1 { background: #8a6321; }
.prio-p2 { background: #2f6a63; }
.prio-p3 { background: #5a5f6b; }

.fbs-go {
  flex: 0 0 auto;
  padding: 2px var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  border-radius: var(--hf-r-xs);
  background: transparent;
  color: var(--accent-text);
  font-family: inherit;
  font-size: var(--hf-f-micro);
  cursor: pointer;
}

@media (max-width: 480px) {
  .fbs-shelf {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
    padding-left: 0;
    padding-right: 0;
  }
  .fbs-book {
    width: auto;
    padding: 10px 10px 10px 18px;
  }
}
</style>

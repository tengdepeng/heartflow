<template>
  <div class="fbs">
    <div class="hf-panel-head fbs-head">
      <div>
        <h3 class="hf-panel-title fbs-title">功能书 · 全部纳入</h3>
        <p class="hf-panel-sub fbs-sub">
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
            :style="{ height: `${bookHeight(b)}px`, background: spineColor(b) }"
            :title="`${b.prefix} ${b.title} · ${b.chapters.length} 章`"
            :data-test="`feature-book-${b.id}`"
            @click="openBook(b)"
          >
            <span class="fbs-spine"></span>
            <span class="fbs-spine-title">{{ b.prefix }}</span>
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

function bookHeight(b: FeatureBook): number {
  return 84 + Math.min(b.chapters.length * 6, 42)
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
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: var(--hf-s-xs);
  min-height: 132px;
  padding: var(--hf-s-sm) var(--hf-s-md) 0;
}

.fbs-book {
  position: relative;
  width: 34px;
  flex: 0 0 34px;
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.18);
  border-radius: 3px 5px 2px 2px;
  padding: 0;
  cursor: pointer;
  box-shadow: inset -3px 0 6px rgba(0, 0, 0, 0.28), 2px 3px 6px rgba(0, 0, 0, 0.22);
  transition: transform var(--hf-motion-sm);
}

.fbs-book:hover {
  transform: translateY(-4px);
}

.fbs-spine {
  position: absolute;
  top: 12px;
  bottom: 12px;
  left: 4px;
  width: 2px;
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.42);
}

.fbs-spine-title {
  position: absolute;
  left: 11px;
  right: 3px;
  top: 12px;
  writing-mode: vertical-rl;
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  letter-spacing: 1px;
  color: rgb(var(--hf-ink-gray-255-255-255-rgb));
  text-align: center;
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
  .fbs-shelf { gap: 6px; padding-left: var(--hf-s-sm); padding-right: var(--hf-s-sm); }
  .fbs-book { width: 28px; flex-basis: 28px; }
  .fbs-spine-title { left: 8px; font-size: var(--hf-f-micro); }
}
</style>

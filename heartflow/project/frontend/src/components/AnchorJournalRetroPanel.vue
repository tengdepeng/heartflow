<template>
  <section class="ajr" data-test="anchor-journal-retro-panel" aria-label="逐日心锚·手札回溯">
    <header class="ajr-head">
      <span class="ajr-title">📔 手札回溯</span>
      <span class="ajr-badge" data-test="ajr-badge">共 {{ journals.length }} 篇</span>
    </header>

    <!-- 那年今日 -->
    <div class="ajr-card" data-test="ajr-this-day">
      <span class="ajr-card-t">📅 那年今日</span>
      <div v-if="thisDayItems.length" class="ajr-list">
        <div v-for="j in thisDayItems" :key="j.anchorId + j.createdAt" class="ajr-item">
          <span class="ajr-item-title">{{ j.title || '无题' }}</span>
          <span class="ajr-item-date">{{ journalDateKey(j.createdAt) }}</span>
          <span v-if="j.mood" class="ajr-item-mood">{{ j.mood }}</span>
        </div>
      </div>
      <p v-else class="ajr-empty">往年今日还没有留下手札。让今天成为被未来回望的一天。</p>
    </div>

    <!-- 心情统计 -->
    <div v-if="moodEntries.length" class="ajr-card" data-test="ajr-moods">
      <span class="ajr-card-t">🎭 心情分布</span>
      <div v-for="[mood, count] in moodEntries" :key="mood" class="ajr-mood-row">
        <span class="ajr-mood-label">{{ mood }}</span>
        <div class="ajr-mood-bar">
          <div class="ajr-mood-seg" :style="{ width: moodPct(count) }"></div>
        </div>
        <span class="ajr-mood-count">{{ count }}</span>
      </div>
    </div>

    <!-- 组合检索 -->
    <div v-if="journals.length" class="ajr-card" data-test="ajr-search">
      <span class="ajr-card-t">🔍 组合检索</span>
      <div class="ajr-search-row">
        <input
          v-model="keyword"
          class="ajr-input"
          type="text"
          placeholder="关键词（标题或内容）"
          data-test="ajr-keyword"
        />
        <select v-model="mood" class="ajr-input ajr-select" data-test="ajr-mood">
          <option value="">全部心情</option>
          <option v-for="m in moodOptions" :key="m" :value="m">{{ m }}</option>
        </select>
        <input v-model="dateFrom" class="ajr-input ajr-date" type="date" data-test="ajr-from" />
        <span class="ajr-date-sep">至</span>
        <input v-model="dateTo" class="ajr-input ajr-date" type="date" data-test="ajr-to" />
      </div>
      <div class="ajr-list">
        <div v-for="j in searched" :key="j.anchorId + j.createdAt" class="ajr-item">
          <span class="ajr-item-title">{{ j.title || '无题' }}</span>
          <span class="ajr-item-date">{{ journalDateKey(j.createdAt) }}</span>
          <span v-if="j.mood" class="ajr-item-mood">{{ j.mood }}</span>
        </div>
        <p v-if="!searched.length" class="ajr-empty">没有匹配的手札。</p>
      </div>
    </div>

    <!-- 照片手札：照片日记回流的视觉碎片 -->
    <div v-if="photoJournals.length" class="ajr-card" data-test="ajr-photos">
      <span class="ajr-card-t">🖼️ 照片手札</span>
      <div class="ajr-photo-grid">
        <figure
          v-for="j in photoJournals"
          :key="j.anchorId + j.createdAt"
          class="ajr-photo-fig"
        >
          <PhotoTile
            v-if="thumbOf(j)"
            :src="thumbOf(j)"
            class="ajr-photo"
            :alt="j.content"
            role="button"
            tabindex="0"
            :aria-label="`查看照片 ${j.content}`"
            data-test="ajr-photo"
            @click="openPhoto(fullOf(j))"
            @keydown.enter.prevent="openPhoto(fullOf(j))"
            @keydown.space.prevent="openPhoto(fullOf(j))"
          />
          <figcaption class="ajr-photo-cap">{{ j.content }}</figcaption>
        </figure>
      </div>
    </div>

    <!-- 书写脚手架 -->
    <div class="ajr-card" data-test="ajr-templates">
      <span class="ajr-card-t">🧩 书写脚手架</span>
      <div class="ajr-tpl-grid">
        <div v-for="t in JOURNAL_TEMPLATES" :key="t.id" class="ajr-tpl" :data-test="`ajr-tpl-${t.id}`">
          <span class="ajr-tpl-icon">{{ t.icon }}</span>
          <div class="ajr-tpl-body">
            <strong class="ajr-tpl-name">{{ journalTemplateName(t.id) }}</strong>
            <span class="ajr-tpl-hint">{{ t.hint }}</span>
            <code v-if="t.scaffold" class="ajr-tpl-scaffold">{{ t.scaffold }}</code>
          </div>
        </div>
      </div>
      <p v-if="journals.length === 0" class="ajr-empty">还没有手札。从上面的脚手架开始写下第一篇吧。</p>
    </div>
    <!-- 照片手札大图 -->
    <Teleport to="body">
      <div v-if="photoViewer.open" class="ajr-photo-viewer" role="dialog" aria-modal="true" aria-label="照片手札预览" @click="closePhoto">
        <img :src="photoViewer.src" class="ajr-photo-viewer-img" alt="照片手札" @click.stop />
      </div>
    </Teleport>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import {
  filterJournals,
  journalMoodStats,
  journalsOnThisDay,
  journalDateKey,
} from '../modules/anchor/anchor-journals'
import type { AnchorJournal } from '../modules/anchor/anchor-journals'
import { usePhotoDiary } from '../modules/anchor/photo-diary'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'
import { resolvePhotoRef } from '../modules/anchor/photo-diary-ref'
import {
  JOURNAL_TEMPLATES,
  journalTemplateName,
} from '../modules/anchor/anchor-journal-templates'
import PhotoTile from './PhotoTile.vue'

const props = defineProps<{
  journals: AnchorJournal[]
}>()

// ---- 照片手札：从照片日记取缩略图/原图回显 ----
const diary = usePhotoDiary()
diary.load()
const photoJournals = computed(() =>
  props.journals.filter(j => Array.isArray(j.photoRef) && j.photoRef.length > 0),
)
function thumbOf(j: AnchorJournal): string {
  const ref = j.photoRef![0]
  // 抗下标漂移：优先按 imageKey 精确命中，找不到才退回 index（越界钳制）
  const hit = resolvePhotoRef(diary.entries.value, ref)
  return hit ? hit.thumb || hit.image : ''
}
function fullOf(j: AnchorJournal): string {
  const ref = j.photoRef![0]
  const hit = resolvePhotoRef(diary.entries.value, ref)
  return hit ? hit.image : ''
}
const photoViewer = reactive({ open: false, src: '' })
function openPhoto(src: string) {
  if (!src) return
  photoViewer.src = src
  photoViewer.open = true
}
function closePhoto() {
  photoViewer.open = false
}
useEscapeDismiss(() => photoViewer.open, closePhoto)

// ---- 那年今日 ----
const thisDayItems = computed(() => journalsOnThisDay(props.journals, new Date()))

// ---- 心情统计 ----
const moodStats = computed(() => journalMoodStats(props.journals))
const moodEntries = computed(() => Object.entries(moodStats.value).sort((a, b) => b[1] - a[1]))
const moodOptions = computed(() => moodEntries.value.map(([m]) => m))

function moodPct(count: number): string {
  if (!props.journals.length) return '0%'
  return `${Math.round((count / props.journals.length) * 100)}%`
}

// ---- 组合检索 ----
const keyword = ref('')
const mood = ref('')
const dateFrom = ref('')
const dateTo = ref('')

const searched = computed(() =>
  filterJournals(props.journals, {
    mood: mood.value || undefined,
    keyword: keyword.value.trim() || undefined,
    dateFrom: dateFrom.value || undefined,
    dateTo: dateTo.value || undefined,
  }),
)
</script>

<style scoped>
.ajr {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  background: linear-gradient(160deg, var(--hf-overlay-white-4), var(--hf-overlay-white-1));
  border: 1px solid var(--hf-overlay-white-7);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg);
}
.ajr-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}
.ajr-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-bold);
  letter-spacing: 0.04em;
  color: var(--text-strong, #e8e4dc);
}
.ajr-badge {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: var(--hf-overlay-white-6);
  border: 1px solid var(--hf-overlay-white-9);
  color: var(--text-soft, #c9c5bc);
}
.ajr-card {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-black-5);
  border: 1px solid var(--hf-overlay-white-5);
}
.ajr-card-t {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-bold);
  letter-spacing: 0.06em;
  opacity: 0.75;
}
.ajr-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.ajr-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-2);
}
.ajr-item-title {
  opacity: 0.92;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ajr-item-date {
  opacity: 0.55;
  font-size: var(--hf-f-xs);
}
.ajr-item-mood {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.14);
  color: #d8b458;
}
.ajr-empty {
  font-size: var(--hf-f-xs);
  opacity: 0.7;
  margin: 0;
}
.ajr-mood-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}
.ajr-mood-label {
  width: 64px;
  opacity: 0.85;
}
.ajr-mood-bar {
  flex: 1;
  height: 8px;
  border-radius: var(--hf-r-pill);
  overflow: hidden;
  background: var(--hf-overlay-white-4);
}
.ajr-mood-seg {
  height: 100%;
  border-radius: var(--hf-r-hair);
  background: linear-gradient(90deg, rgb(var(--hf-ink-moss-138-154-122-rgb)), #d8b458);
}
.ajr-mood-count {
  width: 24px;
  text-align: right;
  opacity: 0.7;
}
.ajr-search-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.ajr-input {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-9);
  background: var(--hf-overlay-white-3);
  color: var(--text-strong, #e8e4dc);
}
.ajr-select {
  max-width: 110px;
}
.ajr-date {
  max-width: 128px;
}
.ajr-date-sep {
  font-size: var(--hf-f-xs);
  opacity: 0.6;
}
.ajr-tpl-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: var(--hf-s-sm);
}
.ajr-tpl {
  display: flex;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-4);
}
.ajr-tpl-icon {
  font-size: var(--hf-icon-sm);
}
.ajr-tpl-body {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  min-width: 0;
}
.ajr-tpl-name {
  font-size: var(--hf-f-xs);
}
.ajr-tpl-hint {
  font-size: var(--hf-f-xs);
  opacity: 0.6;
}
[data-bg="light"] .ajr-badge { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); } /* 浅灰 #c9c5bc 浅底 1.33→7.19 */
[data-bg="light"] .ajr-tpl-hint { opacity: 0.8; } /* 0.6 稀释 3.96→6.67（深卡底） */
.ajr-tpl-scaffold {
  font-size: var(--hf-f-xs);
  opacity: 0.5;
  white-space: pre-wrap;
}
.ajr-photo-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(72px, 1fr));
  gap: var(--hf-s-sm);
}
.ajr-photo-fig {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.ajr-photo {
  width: 100%;
  height: 72px;
  object-fit: cover;
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-8);
  cursor: zoom-in;
  transition: transform var(--hf-motion-md) var(--hf-ease-base);
}
.ajr-photo:hover {
  transform: scale(1.04);
}
.ajr-photo-cap {
  font-size: var(--hf-f-micro);
  opacity: 0.6;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ajr-photo-viewer {
  position: fixed;
  inset: 0;
  z-index: calc(var(--hf-z-overlay) + 1000);
  background: rgba(8, 10, 14, 0.92);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--hf-s-2xl);
  padding-top: calc(24px + env(safe-area-inset-top, 0px));
  padding-bottom: calc(24px + env(safe-area-inset-bottom, 0px));
}
.ajr-photo-viewer-img {
  max-width: 92vw;
  max-height: 82vh;
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.16);
  object-fit: contain;
}
</style>

<template>
  <div class="pd-daily" data-test="pd-daily-strip">
    <div class="pd-daily-head">
      <span class="pd-daily-title">每日一瞬</span>
      <span v-if="todayMoment" class="pd-daily-today">
        今日 · {{ todayMoment.picked ? '已选定' : '默认首图' }}
      </span>
      <span v-else class="pd-daily-today pd-daily-empty">今日还没有照片</span>
    </div>

    <div v-if="moments.length" class="pd-daily-row">
      <button
        v-for="m in moments"
        :key="m.date"
        class="pd-daily-item"
        :class="{ 'is-today': m.date === todayKey, 'is-picked': m.picked }"
        :data-test="'pd-daily-item-' + m.date"
        @click="$emit('open', m.date, m.index >= 0 ? m.index : 0)"
      >
        <PhotoTile v-if="m.thumb || m.image" class="pd-daily-img" :src="m.thumb || m.image" :alt="m.caption || m.date" />
        <span v-else class="pd-daily-img pd-daily-img-empty">📷</span>
        <span class="pd-daily-date">{{ m.date.slice(5) }}</span>
        <span v-if="m.picked" class="pd-daily-pick" title="已选定的每日一瞬">✦</span>
      </button>
    </div>
    <p v-else class="pd-hint">还没有照片。记录第一天，这里就会开始排列。</p>

    <div v-if="todayEntry && todayEntry.images.length" class="pd-daily-set">
      <span class="pd-hint">把今天的一张设为「今日一瞬」：</span>
      <button
        v-for="(_, i) in todayEntry.images"
        :key="i"
        class="pd-btn pd-mini"
        :class="{ 'is-active': todayMoment?.index === i }"
        :data-test="'pd-daily-set-' + i"
        @click="$emit('setPick', todayKey, i)"
      >
        {{ todayMoment?.index === i ? '✓ ' : '' }}第 {{ i + 1 }} 张
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import PhotoTile from './PhotoTile.vue'
import type { IPhotoDailyMoment } from '../modules/anchor/photo-diary-analytics'
import type { PhotoEntry } from '../modules/anchor/photo-diary'

const props = defineProps<{
  moments: IPhotoDailyMoment[]
  todayKey: string
  todayEntry?: PhotoEntry
}>()

defineEmits<{
  (e: 'open', date: string, index: number): void
  (e: 'setPick', date: string, index: number): void
}>()

const todayMoment = computed<IPhotoDailyMoment | null>(
  () => props.moments.find(m => m.date === props.todayKey) ?? null,
)
</script>

<style scoped>
.pd-daily {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.pd-daily-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
}
.pd-daily-title {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
}
.pd-daily-today {
  font-size: var(--hf-f-xs);
  color: var(--hf-f-muted, #9a958e);
}
.pd-daily-empty {
  opacity: 0.7;
}
.pd-daily-row {
  display: flex;
  gap: var(--hf-s-sm);
  overflow-x: auto;
  padding-bottom: var(--hf-s-xxs);
}
.pd-daily-item {
  position: relative;
  flex: 0 0 auto;
  width: calc(var(--hf-s-2xl) * 3);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-xxs);
  border: 1px solid transparent;
  border-radius: var(--hf-r-sm);
  background: transparent;
  cursor: pointer;
  color: inherit;
}
.pd-daily-item.is-today {
  border-color: rgba(140, 170, 220, 0.5);
}
.pd-daily-img {
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
  border-radius: var(--hf-r-xs);
}
.pd-daily-img-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--hf-overlay-white-4);
  font-size: var(--hf-f-lg);
}
.pd-daily-date {
  font-size: var(--hf-f-xs);
  color: var(--hf-f-muted, #9a958e);
}
.pd-daily-pick {
  position: absolute;
  top: var(--hf-s-xs);
  right: var(--hf-s-xs);
  font-size: var(--hf-f-sm);
  color: rgb(var(--hf-ink-warm-240-192-64-rgb));
}
.pd-daily-set {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hf-s-xs);
}
.pd-daily-set .pd-btn.is-active {
  border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.6);
  color: rgb(var(--hf-ink-warm-240-192-64-rgb));
}
</style>

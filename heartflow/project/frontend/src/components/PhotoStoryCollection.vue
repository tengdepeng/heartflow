<template>
  <section v-if="entries && entries.length" class="psc" aria-label="照片智能叙事合集">
    <header class="psc-head">
      <span class="psc-title">叙事合集</span>
      <span class="psc-sub">从已有照片汇成可回看的片段 · 点开即放映</span>
    </header>

    <p v-if="!cards.length" class="psc-empty" data-test="psc-empty">
      再攒几天就能汇出片段；那年今日、事件、旅行会在这里自动出现
    </p>

    <div v-else class="psc-scroll" data-test="psc-scroll">
      <button
        v-for="card in cards"
        :key="card.key"
        class="psc-card"
        :data-kind="card.kind"
        :data-test="`psc-card-${card.kind}`"
        :aria-label="`${card.label}：${card.title}，${card.count} 张`"
        @click="emit('open', card)"
      >
        <div class="psc-cover">
          <img v-if="card.cover" :src="card.cover" :alt="card.title" loading="lazy" />
          <div v-else class="psc-cover-empty" aria-hidden="true">📷</div>
          <span class="psc-label">{{ card.label }}</span>
        </div>
        <div class="psc-body">
          <span class="psc-card-title">{{ card.title }}</span>
          <span class="psc-card-sub">{{ card.subtitle }}</span>
          <span class="psc-meta">
            <b>{{ card.count }}</b> 张
            <span class="psc-span">{{ card.span }}</span>
          </span>
        </div>
      </button>
    </div>

    <p v-if="disabledLabels.length" class="psc-hint" data-test="psc-hint">
      {{ disabledLabels.join('、') }}合集可在下方对应面板开启后汇入这里
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { trackStorage } from '../engine/storage'
import { getLocalDateKey } from '../utils/time'
import type { PhotoEntry } from '../modules/anchor/photo-diary'
import type { PhotoPlaceLike } from '../modules/anchor/photo-location'
import { loadPhotoEvents } from '../modules/anchor/photo-events'
import { loadPhotoTravel } from '../modules/anchor/photo-travel'
import { loadYearReviewConfig } from '../modules/anchor/photo-year-review-store'
import { buildPhotoStoryCollection, type PhotoStoryCard } from '../modules/anchor/photo-story-collection'

const props = defineProps<{
  entries: PhotoEntry[]
  places?: PhotoPlaceLike[]
}>()

const emit = defineEmits<{
  (e: 'open', card: PhotoStoryCard): void
}>()

/** 各派生能力保持自己的默认关开关；合集只汇入已开启的来源 */
const enabled = computed(() => {
  trackStorage()
  return {
    'on-this-day': true,
    year: loadYearReviewConfig().enabled,
    event: loadPhotoEvents().enabled,
    travel: loadPhotoTravel().enabled,
  }
})

const cards = computed<PhotoStoryCard[]>(() => {
  trackStorage()
  return buildPhotoStoryCollection(props.entries ?? [], {
    today: getLocalDateKey(),
    places: props.places ?? [],
    enabled: enabled.value,
  })
})

/** 只提示真正关闭的来源，避免把已汇入的卡片又说成"未开启" */
const disabledLabels = computed(() => {
  const e = enabled.value
  const out: string[] = []
  if (!e.year) out.push('年度')
  if (!e.event) out.push('事件')
  if (!e.travel) out.push('旅行')
  return out
})
</script>

<style scoped>
.psc {
  --psc-accent: var(--hf-accent, #d8a866);
  margin: var(--hf-s-sm, 12px) 0;
  padding: var(--hf-s-sm, 12px);
  border: 1px solid color-mix(in srgb, var(--psc-accent) 20%, transparent);
  border-radius: var(--hf-radius-lg, 16px);
  background: linear-gradient(
    180deg,
    color-mix(in srgb, var(--psc-accent) 6%, transparent),
    color-mix(in srgb, var(--hf-panel, #1b2230) 94%, transparent)
  );
}

.psc-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-xxs, 6px);
  flex-wrap: wrap;
  margin-bottom: var(--hf-s-xs, 10px);
}

.psc-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--hf-text, #e8edf5);
  letter-spacing: .04em;
}

.psc-title::before {
  content: '✦';
  margin-right: 6px;
  color: var(--psc-accent);
}

.psc-sub {
  font-size: 11px;
  color: var(--hf-text-dim, #9aa7ba);
}

.psc-empty {
  margin: 0;
  padding: 6px 0 2px;
  font-size: 11px;
  color: var(--hf-text-dim, #9aa7ba);
  opacity: .8;
}

.psc-scroll {
  display: flex;
  gap: var(--hf-s-xs, 10px);
  overflow-x: auto;
  padding-bottom: 4px;
  scroll-snap-type: x mandatory;
  scrollbar-width: thin;
}

.psc-card {
  flex: 0 0 168px;
  display: flex;
  flex-direction: column;
  padding: 0;
  overflow: hidden;
  text-align: left;
  cursor: pointer;
  scroll-snap-align: start;
  border: 1px solid color-mix(in srgb, var(--psc-accent) 18%, transparent);
  border-radius: var(--hf-r-md);
  background: color-mix(in srgb, var(--hf-panel, #1b2230) 88%, transparent);
  color: inherit;
  font: inherit;
  transition: transform .18s ease, border-color .18s ease, box-shadow .18s ease;
}

.psc-card:hover,
.psc-card:focus-visible {
  transform: translateY(-2px);
  border-color: color-mix(in srgb, var(--psc-accent) 52%, transparent);
  box-shadow: 0 6px 18px color-mix(in srgb, var(--psc-accent) 14%, transparent);
  outline: none;
}

.psc-cover {
  position: relative;
  height: 92px;
  overflow: hidden;
  background: color-mix(in srgb, var(--psc-accent) 10%, var(--hf-panel, #1b2230));
}

.psc-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.psc-cover::after {
  content: '';
  position: absolute;
  inset: 40% 0 0;
  background: linear-gradient(180deg, transparent, rgba(8, 12, 20, .78));
  pointer-events: none;
}

.psc-cover-empty {
  display: grid;
  place-items: center;
  height: 100%;
  font-size: 22px;
  opacity: .55;
}

.psc-label {
  position: absolute;
  top: 8px;
  left: 8px;
  z-index: 1;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(8, 12, 20, .66);
  color: var(--psc-accent);
  font-size: var(--hf-f-micro);
  letter-spacing: .06em;
}

.psc-body {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px;
}

.psc-card-title {
  font-size: 13px;
  font-weight: 650;
  color: var(--hf-text, #e8edf5);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.psc-card-sub {
  font-size: 11px;
  color: var(--hf-text-dim, #9aa7ba);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.psc-meta {
  display: flex;
  justify-content: space-between;
  gap: 6px;
  font-size: var(--hf-f-micro);
  color: var(--hf-text-dim, #9aa7ba);
}

.psc-meta b {
  color: var(--psc-accent);
  font-weight: 700;
}

.psc-span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.psc-hint {
  margin: 8px 0 0;
  font-size: var(--hf-f-micro);
  color: var(--hf-text-dim, #9aa7ba);
  opacity: .72;
}

@media (max-width: 480px) {
  .psc-card { flex-basis: 148px; }
  .psc-cover { height: 80px; }
}
</style>

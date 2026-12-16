<template>
  <div class="pd-dupes" data-test="pd-dupes">
    <div class="pd-dupes-head">
      <div>
        <p class="pd-dupes-title">重复照片清理</p>
        <p class="pd-dupes-sub">同一张图的多个副本，只留一张</p>
      </div>
      <div class="pd-dupes-badge" data-test="pd-dupes-summary">{{ groups.length }} 组 · 可清理 {{ totalDupes }} 张</div>
    </div>

    <div v-if="!groups.length" class="pd-dupes-empty" data-test="pd-dupes-empty">
      没有重复照片。每张都是独一张。
    </div>

    <div
      v-for="(g, i) in groups"
      :key="g.image"
      class="pd-dupes-group"
      :data-test="'pd-dupes-group-' + i"
    >
      <div class="pd-dupes-thumbs">
        <button
          v-for="(h, j) in renderHits(g)"
          :key="h.date + '::' + h.index"
          class="pd-dupes-thumb"
          :class="{ 'is-keep': isKeep(g, h) }"
          :style="{ backgroundImage: 'url(' + h.thumb + ')' }"
          :data-test="'pd-dupes-thumb-' + i + '-' + j"
          :title="(isKeep(g, h) ? '保留：' : '待清理：') + h.date + ' #' + (h.index + 1)"
          @click="setKeep(g, h)"
        >
          <span class="pd-dupes-flag">{{ isKeep(g, h) ? '保留' : '待清理' }}</span>
        </button>
      </div>
      <div class="pd-dupes-meta">
        <span class="pd-dupes-date">{{ g.keep.date }}</span>
        <span class="pd-dupes-count">组内 {{ g.count }} 张</span>
        <span v-if="g.keep.caption" class="pd-dupes-caption">{{ g.keep.caption }}</span>
        <span v-if="hasEdited(g)" class="pd-dupes-edited">含编辑</span>
      </div>
      <button class="hf-btn pd-mini pd-dupes-clean" :data-test="'pd-dupes-clean-' + i" @click="emit('purge', [g])">
        清理此组
      </button>
    </div>

    <div class="pd-dupes-footer">
      <button
        class="hf-btn hf-btn--primary pd-dupes-purge-all"
        :disabled="totalDupes === 0"
        data-test="pd-dupes-purge-all"
        @click="emit('purge', groups)"
      >
        一键清理全部 {{ totalDupes }} 张
      </button>
      <p class="pd-dupes-hint">清理后进入回收站，可随时还原</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  findDuplicatePhotos,
  type IPhotoDuplicateGroup,
  type IPhotoDuplicateHit,
} from '../modules/anchor/photo-diary-analytics'
import type { PhotoEntry } from '../modules/anchor/photo-diary'

const props = defineProps<{
  entries: PhotoEntry[]
}>()

const emit = defineEmits<{
  (e: 'purge', groups: IPhotoDuplicateGroup[]): void
}>()

const groups = ref<IPhotoDuplicateGroup[]>(findDuplicatePhotos(props.entries))

// 父组件数据变窄（purge 后库内重复张消失）⇒ 自动重算并重置 keep 选择
watch(
  () => props.entries,
  () => {
    groups.value = findDuplicatePhotos(props.entries)
  },
)

/** 可清理总张数（各组 dupes 数之和） */
const totalDupes = computed(() => groups.value.reduce((s, g) => s + g.dupes.length, 0))

/** 组内渲染顺序：keep 在前，其余按 (date, index) 升序（dupes 本身已排好） */
function renderHits(g: IPhotoDuplicateGroup): IPhotoDuplicateHit[] {
  return [g.keep, ...g.dupes]
}

/** 该 hit 是否为当前组 keep */
function isKeep(g: IPhotoDuplicateGroup, h: IPhotoDuplicateHit): boolean {
  return g.keep.date === h.date && g.keep.index === h.index
}

/** 组内任意一张带编辑态（编辑过的副本被清理掉可惜，给用户一个提示） */
function hasEdited(g: IPhotoDuplicateGroup): boolean {
  return [g.keep, ...g.dupes].some(h => h.edited)
}

/** 点缩略图 ⇒ 把它设为该组 keep，其余顺延为 dupes（保持 date/index 升序） */
function setKeep(group: IPhotoDuplicateGroup, hit: IPhotoDuplicateHit) {
  if (isKeep(group, hit)) return
  const dupes = [group.keep, ...group.dupes]
    .filter(h => !(h.date === hit.date && h.index === hit.index))
    .sort((a, b) => a.date.localeCompare(b.date) || a.index - b.index)
  const idx = groups.value.findIndex(g => g.image === group.image)
  if (idx < 0) return
  const next = groups.value.slice()
  next[idx] = { ...group, keep: hit, dupes }
  groups.value = next
}
</script>

<style scoped>
.pd-dupes {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}
.pd-dupes-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.pd-dupes-title {
  margin: 0;
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
}
.pd-dupes-sub {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--hf-text-muted, #9a958e);
}
.pd-dupes-badge {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  background: var(--hf-overlay-white-4);
  border-radius: var(--hf-r-badge);
  font-size: var(--hf-f-xs);
  color: var(--hf-text-muted, #9a958e);
  white-space: nowrap;
}
.pd-dupes-empty {
  padding: var(--hf-s-lg);
  text-align: center;
  font-size: var(--hf-f-sm);
  color: var(--hf-text-muted, #9a958e);
}
.pd-dupes-group {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm);
  background: var(--hf-overlay-white-2);
  border-radius: var(--hf-r-md);
}
.pd-dupes-thumbs {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}
.pd-dupes-thumb {
  position: relative;
  width: calc(var(--hf-s-4xl) * 2.4);
  aspect-ratio: 1;
  padding: 0;
  border: 1px solid var(--hf-border, var(--hf-overlay-white-6));
  border-radius: var(--hf-r-sm);
  background-color: var(--hf-overlay-black-7);
  background-size: contain;
  background-position: center;
  background-repeat: no-repeat;
  cursor: pointer;
  transition: border-color var(--hf-duration-sm) var(--hf-ease-base);
}
.pd-dupes-thumb.is-keep {
  border-color: rgba(var(--accent-rgb), 0.85);
}
.pd-dupes-flag {
  position: absolute;
  left: var(--hf-s-xxs);
  bottom: var(--hf-s-xxs);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-badge);
  font-size: var(--hf-f-micro);
  line-height: 1;
  color: var(--hf-white, #fff);
  background: rgba(0, 0, 0, 0.55);
}
.pd-dupes-thumb.is-keep .pd-dupes-flag {
  background: rgba(var(--accent-rgb), 0.9);
}
.pd-dupes-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: var(--hf-text-muted, #9a958e);
}
.pd-dupes-date {
  color: var(--hf-text, inherit);
  font-weight: var(--hf-fw-medium);
}
.pd-dupes-edited {
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-badge);
  background: var(--hf-overlay-white-6);
}
.pd-dupes-clean {
  align-self: flex-start;
}
.pd-dupes-footer {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--hf-s-xs);
}
.pd-dupes-purge-all {
  width: 100%;
}
.pd-dupes-hint {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--hf-text-muted, #9a958e);
}
</style>

<template>
  <div class="vp" data-test="viewprefs-panel">
    <label class="vp-toggle">
      <input type="checkbox" data-test="vp-toggle" :checked="settings.enabled" @change="onToggle" />
      自定义视图顺序与默认视图
    </label>
    <p v-if="!settings.enabled" class="vp-hint">
      默认关闭。开启后可调整视图按钮顺序，并把当前选择的视图记为下次打开时的默认视图。
    </p>

    <div v-else class="vp-body">
      <div class="vp-order" data-test="vp-order">
        <div v-for="(mode, index) in settings.order" :key="mode" class="vp-row">
          <span class="vp-name">{{ labelOf(mode) }}</span>
          <button aria-label="上移"
            type="button"
            class="pd-btn pd-mini"
            :data-test="`vp-move-up-${mode}`"
            :disabled="index === 0"
            @click="move(mode, -1)"
          >↑</button>
          <button aria-label="下移"
            type="button"
            class="pd-btn pd-mini"
            :data-test="`vp-move-down-${mode}`"
            :disabled="index === settings.order.length - 1"
            @click="move(mode, 1)"
          >↓</button>
        </div>
      </div>
      <div class="vp-form">
        <label>
          默认视图
          <select data-test="vp-default" :value="settings.defaultView" @change="onDefault">
            <option v-for="mode in settings.order" :key="mode" :value="mode">{{ labelOf(mode) }}</option>
          </select>
        </label>
        <button type="button" class="pd-btn pd-mini" data-test="vp-reset" @click="onReset">恢复默认</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { storageVersion } from '../engine/storage/core'
import {
  DEFAULT_PHOTO_VIEW_PREFS,
  loadPhotoViewPrefs,
  reorderViewMode,
  setPhotoViewDefault,
  setPhotoViewEnabled,
  setPhotoViewOrder,
  type PhotoViewPrefsData,
} from '../modules/anchor/photo-view-prefs'

const emit = defineEmits<{
  (e: 'change', prefs: PhotoViewPrefsData): void
}>()

const MODE_LABELS: Record<string, string> = {
  corridor: '长廊',
  month: '按月',
  calendar: '日历',
  map: '地图',
  album: '收藏册',
  favorites: '最爱 ★',
  daily: '每日一瞬',
  tags: '标签',
  stats: '统计',
  dupes: '查重',
  storage: '存储',
}

const settings = ref<PhotoViewPrefsData>(loadPhotoViewPrefs())

// 父组件因用户切换视图而写入新的默认视图时，同步下拉回显（任何 KV 写入后都会递增版本号）
watch(storageVersion, () => {
  settings.value = loadPhotoViewPrefs()
})

function apply(next: PhotoViewPrefsData): void {
  settings.value = next
  emit('change', next)
}

function labelOf(mode: string): string {
  return MODE_LABELS[mode] ?? mode
}

function onToggle(e: Event): void {
  apply(setPhotoViewEnabled((e.target as HTMLInputElement).checked))
}

function move(mode: string, delta: number): void {
  const from = settings.value.order.indexOf(mode)
  if (from < 0) return
  const next = reorderViewMode(settings.value.order, from, from + delta)
  if (next.join('|') === settings.value.order.join('|')) return
  apply(setPhotoViewOrder(next))
}

function onDefault(e: Event): void {
  apply(setPhotoViewDefault((e.target as HTMLSelectElement).value))
}

function onReset(): void {
  apply(setPhotoViewOrder(DEFAULT_PHOTO_VIEW_PREFS.order))
  apply(setPhotoViewDefault(DEFAULT_PHOTO_VIEW_PREFS.defaultView))
}
</script>

<style scoped>
.vp { margin-top: 14px; }
.vp-toggle { display: inline-flex; align-items: center; gap: 6px; font-size: 0.82rem; cursor: pointer; }
.vp-toggle input { accent-color: var(--accent, #7dd3c0); }
.vp-hint { margin: 6px 0 0; font-size: 0.74rem; line-height: 1.6; color: var(--text-secondary, #8b8d9a); }
.vp-body { margin-top: 10px; }
.vp-order { display: flex; flex-wrap: wrap; gap: 8px; }
.vp-row {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 6px;
  border: 1px solid var(--border, rgba(150, 150, 170, 0.24));
  border-radius: 8px;
  background: var(--bg-surface, rgba(255, 255, 255, 0.05));
}
.vp-name { font-size: 0.74rem; }
.vp-form { display: inline-flex; align-items: end; gap: 8px; flex-wrap: wrap; margin-top: 10px; }
.vp-form label { display: inline-flex; flex-direction: column; gap: 4px; font-size: 0.72rem; color: var(--text-secondary, #8b8d9a); }
.vp-form select {
  min-width: 120px;
  padding: 4px 6px;
  border: 1px solid var(--border, rgba(150, 150, 170, 0.3));
  border-radius: 6px;
  background: var(--bg-surface, rgba(255, 255, 255, 0.06));
  color: var(--text-primary, inherit);
  font-size: 0.76rem;
}
</style>

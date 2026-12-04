<template>
  <div class="pev" data-test="event-panel">
    <label class="pev-toggle">
      <input type="checkbox" data-test="evt-toggle" :checked="settings.enabled" @change="onToggle" />
      按事件 / 场景自动分组
    </label>
    <p v-if="!settings.enabled" class="pev-hint">
      默认关闭。开启后按「日期邻近 + 同地点或同标签」自动聚成事件集；纯派生、可重算、不覆盖手工相册、不联网。
    </p>

    <div v-else class="pev-body">
      <label class="pev-gap-label">
        最大间隔天数
        <input
          v-model.number="gap"
          type="number"
          min="1"
          max="31"
          step="1"
          data-test="evt-gap"
          @change="onGap"
        />
      </label>

      <div v-if="events.length" class="pev-events">
        <div v-for="evt in events" :key="evt.key" class="pev-event" data-test="evt-event">
          <div class="pev-event-head">
            <strong data-test="evt-event-name">{{ evt.name }}</strong>
            <span class="pev-reason">{{ evt.reason }}</span>
          </div>
          <div class="pev-meta">
            {{ evt.startDate }} ~ {{ evt.endDate }} · {{ evt.entries.length }} 天 · {{ evt.photoCount }} 张
          </div>
          <button
            v-if="evt.cover"
            type="button"
            class="pev-cover"
            :data-test="`evt-open-${evt.cover.date}`"
            :aria-label="`查看 ${evt.name} ${evt.cover.date} 的照片`"
            @click="emit('open', { date: evt.cover.date, index: evt.cover.index })"
          >
            <img :src="evt.cover.thumb" alt="" />
          </button>
        </div>
      </div>
      <p v-else class="pev-hint" data-test="evt-empty">
        还没有满足条件的事件。给邻近日期的照片指派同一地点或相同标签后，这里会自动生成事件集。
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { PhotoEntry } from '../modules/anchor/photo-diary'
import { useMap } from '../modules/map/map'
import {
  groupPhotoEvents,
  loadPhotoEvents,
  setPhotoEventGapDays,
  setPhotoEventsEnabled,
  syncEventToIndex,
  type PhotoEventSet,
  type PhotoEventsData,
} from '../modules/anchor/photo-events'

const props = defineProps<{
  entries: PhotoEntry[]
}>()

const emit = defineEmits<{
  (e: 'open', payload: { date: string; index: number }): void
}>()

const { places, load: loadPlaces } = useMap()
loadPlaces()

const settings = ref<PhotoEventsData>(loadPhotoEvents())
const gap = ref<number>(settings.value.maxGapDays)
const events = computed(() => groupPhotoEvents(props.entries, places.value, gap.value))

/** 清空全部条目的事件名（含已解散事件），只写索引里已存在的文档 */
function clearEventNames(): void {
  for (const entry of props.entries) syncEventToIndex(entry, '')
}

/** 先全量清空再写当前事件名，保证事件解散 / 改名后索引不残留 */
function syncEventNames(list: PhotoEventSet[]): void {
  clearEventNames()
  for (const event of list) {
    for (const entry of event.entries) syncEventToIndex(entry, event.name)
  }
}

// 开启时同步事件名；由 true 变 false 时清空。默认关 / 从未开启时完全不写索引。
watch(
  [events, () => settings.value.enabled],
  ([nextEvents, enabled], previous) => {
    const wasEnabled = Array.isArray(previous) && previous[1] === true
    if (enabled !== true) {
      if (wasEnabled) clearEventNames()
      return
    }
    syncEventNames(nextEvents)
  },
  { immediate: true },
)

function onToggle(e: Event): void {
  settings.value = setPhotoEventsEnabled((e.target as HTMLInputElement).checked)
}

function onGap(): void {
  // 非法值（空串 / 越界）由归一化层回落到默认 3，回填输入框避免界面与配置分叉。
  const next = setPhotoEventGapDays(gap.value)
  settings.value = next
  gap.value = next.maxGapDays
}
</script>

<style scoped>
.pev { margin-top: 14px; }
.pev-toggle { display: inline-flex; align-items: center; gap: 6px; font-size: 0.82rem; cursor: pointer; }
.pev-toggle input { accent-color: var(--accent, #7dd3c0); }
.pev-hint { margin: 6px 0 0; font-size: 0.74rem; line-height: 1.6; color: var(--text-secondary, #8b8d9a); }
.pev-body { margin-top: 10px; }
.pev-gap-label {
  display: inline-flex;
  flex-direction: column;
  gap: 4px;
  font-size: 0.72rem;
  color: var(--text-secondary, #8b8d9a);
}
.pev-gap-label input {
  min-width: 96px;
  padding: 4px 6px;
  border: 1px solid var(--border, rgba(150, 150, 170, 0.3));
  border-radius: 6px;
  background: var(--bg-surface, rgba(255, 255, 255, 0.06));
  color: var(--text-primary, inherit);
  font-size: 0.76rem;
}
.pev-events { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 10px; margin-top: 14px; }
.pev-event {
  padding: 10px;
  border: 1px solid var(--border, rgba(150, 150, 170, 0.24));
  border-radius: 10px;
  background: var(--bg-surface, rgba(255, 255, 255, 0.05));
}
.pev-event-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.pev-event-head strong { font-size: 0.82rem; }
.pev-reason { font-size: 0.7rem; color: var(--accent-text, var(--accent, #7dd3c0)); }
.pev-meta { margin-top: 4px; font-size: 0.7rem; line-height: 1.5; color: var(--text-secondary, #8b8d9a); }
.pev-cover {
  width: 64px;
  height: 64px;
  margin-top: 8px;
  padding: 0;
  border: 1px solid var(--border, rgba(150, 150, 170, 0.3));
  border-radius: 8px;
  overflow: hidden;
  cursor: pointer;
  background: transparent;
}
.pev-cover img { width: 100%; height: 100%; object-fit: cover; display: block; }
</style>

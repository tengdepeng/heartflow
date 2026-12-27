<template>
  <section class="cs-panel" aria-label="多日历同步">
    <div class="hf-panel-head cs-head">
      <span class="hf-panel-title cs-title">📡 日历同步</span>
      <span class="hf-panel-sub cs-sub">本地优先 · 外部写入需桌面后端</span>
    </div>

    <div class="cs-block">
      <span class="cs-label">同步源</span>
      <p v-if="sources.length === 0" class="cs-empty">还没有同步源。先添加一个本地或演示源。</p>
      <div v-for="s in sources" :key="s.id" class="cs-source">
        <div class="cs-source-main">
          <span class="cs-source-name">{{ s.name }}</span>
          <span class="cs-tag">{{ s.kind }}</span>
          <span class="cs-tag" :class="s.status === 'ok' ? 'is-ok' : ''">{{ s.status }}</span>
        </div>
        <div class="cs-source-meta">
          <span>{{ s.enabled ? '已启用' : '已暂停' }}</span>
          <span v-if="s.lastFetchedAt">上次同步 {{ formatTime(s.lastFetchedAt) }}</span>
          <span v-if="s.lastError" class="cs-error">{{ s.lastError }}</span>
        </div>
        <div class="cs-actions">
          <button type="button" class="hf-btn" @click="toggleSource(s)">
            {{ s.enabled ? '暂停' : '启用' }}
          </button>
          <button type="button" class="hf-btn" :disabled="syncing" @click="syncOne(s.id)">立即同步</button>
          <button type="button" class="hf-btn hf-btn--danger" @click="removeSource(s.id)">删除</button>
        </div>
      </div>
      <div v-if="sources.length > 0" class="cs-actions">
        <button type="button" class="hf-btn hf-btn--primary" :disabled="syncing" @click="syncAll">同步全部启用源</button>
      </div>
    </div>

    <div class="cs-block">
      <span class="cs-label">添加同步源</span>
      <div class="cs-row">
        <select v-model="newKind" class="cs-select" aria-label="源类型">
          <option v-for="kind in capabilities.availableKinds" :key="kind" :value="kind">{{ kind }}</option>
        </select>
        <input v-model="newName" class="cs-input" type="text" placeholder="名称，例如：我的演示日历" aria-label="源名称" />
        <input
          v-if="newKind === 'ical' || newKind === 'caldav'"
          v-model="newUrl"
          class="cs-input cs-input-wide"
          type="text"
          placeholder="https://…"
          aria-label="日历 URL"
        />
        <button type="button" class="hf-btn hf-btn--primary" :disabled="!newName.trim()" @click="addNewSource">添加</button>
      </div>
      <p class="cs-hint">
        CalDAV / OAuth 凭据不在浏览器侧明文保存；桌面安全存储就绪后再补。ical 源只读。
      </p>
    </div>

    <div class="cs-block">
      <span class="cs-label">新增本地事件</span>
      <div class="cs-row">
        <select v-model="writeSourceId" class="cs-select" aria-label="写入目标">
          <option v-for="s in writableSources" :key="s.id" :value="s.id">{{ s.name }}</option>
        </select>
        <input v-model="eventTitle" class="cs-input" type="text" placeholder="事件标题" aria-label="事件标题" />
        <input v-model="eventStart" class="cs-input" type="datetime-local" aria-label="开始时间" />
        <span class="cs-sep">→</span>
        <input v-model="eventEnd" class="cs-input" type="datetime-local" aria-label="结束时间" />
        <button type="button" class="hf-btn hf-btn--primary" :disabled="!canWrite" @click="writeEvent">写入</button>
      </div>
      <p v-if="writeStatus" class="hf-panel-status cs-status" role="status">{{ writeStatus }}</p>
    </div>

    <div class="cs-block">
      <span class="cs-label">近期事件 · {{ events.length }}</span>
      <p v-if="events.length === 0" class="cs-empty">同步后事件会显示在这里。</p>
      <div v-for="e in events" :key="`${e.sourceId}:${e.uid}`" class="cs-event">
        <span class="cs-event-time">{{ formatTime(e.start) }}</span>
        <span class="cs-event-title">{{ e.title }}</span>
        <span class="cs-tag">{{ e.sourceId }}</span>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  addSource,
  createLocalCalendarEvent,
  deleteSource,
  fetchAll,
  fetchAndMerge,
  getCalendarCapabilities,
  listEvents,
  listSources,
  updateSource,
  writeEventToSource,
} from '../engine/calendar/api'
import type { CalendarEvent, CalendarSource, CalendarSourceKind } from '../engine/calendar/types'

const capabilities = getCalendarCapabilities()
const sources = ref<CalendarSource[]>([])
const events = ref<CalendarEvent[]>([])
const syncing = ref(false)
const writeStatus = ref('')

const newKind = ref<CalendarSourceKind>(capabilities.availableKinds[0] ?? 'local')
const newName = ref('')
const newUrl = ref('')
const writeSourceId = ref('')
const eventTitle = ref('')
const eventStart = ref('')
const eventEnd = ref('')

const writableSources = computed(() => sources.value.filter((s) => s.kind === 'local' || s.kind === 'mock'))
const canWrite = computed(() => {
  if (!writeSourceId.value || !eventTitle.value.trim() || !eventStart.value || !eventEnd.value) return false
  return new Date(eventEnd.value).getTime() > new Date(eventStart.value).getTime()
})

function refresh(): void {
  sources.value = listSources()
  if (!writableSources.value.some((s) => s.id === writeSourceId.value)) {
    writeSourceId.value = writableSources.value[0]?.id ?? ''
  }
  const start = Date.now() - 7 * 86400_000
  const end = Date.now() + 30 * 86400_000
  events.value = listEvents({ start, end })
}

function formatTime(ms: number): string {
  const d = new Date(ms)
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function addNewSource(): void {
  const config = (newKind.value === 'ical' || newKind.value === 'caldav') && newUrl.value.trim()
    ? { url: newUrl.value.trim() }
    : {}
  addSource({
    kind: newKind.value,
    name: newName.value.trim(),
    enabled: true,
    pollIntervalMin: 0,
    syncWindowDays: 30,
    config,
  })
  newName.value = ''
  newUrl.value = ''
  refresh()
}

function toggleSource(source: CalendarSource): void {
  updateSource(source.id, { enabled: !source.enabled })
  refresh()
}

function removeSource(id: string): void {
  deleteSource(id)
  refresh()
}

async function syncOne(id: string): Promise<void> {
  syncing.value = true
  try {
    await fetchAndMerge(id)
  } finally {
    syncing.value = false
    refresh()
  }
}

async function syncAll(): Promise<void> {
  syncing.value = true
  try {
    await fetchAll()
  } finally {
    syncing.value = false
    refresh()
  }
}

async function writeEvent(): Promise<void> {
  if (!canWrite.value) return
  const event = createLocalCalendarEvent({
    title: eventTitle.value,
    start: new Date(eventStart.value).getTime(),
    end: new Date(eventEnd.value).getTime(),
  })
  const result = await writeEventToSource(writeSourceId.value, event)
  writeStatus.value = result.ok
    ? `已写入 ${result.sourceId} · ${result.status}`
    : `写入失败：${result.error}（本地事件未改变）`
  if (result.ok) {
    eventTitle.value = ''
    eventStart.value = ''
    eventEnd.value = ''
  }
  refresh()
}

defineExpose({ syncAll, refresh })
onMounted(refresh)
</script>

<style scoped>
.cs-panel {
  border: 1px solid rgba(140, 160, 190, 0.24);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg);
  margin: var(--hf-s-md) 0;
  background: linear-gradient(135deg, rgba(60, 70, 90, 0.35), rgba(40, 48, 64, 0.25));
  color: var(--w2-cs-fg, #dce4f0);
}
.cs-head { display: flex; align-items: baseline; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); }
.cs-title { font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); }
.cs-sub, .cs-hint, .cs-empty, .cs-source-meta {
  font-size: var(--hf-f-xs);
  color: var(--w2-cs-muted-fg, #9aa7ba);
}
.cs-label { display: block; font-size: var(--hf-f-xs); color: var(--w2-cs-muted-fg, #9aa7ba); margin-bottom: var(--hf-s-sm); }
.cs-block { margin-bottom: var(--hf-s-md); }
.cs-row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--hf-s-sm); }
.cs-select, .cs-input {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.3);
  background: rgba(20, 26, 38, 0.7);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
  font-size: var(--hf-f-sm);
}
.cs-input-wide { flex: 1 1 240px; }
.cs-sep { color: var(--w2-cs-muted-fg, #9aa7ba); }
.cs-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.35);
  background: transparent;
  color: #c6d0e0;
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.cs-btn-primary { background: rgba(var(--accent-rgb), .24); border-color: rgba(var(--accent-rgb), .6); color: #eaf5fb; }
.cs-btn-danger { color: var(--danger); border-color: rgba(var(--danger-rgb), .5); }
.cs-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.cs-source, .cs-event {
  border: 1px solid rgba(140, 160, 190, 0.16);
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-sm);
  margin-bottom: var(--hf-s-xs);
  background: rgba(20, 26, 38, 0.45);
}
.cs-source-main, .cs-source-meta, .cs-event { display: flex; flex-wrap: wrap; align-items: center; gap: var(--hf-s-sm); }
.cs-source-name { font-weight: var(--hf-fw-medium); }
.cs-tag {
  font-size: var(--hf-f-2xs, var(--hf-f-xs));
  padding: 2px 6px;
  border-radius: var(--hf-r-sm);
  background: rgba(140, 160, 190, 0.18);
  color: #c6d0e0;
}
.cs-tag.is-ok { color: #a8e0b8; }
.cs-actions { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); margin-top: var(--hf-s-xs); }
.cs-error { color: #f0b8b8; }
.cs-status { font-size: var(--hf-f-xs); color: var(--w2-cs-muted-fg, #9aa7ba); }
.cs-event-time { font-variant-numeric: tabular-nums; color: #c6d0e0; }
.cs-event-title { flex: 1 1 160px; }

[data-bg="light"] .cs-panel {
  --w2-cs-fg: #2a2420;
  --w2-cs-muted-fg: #4a4034;
  background: linear-gradient(135deg, rgba(246, 240, 228, 0.9), rgba(236, 228, 212, 0.9));
  border-color: rgba(88, 72, 52, 0.3);
}
[data-bg="light"] .cs-select,
[data-bg="light"] .cs-input { background: #fffdf7; color: #2a2420; border-color: rgba(88, 72, 52, 0.35); }
[data-bg="light"] .cs-btn { color: #3a3024; border-color: rgba(88, 72, 52, 0.35); }
[data-bg="light"] .cs-btn-primary { color: #2a2420; background: rgba(180, 140, 80, 0.2); border-color: rgba(140, 100, 50, 0.6); }
[data-bg="light"] .cs-btn-danger { color: #8c3030; border-color: rgba(150, 50, 50, 0.5); }
[data-bg="light"] .cs-source,
[data-bg="light"] .cs-event { background: rgba(255, 253, 248, 0.7); border-color: rgba(88, 72, 52, 0.2); }
[data-bg="light"] .cs-tag { color: #3a3024; background: rgba(88, 72, 52, 0.12); }
[data-bg="light"] .cs-tag.is-ok { color: #24613a; }
[data-bg="light"] .cs-event-time { color: #3a3024; }
</style>

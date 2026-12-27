<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance ev-view">
    <RoomLayout :headless="shellProps.embedded" title="条目多视图" subtitle="同一批记录，四种看法 · 本地属性查询" size="hero">
      <template #actions>
        <button type="button" class="hf-btn" @click="router.push('/study')">思绪书房</button>
        <button type="button" class="hf-btn" @click="router.push('/knowledge')">经略阁</button>
      </template>

      <!-- 视图切换：同一数据源，四种投影 -->
      <section data-enter class="ev-viewbar">
        <span class="ev-label">视图</span>
        <button
          v-for="m in VIEW_TABS" :key="m.value" type="button"
          :class="['ev-tab', { active: mode === m.value }]"
          :data-test="'view-' + m.value"
          @click="mode = m.value"
        >{{ m.label }}</button>
        <span class="ev-count">{{ rows.length }} 条</span>
      </section>

      <!-- 属性查询：标签值 / 维度 / 状态 -->
      <section data-enter class="ev-querybar">
        <span class="ev-label">查询</span>
        <input v-model="tagDraft" class="ev-input" placeholder="标签值（回车加入，如：阅读）"
          data-test="tag-input" @keyup.enter="addTag" aria-label="查询标签值" />
        <span class="ev-chips">
          <button v-for="t in activeTags" :key="t" type="button" class="ev-chip" :data-test="'tag-chip-' + t" @click="removeTag(t)">
            {{ t }} ×
          </button>
        </span>
        <select v-model="dimension" class="ev-select" data-test="dimension-select" aria-label="标签维度">
          <option value="">全部维度</option>
          <option v-for="d in DIMENSIONS" :key="d" :value="d">{{ d }}</option>
        </select>
        <select v-model="status" class="ev-select" data-test="status-select" aria-label="状态">
          <option value="">全部状态</option>
          <option v-for="s in STATUSES" :key="s" :value="s">{{ s }}</option>
        </select>
        <button type="button" class="hf-btn" data-test="clear-query" @click="clearQuery">清空</button>
      </section>

      <EmptyState v-if="entries.length === 0" title="还没有条目" hint="条目统一在此汇聚——先去思绪书房或逐日心锚写点什么"
        :glow="false" cta-label="" />
      <EmptyState v-else-if="rows.length === 0" title="没有匹配的条目" hint="换个标签或维度试试"
        :glow="false" cta-label="" />

      <!-- 表格视图 -->
      <section v-else-if="mode === 'table'" class="ev-table" data-test="view-table-body">
        <div class="ev-row ev-row-head">
          <span>标题</span><span>标签</span><span>状态</span><span>发生时间</span>
        </div>
        <div v-for="r in table" :key="r.id" class="ev-row" :data-test="'row-' + r.id">
          <span class="ev-row-title">{{ r.title }}<em v-if="r.excerpt">{{ r.excerpt }}</em></span>
          <span class="ev-row-tags">{{ r.tags.map(t => t.value).join(' · ') || '—' }}</span>
          <span>{{ r.status }}</span>
          <span>{{ r.occurredAt ? r.occurredAt.slice(0, 10) : '—' }}</span>
        </div>
      </section>

      <!-- 看板视图：按标签值分列 -->
      <section v-else-if="mode === 'board'" class="ev-board" data-test="view-board-body">
        <div v-for="col in board" :key="col.key" class="ev-col" :data-test="'col-' + col.key">
          <div class="ev-col-head">{{ col.label }} <b>{{ col.entries.length }}</b></div>
          <div v-for="r in col.entries" :key="r.id" class="ev-card">{{ r.title }}</div>
        </div>
      </section>

      <!-- 日历视图：按真实发生日期分桶 -->
      <section v-else-if="mode === 'calendar'" class="ev-calendar" data-test="view-calendar-body">
        <div v-for="day in calendar" :key="day.date" class="ev-day" :data-test="'day-' + day.date">
          <div class="ev-day-head">{{ day.date }}</div>
          <div v-for="r in day.entries" :key="r.id" class="ev-card">{{ r.title }}</div>
        </div>
        <p v-if="calendar.length === 0" class="ev-hint">当前条目没有填写发生日期，日历视图为空——不会用记录时间冒充。</p>
      </section>

      <!-- 时间线视图：无日期排末尾 -->
      <section v-else class="ev-timeline" data-test="view-timeline-body">
        <div v-for="n in timeline" :key="n.entry.id" class="ev-node" :data-test="'node-' + n.entry.id">
          <span class="ev-node-date">{{ n.date ?? '无日期' }}</span>
          <span class="ev-node-title">{{ n.entry.title }}</span>
        </div>
      </section>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
const shellProps = defineProps<{ embedded?: boolean }>()
import { computed, ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'
import { useViewEntrance } from '../composables/useViewEntrance'
import { getEntryStore } from '../engine/storage/entry'
import {
  buildAllViews, queryEntries,
  type EntryViewMode,
} from '../modules/entry/entry-views'
import type { Entry, EntryStatus, TagDimension } from '../modules/entry/types'

const { entranceRef, entranceClass } = useViewEntrance()
const router = useRouter()

const VIEW_TABS: Array<{ value: EntryViewMode; label: string }> = [
  { value: 'table', label: '表格' },
  { value: 'board', label: '看板' },
  { value: 'calendar', label: '日历' },
  { value: 'timeline', label: '时间线' },
]
const DIMENSIONS: TagDimension[] = ['domain', 'emotion', 'event', 'person', 'object']
const STATUSES: EntryStatus[] = ['normal', 'gestating', 'conflict', 'archived']

const mode = ref<EntryViewMode>('table')
const entries = ref<Entry[]>([])
const tagDraft = ref('')
const activeTags = ref<string[]>([])
const dimension = ref<TagDimension | ''>('')
const status = ref<EntryStatus | ''>('')

function refresh() {
  entries.value = getEntryStore().entries
}

onMounted(refresh)

const filtered = computed(() => queryEntries(entries.value, {
  tagValues: activeTags.value,
  dimensions: dimension.value ? [dimension.value] : undefined,
  statuses: status.value ? [status.value] : undefined,
}))
const views = computed(() => buildAllViews(filtered.value))
const rows = computed(() => views.value.table)
const table = computed(() => views.value.table)
const board = computed(() => views.value.board)
const calendar = computed(() => views.value.calendar)
const timeline = computed(() => views.value.timeline)

function addTag() {
  const v = tagDraft.value.trim()
  if (v && !activeTags.value.includes(v)) activeTags.value = [...activeTags.value, v]
  tagDraft.value = ''
}
function removeTag(v: string) {
  activeTags.value = activeTags.value.filter((t) => t !== v)
}
function clearQuery() {
  activeTags.value = []
  dimension.value = ''
  status.value = ''
}
</script>

<style scoped>
.ev-view { display: block; }
.ev-viewbar, .ev-querybar {
  display: flex; align-items: center; flex-wrap: wrap; gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.ev-label { font-size: var(--hf-f-xs); color: var(--text-faint); }
.ev-count { margin-left: auto; font-size: var(--hf-f-xs); color: var(--text-faint); }
.ev-btn, .ev-tab, .ev-chip {
  border: 1px solid rgba(var(--accent-rgb), 0.2); background: rgba(var(--bg-card-rgb), 0.5);
  color: var(--text-secondary); border-radius: var(--hf-r-sm); padding: 5px 11px;
  font-size: var(--hf-f-xs); cursor: pointer;
}
.ev-tab.active { background: rgba(var(--accent-rgb), 0.18); color: var(--text-bright); border-color: var(--accent); }
.ev-chip { border-color: var(--accent); color: var(--text-bright); }
.ev-input, .ev-select {
  border: 1px solid rgba(var(--accent-rgb), 0.2); background: rgba(var(--bg-card-rgb), 0.5);
  color: var(--text-primary); border-radius: var(--hf-r-sm); padding: 5px 9px;
  font-size: var(--hf-f-xs);
}
.ev-input { min-width: 180px; }
.ev-chips { display: inline-flex; gap: 6px; flex-wrap: wrap; }
.ev-table { display: flex; flex-direction: column; border: 1px solid rgba(var(--accent-rgb), 0.12); border-radius: var(--hf-r-md); overflow: hidden; }
.ev-row { display: grid; grid-template-columns: 2fr 1.4fr 0.7fr 0.9fr; gap: 8px; padding: 9px 12px; font-size: var(--hf-f-xs); border-bottom: 1px solid rgba(var(--accent-rgb), 0.08); color: var(--text-secondary); }
.ev-row:last-child { border-bottom: none; }
.ev-row-head { color: var(--text-faint); background: rgba(var(--accent-rgb), 0.06); }
.ev-row-title { color: var(--text-bright); display: flex; flex-direction: column; gap: 2px; }
.ev-row-title em { font-style: normal; color: var(--text-faint); font-size: var(--hf-f-xs); }
.ev-board { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: var(--hf-s-md); }
.ev-col { border: 1px solid rgba(var(--accent-rgb), 0.12); border-radius: var(--hf-r-md); padding: var(--hf-s-sm); background: rgba(var(--bg-card-rgb), 0.35); }
.ev-col-head { font-size: var(--hf-f-xs); color: var(--text-bright); margin-bottom: 8px; }
.ev-col-head b { color: var(--text-faint); font-weight: normal; }
.ev-card { font-size: var(--hf-f-xs); color: var(--text-secondary); padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-sm); background: rgba(var(--accent-rgb), 0.06); margin-bottom: 6px; }
.ev-calendar { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.ev-day { border-left: 2px solid var(--accent); padding-left: var(--hf-s-sm); }
.ev-day-head { font-size: var(--hf-f-xs); color: var(--text-bright); margin-bottom: 6px; }
.ev-timeline { display: flex; flex-direction: column; gap: 6px; }
.ev-node { display: flex; gap: var(--hf-s-md); font-size: var(--hf-f-xs); padding: 6px 0; border-bottom: 1px solid rgba(var(--accent-rgb), 0.08); }
.ev-node-date { color: var(--text-faint); min-width: 88px; }
.ev-node-title { color: var(--text-secondary); }
.ev-hint { font-size: var(--hf-f-xs); color: var(--text-faint); }
[data-bg="light"] .ev-row, [data-bg="light"] .ev-card,
[data-bg="light"] .ev-node-title, [data-bg="light"] .ev-day-head { color: var(--text-primary); }
@media (max-width: 760px) {
  .ev-row { grid-template-columns: 1fr 1fr; }
}
</style>

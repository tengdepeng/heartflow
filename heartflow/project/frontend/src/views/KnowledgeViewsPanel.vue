<template>
  <div class="kv-view">
    <RoomLayout :headless="shellProps.embedded" title="知识多视图" subtitle="同一批知识节点，四种看法 · 本地属性组合查询" size="hero">
      <!-- 视图切换：同一数据源，四种投影 -->
      <section data-enter class="kv-viewbar">
        <span class="kv-label">视图</span>
        <button
          v-for="m in VIEW_TABS" :key="m.value" type="button"
          :class="['kv-tab', { active: mode === m.value }]"
          :data-test="'view-' + m.value"
          @click="mode = m.value"
        >{{ m.label }}</button>
        <span class="kv-count">{{ filtered.length }} / {{ nodes.length }} 条</span>
        <button type="button" class="hf-btn" data-test="refresh" @click="refresh">刷新</button>
      </section>

      <!-- 属性查询：关键词 / 标签 / 分类 / 优先级 / 房间 / 截止时间 -->
      <section data-enter class="kv-querybar">
        <input v-model="keyword" class="kv-input" placeholder="关键词（标题 / 描述 / 标签）"
          data-test="keyword-input" aria-label="关键词（标题 / 描述 / 标签）" />
        <input v-model="tagDraft" class="kv-input" placeholder="标签（回车加入）"
          data-test="tag-input" @keyup.enter="addTag" aria-label="标签（回车加入）" />
        <span class="kv-chips">
          <button v-for="t in activeTags" :key="t" type="button" class="kv-chip" :data-test="'tag-chip-' + t" @click="removeTag(t)">
            {{ t }} ×
          </button>
        </span>
        <select v-model="cat" class="kv-select" data-test="cat-select" aria-label="知识分类">
          <option value="">全部分类</option>
          <option v-for="c in CATS" :key="c" :value="c">{{ CATEGORY_LABELS[c] }}</option>
        </select>
        <select v-model="priority" class="kv-select" data-test="priority-select" aria-label="优先级">
          <option value="">全部优先级</option>
          <option value="high">high</option>
          <option value="normal">normal</option>
          <option value="low">low</option>
        </select>
        <select v-model="room" class="kv-select" data-test="room-select" aria-label="关联房间">
          <option value="">全部房间</option>
          <option v-for="r in rooms" :key="r" :value="r">{{ r }}</option>
          <option value="__none__">未关联房间</option>
        </select>
        <label class="kv-range">截止
          <input v-model="dueFrom" type="date" class="kv-input" data-test="due-from" aria-label="截止下界" />
          <span>→</span>
          <input v-model="dueTo" type="date" class="kv-input" data-test="due-to" aria-label="截止上界" />
        </label>
        <button type="button" class="hf-btn" data-test="clear-query" @click="clearQuery">清空</button>
      </section>

      <EmptyState v-if="nodes.length === 0" title="经略阁还没有知识节点" hint="先去经略阁添加节点——查询视图不会替你编造内容"
        :glow="false" cta-label="" />
      <EmptyState v-else-if="filtered.length === 0" title="没有匹配的节点" hint="换一组标签或分类试试"
        :glow="false" cta-label="" />

      <!-- 表格视图 -->
      <section v-else-if="mode === 'table'" class="kv-table" data-test="view-table-body">
        <div class="kv-row kv-row-head">
          <span>标题</span><span>分类</span><span>标签</span><span>优先级</span><span>截止</span><span>关联房间</span>
        </div>
        <div v-for="r in table" :key="r.id" class="kv-row" :data-test="'row-' + r.id">
          <span class="kv-row-title">{{ r.title }}<em v-if="r.desc">{{ r.desc }}</em></span>
          <span>{{ CATEGORY_LABELS[r.cat] }}</span>
          <span>{{ r.tags.join(' · ') || '—' }}</span>
          <span>{{ r.priority ?? '—' }}</span>
          <span>{{ r.due ?? '—' }}</span>
          <span>{{ r.roomId ?? '—' }}</span>
        </div>
      </section>

      <!-- 看板视图：按知识分类分列 -->
      <section v-else-if="mode === 'board'" class="kv-board" data-test="view-board-body">
        <div v-for="col in board" :key="col.key" class="kv-col" :data-test="'col-' + col.key">
          <div class="kv-col-head">{{ col.label }} <b>{{ col.nodes.length }}</b></div>
          <div v-for="r in col.nodes" :key="r.id" class="kv-card">{{ r.title }}</div>
        </div>
      </section>

      <!-- 日历视图：只按真实 due 分桶 -->
      <section v-else-if="mode === 'calendar'" class="kv-calendar" data-test="view-calendar-body">
        <div v-for="day in calendar" :key="day.date" class="kv-day" :data-test="'day-' + day.date">
          <div class="kv-day-head">{{ day.date }}</div>
          <div v-for="r in day.nodes" :key="r.id" class="kv-card">{{ r.title }}</div>
        </div>
        <p v-if="calendar.length === 0" class="kv-hint">当前节点没有填写截止时间，日历视图为空——不会用创建时间冒充。</p>
      </section>

      <!-- 时间线视图：按真实创建时间 -->
      <section v-else class="kv-timeline" data-test="view-timeline-body">
        <div v-for="n in timeline" :key="n.node.id" class="kv-node" :data-test="'node-' + n.node.id">
          <span class="kv-node-date">{{ n.date }}</span>
          <span class="kv-node-title">{{ n.node.title }}</span>
          <span class="kv-node-cat">{{ CATEGORY_LABELS[n.node.cat] }}</span>
        </div>
      </section>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'
import { storage } from '../engine/storage'
import { toKnowledgeNode } from '../modules/knowledge/knowledge-source'
import { KNOWLEDGE_NODES_KEY } from '../modules/knowledge/knowledge-tower'
import type { KNode } from '../modules/knowledge/knowledge-tower'
import {
  buildAllKnowledgeViews, queryKnowledgeNodes,
  KNOWLEDGE_CATEGORY_LABELS,
  type KnowledgeViewMode,
} from '../modules/knowledge/knowledge-views'
import type { KnowledgeCategory, KnowledgeNode } from '../modules/knowledge/types'

const shellProps = defineProps<{ embedded?: boolean }>()

const VIEW_TABS: Array<{ value: KnowledgeViewMode; label: string }> = [
  { value: 'table', label: '表格' },
  { value: 'board', label: '看板' },
  { value: 'calendar', label: '日历' },
  { value: 'timeline', label: '时间线' },
]
const CATS: KnowledgeCategory[] = ['concept', 'rule', 'frame', 'insight', 'pitfall', 'metaphor']
const CATEGORY_LABELS = KNOWLEDGE_CATEGORY_LABELS

const mode = ref<KnowledgeViewMode>('table')
const nodes = ref<KnowledgeNode[]>([])
const keyword = ref('')
const tagDraft = ref('')
const activeTags = ref<string[]>([])
const cat = ref<KnowledgeCategory | ''>('')
const priority = ref<'high' | 'normal' | 'low' | ''>('')
const room = ref('')
const dueFrom = ref('')
const dueTo = ref('')

// 直读真源 + 统一适配器：不初始化 useKnowledgeBridge 的 19 个子模块，
// 与 knowledge-bridge.getNodes() 同口径，且不依赖经略阁挂载顺序。
function refresh() {
  nodes.value = storage.getKV<KNode[]>(KNOWLEDGE_NODES_KEY, []).map(toKnowledgeNode)
}

onMounted(refresh)

const rooms = computed(() =>
  Array.from(new Set(nodes.value.map((n) => n.roomId).filter((r): r is string => !!r))).sort(),
)

const filtered = computed(() => queryKnowledgeNodes(nodes.value, {
  keyword: keyword.value,
  tags: activeTags.value,
  cats: cat.value ? [cat.value] : undefined,
  priorities: priority.value ? [priority.value] : undefined,
  rooms: room.value === '__none__' ? [''] : room.value ? [room.value] : undefined,
  dueFrom: dueFrom.value || undefined,
  dueTo: dueTo.value || undefined,
}))
const views = computed(() => buildAllKnowledgeViews(filtered.value))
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
  keyword.value = ''
  activeTags.value = []
  tagDraft.value = ''
  cat.value = ''
  priority.value = ''
  room.value = ''
  dueFrom.value = ''
  dueTo.value = ''
}
</script>

<style scoped>
.kv-view { display: block; }
.kv-viewbar, .kv-querybar {
  display: flex; align-items: center; flex-wrap: wrap; gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.kv-label { font-size: var(--hf-f-xs); color: var(--text-faint); }
.kv-count { margin-left: auto; font-size: var(--hf-f-xs); color: var(--text-faint); }
.kv-btn, .kv-tab, .kv-chip {
  border: 1px solid rgba(var(--accent-rgb), 0.2); background: rgba(var(--bg-card-rgb), 0.6);
  color: var(--accent-text); border-radius: var(--hf-r-sm); padding: var(--hf-s-xxs) var(--hf-s-md);
  font: inherit; font-size: var(--hf-f-xs); cursor: pointer;
}
.kv-tab.active, .kv-chip { background: rgba(var(--accent-rgb), 0.14); border-color: rgba(var(--accent-rgb), 0.45); }
.kv-input, .kv-select {
  border: 1px solid rgba(var(--accent-rgb), 0.2); background: rgba(var(--bg-card-rgb), 0.6);
  color: var(--text-primary); border-radius: var(--hf-r-sm); padding: var(--hf-s-xxs) var(--hf-s-sm);
  font: inherit; font-size: var(--hf-f-xs);
}
.kv-input { min-width: 150px; }
.kv-chips { display: inline-flex; flex-wrap: wrap; gap: var(--hf-s-xxs); }
.kv-range { display: inline-flex; align-items: center; gap: var(--hf-s-xxs); font-size: var(--hf-f-xs); color: var(--text-secondary); }
.kv-range .kv-input { min-width: 120px; }
.kv-table { display: flex; flex-direction: column; border: 1px solid rgba(var(--accent-rgb), 0.14); border-radius: var(--hf-r-sm); overflow: hidden; }
.kv-row {
  display: grid; grid-template-columns: 2.2fr 0.8fr 1.4fr 0.8fr 1fr 1fr;
  gap: var(--hf-s-sm); padding: 9px var(--hf-s-md); font-size: var(--hf-f-xs);
  border-bottom: 1px solid rgba(var(--accent-rgb), 0.1); color: var(--text-secondary);
}
.kv-row:last-child { border-bottom: 0; }
.kv-row-head { background: rgba(var(--accent-rgb), 0.06); color: var(--text-primary); }
.kv-row-title { color: var(--text-primary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.kv-row-title em { display: block; font-style: normal; color: var(--text-faint); font-size: var(--hf-f-micro); overflow: hidden; text-overflow: ellipsis; }
.kv-board { display: flex; gap: var(--hf-s-md); overflow-x: auto; padding-bottom: var(--hf-s-sm); }
.kv-col { flex: 1 0 180px; border: 1px solid rgba(var(--accent-rgb), 0.14); border-radius: var(--hf-r-sm); padding: var(--hf-s-sm); background: rgba(var(--bg-card-rgb), 0.4); }
.kv-col-head { font-size: var(--hf-f-xs); color: var(--text-primary); margin-bottom: var(--hf-s-sm); }
.kv-col-head b { color: var(--text-faint); }
.kv-card { padding: var(--hf-s-xxs) var(--hf-s-sm); margin-bottom: var(--hf-s-xxs); border-radius: var(--hf-r-xs, 4px); background: rgba(var(--accent-rgb), 0.08); font-size: var(--hf-f-xs); }
.kv-calendar { display: flex; flex-direction: column; gap: var(--hf-s-md); }
.kv-day { border-left: 2px solid rgba(var(--accent-rgb), 0.4); padding-left: var(--hf-s-md); }
.kv-day-head { font-size: var(--hf-f-xs); color: var(--text-primary); margin-bottom: var(--hf-s-xxs); }
.kv-hint { font-size: var(--hf-f-xs); color: var(--text-faint); }
.kv-timeline { display: flex; flex-direction: column; }
.kv-node { display: grid; grid-template-columns: 110px 1fr auto; gap: var(--hf-s-sm); padding: var(--hf-s-xxs) 0; font-size: var(--hf-f-xs); border-bottom: 1px solid rgba(var(--accent-rgb), 0.08); }
.kv-node-date, .kv-node-cat { color: var(--text-faint); }
.kv-node-title { color: var(--text-primary); }
@media (max-width: 639px) {
  .kv-row { grid-template-columns: 1fr 1fr; }
  .kv-node { grid-template-columns: 1fr; gap: 2px; }
}
</style>

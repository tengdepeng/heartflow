<script setup lang="ts">
const shellProps = defineProps<{ embedded?: boolean }>()
import { computed, ref, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useKnowledgeBridge } from '../modules/knowledge/knowledge-bridge'
import { storage } from '../engine/storage'
import type { GraphNode, GraphEdge, GraphLayout } from '../modules/knowledge/graph-visualization'
import { RELATION_TYPE_META, type RelationType } from '../modules/knowledge/types'
import { CATEGORY_PALETTE } from '../theme/categoryColors'
import { addNodeToFirstBoard } from '../modules/knowledge/knowledge-boards'
import EmptyState from '../components/EmptyState.vue'
import RoomLayout from '../components/RoomLayout.vue'

// 经略阁关系图谱：消费 knowledge-bridge（真源 hf:knowledge / hf:knowledge_relations），
// 复用 graph-visualization 引擎的 5 布局 + 筛选 + 统计；不新造引擎逻辑。
const bridge = useKnowledgeBridge()
const router = useRouter()

const LAYOUT_KEY = 'hf:kg:layout'
const LAYOUTS: { id: GraphLayout['type']; label: string; icon: string }[] = [
  { id: 'force', label: '力导向', icon: '✥' },
  { id: 'radial', label: '放射', icon: '✺' },
  { id: 'hierarchical', label: '层级', icon: '⋔' },
  { id: 'grid', label: '网格', icon: '▦' },
  { id: 'circular', label: '环形', icon: '◎' },
]
const CAT_LABELS: Record<string, string> = {
  concept: '概念', rule: '规律', frame: '框架',
  insight: '洞见', pitfall: '陷阱', metaphor: '隐喻',
}
const RELATION_TYPES = Object.keys(RELATION_TYPE_META) as RelationType[]
// 与引擎 CATEGORY_COLORS 同映射（暖琥珀同温层，暗底可读）
const CAT_COLORS: Record<string, string> = {
  concept: CATEGORY_PALETTE[12], rule: CATEGORY_PALETTE[11], frame: CATEGORY_PALETTE[8],
  insight: CATEGORY_PALETTE[10], pitfall: CATEGORY_PALETTE[14], metaphor: CATEGORY_PALETTE[5],
}

const layoutType = ref<GraphLayout['type']>('force')
const catFilter = ref<string[]>([])
const searchQuery = ref('')

const base = bridge.graphData
const layout = ref<{ nodes: GraphNode[]; edges: GraphEdge[] } | null>(null)
// 关系增删后节点/边对象身份可能不变，用显式版本号驱动派生数据刷新
const graphRevision = ref(0)
const display = computed(() => layout.value ?? base.value)
const nodeMap = computed(() => new Map(display.value.nodes.map((n) => [n.id, n])))

const selectedId = ref<string | null>(null)
const hoveredId = ref<string | null>(null)

/** 用引擎重建布局：5 布局 / 分类筛选 / 搜索过滤，全部走 bridge 直通的 graphVis */
function renderLayout() {
  const nodes = bridge.getNodes()
  const relations = bridge.getRelations()
  const res = bridge.graphVis.buildGraph(nodes, relations, layoutType.value, {
    // 引擎默认 repulsion=5000/spacing=100 对中小图偏挤，标签会互相压；
    // 这里只调布局参数（不改引擎逻辑），让节点散开、连线可读。
    repulsion: 12000,
    spacing: 150,
    springLength: 200,
    iterations: 160,
    width: 900,
    height: 560,
  }, {
    categories: catFilter.value.length ? [...catFilter.value] : undefined,
    searchQuery: searchQuery.value || undefined,
  })
  layout.value = { nodes: res.nodes, edges: res.edges }
  graphRevision.value++
}
function setLayout(t: GraphLayout['type']) {
  layoutType.value = t
  try { storage.setKV(LAYOUT_KEY, t) } catch { /* 存储不可用时仅内存生效 */ }
  renderLayout()
}
function toggleCat(c: string) {
  catFilter.value = catFilter.value.includes(c)
    ? catFilter.value.filter((x) => x !== c)
    : [...catFilter.value, c]
  renderLayout()
}
function clearFilter() {
  catFilter.value = []
  searchQuery.value = ''
  renderLayout()
}
watch(searchQuery, () => renderLayout())

onMounted(() => {
  let saved: GraphLayout['type'] = 'force'
  try { saved = storage.getKV<GraphLayout['type']>(LAYOUT_KEY, 'force') } catch { /* 内存兜底 */ }
  if (LAYOUTS.some((l) => l.id === saved)) layoutType.value = saved
  renderLayout()
})

function catLabel(cat: string): string { return CAT_LABELS[cat] ?? cat }

// 图节点 → 真源知识节点（GraphNode.knowledgeId 指向 KnowledgeNode.id）
const selectedGraphNode = computed(() => display.value.nodes.find((n) => n.id === selectedId.value) ?? null)
const selectedNode = computed(() =>
  bridge.getNodes().find((n) => n.id === (selectedGraphNode.value?.knowledgeId ?? selectedId.value)),
)
const neighborCount = computed(() => {
  void graphRevision.value
  return selectedId.value ? neighborsOf(selectedId.value).size : 0
})

// ---- 关系编辑：在图上选中节点后直接建/删关系，写入 knowledge-bridge 真源 ----
const linkMode = ref(false)
const linkTargetId = ref<string | null>(null)
const linkType = ref<RelationType>('related')
const linkLabel = ref('')
const linkMessage = ref('')

const selectedRelationRows = computed(() => {
  void graphRevision.value
  const id = selectedNode.value?.id
  if (!id) return []
  const titles = new Map(bridge.getNodes().map((n) => [n.id, n.title]))
  return bridge.getNodeRelations(id).map((r) => {
    const otherId = r.sourceId === id ? r.targetId : r.sourceId
    return {
      ...r,
      otherTitle: titles.get(otherId) ?? otherId,
      outgoing: r.sourceId === id,
    }
  })
})

/** 只列未连接、非自身的节点，避免重复边 */
const linkCandidates = computed(() => {
  void graphRevision.value
  const id = selectedNode.value?.id
  if (!id) return []
  const used = new Set<string>([id])
  for (const r of bridge.getNodeRelations(id)) { used.add(r.sourceId); used.add(r.targetId) }
  return bridge.getNodes().filter((n) => !used.has(n.id))
})

watch(selectedId, () => {
  linkMode.value = false
  linkTargetId.value = null
  linkMessage.value = ''
})

function toggleLinkMode() {
  linkMode.value = !linkMode.value
  linkTargetId.value = null
  linkType.value = 'related'
  linkLabel.value = ''
  linkMessage.value = ''
}

function submitLink() {
  const sourceId = selectedNode.value?.id
  if (!sourceId || !linkTargetId.value) return
  bridge.addRelation(sourceId, linkTargetId.value, linkType.value, linkLabel.value.trim())
  linkMode.value = false
  linkTargetId.value = null
  linkLabel.value = ''
  renderLayout()
  linkMessage.value = '关系已建立'
}

function removeLink(id: string) {
  if (!bridge.removeRelation(id)) return
  renderLayout()
  linkMessage.value = '关系已移除'
}

/** G3：把当前选中节点加入第一块白板；无板则到白板页引导建板 */
function addToBoard() {
  const id = selectedNode.value?.id
  if (!id) return
  const boardId = addNodeToFirstBoard(id)
  router.push(boardId ? { path: '/knowledge-boards', query: { board: boardId, card: id } } : '/knowledge-boards')
}

function relayout() { renderLayout() }
function resetLayout() {
  layoutType.value = 'force'
  catFilter.value = []
  searchQuery.value = ''
  try { storage.setKV(LAYOUT_KEY, 'force') } catch { /* 同上 */ }
  layout.value = null
}

function neighborsOf(id: string): Set<string> {
  const s = new Set<string>()
  for (const e of display.value.edges) {
    if (e.source === id) s.add(e.target)
    if (e.target === id) s.add(e.source)
  }
  return s
}
function focusId(): string | null {
  return hoveredId.value ?? selectedId.value
}
function dim(id: string): boolean {
  const f = focusId()
  if (!f) return false
  return f !== id && !neighborsOf(f).has(id)
}
function active(id: string): boolean {
  const f = focusId()
  return f === id || (f != null && neighborsOf(f).has(id))
}
function toggleSelected(id: string): void {
  selectedId.value = selectedId.value === id ? null : id
}
function edgeLabel(label: string, type: string): string {
  return label || RELATION_TYPE_META[type as keyof typeof RELATION_TYPE_META]?.label || '关联'
}

// ---- 统计概览（引擎 graphStats 口径，本地派生便于展示） ----
const stats = computed(() => {
  const ns = display.value.nodes
  const es = display.value.edges
  const maxEdges = ns.length > 1 ? (ns.length * (ns.length - 1)) / 2 : 0
  const degree = new Map<string, number>(ns.map((n) => [n.id, 0]))
  es.forEach((e) => {
    degree.set(e.source, (degree.get(e.source) ?? 0) + 1)
    degree.set(e.target, (degree.get(e.target) ?? 0) + 1)
  })
  const dist: Record<string, number> = {}
  ns.forEach((n) => { dist[n.category] = (dist[n.category] ?? 0) + 1 })
  // 最大连通分量（邻接表 + BFS）
  const adj = new Map<string, string[]>(ns.map((n) => [n.id, []]))
  es.forEach((e) => {
    adj.get(e.source)?.push(e.target)
    adj.get(e.target)?.push(e.source)
  })
  const seen = new Set<string>()
  let largest = 0
  for (const n of ns) {
    if (seen.has(n.id)) continue
    let size = 0
    const queue = [n.id]
    seen.add(n.id)
    while (queue.length) {
      const cur = queue.shift()!
      size++
      for (const nb of adj.get(cur) ?? []) {
        if (!seen.has(nb)) { seen.add(nb); queue.push(nb) }
      }
    }
    largest = Math.max(largest, size)
  }
  return {
    nodes: ns.length,
    edges: es.length,
    density: maxEdges ? es.length / maxEdges : 0,
    isolated: ns.filter((n) => !degree.get(n.id)).length,
    largest,
    categories: dist,
  }
})
const hasFilter = computed(() => catFilter.value.length > 0 || searchQuery.value.trim().length > 0)

// ---- 视图缩放 / 平移（改 viewBox，不碰节点坐标） ----
const svgEl = ref<SVGSVGElement | null>(null)
const zoom = ref(1)
const pan = ref({ x: 0, y: 0 })
const baseViewBox = computed(() => {
  const ns = display.value.nodes
  if (!ns.length) return { x: 0, y: 0, w: 800, h: 600 }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const n of ns) {
    minX = Math.min(minX, n.x - n.radius)
    minY = Math.min(minY, n.y - n.radius)
    maxX = Math.max(maxX, n.x + n.radius)
    maxY = Math.max(maxY, n.y + n.radius)
  }
  const pad = 48
  return { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 }
})
const viewBox = computed(() => {
  const b = baseViewBox.value
  const w = b.w / zoom.value
  const h = b.h / zoom.value
  const cx = b.x + b.w / 2 + pan.value.x
  const cy = b.y + b.h / 2 + pan.value.y
  return `${cx - w / 2} ${cy - h / 2} ${w} ${h}`
})
function onWheel(e: WheelEvent) {
  e.preventDefault()
  zoom.value = Math.min(4, Math.max(0.5, zoom.value * (e.deltaY < 0 ? 1.12 : 0.89)))
}
let panStart: { x: number; y: number; px: number; py: number } | null = null
function onCanvasDown(e: PointerEvent) {
  panStart = { x: e.clientX, y: e.clientY, px: pan.value.x, py: pan.value.y }
}
function onCanvasMove(e: PointerEvent) {
  if (!panStart || !svgEl.value) return
  const rect = svgEl.value.getBoundingClientRect()
  const scale = baseViewBox.value.w / Math.max(rect.width, 1)
  pan.value = {
    x: panStart.px - (e.clientX - panStart.x) * scale,
    y: panStart.py - (e.clientY - panStart.y) * scale,
  }
}
function onCanvasUp() { panStart = null }
function resetView() { zoom.value = 1; pan.value = { x: 0, y: 0 } }
</script>

<template>
  <div class="kg-view" :class="{ 'kg-embedded': shellProps.embedded }">
    <RoomLayout
      :headless="shellProps.embedded"
      title="经略阁 · 关系图谱"
      kicker="知识 · 关系"
      subtitle="知识关系图谱 · 笔记节点之间的连接网络"
      :ornament="true"
    >
      <template #actions>
        <button type="button" class="hf-btn" data-test="relayout" @click="relayout">重新布局</button>
        <button type="button" class="hf-btn" data-test="reset" @click="resetLayout">复位</button>
      </template>
      <template #meta>
        <p class="kg-meta">节点 {{ display.nodes.length }} · 关系 {{ display.edges.length }}</p>
      </template>

      <div v-if="display.nodes.length > 0" class="kg-toolbar">
        <div class="kg-layouts" role="group" aria-label="布局方式">
          <button
            v-for="l in LAYOUTS" :key="l.id" type="button" class="kg-layout"
            :class="{ active: layoutType === l.id }" :data-test="`layout-${l.id}`"
            :aria-pressed="layoutType === l.id" @click="setLayout(l.id)"
          ><span class="kg-layout-icon">{{ l.icon }}</span>{{ l.label }}</button>
        </div>
        <label class="kg-search">
          <span aria-hidden="true">⌕</span>
          <input v-model="searchQuery" type="search" placeholder="搜索节点 / 标签 / 分类" data-test="kg-search" />
        </label>
      </div>

      <div v-if="display.nodes.length > 0" class="kg-filterbar">
        <span class="kg-filter-label">分类</span>
        <button
          v-for="c in Object.keys(CAT_LABELS)" :key="c" type="button" class="kg-cat"
          :class="{ active: catFilter.includes(c) }" :data-test="`cat-${c}`"
          :style="{ '--kg-cat': CAT_COLORS[c] }" :aria-pressed="catFilter.includes(c)"
          @click="toggleCat(c)"
        ><span class="kg-cat-dot" />{{ CAT_LABELS[c] }}<span class="kg-cat-n">{{ stats.categories[c] ?? 0 }}</span></button>
        <button v-if="hasFilter" type="button" class="kg-clear" data-test="kg-clear" @click="clearFilter">清除筛选</button>
        <span class="kg-filter-spacer" />
        <span class="kg-stat-inline">密度 {{ stats.density.toFixed(2) }} · 孤立 {{ stats.isolated }} · 最大簇 {{ stats.largest }}</span>
      </div>

      <EmptyState
        v-if="display.nodes.length === 0"
        icon="🕸"
        title="还没有知识节点。"
        hint="去「知识塔」创建节点并建立关系，图谱会自动生长。"
        :glow="false"
        cta-label=""
      />

      <svg
        v-else
        ref="svgEl"
        class="kg-canvas"
        :viewBox="viewBox"
        preserveAspectRatio="xMidYMid meet"
        @wheel="onWheel"
        @pointerdown="onCanvasDown"
        @pointermove="onCanvasMove"
        @pointerup="onCanvasUp"
        @pointercancel="onCanvasUp"
      >
      <defs>
        <marker
          v-for="(m, type) in RELATION_TYPE_META" :key="type"
          :id="`kg-arrow-${type}`" viewBox="0 0 10 10" refX="9" refY="5"
          markerWidth="6" markerHeight="6" orient="auto-start-reverse"
        >
          <path d="M 0 0 L 10 5 L 0 10 z" :fill="m.color" />
        </marker>
      </defs>
      <g
        v-for="e in display.edges"
        :key="e.id"
        class="kg-edge"
        :class="{ dim: dim(e.source) || dim(e.target) }"
      >
        <line
          :x1="nodeMap.get(e.source)?.x ?? 0"
          :y1="nodeMap.get(e.source)?.y ?? 0"
          :x2="nodeMap.get(e.target)?.x ?? 0"
          :y2="nodeMap.get(e.target)?.y ?? 0"
          :stroke="e.color"
          :stroke-opacity="dim(e.source) || dim(e.target) ? 0.1 : 0.5"
          :stroke-width="1 + e.strength"
          :marker-end="`url(#kg-arrow-${e.relationType})`"
        />
        <text
          class="kg-edge-label"
          :class="{ 'is-focused': !!(focusId() && (e.source === focusId() || e.target === focusId())) }"
          :x="((nodeMap.get(e.source)?.x ?? 0) + (nodeMap.get(e.target)?.x ?? 0)) / 2"
          :y="((nodeMap.get(e.source)?.y ?? 0) + (nodeMap.get(e.target)?.y ?? 0)) / 2 - 4"
          text-anchor="middle"
        >{{ edgeLabel(e.label, e.relationType) }}</text>
      </g>
      <g
        v-for="n in display.nodes"
        :key="n.id"
        class="kg-node"
        :class="{ active: active(n.id), dim: dim(n.id), selected: selectedId === n.id }"
        :style="{ transform: `translate(${n.x}px, ${n.y}px)` }"
        role="button"
        tabindex="0"
        :aria-label="`知识节点 ${n.label}`"
        @pointerdown.stop
        @mouseenter="hoveredId = n.id"
        @mouseleave="hoveredId = null"
        @click="toggleSelected(n.id)"
        @keydown.enter.prevent.stop="toggleSelected(n.id)"
        @keydown.space.prevent.stop="toggleSelected(n.id)"
      >
        <circle v-if="selectedId === n.id" class="kg-halo" :r="n.radius + 10" :stroke="n.color" />
        <circle class="kg-node-imp" :r="n.radius + 3" :stroke="n.color" :style="{ opacity: 0.15 + n.importance * 0.45 }" />
        <circle class="kg-node-core" :r="n.radius" :fill="n.color" />
        <text class="kg-label" :y="n.radius + 14" text-anchor="middle">{{ n.label }}</text>
      </g>
      </svg>

      <div v-if="display.nodes.length > 0" class="kg-legend">
        <span class="kg-legend-title">关系</span>
        <span v-for="(m, type) in RELATION_TYPE_META" :key="type" class="kg-legend-item">
          <span class="kg-legend-line" :style="{ background: m.color }" />{{ m.label }}
        </span>
        <span class="kg-legend-sep" />
        <span class="kg-legend-hint">滚轮缩放 · 拖拽平移 · 点节点看详情</span>
        <button type="button" class="kg-view-reset" @click="resetView">视图复位</button>
      </div>

      <aside v-if="selectedNode" class="kg-detail">
        <h2 class="kg-detail-title">
          <span class="kg-detail-dot" :style="{ background: CAT_COLORS[selectedNode.cat] }" />{{ selectedNode.title }}
        </h2>
        <p class="kg-detail-cat">{{ catLabel(selectedNode.cat) }}</p>
        <div v-if="selectedNode.tags.length" class="kg-detail-tags">
          <span v-for="t in selectedNode.tags" :key="t" class="kg-detail-tag">{{ t }}</span>
        </div>
        <p class="kg-detail-desc">{{ selectedNode.desc || '（暂无描述）' }}</p>
        <p class="kg-detail-neighbors">邻居节点 {{ neighborCount }}</p>

        <div class="kg-rel-editor" data-test="kg-relation-editor">
          <div class="kg-rel-head">
            <span>关联关系 <em>{{ selectedRelationRows.length }}</em></span>
            <button
              type="button" class="hf-btn kg-btn--tiny" data-test="kg-link-toggle"
              :disabled="!linkCandidates.length && !linkMode" @click="toggleLinkMode"
            >{{ linkMode ? '取消' : '＋ 新建关系' }}</button>
          </div>

          <div v-if="linkMode" class="kg-link-form">
            <select v-model="linkTargetId" data-test="kg-link-target" aria-label="选择目标节点">
              <option value="" disabled>选择目标节点</option>
              <option v-for="n in linkCandidates" :key="n.id" :value="n.id">{{ n.title }}</option>
            </select>
            <select v-model="linkType" data-test="kg-link-type" aria-label="关系类型">
              <option v-for="t in RELATION_TYPES" :key="t" :value="t">{{ RELATION_TYPE_META[t].icon }} {{ RELATION_TYPE_META[t].label }}</option>
            </select>
            <input v-model="linkLabel" type="text" maxlength="24" placeholder="关系备注（可选）" data-test="kg-link-label" aria-label="关系备注" />
            <button
              type="button" class="hf-btn kg-btn--tiny" data-test="kg-link-submit"
              :disabled="!linkTargetId" @click="submitLink"
            >连接</button>
          </div>
          <p v-if="linkMessage" class="kg-rel-msg">{{ linkMessage }}</p>

          <div v-if="selectedRelationRows.length" class="kg-rel-list">
            <div v-for="r in selectedRelationRows" :key="r.id" class="kg-rel-row">
              <span class="kg-rel-chip" :style="{ '--rel-color': RELATION_TYPE_META[r.type].color }">
                {{ RELATION_TYPE_META[r.type].icon }} {{ RELATION_TYPE_META[r.type].label }}
              </span>
              <span class="kg-rel-other">{{ r.outgoing ? '→' : '←' }} {{ r.otherTitle }}</span>
              <span v-if="r.label" class="kg-rel-label">{{ r.label }}</span>
              <button
                type="button" class="kg-rel-del" data-test="kg-rel-delete"
                :aria-label="`删除与 ${r.otherTitle} 的关系`" @click="removeLink(r.id)"
              >✕</button>
            </div>
          </div>
          <p v-else class="kg-rel-empty">暂无关系。选择目标节点即可连线。</p>
        </div>

        <div class="kg-detail-actions">
          <button type="button" class="hf-btn" @click="router.push('/knowledge')">在经略阁编辑</button>
          <button type="button" class="hf-btn" @click="router.push('/star-map')">查看知识星图</button>
          <button type="button" class="hf-btn" data-test="add-to-board" @click="addToBoard">加入白板</button>
        </div>
      </aside>
    </RoomLayout>
  </div>
</template>

<style scoped>
.kg-view { display: flex; flex-direction: column; height: 100%; min-height: 0; }
/* 定高链：RoomLayout/body 必须可收缩，svg 画布才能拿到剩余空间 */
.kg-view :deep(.room-layout),
.kg-view :deep(.room-layout__body) { flex: 1 1 0; min-height: 0; }
/* 内嵌模式：父级 .kt-embedded-panel 是内容驱动高度（min-height:320px），
   没有定高基准 ⇒ height:100% 失效、svg 会溢出卡片外。改为显式定高 + 固定画布高度。 */
.kg-view.kg-embedded { height: auto; min-height: 0; }
.kg-view.kg-embedded :deep(.room-layout),
.kg-view.kg-embedded :deep(.room-layout__body) { flex: none; }
.kg-view.kg-embedded .kg-canvas { flex: none; height: clamp(320px, 46vh, 520px); }
.kg-btn {
  border: 1px solid var(--glass-border, rgba(var(--hf-white-rgb), 0.18));
  background: var(--glass-fill, var(--hf-overlay-white-4));
  color: var(--text, #e8e0d8); border-radius: var(--hf-r-sm);
  padding: var(--hf-s-xs) var(--hf-s-md); font-size: var(--hf-f-xs); cursor: pointer;
}
.kg-btn:hover { background: var(--glass-fill-hover, var(--hf-overlay-white-8)); }
.kg-meta { margin: 0; opacity: 0.6; font-size: var(--hf-f-xs); }

/* ---- 工具栏：布局 / 搜索 ---- */
.kg-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-sm); }
.kg-layouts { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); }
.kg-layout {
  display: inline-flex; align-items: center; gap: 4px;
  border: 1px solid var(--glass-border, rgba(var(--hf-white-rgb), 0.14));
  background: var(--hf-overlay-white-2); color: var(--text-muted, var(--text, #e8e0d8));
  border-radius: var(--hf-r-sm); padding: 4px var(--hf-s-sm); font-size: var(--hf-f-xs); cursor: pointer;
  transition: background var(--hf-motion-sm, 180ms) var(--hf-ease-base), color var(--hf-motion-sm, 180ms) var(--hf-ease-base);
}
.kg-layout-icon { font-size: 1.05em; line-height: 1; }
.kg-layout:hover { background: var(--hf-overlay-white-6); }
.kg-layout.active {
  color: var(--accent-text, var(--accent));
  border-color: var(--accent);
  background: var(--hf-overlay-accent-10, var(--hf-overlay-white-8));
  font-weight: var(--hf-fw-semibold, 600);
}
.kg-search {
  display: inline-flex; align-items: center; gap: 5px; margin-left: auto;
  border: 1px solid var(--glass-border, rgba(var(--hf-white-rgb), 0.14));
  border-radius: var(--hf-r-sm); background: var(--hf-overlay-white-2);
  padding: 3px var(--hf-s-sm); color: var(--text-muted, #aaa);
}
.kg-search input {
  border: 0; outline: 0; background: transparent; color: var(--text, #e8e0d8);
  font-size: var(--hf-f-xs); width: 168px;
}
.kg-search input::placeholder { color: var(--text-muted, #888); opacity: 0.7; }

/* ---- 筛选条：分类 chips + 统计 ---- */
.kg-filterbar { display: flex; flex-wrap: wrap; align-items: center; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-sm); }
.kg-filter-label { font-size: var(--hf-f-xs); color: var(--text-muted, #aaa); opacity: 0.8; }
.kg-cat {
  display: inline-flex; align-items: center; gap: 5px; cursor: pointer;
  border: 1px solid var(--glass-border, rgba(var(--hf-white-rgb), 0.14));
  background: var(--hf-overlay-white-2); color: var(--text-muted, var(--text, #e8e0d8));
  border-radius: 999px; padding: 3px var(--hf-s-sm); font-size: var(--hf-f-xs);
}
.kg-cat-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--kg-cat); flex: none; }
.kg-cat-n { opacity: 0.55; font-variant-numeric: tabular-nums; }
.kg-cat.active { color: var(--text, #e8e0d8); border-color: var(--kg-cat); background: var(--hf-overlay-white-8); }
.kg-clear {
  border: 0; background: transparent; color: var(--accent-text, var(--accent));
  font-size: var(--hf-f-xs); cursor: pointer; text-decoration: underline;
}
.kg-filter-spacer { flex: 1 1 auto; }
.kg-stat-inline { font-size: var(--hf-f-xs); color: var(--text-muted, #aaa); opacity: 0.72; font-variant-numeric: tabular-nums; }

/* ---- 画布 ---- */
.kg-canvas {
  flex: 1; width: 100%; min-height: 240px; touch-action: none;
  border-radius: var(--hf-r-md, 10px);
  background:
    radial-gradient(ellipse at 50% 40%, var(--hf-overlay-white-3, rgba(255,255,255,0.03)), transparent 70%);
}
.kg-node { cursor: pointer; }
.kg-edge { transition: opacity var(--hf-motion-sm, 180ms) var(--hf-ease-base); }
.kg-edge.dim { opacity: 0.16; }
.kg-node {
  transition: transform var(--hf-motion-lg, 420ms) var(--hf-ease-base), opacity var(--hf-motion-sm, 180ms) var(--hf-ease-base);
}
.kg-node.dim { opacity: 0.2; }
.kg-node:focus-visible { outline: none; }
.kg-node:focus-visible .kg-node-core { stroke: var(--hf-white, #fff); stroke-width: 2.5; }
.kg-node:focus-visible .kg-label { font-weight: 600; }
.kg-node-core { stroke: rgba(var(--hf-black-rgb), 0.28); stroke-width: 1; }
.kg-node.active .kg-node-core { stroke: var(--hf-white, #fff); stroke-width: 2; }
.kg-node-imp { fill: none; stroke-width: 1; pointer-events: none; }
.kg-halo {
  fill: none; stroke-width: 1.5; stroke-dasharray: 3 4; pointer-events: none;
  opacity: 0.75;
}
.kg-label {
  font-size: var(--hf-f-xs); fill: var(--text, #e8e0d8);
  paint-order: stroke; stroke: rgba(var(--hf-black-rgb), 0.55); stroke-width: 2.6px;
  pointer-events: none; user-select: none;
}
.kg-edge-label {
  font-size: var(--hf-f-micro); fill: var(--text-muted, #b9b3a8); opacity: 0.32;
  paint-order: stroke; stroke: rgba(var(--hf-black-rgb), 0.7); stroke-width: 2.4px;
  pointer-events: none; user-select: none;
  transition: opacity var(--hf-motion-sm, 180ms) var(--hf-ease-base);
}
.kg-edge-label.is-focused { opacity: 0.95; fill: var(--accent-text, var(--accent)); font-weight: 600; }

/* ---- 图例 ---- */
.kg-legend { display: flex; flex-wrap: wrap; align-items: center; gap: var(--hf-s-sm); margin-top: var(--hf-s-sm); font-size: var(--hf-f-xs); color: var(--text-muted, #aaa); }
.kg-legend-title { opacity: 0.8; }
.kg-legend-item { display: inline-flex; align-items: center; gap: 4px; }
.kg-legend-line { width: 14px; height: 2px; border-radius: 2px; }
.kg-legend-sep { width: 1px; height: 12px; background: var(--hf-overlay-white-10, rgba(255,255,255,0.1)); }
.kg-legend-hint { opacity: 0.62; }
.kg-view-reset { margin-left: auto; border: 0; background: transparent; color: var(--accent-text, var(--accent)); font-size: var(--hf-f-xs); cursor: pointer; }

/* ---- 详情卡 ---- */
.kg-detail {
  flex: 0 0 auto; margin-top: var(--hf-s-lg); padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg); background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-6);
}
.kg-detail-title { display: flex; align-items: center; gap: 8px; margin: 0 0 var(--hf-s-xs); font-size: var(--hf-f-md); font-weight: var(--hf-fw-semibold, 600); }
.kg-detail-dot { width: 10px; height: 10px; border-radius: 50%; flex: none; }
.kg-detail-cat { margin: 0 0 var(--hf-s-sm); font-size: var(--hf-f-xs); opacity: 0.6; }
.kg-detail-tags { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-sm); }
.kg-detail-tag { padding: 2px var(--hf-s-sm); border-radius: var(--hf-r-sm); background: var(--hf-overlay-white-4); font-size: var(--hf-f-xs); }
.kg-detail-desc { margin: 0 0 var(--hf-s-sm); font-size: var(--hf-f-sm); line-height: 1.6; opacity: 0.82; }
.kg-detail-neighbors { margin: 0 0 var(--hf-s-sm); font-size: var(--hf-f-xs); opacity: 0.6; }
.kg-detail-actions { display: flex; flex-wrap: wrap; gap: var(--hf-s-sm); }

/* ---- 关系编辑 ---- */
.kg-btn--tiny { padding: 3px var(--hf-s-sm); font-size: var(--hf-f-xs); }
.kg-btn--tiny:disabled { opacity: 0.45; cursor: not-allowed; }
.kg-rel-editor {
  margin: 0 0 var(--hf-s-sm); padding: var(--hf-s-sm);
  border-radius: var(--hf-r-sm); border: 1px solid var(--hf-overlay-white-6);
  background: var(--hf-overlay-white-2);
}
.kg-rel-head { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); color: var(--text-muted, #aaa); }
.kg-rel-head em { font-style: normal; opacity: 0.66; font-variant-numeric: tabular-nums; }
.kg-link-form { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); margin-top: var(--hf-s-sm); }
.kg-link-form select,
.kg-link-form input {
  min-width: 0; max-width: 100%; min-height: 30px; padding: 3px var(--hf-s-sm);
  border: 1px solid var(--glass-border, rgba(var(--hf-white-rgb), 0.16)); border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-2); color: var(--text, #e8e0d8); font-size: var(--hf-f-xs);
}
.kg-link-form select { flex: 1 1 120px; }
.kg-link-form input { flex: 1 1 160px; }
.kg-rel-msg { margin: var(--hf-s-xs) 0 0; font-size: var(--hf-f-xs); color: var(--accent-text, var(--accent)); }
.kg-rel-list { display: grid; gap: 5px; margin-top: var(--hf-s-sm); }
.kg-rel-row { display: flex; align-items: center; gap: var(--hf-s-xs); min-width: 0; }
.kg-rel-chip {
  flex: none; padding: 2px var(--hf-s-sm); border-radius: 999px; font-size: 11px;
  color: var(--rel-color, #9aa7b5); border: 1px solid var(--rel-color, #9aa7b5);
  background: color-mix(in srgb, var(--rel-color, #9aa7b5) 12%, transparent);
}
.kg-rel-other { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--hf-f-xs); color: var(--text, #e8e0d8); }
.kg-rel-label { flex: none; max-width: 40%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; opacity: 0.55; }
.kg-rel-del {
  flex: none; width: 26px; height: 26px; border: 0; border-radius: var(--hf-r-sm); cursor: pointer;
  background: transparent; color: var(--text-muted, #aaa); font-size: 11px;
}
.kg-rel-del:hover { background: rgba(255, 90, 90, 0.14); color: #ff8a8a; }
.kg-rel-empty { margin: var(--hf-s-sm) 0 0; font-size: var(--hf-f-xs); color: var(--text-muted, #aaa); opacity: 0.68; }

/* ---- 视觉增强层（12-12）：深底专属 · 只加装饰，不碰文字色令牌。
       偏平根因：画布仅一层 α0.03 径向渐变、详情卡 α0.02 底，几乎纯黑。
       门控 html:not([data-bg="light"])（scoped 下带 .kg-view[data-v] 仍命中）⇒ 浅底零改动。
       纯静态渐变/阴影，无新 keyframes、不动画 backdrop-filter、不刷实底。 ---- */
html:not([data-bg="light"]) .kg-canvas {
  background:
    radial-gradient(ellipse 60% 48% at 50% 38%, rgba(var(--accent-rgb), 0.09) 0%, transparent 70%),
    radial-gradient(ellipse 46% 40% at 14% 84%, rgba(90, 184, 160, 0.045) 0%, transparent 72%),
    linear-gradient(0deg, rgba(var(--accent-rgb), 0.025) 1px, transparent 1px),
    linear-gradient(90deg, rgba(var(--accent-rgb), 0.025) 1px, transparent 1px);
  background-size: auto, auto, 44px 44px, 44px 44px;
  box-shadow: inset 0 0 60px rgba(0, 0, 0, 0.18);
}
html:not([data-bg="light"]) .kg-node-core { filter: drop-shadow(0 0 5px rgba(var(--accent-rgb), 0.28)); }
html:not([data-bg="light"]) .kg-node.active .kg-node-core { filter: drop-shadow(0 0 9px rgba(var(--accent-rgb), 0.6)); }
html:not([data-bg="light"]) .kg-detail {
  background: linear-gradient(135deg, rgba(var(--accent-rgb), 0.07), var(--hf-overlay-white-2) 55%);
  border-color: rgba(var(--accent-rgb), 0.16);
  box-shadow: 0 4px 18px rgba(0, 0, 0, 0.16), inset 0 1px 0 rgba(var(--accent-rgb), 0.07);
}
html:not([data-bg="light"]) .kg-layout.active {
  box-shadow: 0 0 12px rgba(var(--accent-rgb), 0.18);
}
html:not([data-bg="light"]) .kg-cat.active {
  box-shadow: inset 0 0 10px rgba(var(--accent-rgb), 0.12);
}
</style>

<script setup lang="ts">
const shellProps = defineProps<{ embedded?: boolean }>()
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useKnowledgeBridge } from '../modules/knowledge/knowledge-bridge'
import type { GraphNode, GraphEdge } from '../modules/knowledge/graph-visualization'
import { addNodeToFirstBoard } from '../modules/knowledge/knowledge-boards'
import EmptyState from '../components/EmptyState.vue'
import RoomLayout from '../components/RoomLayout.vue'

// 经略阁关系图谱：消费 knowledge-bridge（及其底层的 graph-visualization 成熟引擎）
// 接上此前悬空的 useKnowledgeBridge(knowledge 侧) 孤儿链路。
const bridge = useKnowledgeBridge()
const router = useRouter()

const base = bridge.graphData
const layout = ref<{ nodes: GraphNode[]; edges: GraphEdge[] } | null>(null)
const display = computed(() => layout.value ?? base.value)
const nodeMap = computed(() => new Map(display.value.nodes.map((n) => [n.id, n])))

const selectedId = ref<string | null>(null)
const hoveredId = ref<string | null>(null)

// 分类中文标签（本地映射，不新增依赖）
const CAT_LABELS: Record<string, string> = {
  concept: '概念',
  rule: '规律',
  frame: '框架',
  insight: '洞见',
  pitfall: '陷阱',
  metaphor: '隐喻',
}
function catLabel(cat: string): string {
  return CAT_LABELS[cat] ?? cat
}

// 图节点 → 真源知识节点（GraphNode.knowledgeId 指向 KnowledgeNode.id）
const selectedGraphNode = computed(() => display.value.nodes.find((n) => n.id === selectedId.value) ?? null)
const selectedNode = computed(() =>
  bridge.getNodes().find((n) => n.id === (selectedGraphNode.value?.knowledgeId ?? selectedId.value)),
)
const neighborCount = computed(() => (selectedId.value ? neighborsOf(selectedId.value).size : 0))

/** G3：把当前选中节点加入第一块白板；无板则到白板页引导建板 */
function addToBoard() {
  const id = selectedNode.value?.id
  if (!id) return
  const boardId = addNodeToFirstBoard(id)
  router.push(boardId ? { path: '/knowledge-boards', query: { board: boardId, card: id } } : '/knowledge-boards')
}

function relayout() {
  const res = bridge.applyLayout()
  layout.value = { nodes: res.nodes, edges: base.value.edges }
}
function resetLayout() {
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

const viewBox = computed(() => {
  const ns = display.value.nodes
  if (!ns.length) return '0 0 800 600'
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const n of ns) {
    minX = Math.min(minX, n.x - n.radius)
    minY = Math.min(minY, n.y - n.radius)
    maxX = Math.max(maxX, n.x + n.radius)
    maxY = Math.max(maxY, n.y + n.radius)
  }
  const pad = 48
  return `${minX - pad} ${minY - pad} ${maxX - minX + pad * 2} ${maxY - minY + pad * 2}`
})
</script>

<template>
  <div class="kg-view">
    <!-- 统一房间壳层：RoomLayout 提供标准化头部（装饰菱形 / 标题 / 副标题 / 眉标），
         取代原 bespoke .kg-bar（操作钮入 #actions、节点统计入 #meta） -->
    <RoomLayout
      :headless="shellProps.embedded"
      title="经略阁 · 关系图谱"
      kicker="知识 · 关系"
      subtitle="知识关系图谱 · 笔记节点之间的连接网络"
      :ornament="true"
    >
      <template #actions>
        <button type="button" class="kg-btn" @click="relayout">重新布局</button>
        <button type="button" class="kg-btn" @click="resetLayout">复位</button>
      </template>
      <template #meta>
        <p class="kg-meta">节点 {{ display.nodes.length }} · 关系 {{ display.edges.length }}</p>
      </template>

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
        class="kg-canvas"
        :viewBox="viewBox"
        preserveAspectRatio="xMidYMid meet"
      >
      <line
        v-for="e in display.edges"
        :key="e.id"
        :x1="nodeMap.get(e.source)?.x ?? 0"
        :y1="nodeMap.get(e.source)?.y ?? 0"
        :x2="nodeMap.get(e.target)?.x ?? 0"
        :y2="nodeMap.get(e.target)?.y ?? 0"
        :stroke="e.color"
        :stroke-opacity="dim(e.source) || dim(e.target) ? 0.1 : 0.45"
        stroke-width="1.2"
      />
      <g
        v-for="n in display.nodes"
        :key="n.id"
        :transform="`translate(${n.x},${n.y})`"
        class="kg-node"
        :class="{ active: active(n.id), dim: dim(n.id) }"
        @mouseenter="hoveredId = n.id"
        @mouseleave="hoveredId = null"
        @click="selectedId = selectedId === n.id ? null : n.id"
      >
        <circle :r="n.radius" :fill="n.color" />
        <text class="kg-label" :y="n.radius + 13" text-anchor="middle">{{ n.label }}</text>
      </g>
      </svg>

      <aside v-if="selectedNode" class="kg-detail">
        <h2 class="kg-detail-title">{{ selectedNode.title }}</h2>
        <p class="kg-detail-cat">{{ catLabel(selectedNode.cat) }}</p>
        <div v-if="selectedNode.tags.length" class="kg-detail-tags">
          <span v-for="t in selectedNode.tags" :key="t" class="kg-detail-tag">{{ t }}</span>
        </div>
        <p class="kg-detail-desc">{{ selectedNode.desc || '（暂无描述）' }}</p>
        <p class="kg-detail-neighbors">邻居节点 {{ neighborCount }}</p>
        <div class="kg-detail-actions">
          <button type="button" class="kg-btn" @click="router.push('/knowledge')">在经略阁编辑</button>
          <button type="button" class="kg-btn" @click="router.push('/star-map')">查看知识星图</button>
          <button type="button" class="kg-btn" data-test="add-to-board" @click="addToBoard">加入白板</button>
        </div>
      </aside>
    </RoomLayout>
  </div>
</template>

<style scoped>
.kg-view {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}
/* 统一房间壳层接入：保持「定高链」——.kg-view 高 100%，
   .room-layout / .room-layout__body 必须可收缩（flex:1 1 0 + min-height:0），
   否则内容驱动增高、svg 画布（flex:1）拿不到剩余空间。
   特异性：.kg-view :deep(x) = (0,3,0) 稳赢 RoomLayout scoped (0,2,0) */
.kg-view :deep(.room-layout),
.kg-view :deep(.room-layout__body) {
  flex: 1 1 0;
  min-height: 0;
}
/* 页头操作钮（现居 RoomHeader #actions 位，保留原玻璃质感） */
.kg-btn {
  border: 1px solid var(--glass-border, rgba(var(--hf-white-rgb), 0.18));
  background: var(--glass-fill, var(--hf-overlay-white-4));
  color: var(--text, #e8e3da);
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-xs) var(--hf-s-md);
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.kg-btn:hover {
  background: var(--glass-fill-hover, var(--hf-overlay-white-8));
}
/* 节点/关系统计（现居 RoomHeader #meta 子头位） */
.kg-meta {
  margin: 0;
  opacity: 0.6;
  font-size: var(--hf-f-xs);
}
/* ---- Empty（已迁共享 EmptyState，原 .kg-empty 死 CSS 删除） ---- */
.kg-canvas {
  flex: 1;
  width: 100%;
  min-height: 0;
}
.kg-node {
  cursor: pointer;
  transition: opacity calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base);
}
.kg-node.active circle {
  stroke: var(--hf-white);
  stroke-width: 2;
}
.kg-node.dim {
  opacity: 0.22;
}
.kg-label {
  font-size: var(--hf-f-xs);
  fill: var(--text, #e8e3da);
  paint-order: stroke;
  stroke: rgba(var(--hf-black-rgb), 0.45);
  stroke-width: 2.5px;
  pointer-events: none;
}
/* ---- 节点详情卡（选中图节点后显示在 SVG 下方） ---- */
.kg-detail {
  flex: 0 0 auto;
  margin-top: var(--hf-s-lg);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-6);
}
.kg-detail-title {
  margin: 0 0 var(--hf-s-xs);
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
}
.kg-detail-cat {
  margin: 0 0 var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  opacity: 0.6;
}
.kg-detail-tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-sm);
}
.kg-detail-tag {
  padding: 2px var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-4);
  font-size: var(--hf-f-xs);
}
.kg-detail-desc {
  margin: 0 0 var(--hf-s-sm);
  font-size: var(--hf-f-sm);
  line-height: 1.6;
  opacity: 0.82;
}
.kg-detail-neighbors {
  margin: 0 0 var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  opacity: 0.6;
}
.kg-detail-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
}
</style>

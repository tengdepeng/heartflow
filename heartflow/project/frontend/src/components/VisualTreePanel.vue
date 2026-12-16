<template>
  <section class="vt-panel" aria-label="根脉可视化">
    <div class="hf-panel-head vt-panel-head">
      <span class="hf-panel-title vt-panel-title">🌿 根脉可视化</span>
      <span class="hf-panel-sub vt-panel-sub">四种布局 · 世代统计</span>
    </div>

    <!-- 布局选择 -->
    <div class="vt-block">
      <span class="vt-block-label">布局方式</span>
      <div class="vt-layout-row">
        <button
          v-for="l in LAYOUTS"
          :key="l.value"
          class="vt-layout-btn"
          :class="{ 'vt-layout-btn--active': layoutType === l.value }"
          @click="layoutType = l.value"
        >{{ l.label }}</button>
        <button class="hf-btn hf-btn--primary" @click="buildTree">生成视图</button>
      </div>
    </div>

    <!-- 树渲染 -->
    <div v-if="currentTree" class="vt-block">
      <div class="vt-tree-head">
        <span class="vt-block-label">{{ currentTree.title }} · {{ currentTree.totalNodes }} 节点 · {{ currentTree.edges.length }} 连线</span>
        <button class="hf-btn hf-btn--danger" @click="removeTree">移除</button>
      </div>
      <svg :viewBox="viewBox" class="vt-svg">
        <path
          v-for="e in currentTree.edges"
          :key="e.id"
          :d="edgePath(e)"
          :stroke="e.color"
          :stroke-dasharray="e.dashed ? '4 3' : undefined"
          fill="none"
          stroke-width="1.5"
          opacity="0.6"
        />
        <g v-for="n in currentTree.nodes" :key="n.id" :transform="`translate(${n.x}, ${n.y})`">
          <rect
            :width="n.width"
            :height="n.height"
            rx="8"
            :fill="n.color"
            fill-opacity="0.18"
            :stroke="n.color"
            stroke-width="1"
          />
          <text
            :x="n.width / 2"
            :y="n.height / 2 + 4"
            text-anchor="middle"
            :fill="n.color"
            font-size="11"
          >{{ truncate(n.label, 12) }}</text>
        </g>
      </svg>
    </div>

    <!-- 世代统计 -->
    <div v-if="generationStats.length" class="vt-block">
      <span class="vt-block-label">世代统计</span>
      <div v-for="g in generationStats" :key="g.generation" class="vt-gen-row">
        <span class="vt-gen-name">第 {{ g.generation + 1 }} 代</span>
        <span class="vt-gen-count">{{ g.nodeCount }} 节点</span>
        <span class="vt-gen-strength">均强度 {{ g.avgStrength }}</span>
        <span class="vt-gen-layer">主导：{{ layerLabel(g.dominantLayer) }}</span>
      </div>
    </div>

    <p v-if="!currentTree" class="vt-hint">选择布局后点击「生成视图」，将根脉编织为可视化树。</p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useVisualTree } from '../modules/roots/visual-tree'
import type { LayoutType, VisualEdge } from '../modules/roots/visual-tree'
import type { Root } from '../modules/roots/roots-garden'

const props = defineProps<{ roots: Root[] }>()

const LAYOUTS: { value: LayoutType; label: string }[] = [
  { value: 'vertical', label: '垂直' },
  { value: 'horizontal', label: '水平' },
  { value: 'radial', label: '径向' },
  { value: 'compact', label: '紧凑' },
]

const visualTree = useVisualTree()
const layoutType = ref<LayoutType>('vertical')

const currentTree = computed(() => visualTree.getLatestVisualTree())
const generationStats = computed(() => {
  const t = currentTree.value
  return t ? visualTree.computeGenerationStats(t) : []
})

const viewBox = computed(() => {
  const t = currentTree.value
  if (!t || t.nodes.length === 0) return '0 0 800 600'
  const maxX = Math.max(...t.nodes.map(n => n.x + n.width)) + 40
  const maxY = Math.max(...t.nodes.map(n => n.y + n.height)) + 40
  return `0 0 ${Math.max(800, maxX)} ${Math.max(600, maxY)}`
})

function buildTree() {
  visualTree.buildVisualTree(props.roots, '根脉之庭', layoutType.value)
}

function removeTree() {
  const t = currentTree.value
  if (t) visualTree.removeVisualTree(t.id)
}

function edgePath(e: VisualEdge): string {
  const t = currentTree.value
  if (!t) return ''
  const source = t.nodes.find(n => n.id === e.sourceId)
  const target = t.nodes.find(n => n.id === e.targetId)
  if (!source || !target) return ''
  return visualTree.generateEdgePath(e, source, target, t.layoutType)
}

function truncate(s: string, n: number): string {
  return s.length > n ? s.slice(0, n) + '…' : s
}

function layerLabel(layer: string): string {
  return { soil: '根系', era: '树干', branch: '枝桠' }[layer] || layer
}
</script>

<style scoped>
.vt-panel {
  border: 1px solid rgba(139, 155, 122, 0.25);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  background: rgba(20, 24, 20, 0.35);
  margin-top: var(--hf-s-lg);
}
.vt-panel-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.vt-panel-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
}
.vt-panel-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.55);
}
.vt-block {
  margin-bottom: var(--hf-s-md);
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid rgba(139, 155, 122, 0.14);
}
.vt-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
  margin-bottom: var(--hf-s-sm);
  letter-spacing: 0.05em;
}
.vt-layout-row {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
  align-items: center;
}
.vt-layout-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(139, 155, 122, 0.3);
  background: rgba(10, 12, 10, 0.5);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.7);
  font-size: var(--hf-f-sm);
  cursor: pointer;
}
.vt-layout-btn--active {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.35);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.6);
}
.vt-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid transparent;
  font-size: var(--hf-f-sm);
  cursor: pointer;
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
  background: rgba(139, 155, 122, 0.2);
}
.vt-btn-primary {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.35);
}
.vt-btn-danger {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.3);
}
.vt-tree-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.vt-svg {
  width: 100%;
  height: auto;
  max-height: 420px;
  background: rgba(10, 12, 10, 0.3);
  border-radius: var(--hf-r-md);
}
.vt-gen-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  padding: var(--hf-s-xs) 0;
  border-bottom: 1px dashed rgba(139, 155, 122, 0.12);
  font-size: var(--hf-f-xs);
}
.vt-gen-row:last-child {
  border-bottom: none;
}
.vt-gen-name {
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
  font-weight: var(--hf-fw-semibold);
}
.vt-gen-count,
.vt-gen-strength,
.vt-gen-layer {
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.55);
}
.vt-hint {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.55);
}

/* 第67批 A4：浅底无覆写，暖墨低 α 与深卡背景泄漏到浅底中灰卡。
   .vt-panel/.vt-block 翻浅面；卡上标题/说明/按钮统一走暖墨通道（浅底自动翻深墨）。 */
[data-bg="light"] .vt-panel { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.88); }
[data-bg="light"] .vt-block { background: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.05); }
[data-bg="light"] .vt-layout-btn:not(.vt-layout-btn--active) { background: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.05); }

[data-bg="light"] .vt-panel-sub,
[data-bg="light"] .vt-block-label,
[data-bg="light"] .vt-layout-btn,
[data-bg="light"] .vt-hint,
[data-bg="light"] .vt-gen-count,
[data-bg="light"] .vt-gen-strength,
[data-bg="light"] .vt-gen-layer { color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.9); }
[data-bg="light"] .vt-panel-title,
[data-bg="light"] .vt-layout-btn--active,
[data-bg="light"] .vt-btn,
[data-bg="light"] .vt-btn-danger,
[data-bg="light"] .vt-gen-name { color: rgb(var(--hf-ink-warm-232-228-216-rgb)); }
</style>

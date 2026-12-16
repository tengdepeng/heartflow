<!--
  书籍结构化双视图 · 同一份块正文，在「思维导图 / 知识图谱」间一键切换。
  数据来自 book-insight 的只读投影：大纲/实体/关系全部出自本书当前正文，
  不写任何真源，不混入其它笔记，不生成示例节点。
-->
<template>
  <section class="bsv" aria-label="书籍结构化视图" data-test="book-structure-view">
    <header class="hf-panel-head bsv-head">
      <div class="bsv-head-main">
        <span class="hf-panel-title bsv-title">◈ 结构视图 · 《{{ title || '未命名书' }}》</span>
        <span class="hf-panel-sub bsv-sub" data-test="bsv-summary">{{ summaryText }}</span>
      </div>
      <div class="bsv-modes" role="tablist" aria-label="结构视图模式">
        <button
          type="button"
          role="tab"
          class="bsv-mode"
          :class="{ active: mode === 'mind' }"
          :aria-selected="mode === 'mind'"
          data-test="bsv-mode-mind"
          @click="emit('update:mode', 'mind')"
        >思维导图</button>
        <button
          type="button"
          role="tab"
          class="bsv-mode"
          :class="{ active: mode === 'graph' }"
          :aria-selected="mode === 'graph'"
          data-test="bsv-mode-graph"
          @click="emit('update:mode', 'graph')"
        >知识图谱</button>
      </div>
    </header>

    <div v-if="!insight.hasContent" class="bsv-empty" data-test="bsv-empty">
      这本书还没有可提取的正文。切回「编辑」写下标题和段落，再回来看结构生长。
    </div>

    <!-- 思维导图：真实标题大纲层级 -->
    <template v-else-if="mode === 'mind'">
      <div class="bsv-card" data-test="bsv-mind">
        <div class="bsv-card-head">
          <span class="bsv-card-title">大纲树</span>
          <span class="hf-panel-status bsv-badge" data-test="bsv-mind-count">{{ mindNodes.length - 1 }} 节点</span>
        </div>
        <div class="bsv-tree">
          <div
            v-for="n in mindNodes"
            :key="n.key"
            class="bsv-node"
            :class="{ root: n.isRoot }"
            :style="{ paddingLeft: `${Math.min(n.level, 6) * 18 + 8}px` }"
            :data-test="`bsv-node-${n.level}`"
          >
            <span class="bsv-node-mark">{{ n.isRoot ? '◉' : '◇' }}</span>
            <span class="bsv-node-text" :title="n.text">{{ clip(n.text, 90) }}</span>
          </div>
        </div>
        <p v-if="mindNodes.length <= 1" class="bsv-hint">
          正文太短，暂时只有书名根节点。用标题工具分节后，层级会自动出现在这里。
        </p>
      </div>
    </template>

    <!-- 知识图谱：真实实体 + 共现/层级/因果/对比关系 -->
    <template v-else>
      <div class="bsv-card" data-test="bsv-graph">
        <div class="bsv-card-head">
          <span class="bsv-card-title">实体关系网</span>
          <span class="hf-panel-status bsv-badge" data-test="bsv-graph-count">
            {{ graph.nodes.length }} 实体 · {{ graph.edges.length }} 关系
          </span>
        </div>

        <svg v-if="graph.nodes.length" class="bsv-svg" viewBox="0 0 640 420" role="img" aria-label="本书实体关系图">
          <line
            v-for="e in graph.edges"
            :key="e.key"
            class="bsv-edge"
            :class="`bsv-edge-${e.type}`"
            :x1="e.x1" :y1="e.y1" :x2="e.x2" :y2="e.y2"
          >
            <title>{{ typeLabel(e.type) }}：{{ e.evidence }}</title>
          </line>
          <g v-for="n in graph.nodes" :key="n.id" class="bsv-gnode">
            <circle :cx="n.x" :cy="n.y" :r="n.r" class="bsv-circle">
              <title>{{ n.label }} · 出现 {{ n.count }} 次</title>
            </circle>
            <text :x="n.x" :y="n.y + n.r + 16" class="bsv-label">{{ clip(n.label, 10) }}</text>
          </g>
        </svg>

        <p v-if="graph.nodes.length === 0" class="bsv-hint">
          还没有可提取的实体。写下重复出现的概念或专有名词，再切回图谱。
        </p>
        <p v-else-if="graph.edges.length === 0" class="bsv-hint">
          实体已出现，但还没有关系。让两个概念在同句共现，或用标题建立层级即可连线。
        </p>

        <div v-if="graph.edges.length" class="bsv-legend" aria-label="关系类型图例">
          <span v-for="t in LEGEND" :key="t.key" class="bsv-legend-item">
            <i class="bsv-legend-line" :class="`bsv-edge-${t.key}`"></i>{{ t.label }}
          </span>
        </div>

        <ul v-if="graph.edges.length" class="bsv-evidence" data-test="bsv-evidence">
          <li v-for="e in graph.edges.slice(0, 4)" :key="e.key">
            <span class="bsv-evidence-tag">{{ typeLabel(e.type) }}</span>
            <span class="bsv-evidence-text">{{ clip(e.evidence, 80) }}</span>
          </li>
        </ul>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { buildBookInsight } from '../modules/reading/book-insight'
import type { BookBlock } from '../modules/reading/book-blocks'
import type { AlchemyRelation } from '../modules/knowledge/alchemy/types'

type ViewMode = 'mind' | 'graph'

const props = withDefaults(defineProps<{
  bookId: string
  title: string
  blocks: BookBlock[]
  mode?: ViewMode
}>(), { mode: 'mind' })

const emit = defineEmits<{
  (e: 'update:mode', mode: ViewMode): void
}>()

const insight = computed(() => buildBookInsight(props.bookId, props.title, props.blocks))
const outline = computed(() => insight.value.artifacts.outline.filter(it => it.text.trim()))
const entities = computed(() => insight.value.artifacts.entities)
const relations = computed(() => insight.value.artifacts.relations)

const summaryText = computed(() => {
  if (!insight.value.hasContent) return '等待正文'
  return `${outline.value.length} 大纲 · ${entities.value.length} 实体 · ${relations.value.length} 关系`
})

function clip(text: string, max: number): string {
  const s = text.replace(/\s+/g, ' ').trim()
  return s.length > max ? `${s.slice(0, max)}…` : s
}

// ---- 思维导图：按 alchemize 的 level 还原层级，不补造中间节点 ----

interface TreeNode {
  text: string
  level: number
  children: TreeNode[]
}
interface MindNodeView {
  key: string
  text: string
  level: number
  isRoot: boolean
}

const mindNodes = computed<MindNodeView[]>(() => {
  const root: TreeNode = {
    text: props.title.trim() || '未命名书',
    level: 0,
    children: [],
  }
  const stack: Array<{ node: TreeNode; level: number }> = [{ node: root, level: 0 }]
  for (const item of outline.value) {
    // 降级提取首项会重复书名，跳过它，避免根节点自挂
    if (item.level === 0 && item.text.trim() === root.text) continue
    const level = Math.max(1, item.level)
    while (stack.length > 1 && stack[stack.length - 1].level >= level) stack.pop()
    const node: TreeNode = { text: item.text.trim(), level, children: [] }
    stack[stack.length - 1].node.children.push(node)
    stack.push({ node, level })
  }
  const out: MindNodeView[] = []
  const walk = (node: TreeNode, key: string, isRoot: boolean) => {
    out.push({ key, text: node.text, level: node.level, isRoot })
    node.children.forEach((child, i) => walk(child, `${key}.${i}`, false))
  }
  walk(root, 'root', true)
  return out
})

// ---- 知识图谱：Top 实体环形布局，边来自真实关系（带证据） ----

interface GraphNode {
  id: string
  label: string
  count: number
  x: number
  y: number
  r: number
}
interface GraphEdge {
  key: string
  x1: number
  y1: number
  x2: number
  y2: number
  type: AlchemyRelation['type']
  evidence: string
}

const graph = computed<{ nodes: GraphNode[]; edges: GraphEdge[] }>(() => {
  const top = entities.value.slice(0, 12)
  const CX = 320
  const CY = 206
  const RX = 244
  const RY = 152
  const nodes: GraphNode[] = top.map((e, i) => {
    const angle = (2 * Math.PI * i) / Math.max(1, top.length) - Math.PI / 2
    return {
      id: e.name,
      label: e.name,
      count: e.count,
      x: Math.round(CX + RX * Math.cos(angle)),
      y: Math.round(CY + RY * Math.sin(angle)),
      r: Math.min(26, 13 + Math.min(12, e.count)),
    }
  })
  const pos = new Map(nodes.map(n => [n.id, n]))
  const seen = new Set<string>()
  const edges: GraphEdge[] = []
  for (const r of relations.value) {
    const a = pos.get(r.source)
    const b = pos.get(r.target)
    if (!a || !b) continue
    const key = `${r.source}|${r.target}|${r.type}`
    if (seen.has(key)) continue
    seen.add(key)
    edges.push({ key, x1: a.x, y1: a.y, x2: b.x, y2: b.y, type: r.type, evidence: r.evidence })
  }
  return { nodes, edges }
})

const TYPE_LABEL: Record<AlchemyRelation['type'], string> = {
  belongs: '层级',
  causal: '因果',
  contrast: '对比',
  related: '共现',
}
function typeLabel(t: AlchemyRelation['type']): string {
  return TYPE_LABEL[t] || t
}
const LEGEND: Array<{ key: AlchemyRelation['type']; label: string }> = [
  { key: 'belongs', label: '层级' },
  { key: 'causal', label: '因果' },
  { key: 'contrast', label: '对比' },
  { key: 'related', label: '共现' },
]
</script>

<style scoped>
.bsv { display: flex; flex-direction: column; gap: var(--hf-s-md); }
.bsv-head { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-md); flex-wrap: wrap; }
.bsv-head-main { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
.bsv-title { color: rgb(var(--hf-ink-azure-240-242-255-rgb)); font-size: var(--hf-f-lg); font-weight: 500; }
.bsv-sub { color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); font-size: var(--hf-f-sm); }
.bsv-modes { display: inline-flex; gap: var(--hf-s-xxs); padding: var(--hf-s-xxs); border: 1px solid rgba(var(--hf-white-rgb), 0.16); border-radius: var(--hf-r-pill); }
.bsv-mode { border: 0; border-radius: var(--hf-r-pill); background: transparent; color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); font-size: var(--hf-f-sm); padding: 4px 14px; cursor: pointer; }
.bsv-mode.active { background: rgba(var(--accent-rgb), 0.18); color: rgb(var(--hf-ink-azure-240-242-255-rgb)); }
.bsv-empty { padding: 28px; border: 1px dashed rgba(var(--hf-white-rgb), 0.2); border-radius: var(--hf-r-md); color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); font-size: var(--hf-f-sm); text-align: center; }
.bsv-card { padding: var(--hf-s-md); border: 1px solid rgba(var(--hf-white-rgb), 0.14); border-radius: var(--hf-r-md); background: var(--bg-surface); }
.bsv-card-head { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-sm); }
.bsv-card-title { color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.9); font-size: var(--hf-f-base); font-weight: 500; }
.bsv-badge { color: rgba(var(--accent-rgb), 0.95); font-size: var(--hf-f-sm); }
.bsv-tree { display: flex; flex-direction: column; gap: 2px; max-height: 360px; overflow: auto; }
.bsv-node { display: flex; align-items: center; gap: 8px; min-height: 26px; padding-right: 8px; border-radius: var(--hf-r-xs); color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.82); font-size: var(--hf-f-sm); }
.bsv-node.root { color: rgba(var(--accent-rgb), 0.98); font-weight: 500; }
.bsv-node-mark { color: rgba(var(--accent-rgb), 0.72); flex: none; }
.bsv-node-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bsv-svg { width: 100%; height: auto; display: block; }
.bsv-edge { stroke: rgba(var(--hf-white-rgb), 0.24); stroke-width: 1.2; }
.bsv-edge-belongs { stroke: rgba(var(--accent-rgb), 0.75); stroke-width: 1.8; }
.bsv-edge-causal { stroke: rgba(var(--hf-ink-azure-red-240-242-255-rgb), 0.62); }
.bsv-edge-contrast { stroke: color-mix(in srgb, var(--warning) 58%, transparent); }
.bsv-circle { fill: rgba(var(--accent-rgb), 0.14); stroke: rgba(var(--accent-rgb), 0.8); stroke-width: 1.2; }
.bsv-label { fill: rgb(var(--hf-ink-azure-240-242-255-rgb)); font-size: 12px; text-anchor: middle; }
.bsv-legend { display: flex; flex-wrap: wrap; gap: var(--hf-s-md); margin-top: var(--hf-s-sm); }
.bsv-legend-item { display: inline-flex; align-items: center; gap: 6px; color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); font-size: var(--hf-f-xs); }
.bsv-legend-line { display: inline-block; width: 18px; height: 2px; background: rgba(var(--hf-white-rgb), 0.24); }
.bsv-legend-line.bsv-edge-belongs { background: rgba(var(--accent-rgb), 0.75); }
.bsv-legend-line.bsv-edge-causal { background: rgba(var(--hf-ink-azure-red-240-242-255-rgb), 0.62); }
.bsv-legend-line.bsv-edge-contrast { background: color-mix(in srgb, var(--warning) 58%, transparent); }
.bsv-evidence { list-style: none; margin: var(--hf-s-sm) 0 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.bsv-evidence li { display: flex; gap: 8px; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); }
.bsv-evidence-tag { color: rgba(var(--accent-rgb), 0.95); flex: none; }
.bsv-evidence-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bsv-hint { margin: var(--hf-s-sm) 0 0; color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); font-size: var(--hf-f-sm); }
</style>

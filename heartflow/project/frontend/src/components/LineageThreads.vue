<template>
  <div class="lt2-wrap" data-test="lineage-threads">
    <div class="hf-panel-head lt2-head">
      <span class="hf-panel-title lt2-title">🜂 师徒光丝</span>
      <button type="button" class="lt2-toggle" data-test="lt2-toggle" :aria-pressed="enabled" @click="onToggle">
        {{ enabled ? '光丝已显示' : '光丝已收起' }}
      </button>
    </div>
    <p class="lt2-note">师傅把技艺传给徒弟，光丝便连成一脉。暗淡的光点表示这条根系已濒危——师承仍在，只是等人来续。</p>
    <svg
      v-if="enabled && graph.people.length"
      class="lt2-svg"
      :viewBox="`0 0 ${W} ${H}`"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      :aria-label="`师徒传承图，${graph.people.length} 位传承人，${graph.edges.length} 条师徒光丝`"
    >
      <path
        v-for="seg in segments"
        :key="seg.id"
        :d="seg.d"
        :stroke="seg.color"
        :stroke-width="seg.endangered ? 1.2 : 1.8"
        :stroke-opacity="seg.endangered ? 0.4 : 0.8"
        :stroke-dasharray="seg.endangered ? '4 4' : 'none'"
        fill="none"
        class="lt2-path"
      />
      <g v-for="node in nodes" :key="node.name" class="lt2-node" :class="{ teacher: node.isTeacher, heir: node.isHeir, faded: node.endangered }">
        <circle :cx="node.x" :cy="node.y" :r="node.isTeacher ? 7 : 5" :fill="node.endangered ? 'rgba(212,165,116,0.45)' : (node.isTeacher ? '#f0c98a' : '#cdd8c8')" class="lt2-dot" />
        <text :x="node.x" :y="node.y - 12" text-anchor="middle" class="lt2-label">{{ node.label }}</text>
        <title>{{ node.title }}</title>
      </g>
    </svg>
    <div v-if="enabled && graph.people.length" class="lt2-legend">
      <span class="lt2-legend-item"><i class="lt2-dot-inline teacher" />师傅</span>
      <span class="lt2-legend-item"><i class="lt2-dot-inline heir" />徒弟 / 传承人</span>
      <span class="lt2-legend-item"><i class="lt2-dot-inline faded" />濒危根系</span>
      <span class="lt2-legend-count">{{ summary.people }} 人 · {{ summary.edges }} 条师徒光丝</span>
    </div>
    <div v-else-if="!graph.people.length" class="lt2-empty">在根系上记下「师傅 → 徒弟」，这里便会亮起师徒之间的光丝。</div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { storage } from '../engine/storage'
import { buildLineageGraph, lineageSummary } from '../modules/traditions/lineage-graph'
import type { FolkloreEntry } from '../modules/traditions'

const ON_KEY = 'hf:traditions:lineage_threads_on'
const W = 560
const H = 170

const props = defineProps<{
  /** 民俗条目（含 lineage 师徒边 / 旧 inheritor） */
  entries: FolkloreEntry[]
}>()

/** 纯装饰开关：默认开、可关、持久化；不改任何业务数据，零强制（fail-soft） */
const enabled = ref(true)
try { enabled.value = storage.getKV<boolean>(ON_KEY, true) !== false } catch { enabled.value = true }
function onToggle(): void {
  enabled.value = !enabled.value
  try { storage.setKV(ON_KEY, enabled.value) } catch { /* fail-soft */ }
}

const graph = computed(() => buildLineageGraph(props.entries))
const summary = computed(() => lineageSummary(graph.value))

/** 分层排布：师傅在上排、徒弟在下排；同排按出现顺序横向均分 */
const nodes = computed(() => {
  const people = graph.value.people
  const teachers = people.filter(p => p.isTeacher && !p.isHeir)
  const heirs = people.filter(p => !p.isTeacher || p.isHeir)
  // 同时是师傅又是徒弟的人放中排，避免遗漏
  const both = people.filter(p => p.isTeacher && p.isHeir)
  const rows = [teachers, both, heirs.filter(p => !both.includes(p))].filter(r => r.length)
  const placed = new Map<string, { x: number; y: number }>()
  rows.forEach((row, ri) => {
    const y = H / (rows.length + 1) * (ri + 1)
    row.forEach((p, i) => {
      const spacing = W / (row.length + 1)
      placed.set(p.name, { x: spacing * (i + 1), y })
    })
  })
  return people.map(p => {
    const pos = placed.get(p.name) ?? { x: W / 2, y: H / 2 }
    const role = p.isTeacher && p.isHeir ? '师徒兼承' : p.isTeacher ? '师傅' : '徒弟 / 传承人'
    return {
      ...p,
      ...pos,
      label: p.name.length > 6 ? p.name.slice(0, 6) : p.name,
      title: `${p.name} · ${role} · 关联 ${p.entryCount} 条根系${p.endangered ? ' · 濒危' : ''}`,
    }
  })
})

const posByName = computed(() => {
  const map = new Map<string, { x: number; y: number }>()
  for (const n of nodes.value) map.set(n.name, { x: n.x, y: n.y })
  return map
})

const segments = computed(() => graph.value.edges.map(edge => {
  const a = posByName.value.get(edge.from) ?? { x: 0, y: 0 }
  const b = posByName.value.get(edge.to) ?? { x: W, y: H }
  const cx = (a.x + b.x) / 2 + (b.x - a.x) * 0.12
  const cy = (a.y + b.y) / 2 - 18
  return {
    id: edge.id,
    d: `M ${a.x} ${a.y} Q ${cx} ${cy} ${b.x} ${b.y}`,
    color: edge.endangered ? 'rgba(212,165,116,0.7)' : 'rgba(205,216,200,0.85)',
    endangered: edge.endangered,
  }
}))
</script>

<style scoped>
.lt2-wrap { position: relative; margin-bottom: var(--hf-s-md); padding: var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--bg-surface); border: 1px solid rgba(var(--accent-rgb), 0.18); }
.lt2-head { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-sm); margin-bottom: 6px; }
.lt2-title { font-size: var(--hf-f-sm); color: var(--accent-text, var(--accent)); letter-spacing: 1px; }
.lt2-toggle { padding: 3px 10px; border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--accent-rgb), 0.3); background: rgba(var(--accent-rgb), 0.08); color: var(--accent-text, var(--accent)); font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer; }
.lt2-toggle:hover { border-color: rgba(var(--accent-rgb), 0.85); }
.lt2-note { margin: 0 0 var(--hf-s-md); font-size: var(--hf-f-xs); color: var(--text-mid, rgba(232, 221, 208, 0.65)); line-height: 1.6; }
.lt2-svg { display: block; width: 100%; height: auto; max-height: 200px; }
.lt2-path { transition: stroke-opacity var(--hf-motion-md); }
.lt2-node .lt2-dot { filter: drop-shadow(0 0 5px currentColor); }
.lt2-node.teacher .lt2-dot { filter: drop-shadow(0 0 9px rgba(240, 201, 138, 0.8)); }
.lt2-label { fill: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); font-size: 11px; }
.lt2-node.faded .lt2-label { fill: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.45); }
.lt2-legend { display: flex; align-items: center; gap: var(--hf-s-md); flex-wrap: wrap; margin-top: var(--hf-s-sm); }
.lt2-legend-item { display: inline-flex; align-items: center; gap: 5px; font-size: var(--hf-f-micro); color: var(--text-mid, rgba(232, 221, 208, 0.65)); }
.lt2-dot-inline { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
.lt2-dot-inline.teacher { background: #f0c98a; box-shadow: 0 0 6px rgba(240, 201, 138, 0.8); }
.lt2-dot-inline.heir { background: #cdd8c8; }
.lt2-dot-inline.faded { background: rgba(var(--hf-accent-rgb, 212,165,116), 0.45); }
.lt2-legend-count { margin-left: auto; font-size: var(--hf-f-micro); color: var(--text-low, rgba(232, 221, 208, 0.4)); }
.lt2-empty { font-size: var(--hf-f-xs); color: var(--text-low, rgba(232, 221, 208, 0.4)); padding: var(--hf-s-md) 0; }
:focus-visible { outline: 2px solid var(--accent, #d4a574); outline-offset: 2px; }
</style>

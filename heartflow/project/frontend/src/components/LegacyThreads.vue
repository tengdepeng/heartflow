<template>
  <div class="lt-wrap" data-test="legacy-threads">
    <div class="hf-panel-head lt-head">
      <span class="hf-panel-title lt-title">🕸 传承光丝</span>
      <button type="button" class="lt-toggle" data-test="lt-toggle" :aria-pressed="enabled" @click="onToggle">
        {{ enabled ? '光丝已显示' : '光丝已收起' }}
      </button>
    </div>
    <p class="lt-note">每一枚光点是一位载体；光丝连着上一代传给这一代的种子与遗志。暗淡的光点是从前世代——光丝仍在，从未断过。</p>
    <svg
      v-if="enabled && nodes.length"
      class="lt-svg"
      :viewBox="`0 0 ${W} ${H}`"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="世代传承光丝图"
    >
      <defs>
        <linearGradient v-for="seg in segments" :key="`g-${seg.i}`" :id="`lt-grad-${seg.i}`" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" :stop-color="seg.fromColor" />
          <stop offset="100%" :stop-color="seg.toColor" />
        </linearGradient>
      </defs>
      <path
        v-for="seg in segments"
        :key="`p-${seg.i}`"
        :d="seg.d"
        :stroke="`url(#lt-grad-${seg.i})`"
        :stroke-width="seg.active ? 2.4 : 1.4"
        :stroke-opacity="seg.active ? 0.95 : 0.5"
        fill="none"
        class="lt-path"
        :class="{ 'lt-path-pulse': seg.active }"
      />
      <g v-for="node in nodes" :key="node.id" class="lt-node" :class="{ current: node.current, faded: node.faded }">
        <circle :cx="node.x" :cy="node.y" :r="node.current ? 8 : 5" :fill="node.color" class="lt-dot" />
        <text :x="node.x" :y="node.y - (node.current ? 14 : 11)" text-anchor="middle" class="lt-label">{{ node.label }}</text>
        <title>{{ node.title }}</title>
      </g>
    </svg>
    <div v-if="enabled && nodes.length" class="lt-legend">
      <span class="lt-legend-item"><i class="lt-dot-inline current" />当前世代</span>
      <span class="lt-legend-item"><i class="lt-dot-inline faded" />从前世代（光丝仍亮）</span>
      <span class="lt-legend-count">{{ nodes.length }} 代 · {{ generationCount - 1 }} 条光丝</span>
    </div>
    <div v-else-if="!nodes.length" class="lt-empty">开启传承后，这里会亮起世代之间的光丝。</div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { storage } from '../engine/storage'

const ON_KEY = 'hf:world_life:legacy_threads_on'
const W = 560
const H = 150

const props = defineProps<{
  /** 世代数据：[{id, label, endedAt, seedCount, willCount}]，按代序升序 */
  generations: Array<{ id: string; label: string; endedAt: string | null; seedCount: number; willCount: number }>
}>()

/** 纯装饰开关：默认开、可关、持久化；不改任何业务数据，零强制（fail-soft） */
const enabled = ref(true)
try { enabled.value = storage.getKV<boolean>(ON_KEY, true) !== false } catch { enabled.value = true }
function onToggle(): void {
  enabled.value = !enabled.value
  try { storage.setKV(ON_KEY, enabled.value) } catch { /* fail-soft */ }
}

const generationCount = computed(() => props.generations.length)

const nodes = computed(() => {
  const gens = props.generations
  const n = gens.length
  if (!n) return []
  const spacing = W / Math.max(n + 1, 2)
  return gens.map((g, i) => ({
    id: g.id,
    x: spacing * (i + 1),
    y: H / 2 + (i % 2 === 0 ? -14 : 14),
    color: g.endedAt ? 'rgba(212, 165, 116, 0.55)' : '#f0c98a',
    current: g.endedAt === null,
    faded: !!g.endedAt,
    label: g.label.length > 8 ? g.label.slice(0, 8) : g.label,
    title: `${g.label} · ${g.seedCount} 种子 · ${g.willCount} 遗志 · ${g.endedAt ? '从前世代' : '当前世代'}`,
  }))
})

const segments = computed(() => {
  const result: Array<{ i: number; d: string; fromColor: string; toColor: string; active: boolean }> = []
  for (let i = 0; i < nodes.value.length - 1; i++) {
    const a = nodes.value[i]
    const b = nodes.value[i + 1]
    const cx = (a.x + b.x) / 2
    const cy = (a.y + b.y) / 2 - 22
    result.push({
      i,
      d: `M ${a.x} ${a.y} Q ${cx} ${cy} ${b.x} ${b.y}`,
      fromColor: a.color,
      toColor: b.color,
      active: b.current || a.current,
    })
  }
  return result
})
</script>

<style scoped>
.lt-wrap { position: relative; margin-bottom: var(--hf-s-md); padding: var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--bg-surface); border: 1px solid rgba(var(--accent-rgb), 0.18); }
.lt-head { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-sm); margin-bottom: 6px; }
.lt-title { font-size: var(--hf-f-sm); color: var(--accent-text, var(--accent)); letter-spacing: 1px; }
.lt-toggle { padding: 3px 10px; border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--accent-rgb), 0.3); background: rgba(var(--accent-rgb), 0.08); color: var(--accent-text, var(--accent)); font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer; }
.lt-toggle:hover { border-color: rgba(var(--accent-rgb), 0.85); }
.lt-note { margin: 0 0 var(--hf-s-md); font-size: var(--hf-f-xs); color: var(--text-mid, rgba(232, 221, 208, 0.65)); line-height: 1.6; }
.lt-svg { display: block; width: 100%; height: auto; max-height: 180px; }
.lt-path { transition: stroke-opacity var(--hf-motion-md); }
.lt-path-pulse { animation: lt-flow 4s var(--hf-ease-base, ease-in-out) infinite; }
.lt-node .lt-dot { filter: drop-shadow(0 0 5px currentColor); }
.lt-node.current .lt-dot { filter: drop-shadow(0 0 9px rgba(240, 201, 138, 0.8)); }
.lt-label { fill: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); font-size: 10px; }
.lt-node.faded .lt-label { fill: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.45); }
.lt-legend { display: flex; align-items: center; gap: var(--hf-s-md); flex-wrap: wrap; margin-top: var(--hf-s-sm); }
.lt-legend-item { display: inline-flex; align-items: center; gap: 5px; font-size: var(--hf-f-micro); color: var(--text-mid, rgba(232, 221, 208, 0.65)); }
.lt-dot-inline { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
.lt-dot-inline.current { background: #f0c98a; box-shadow: 0 0 6px rgba(240, 201, 138, 0.8); }
.lt-dot-inline.faded { background: rgba(var(--hf-accent-rgb, 212,165,116), 0.55); }
.lt-legend-count { margin-left: auto; font-size: var(--hf-f-micro); color: var(--text-low, rgba(232, 221, 208, 0.4)); }
.lt-empty { font-size: var(--hf-f-xs); color: var(--text-low, rgba(232, 221, 208, 0.4)); padding: var(--hf-s-md) 0; }
:focus-visible { outline: 2px solid var(--accent, #d4a574); outline-offset: 2px; }
@keyframes lt-flow { 0%, 100% { stroke-opacity: 0.5; } 50% { stroke-opacity: 1; } }
</style>

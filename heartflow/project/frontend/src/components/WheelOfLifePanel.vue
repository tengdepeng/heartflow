<template>
  <section class="wol" aria-label="生命之轮">
    <div class="wol-head">
      <div class="wol-titles">
        <span class="wol-title">◍ 生命之轮</span>
        <span class="wol-sub">你自己标的刻度 · 画成一个轮</span>
      </div>
      <button type="button" class="wol-ghost" @click="onSnapshot">记一次</button>
    </div>

    <div v-if="dims.length >= 3" class="wol-body">
      <svg
        class="wol-svg"
        :viewBox="`0 0 ${geometry.size} ${geometry.size}`"
        role="img"
        :aria-label="`生命之轮，${dims.length} 个维度，当前刻度：` + ariaScores"
      >
        <!-- 网格环 -->
        <circle
          v-for="r in rings"
          :key="r"
          :cx="geometry.center"
          :cy="geometry.center"
          :r="(geometry.radius * r) / WHEEL_MAX"
          class="wol-ring"
        />
        <!-- 轴线 -->
        <line
          v-for="(p, i) in geometry.points"
          :key="`ax-${p.id}`"
          :x1="geometry.center"
          :y1="geometry.center"
          :x2="axisEnd(i).x"
          :y2="axisEnd(i).y"
          class="wol-axis"
        />
        <!-- 当前轮形 -->
        <polygon :points="geometry.polygon" class="wol-shape" />
        <circle
          v-for="p in geometry.points"
          :key="`pt-${p.id}`"
          :cx="p.x"
          :cy="p.y"
          r="2.6"
          class="wol-dot"
        />
        <!-- 维度名 -->
        <text
          v-for="(p, i) in geometry.points"
          :key="`lb-${p.id}`"
          :x="labelPos(i).x"
          :y="labelPos(i).y"
          :text-anchor="labelPos(i).anchor"
          dominant-baseline="middle"
          class="wol-label"
        >{{ p.label }}</text>
      </svg>

      <div class="wol-dims">
        <div v-for="d in dims" :key="d.id" class="wol-dim">
          <input
            v-if="editing === d.id"
            v-model="editLabel"
            class="wol-dim-input"
            type="text"
            @keyup.enter="onRename(d.id)"
            @blur="onRename(d.id)"
          />
          <button v-else type="button" class="wol-dim-name" @click="openEdit(d)">{{ d.label }}</button>
          <input
            class="wol-range"
            type="range"
            :min="WHEEL_MIN"
            :max="WHEEL_MAX"
            step="1"
            :value="current[d.id] ?? 5"
            :aria-label="`${d.label} 刻度`"
            @input="onScore(d.id, $event)"
          />
          <span class="wol-score">{{ current[d.id] ?? 5 }}</span>
          <button type="button" class="wol-x" :aria-label="`删除维度 ${d.label}`" @click="removeDim(d.id)"><UiIcon name="close" /></button>
        </div>

        <div class="wol-add">
          <input v-model="newLabel" type="text" placeholder="加一个维度…" @keyup.enter="onAdd" />
          <button type="button" class="wol-ghost" @click="onAdd" aria-label="添加一个维度"><UiIcon name="plus" /></button>
        </div>
        <p v-if="error" class="wol-error">{{ error }}</p>
      </div>
    </div>
    <p v-else class="wol-empty">至少要有 3 个维度才画得出轮。先加几个你在意的方面。</p>

    <details v-if="items.length" class="wol-review">
      <summary>回看（只呈现增减，不评判）</summary>
      <div class="wol-review-body">
        <p class="wol-line">共记 {{ summary.snapshotCount }} 次</p>
        <ul class="wol-deltas">
          <li v-for="d in summary.deltas" :key="d.id">
            <span class="wol-d-name">{{ d.label }}</span>
            <span class="wol-d-num">{{ d.from === null ? '—' : d.from }} → {{ d.to }}</span>
            <span v-if="d.delta !== null" class="wol-d-delta" :class="deltaClass(d.delta)">
              {{ d.delta > 0 ? '+' : '' }}{{ d.delta }}
            </span>
          </li>
        </ul>
        <ul class="wol-snaps">
          <li v-for="s in items.slice(0, 5)" :key="s.id">
            <span>{{ fmt(s.at) }}</span>
            <button type="button" class="wol-x" :aria-label="`删除 ${fmt(s.at)} 的记录`" @click="removeSnapshot(s.id)"><UiIcon name="close" /></button>
          </li>
        </ul>
      </div>
    </details>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, onMounted, ref } from 'vue'
import {
  useWheelOfLife,
  WHEEL_MIN,
  WHEEL_MAX,
  type WheelDim,
} from '../modules/cognition'

const { dims, current, items, geometry, summary, load, setScore, addDim, renameDim, removeDim, takeSnapshot, removeSnapshot } =
  useWheelOfLife()

onMounted(load)

const rings = [2, 4, 6, 8, 10]
const newLabel = ref('')
const error = ref('')
const editing = ref('')
const editLabel = ref('')

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

/** 本地时刻呈现（不用 toISOString，避免 UTC 跨日错位） */
function fmt(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function angleOf(i: number): number {
  return -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(1, dims.value.length)
}

function axisEnd(i: number): { x: number; y: number } {
  const a = angleOf(i)
  return {
    x: geometry.value.center + geometry.value.radius * Math.cos(a),
    y: geometry.value.center + geometry.value.radius * Math.sin(a),
  }
}

function labelPos(i: number): { x: number; y: number; anchor: string } {
  const a = angleOf(i)
  const r = geometry.value.radius + 16
  const x = geometry.value.center + r * Math.cos(a)
  const y = geometry.value.center + r * Math.sin(a)
  const dx = x - geometry.value.center
  const anchor = Math.abs(dx) < 6 ? 'middle' : dx > 0 ? 'start' : 'end'
  return { x, y, anchor }
}

function deltaClass(delta: number): string {
  if (delta > 0) return 'up'
  if (delta < 0) return 'down'
  return 'flat'
}

function onScore(id: string, e: Event): void {
  setScore(id, Number((e.target as HTMLInputElement).value))
}

function onAdd(): void {
  const res = addDim(newLabel.value)
  if (!res.ok) {
    error.value = res.error
    return
  }
  error.value = ''
  newLabel.value = ''
}

function openEdit(d: WheelDim): void {
  editing.value = d.id
  editLabel.value = d.label
}

function onRename(id: string): void {
  const res = renameDim(id, editLabel.value)
  if (!res.ok) error.value = res.error
  else error.value = ''
  editing.value = ''
}

function onSnapshot(): void {
  const res = takeSnapshot()
  error.value = res.ok ? '' : res.error
}

// 供 aria-label 使用：维度与刻度并列（computed 依赖在 getter 内建立，随刻度联动）
const ariaScores = computed(() => dims.value.map((d) => `${d.label} ${current.value[d.id] ?? 5}`).join('、'))
</script>

<style scoped>
.wol {
  position: relative;
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}

.wol-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.wol-titles {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.wol-title {
  font-size: var(--hf-f-base);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 2px;
}

.wol-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 1px;
}

.wol-ghost,
.wol-x,
.wol-dim-name {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.85);
  cursor: pointer;
  transition: background var(--hf-motion-sm) var(--hf-ease-base), color var(--hf-motion-sm) var(--hf-ease-base);
}

.wol-ghost:hover,
.wol-x:hover,
.wol-dim-name:hover {
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
}

.wol-x {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  line-height: 1;
}

.wol-body {
  display: flex;
  gap: var(--hf-s-lg);
  align-items: flex-start;
  flex-wrap: wrap;
  margin-top: var(--hf-s-md);
}

.wol-svg {
  width: 260px;
  max-width: 100%;
  flex: 0 0 auto;
}

.wol-ring {
  fill: none;
  stroke: rgba(var(--accent-text-rgb), 0.1);
  stroke-width: 1;
}

.wol-axis {
  stroke: rgba(var(--accent-text-rgb), 0.12);
  stroke-width: 1;
}

.wol-shape {
  fill: rgba(var(--accent-text-rgb), 0.16);
  stroke: var(--accent-text);
  stroke-width: 1.4;
  stroke-linejoin: round;
}

.wol-dot {
  fill: var(--accent-text);
}

.wol-label {
  font-size: var(--hf-f-micro);
  fill: rgba(var(--accent-text-rgb), 0.6);
}

.wol-dims {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  flex: 1 1 240px;
  min-width: 220px;
}

.wol-dim {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.wol-dim-name,
.wol-dim-input {
  flex: 0 0 62px;
  font-size: var(--hf-f-xs);
  text-align: center;
}

.wol-dim-input {
  background: var(--hf-overlay-black-7);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xs) var(--hf-s-xs);
  color: var(--text, #e8e0d8);
}

.wol-range {
  flex: 1 1 auto;
  min-width: 0;
  accent-color: var(--accent);
}

.wol-score {
  flex: 0 0 18px;
  font-size: var(--hf-f-xs);
  text-align: right;
  color: rgba(var(--accent-text-rgb), 0.85);
}

.wol-add {
  display: flex;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-xxs);
}

.wol-add input {
  flex: 1 1 auto;
  min-width: 0;
  background: var(--hf-overlay-black-7);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--text, #e8e0d8);
  font-family: inherit;
}

.wol-error {
  margin: var(--hf-s-xxs) 0 0;
  font-size: var(--hf-f-xs);
  color: #d98c7a;
}

.wol-empty {
  margin: var(--hf-s-md) 0 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.wol-review {
  margin-top: var(--hf-s-md);
}

.wol-review summary {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  cursor: pointer;
  letter-spacing: 1px;
}

.wol-review-body {
  margin-top: var(--hf-s-sm);
}

.wol-line {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-rgb, 232, 228, 220), 0.75);
}

.wol-deltas,
.wol-snaps {
  margin: var(--hf-s-xs) 0 0;
  padding: 0;
  list-style: none;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.wol-deltas li {
  display: flex;
  gap: var(--hf-s-sm);
  margin: var(--hf-s-xxs) 0;
}

.wol-d-name {
  flex: 0 0 62px;
}

.wol-d-num {
  flex: 1 1 auto;
}

.wol-d-delta.flat {
  color: rgba(var(--accent-text-rgb), 0.85);
}

.wol-snaps li {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin: var(--hf-s-xxs) 0;
}

@media (prefers-reduced-motion: reduce) {
  .wol-ghost,
  .wol-x,
  .wol-dim-name {
    transition: none;
  }
}
</style>

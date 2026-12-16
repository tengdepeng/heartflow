<template>
  <section class="hwp">
    <div class="hf-panel-head hwp-head">
      <span class="hf-panel-title hwp-title">✍️ 手写查字</span>
      <span class="hf-panel-sub hwp-sub">现代汉语字典 / 中华汉语字典 借鉴 · 本地离线识别</span>
    </div>

    <!-- 画板 -->
    <div class="hwp-board-wrap">
      <canvas
        ref="canvasRef"
        class="hwp-canvas"
        width="560"
        height="200"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointerleave="onPointerUp"
      ></canvas>
      <div class="hwp-board-actions">
        <button class="hf-btn" @click="undo">撤销</button>
        <button class="hf-btn" @click="clear">清空</button>
        <button class="hf-btn hf-btn--primary" @click="recognize" :disabled="strokes.length === 0">识别</button>
      </div>
    </div>

    <!-- 部首精修 -->
    <div class="hwp-refine">
      <span class="hwp-refine-label">部首精修</span>
      <select v-model="radicalFilter" class="hwp-select">
        <option value="">不限</option>
        <option v-for="g in radicalGroups" :key="g.radical" :value="g.radical">{{ g.radical }}（{{ g.count }}）</option>
      </select>
    </div>

    <!-- 识别结果 -->
    <div v-if="result" class="hwp-result">
      <div class="hwp-result-head">
        <span class="hwp-stroke-num">{{ result.strokeCount }} 画</span>
        <span class="hwp-dirs" v-if="result.directions.length">
          {{ result.directions.map(d => STROKE_DIRECTION_META[d].label).join(' · ') }}
        </span>
      </div>

      <!-- 候选字 -->
      <div v-if="result.candidates.length" class="hwp-grid">
        <button
          v-for="m in result.candidates"
          :key="m.entry.char"
          class="hwp-char"
          :class="{ active: selected?.char === m.entry.char }"
          @click="select(m.entry)"
        >
          <b>{{ m.entry.char }}</b>
          <span>{{ m.entry.pinyin }}</span>
        </button>
      </div>
      <p v-else class="hwp-empty">未找到匹配的字，可调整笔画数或选择部首后重试</p>

      <!-- 洞察 -->
      <ul v-if="result.insights.length" class="hwp-insights">
        <li v-for="(s, i) in result.insights" :key="i">{{ s }}</li>
      </ul>
    </div>

    <!-- 汉字详情 -->
    <div v-if="selected" class="hwp-detail">
      <div class="hwp-detail-head">
        <span class="hwp-detail-char">{{ selected.char }}</span>
        <div class="hwp-detail-basic">
          <span class="hwp-detail-py">{{ selected.pinyin || '—' }}</span>
          <span class="hwp-detail-meta">
            部首 {{ selected.radical }} · {{ selected.radicalStrokes }}画 · 总 {{ selected.strokes }}画
          </span>
          <span v-if="selected.structure" class="hwp-detail-st">{{ selected.structure }}</span>
        </div>
      </div>
      <p v-if="selected.meaning" class="hwp-detail-meaning">{{ selected.meaning }}</p>
      <div v-if="selected.words && selected.words.length" class="hwp-detail-words">
        <span v-for="w in selected.words" :key="w" class="hwp-word">{{ w }}</span>
      </div>
      <button v-if="collectable" class="hwp-collect" @click="emitCollect(selected)">＋ 收录到殿堂词库</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { loadHanziAll, listRadicals } from '../modules/hanzi'
import type { HanziEntry } from '../modules/hanzi'
import {
  recognizeHandwriting,
  STROKE_DIRECTION_META,
} from '../modules/hanzi'
import type { HandwritingInput, HandwritingPoint, HandwritingResult } from '../modules/hanzi'

const props = defineProps<{
  /** 传入完整字库（缺省用内置字库） */
  library?: HanziEntry[]
  /** 是否允许「收录到殿堂词库」 */
  collectable?: boolean
}>()

const emit = defineEmits<{ (e: 'collect', entry: HanziEntry): void }>()

const library = computed(() => props.library || loadHanziAll())

const canvasRef = ref<HTMLCanvasElement>()
const strokes = ref<HandwritingInput>([])
const drawing = ref(false)
const currentStroke = ref<HandwritingPoint[]>([])
const result = ref<HandwritingResult | null>(null)
const selected = ref<HanziEntry | null>(null)
const radicalFilter = ref('')

const radicalGroups = computed(() => listRadicals(library.value).slice(0, 48))

function getPos(e: PointerEvent): HandwritingPoint {
  const rect = canvasRef.value!.getBoundingClientRect()
  return { x: e.clientX - rect.left, y: e.clientY - rect.top }
}

function drawSegment(a: HandwritingPoint, b: HandwritingPoint) {
  const ctx = canvasRef.value?.getContext('2d')
  if (!ctx) return
  ctx.strokeStyle = 'rgba(232, 230, 216, 0.92)'
  ctx.lineWidth = 3
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(a.x, a.y)
  ctx.lineTo(b.x, b.y)
  ctx.stroke()
}

function redraw() {
  const canvas = canvasRef.value
  const ctx = canvas?.getContext('2d')
  if (!canvas || !ctx) return
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  for (const stroke of strokes.value) {
    for (let i = 1; i < stroke.length; i++) {
      drawSegment(stroke[i - 1], stroke[i])
    }
  }
}

function onPointerDown(e: PointerEvent) {
  if (!canvasRef.value) return
  drawing.value = true
  canvasRef.value.setPointerCapture(e.pointerId)
  const p = getPos(e)
  currentStroke.value = [p]
  strokes.value.push(currentStroke.value)
  drawSegment(p, p)
}

function onPointerMove(e: PointerEvent) {
  if (!drawing.value) return
  const p = getPos(e)
  const prev = currentStroke.value[currentStroke.value.length - 1]
  currentStroke.value.push(p)
  drawSegment(prev, p)
}

function onPointerUp() {
  if (!drawing.value) return
  drawing.value = false
  currentStroke.value = []
}

function undo() {
  strokes.value = strokes.value.slice(0, -1)
  redraw()
  result.value = null
  selected.value = null
}

function clear() {
  strokes.value = []
  redraw()
  result.value = null
  selected.value = null
}

function recognize() {
  if (strokes.value.length === 0) return
  result.value = recognizeHandwriting(strokes.value, library.value, {
    radical: radicalFilter.value || undefined,
  })
  selected.value = null
}

function select(e: HanziEntry) {
  selected.value = e
}

function emitCollect(e: HanziEntry) {
  emit('collect', e)
}

onMounted(() => {
  redraw()
})
</script>

<style scoped>
.hwp {
  margin-bottom: var(--hf-s-2xl);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  background: var(--bg-card);
}
.hwp-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.hwp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-high);
}
.hwp-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}

/* 画板 */
.hwp-board-wrap {
  border-radius: var(--hf-r-md);
  border: 1px dashed rgba(var(--accent-rgb), 0.18);
  background: var(--hf-overlay-black-6);
  overflow: hidden;
}
.hwp-canvas {
  display: block;
  width: 100%;
  height: 200px;
  touch-action: none;
  cursor: crosshair;
}
.hwp-board-actions {
  display: flex;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-top: 1px solid rgba(var(--accent-rgb), 0.08);
  justify-content: flex-end;
}
.hwp-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  background: transparent;
  color: var(--text-secondary);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.hwp-btn:hover:not(:disabled) {
  border-color: rgba(var(--accent-rgb), 0.35);
  color: var(--accent-text);
}
.hwp-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
.hwp-btn-primary {
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-text);
}
.hwp-btn-primary:hover:not(:disabled) {
  background: rgba(var(--accent-rgb), 0.22);
}

/* 部首精修 */
.hwp-refine {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin: var(--hf-s-md) 0;
}
.hwp-refine-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}
.hwp-select {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.14);
  background: var(--bg-card);
  color: var(--text-high);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
}

/* 识别结果 */
.hwp-result {
  margin-top: var(--hf-s-xs);
}
.hwp-result-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.hwp-stroke-num {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: var(--accent-text);
}
.hwp-dirs {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}
.hwp-grid {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
}
.hwp-char {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  width: 52px;
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  background: rgba(var(--accent-rgb), 0.04);
  color: var(--text-high);
  cursor: pointer;
  font-family: inherit;
  transition: all var(--hf-motion-md);
}
.hwp-char b {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-medium);
}
.hwp-char span {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
}
.hwp-char:hover {
  border-color: rgba(var(--accent-rgb), 0.3);
  background: rgba(var(--accent-rgb), 0.1);
}
.hwp-char.active {
  border-color: var(--accent);
  background: rgba(var(--accent-rgb), 0.18);
}
.hwp-empty {
  font-size: var(--hf-f-sm);
  color: rgba(var(--text-primary-rgb), 0.25);
  padding: var(--hf-s-md) 0;
}
.hwp-insights {
  margin: var(--hf-s-md) 0 0;
  padding-left: var(--hf-s-lg);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  line-height: 1.8;
}

/* 详情 */
.hwp-detail {
  margin-top: var(--hf-s-md);
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: rgba(var(--accent-rgb), 0.05);
}
.hwp-detail-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
}
.hwp-detail-char {
  font-size: var(--hf-f-6xl);
  color: var(--text-high);
}
.hwp-detail-basic {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.hwp-detail-py {
  font-size: var(--hf-f-base);
  color: var(--accent-text);
}
.hwp-detail-meta {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}
.hwp-detail-st {
  display: inline-block;
  width: fit-content;
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text);
}
.hwp-detail-meaning {
  font-size: var(--hf-f-sm);
  color: var(--text-high);
  line-height: 1.6;
  margin: var(--hf-s-sm) 0 var(--hf-s-sm);
}
.hwp-detail-words {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-sm);
}
.hwp-word {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
}
.hwp-collect {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.hwp-collect:hover {
  background: rgba(var(--accent-rgb), 0.2);
}
</style>

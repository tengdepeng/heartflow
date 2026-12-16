<template>
  <div class="sop" :class="{ 'is-playing': playing }">
    <div class="sop-stage">
      <svg class="sop-svg" viewBox="0 0 1024 1024" role="img" :aria-label="`${char} 笔顺动画`">
        <g transform="translate(0, 1024) scale(1, -1)">
          <defs>
            <template v-for="(d, i) in strokes" :key="'def-' + i">
              <clipPath :id="outlineId(i)">
                <path :d="d" />
              </clipPath>
              <mask :id="revealId(i)">
                <path
                  :d="medianPaths[i]"
                  class="sop-reveal"
                  fill="none"
                  stroke="#fff"
                  :stroke-width="revealWidth"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  pathLength="1"
                  stroke-dasharray="1"
                  :stroke-dashoffset="offsets[i]"
                  :style="{ transitionDuration: speed + 'ms' }"
                />
              </mask>
            </template>
          </defs>

          <!-- 目标字（淡色底，作为描红参照）-->
          <path v-for="(d, i) in strokes" :key="'ghost-' + i" :d="d" class="sop-ghost" />

          <!-- 逐笔描红：轮廓被中线 mask 渐进揭示 -->
          <path
            v-for="(d, i) in strokes"
            :key="'ink-' + i"
            :d="d"
            class="sop-ink"
            :clip-path="`url(#${outlineId(i)})`"
            :mask="`url(#${revealId(i)})`"
          />
        </g>
      </svg>
    </div>

    <div class="sop-bar" v-if="strokes.length">
      <button type="button" class="sop-btn" :aria-label="playing ? '暂停' : '播放'" @click="toggle">
        {{ playing ? '⏸' : '▶' }}
      </button>
      <button type="button" class="sop-btn" aria-label="重播" @click="replay">↻</button>
      <span class="sop-count">{{ shownCount }} / {{ strokes.length }} 画</span>
    </div>
    <p v-else class="sop-none">该字暂无笔顺数据</p>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, nextTick, onBeforeUnmount } from 'vue'
import { getStrokeData } from '../modules/hanzi/stroke-data'

const props = withDefaults(
  defineProps<{
    /** 要演示笔顺的汉字（需词典已收录） */
    char: string
    /** 每画动画时长（ms） */
    speed?: number
  }>(),
  { speed: 650 },
)

const data = computed(() => getStrokeData(props.char))
const strokes = computed(() => data.value?.strokes ?? [])
const medians = computed(() => data.value?.medians ?? [])

/** 每实例唯一 id 前缀，避免多实例 clipPath/mask id 冲突 */
const uid = Math.random().toString(36).slice(2, 9)
const outlineId = (i: number) => `sop-out-${uid}-${i}`
const revealId = (i: number) => `sop-rev-${uid}-${i}`

/** 中线揭示宽度（1024 空间）：覆盖笔画轮廓即可，过宽无妨（可见笔仍被各自轮廓裁切） */
const revealWidth = 256

const medianPaths = computed(() =>
  medians.value.map((med) => med.map((p, i) => (i === 0 ? 'M' : 'L') + ` ${r(p[0])} ${r(p[1])}`).join(' ')),
)
function r(n: number): number {
  return Math.round(n * 100) / 100
}

/** 每笔揭示进度：1 = 隐藏，0 = 完全描出 */
const offsets = ref<number[]>([])
const activeIndex = ref(-1)
const playing = ref(false)
let timer: number | null = null

const shownCount = computed(() =>
  activeIndex.value < 0 ? 0 : Math.min(activeIndex.value + 1, strokes.value.length),
)

function clearTimer() {
  if (timer !== null) {
    clearTimeout(timer)
    timer = null
  }
}

function start() {
  if (!medians.value.length) return
  clearTimer()
  offsets.value = medians.value.map(() => 1)
  activeIndex.value = 0
  playing.value = true
  nextTick(() => {
    const o = offsets.value.slice()
    o[0] = 0
    offsets.value = o
  })
  scheduleNext(0)
}

function scheduleNext(i: number) {
  clearTimer()
  timer = window.setTimeout(() => {
    if (i + 1 < medians.value.length) {
      activeIndex.value = i + 1
      nextTick(() => {
        const o = offsets.value.slice()
        o[i + 1] = 0
        offsets.value = o
      })
      scheduleNext(i + 1)
    } else {
      playing.value = false
    }
  }, props.speed)
}

function pause() {
  playing.value = false
  clearTimer()
}
function replay() {
  start()
}
function toggle() {
  if (playing.value) pause()
  else start()
}

onBeforeUnmount(clearTimer)

defineExpose({ playing, activeIndex, start, pause, replay })
</script>

<style scoped>
.sop {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-sm);
}
.sop-stage {
  width: 100%;
  max-width: 220px;
  aspect-ratio: 1 / 1;
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.03);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  padding: var(--hf-s-xs);
}
.sop-svg {
  width: 100%;
  height: 100%;
  display: block;
  color: var(--accent);
}
/* 目标字：淡色底，作为描红参照 */
.sop-ghost {
  fill: currentColor;
  opacity: 0.12;
}
/* 逐笔描出的字：主题色实填 */
.sop-ink {
  fill: currentColor;
}
/* 中线揭示动画：stroke-dashoffset 1→0，时长由行内 style 控制 */
.sop-reveal {
  transition-property: stroke-dashoffset;
  transition-timing-function: var(--hf-ease-linear);
}
.sop-bar {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.sop-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  background: rgba(var(--accent-rgb), 0.12);
  color: inherit;
  font-size: var(--hf-f-sm);
  cursor: pointer;
}
.sop-btn:hover {
  background: rgba(var(--accent-rgb), 0.22);
}
.sop-count {
  font-size: var(--hf-f-xs);
  opacity: 0.6;
  font-variant-numeric: tabular-nums;
}
.sop-none {
  font-size: var(--hf-f-xs);
  opacity: 0.5;
}
</style>

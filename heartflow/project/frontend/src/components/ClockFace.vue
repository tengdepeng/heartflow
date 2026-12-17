<template>
  <!-- 极简数字：沉浸下最纯粹的时间 -->
  <div
    v-if="mode === 'minimal'"
    class="cf cf--minimal"
    role="button"
    tabindex="0"
    :aria-label="clockAriaLabel"
    @click="$emit('click')"
    @keydown.enter.prevent="$emit('click')"
    @keydown.space.prevent="$emit('click')"
  >
    <span class="cf-time" :class="{ 'is-paused': isPaused }">{{ time }}</span>
  </div>

  <!-- 环形进度：圆环 + 环内数字，进度一目了然 -->
  <div
    v-else-if="mode === 'ring'"
    class="cf cf--ring"
    role="button"
    tabindex="0"
    :aria-label="clockAriaLabel"
    @click="$emit('click')"
    @keydown.enter.prevent="$emit('click')"
    @keydown.space.prevent="$emit('click')"
  >
    <svg class="cf-ring-svg" viewBox="0 0 200 200" aria-hidden="true">
      <circle class="cf-ring-track" cx="100" cy="100" :r="RING_R" fill="none" stroke-width="2" />
      <circle
        class="cf-ring-fill"
        cx="100" cy="100" :r="RING_R" fill="none" stroke-width="4" stroke-linecap="round"
        :stroke-dasharray="RING_C" :stroke-dashoffset="ringOffset" transform="rotate(-90 100 100)"
      />
    </svg>
    <span class="cf-ring-time" :class="{ 'is-paused': isPaused }">{{ time }}</span>
  </div>

  <!-- 指针模拟钟：整圈 = 总时长，剩余时间顺时针回退（剩得越多指针越靠上） -->
  <div
    v-else
    class="cf cf--analog"
    role="button"
    tabindex="0"
    :aria-label="clockAriaLabel"
    @click="$emit('click')"
    @keydown.enter.prevent="$emit('click')"
    @keydown.space.prevent="$emit('click')"
  >
    <svg class="cf-analog-svg" viewBox="0 0 200 200" aria-hidden="true">
      <circle class="cf-dial" cx="100" cy="100" :r="DIAL_R" fill="none" stroke-width="2" />
      <circle
        class="cf-dial-arc" cx="100" cy="100" :r="DIAL_R" fill="none" stroke-width="4" stroke-linecap="round"
        :stroke-dasharray="DIAL_C" :stroke-dashoffset="dialOffset" transform="rotate(-90 100 100)"
      />
      <g class="cf-ticks">
        <line v-for="i in 12" :key="i" x1="100" y1="18" x2="100" y2="26"
              :transform="`rotate(${i * 30} 100 100)`" />
      </g>
      <!-- 剩余时间指针：从正上方顺时针指向剩余比例 -->
      <line class="cf-hand" x1="100" y1="100" x2="100" y2="34"
            :transform="`rotate(${handAngle} 100 100)`" />
      <circle class="cf-cap" cx="100" cy="100" r="4" />
    </svg>
    <span class="cf-analog-time" :class="{ 'is-paused': isPaused }">{{ time }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  /** 表盘形态：minimal 极简数字 / ring 环形进度 / analog 指针模拟钟；bead 由 JadeBead 承担，Home 用 v-if 拦截不传此值 */
  mode: 'bead' | 'minimal' | 'ring' | 'analog'
  /** 已格式化的显示时间（MM:SS 或 HH:MM:SS） */
  time: string
  /** 当前显示秒数（剩余或累计，由父级决定；用于进度/指针几何） */
  seconds: number
  /** 总时长秒数（进度分母） */
  totalSeconds: number
  isPaused?: boolean
}>()

defineEmits<{ click: [] }>()

const RING_R = 88
const RING_C = 2 * Math.PI * RING_R
const DIAL_R = 78
const DIAL_C = 2 * Math.PI * DIAL_R

/** 剩余比例 0~1（无总时长时视为满环） */
const frac = computed(() => {
  const total = props.totalSeconds || 0
  if (total <= 0) return 1
  return Math.max(0, Math.min(1, props.seconds / total))
})

const ringOffset = computed(() => RING_C * (1 - frac.value))
const dialOffset = computed(() => DIAL_C * (1 - frac.value))
const handAngle = computed(() => frac.value * 360)
const clockAriaLabel = computed(() =>
  `计时器 ${props.time}，${props.isPaused ? '已暂停，按回车继续' : '按回车或点击开始或暂停'}`,
)
</script>

<style scoped>
.cf {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  user-select: none;
  cursor: pointer;
}
.cf:focus-visible {
  outline: 2px solid rgba(226, 236, 252, 0.85);
  outline-offset: 6px;
  border-radius: 14px;
}

/* 极简数字 */
.cf--minimal { min-height: 200px; }
.cf-time {
  font-size: clamp(56px, 14vw, 132px);
  font-weight: var(--hf-fw-thin);
  letter-spacing: 0.06em;
  font-variant-numeric: tabular-nums;
  color: #eaf5fb;
  text-shadow: 0 0 40px rgba(160, 190, 235, 0.28);
}
.is-paused { opacity: 0.5; }

/* 环形进度 */
.cf--ring { width: min(76vmin, 360px); aspect-ratio: 1; }
.cf-ring-svg { width: 100%; height: 100%; }
.cf-ring-track { stroke: var(--hf-overlay-white-8); }
.cf-ring-fill { stroke: rgba(226, 236, 252, 0.85); filter: drop-shadow(0 0 8px rgba(180, 205, 245, 0.5)); }
.cf-ring-time {
  position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
  font-size: clamp(40px, 10vw, 72px); font-weight: var(--hf-fw-light); letter-spacing: 0.04em;
  font-variant-numeric: tabular-nums; color: #eaf5fb;
}

/* 指针模拟钟 */
.cf--analog { width: min(76vmin, 360px); aspect-ratio: 1; }
.cf-analog-svg { width: 100%; height: 100%; }
.cf-dial { stroke: var(--hf-overlay-white-9); }
.cf-dial-arc { stroke: rgba(226, 236, 252, 0.8); filter: drop-shadow(0 0 8px rgba(180, 205, 245, 0.45)); }
.cf-ticks line { stroke: rgba(var(--hf-white-rgb), 0.3); stroke-width: 2; }
.cf-hand { stroke: #f2f6fd; stroke-width: 4; stroke-linecap: round; filter: drop-shadow(0 0 6px rgba(200, 220, 250, 0.6)); }
.cf-cap { fill: #f2f6fd; }
.cf-analog-time {
  position: absolute; left: 0; right: 0; bottom: 22%;
  text-align: center; font-size: clamp(22px, 5vw, 34px); font-weight: var(--hf-fw-light);
  letter-spacing: 0.05em; font-variant-numeric: tabular-nums; color: #dfe6f2;
}
</style>
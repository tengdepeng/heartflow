<!--
  INCR-660 · 呼吸节奏动画 overlay
  对标 Calm Breathing Animation
  纯 SVG/CSS，叠加 MeditationTimerPanel 进度环之上
-->
<template>
  <!-- 仅在 enabled 时渲染 -->
  <div v-if="enabled" class="breath-overlay" :class="{ idle: !running }">
    <!-- SVG 呼吸环（和进度环同 viewBox=120×120） -->
    <svg class="breath-svg" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <!-- 外层柔和光圈（跟随 intensity 缩放） -->
      <circle
        cx="60" cy="60"
        :r="50"
        fill="none"
        :stroke="ringColor"
        stroke-width="1.5"
        :stroke-opacity="0.12 + intensity * 0.35"
        :transform="`translate(60 60) scale(${1 + intensity * 0.4}) translate(-60 -60)`"
        class="breath-ring"
      />
      <!-- 内层柔和光晕（跟随 intensity） -->
      <circle
        cx="60" cy="60"
        :r="36"
        :fill="glowFill"
        fill-opacity="0.15"
        :transform="`translate(60 60) scale(${0.8 + intensity * 0.25}) translate(-60 -60)`"
        class="breath-glow"
      />
      <!-- 中心小点 -->
      <circle
        cx="60" cy="60" r="3"
        :fill="ringColor"
        fill-opacity="0.7"
      />
    </svg>
    <!-- 阶段文字提示 -->
    <span v-if="running" class="breath-phase-label">{{ phaseLabel }}</span>
    <span v-else class="breath-phase-label idle-label">跟随呼吸</span>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import {
  BREATH_PATTERNS,
  BREATH_PHASE_LABEL,
  computeBreathPhase,
  getBreathPatternByName,
} from '../modules/light/light-breath'

const props = withDefaults(defineProps<{
  /** 冥想是否在运行（running） */
  running: boolean
  /** 是否已暂停 */
  paused?: boolean
  /** 呼吸节奏预设名称 */
  patternKey?: string
  /** overlay 是否启用（尊重宪法，用户可关掉） */
  enabled?: boolean
}>(), {
  paused: false,
  patternKey: '4-7-8',
  enabled: true,
})

// ---- 引擎桥接 ----
const pattern = computed(() => getBreathPatternByName(props.patternKey))

// 呼吸从开始到现在流逝的秒数（paused 时冻结）
const elapsed = ref(0)
let rafId: number | null = null
let lastTickMs = 0

function tick(nowMs: number) {
  if (props.running && !props.paused) {
    if (lastTickMs > 0) {
      const deltaSec = (nowMs - lastTickMs) / 1000
      elapsed.value += deltaSec
    }
    lastTickMs = nowMs
  } else {
    lastTickMs = 0
  }
  rafId = requestAnimationFrame(tick)
}
rafId = requestAnimationFrame(tick)

// running 从 false → true 时重置 elapsed（每次冥想开始重新计时）
watch(() => props.running, (v, prev) => {
  if (v && !prev) {
    elapsed.value = 0
  }
})

onBeforeUnmount(() => {
  if (rafId !== null) cancelAnimationFrame(rafId)
})

// ---- 引擎计算 ----
const result = computed(() =>
  computeBreathPhase(elapsed.value, pattern.value),
)
const intensity = computed(() => result.value.intensity)
const phase = computed(() => result.value.phase)
const phaseLabel = computed(() =>
  phase.value === 'idle' ? '跟随呼吸' : BREATH_PHASE_LABEL[phase.value],
)

// ---- 视觉 ----
const ringColor = computed(() => {
  if (phase.value === 'inhale') return 'rgba(180, 200, 255, 0.85)'
  if (phase.value === 'hold') return 'rgba(200, 180, 255, 0.85)'
  if (phase.value === 'exhale') return 'rgba(255, 200, 180, 0.8)'
  return 'rgba(200, 200, 255, 0.6)'
})
const glowFill = computed(() => {
  if (phase.value === 'inhale') return 'rgba(180, 200, 255, 1)'
  if (phase.value === 'hold') return 'rgba(200, 180, 255, 1)'
  if (phase.value === 'exhale') return 'rgba(255, 200, 180, 1)'
  return 'rgba(200, 200, 255, 1)'
})

// 导出给父组件：切换节奏 / 查看可用预设
defineExpose({
  availablePatterns: Object.keys(BREATH_PATTERNS),
  currentPatternKey: computed(() => props.patternKey),
})
</script>

<style scoped>
.breath-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none; /* 不拦截下层点击 */
  z-index: calc(var(--hf-z-raised) + 1);
}
.breath-svg {
  width: 120px;
  height: 120px;
  overflow: visible;
  transition: stroke var(--hf-motion-3xl) var(--hf-ease-base), fill var(--hf-motion-3xl) var(--hf-ease-base);
}
.breath-ring {
  transition: transform 4s cubic-bezier(0.4, 0, 0.6, 1), stroke-opacity var(--hf-motion-3xl) var(--hf-ease-base);
}
.breath-glow {
  transition: transform 2s var(--hf-ease-out), fill calc(var(--hf-motion-3xl) + 200ms) var(--hf-ease-base);
}
.breath-phase-label {
  position: absolute;
  bottom: -28px;
  font-size: 0.7rem;
  color: var(--w2-breath-phase-label-fg, var(--text-muted, rgba(var(--hf-ink-white-rgb), 0.45)));
  letter-spacing: 0.15em;
  text-transform: uppercase;
  font-weight: var(--hf-fw-medium);
  white-space: nowrap;
}
.breath-phase-label.idle-label {
  opacity: 0.5;
}
/* idle 状态：整体更淡 */
.breath-overlay.idle .breath-svg {
  opacity: 0.5;
}


/* W2 第十批-D：浅底提亮/加深（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5 且底色 lum<0.6（深底深字/中灰底深字），
   改用组件级令牌 + 浅底后代选择器调整文字；fallback 取原值 ⇒ 深底渲染不变；
   覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .breath-phase-label { --w2-breath-phase-label-fg: rgba(31,27,22,0.97); opacity: 1; }
[data-bg="light"] .breath-phase-label.idle-label { opacity: 1; }
</style>

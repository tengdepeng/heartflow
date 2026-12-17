<template>
  <div class="jade-bead-container" :class="[`bead--${beadState}`, { 'bead--translucent': translucent }]">
    <!-- 外层光晕 -->
    <div class="bead-aura" :class="{ 'aura--pulse': pulseActive }" />

    <!-- 玉珠本体：translucent 时由 OrbShell（暖玉白皮肤）接管玻璃层，与镜我球同源 -->
    <div class="bead-stage">
      <!-- 涟漪：以玉珠为圆心的同心扩散（进度意象）。置于 bead-stage 内 = 珠体盒，
           故天然同心；宽度用百分比随珠体尺寸（Home 媒体查询会改 bead-svg 尺寸）自适应。 -->
      <div class="bead-ripples" aria-hidden="true">
        <span class="bead-ripple"></span>
        <span class="bead-ripple r2"></span>
        <span class="bead-ripple r3"></span>
      </div>

      <!-- 幕僚球同款玻璃壳（OrbShell · 暖玉白皮肤）：净透琉璃 + 焦散 + 高光 + 厚边环，与镜我球同源 -->
      <div v-if="translucent" class="bead-glass" aria-hidden="true">
        <OrbShell
          skin="moon"
          form="orb"
          :fill="true"
          :active="props.isFocusing || props.isRunning"
          :orb-style="{ '--orb-glow': '0.7', '--orb-glass': '0.95' }"
          display-name=""
        />
      </div>
      <svg
      class="bead-svg"
      viewBox="0 0 200 200"
      aria-hidden="true"
      @click="$emit('toggle')"
    >
      <defs>
        <!-- 玉质径向渐变 -->
        <radialGradient :id="gradientId" cx="38%" cy="32%" r="60%">
          <stop offset="0%" :stop-color="highlightColor" />
          <stop offset="35%" :stop-color="midColor" />
          <stop offset="70%" :stop-color="bodyColor" />
          <stop offset="100%" :stop-color="edgeColor" />
        </radialGradient>
        <!-- 光泽 -->
        <radialGradient :id="glossId" cx="30%" cy="28%" r="30%">
          <stop offset="0%" stop-color="rgba(255,255,255,0.35)" />
          <stop offset="100%" stop-color="rgba(255,255,255,0)" />
        </radialGradient>
        <!-- 月白珠体（对调后：计时大珠 = 月华光晕 + 玉白核） -->
        <radialGradient id="moonDisc" cx="34%" cy="28%" r="76%">
          <stop offset="0%" stop-color="#ffffff" />
          <stop offset="26%" stop-color="#f7faff" />
          <stop offset="56%" stop-color="#e9f0fa" />
          <stop offset="80%" stop-color="#d3dfef" />
          <stop offset="100%" stop-color="#b9c9e3" />
        </radialGradient>
        <!-- 玉白核：柔和发光心 -->
        <radialGradient id="moonCore" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="rgba(255,255,255,1)" />
          <stop offset="48%" stop-color="rgba(255,255,255,0.45)" />
          <stop offset="100%" stop-color="rgba(255,255,255,0)" />
        </radialGradient>
        <!-- 内光晕 -->
        <filter id="innerGlow">
          <feGaussianBlur in="SourceGraphic" stdDeviation="3" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>
      </defs>

      <!-- 主体圆（translucent 时由 OrbShell 接管，此层经 CSS 隐藏） -->
      <circle
        cx="100" cy="100" r="62"
        :fill="`url(#${gradientId})`"
        filter="url(#innerGlow)"
        class="bead-body"
      />
      <!-- 光泽层 -->
      <circle
        cx="100" cy="100" r="62"
        :fill="`url(#${glossId})`"
        class="bead-gloss"
      />
      <!-- 白色实心核（对调后：大珠 = 弥散光晕 + 白核） -->
      <circle
        cx="100" cy="100" r="40"
        fill="url(#moonCore)"
        class="bead-core"
      />
      <!-- translucent 时珠体由 OrbShell 接管，SVG 各珠体层经 CSS 隐藏（呼吸环/进度弧除外） -->
      <!-- 呼吸环 -->
      <circle
        cx="100" cy="100" r="68"
        fill="none"
        :stroke="ringColor"
        stroke-width="0.8"
        opacity="0.3"
        class="bead-ring"
      />
      <!-- 进度弧（专注中显示） -->
      <circle
        v-if="beadState === 'focusing'"
        cx="100" cy="100" r="72"
        fill="none"
        :stroke="ringColor"
        stroke-width="1.5"
        stroke-linecap="round"
        :stroke-dasharray="progressCircumference"
        :stroke-dashoffset="progressOffset"
        transform="rotate(-90, 100, 100)"
        opacity="0.6"
        class="bead-progress"
      />
    </svg>
    </div>

    <!-- 计时显示（玉珠下方）· 键盘可达：与珠体点击同一出口 -->
    <div
      class="bead-timer"
      role="button"
      tabindex="0"
      :aria-label="timerAriaLabel"
      @click="$emit('toggle')"
      @keydown.enter.prevent="$emit('toggle')"
      @keydown.space.prevent="$emit('toggle')"
    >
      <span class="bead-time">{{ displayTime }}</span>
    </div>

    <!-- 微珠粒子 -->
    <div class="bead-particles">
      <span
        v-for="i in particleCount"
        :key="i"
        class="bead-particle"
        :style="particleStyle(i)"
      />
    </div>

    <!-- 完成脉冲 -->
    <Transition name="pulse">
      <div v-if="pulseActive" class="pulse-ring" />
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onUnmounted } from 'vue'
import OrbShell from './OrbShell.vue'

const props = defineProps<{
  displayTime: string
  isRunning: boolean
  isPaused: boolean
  isFocusing: boolean
  beadCount: number
  progress: number
  /** 通透玻璃模式：珠体低透明、背景透出，对齐幕僚玻璃球质感 */
  translucent?: boolean
}>()

defineEmits<{
  toggle: []
}>()

// 玉珠状态
const beadState = computed(() => {
  if (props.isFocusing) return 'focusing'
  if (props.isPaused) return 'paused'
  if (props.isRunning) return 'running'
  return 'idle'
})

// 各状态颜色
const stateColors: Record<string, { highlight: string; mid: string; body: string; edge: string; ring: string }> = {
  idle: {
    highlight: 'rgba(180,160,120,0.9)',
    mid: 'rgba(140,120,80,0.7)',
    body: 'rgba(100,80,50,0.6)',
    edge: 'rgba(60,45,25,0.8)',
    ring: 'rgba(180,150,100,0.4)',
  },
  focusing: {
    highlight: 'rgba(255,220,140,0.95)',
    mid: 'rgba(220,170,80,0.75)',
    body: 'rgba(170,120,40,0.55)',
    edge: 'rgba(100,65,20,0.8)',
    ring: 'rgba(255,200,100,0.5)',
  },
  running: {
    highlight: 'rgba(255,220,140,0.95)',
    mid: 'rgba(220,170,80,0.75)',
    body: 'rgba(170,120,40,0.55)',
    edge: 'rgba(100,65,20,0.8)',
    ring: 'rgba(255,200,100,0.5)',
  },
  paused: {
    highlight: 'rgba(140,130,120,0.7)',
    mid: 'rgba(100,90,80,0.5)',
    body: 'rgba(70,60,50,0.45)',
    edge: 'rgba(40,35,25,0.7)',
    ring: 'rgba(130,120,100,0.3)',
  },
}

const cs = computed(() => stateColors[beadState.value] ?? stateColors.idle)

const gradientId = 'jadeGradient'
const glossId = 'jadeGloss'

const highlightColor = computed(() => cs.value.highlight)
const midColor = computed(() => cs.value.mid)
const bodyColor = computed(() => cs.value.body)
const edgeColor = computed(() => cs.value.edge)
const ringColor = computed(() => cs.value.ring)

// 进度环（夹 0–1，异常 progress 不把弧拉出整圆）
const progressCircumference = 2 * Math.PI * 72
const progressOffset = computed(() => {
  const p = Number(props.progress)
  const clamped = Number.isFinite(p) ? Math.max(0, Math.min(1, p)) : 0
  return progressCircumference * (1 - clamped)
})

/** 装饰微珠最多 12 颗：完成次数再多也不会堆出几十个动画节点拖慢低端机 */
const particleCount = computed(() => {
  const n = Number(props.beadCount)
  return Number.isFinite(n) ? Math.max(0, Math.min(12, Math.floor(n))) : 0
})

const timerAriaLabel = computed(() => {
  const action = props.isFocusing || props.isRunning ? '暂停专注计时' : props.isPaused ? '继续专注计时' : '开始专注计时'
  return `专注计时 ${props.displayTime}，点击${action}`
})

// 脉冲（专注完成时触发）
const pulseActive = ref(false)
let pulseTimer: ReturnType<typeof setTimeout> | null = null

watch(() => props.beadCount, (next, prev) => {
  if (next > prev) {
    pulseActive.value = true
    if (pulseTimer) clearTimeout(pulseTimer)
    pulseTimer = setTimeout(() => { pulseActive.value = false }, 1800)
  }
})

onUnmounted(() => {
  if (pulseTimer) clearTimeout(pulseTimer)
})

// 微珠粒子样式
function particleStyle(i: number) {
  const angle = (i / Math.max(particleCount.value, 1)) * Math.PI * 2 + Date.now() / 8000
  const orbitRadius = 100 + Math.sin(i * 2.5) * 15
  const size = 3 + Math.sin(i * 3.1) * 1.5
  return {
    '--orbit-angle': `${angle}rad`,
    '--orbit-radius': `${orbitRadius}px`,
    '--particle-size': `${size}px`,
    '--particle-delay': `${i * 0.4}s`,
  }
}
</script>

<style scoped>
.jade-bead-container {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-lg);
  z-index: var(--hf-z-local);
  user-select: none;
}

/* ---- 外光晕 ---- */
.bead-aura {
  position: absolute;
  inset: -40px;
  border-radius: 50%;
  background: radial-gradient(circle at 50% 50%, rgba(180,150,100,0.06) 0%, transparent 70%);
  animation: aura-breathe 8s var(--hf-ease-in-out) infinite;
}

.bead--focusing .bead-aura {
  background: radial-gradient(circle at 50% 50%, rgba(255,200,100,0.03) 0%, transparent 70%);
  animation-duration: 12s;
}

.bead--paused .bead-aura {
  background: radial-gradient(circle at 50% 50%, rgba(130,120,100,0.04) 0%, transparent 70%);
  animation-duration: 10s;
}

@keyframes aura-breathe {
  0%, 100% { transform: scale(0.92); opacity: 0.62; }
  50% { transform: scale(1.14); opacity: 0.92; }
}

/* ---- SVG ---- */
.bead-svg {
  width: 140px;
  height: 140px;
  cursor: pointer;
  filter: drop-shadow(0 0 16px rgba(180,150,100,0.25));
  transition: transform var(--hf-motion-xl) var(--hf-ease-base);
}

.bead-svg:active {
  transform: scale(0.95);
}

.bead--focusing .bead-svg {
  filter: drop-shadow(0 0 24px rgba(255,200,100,0.35));
}

.bead--paused .bead-svg {
  filter: drop-shadow(0 0 10px rgba(130,120,100,0.15));
}

/* 玉珠呼吸 */
.bead-body {
  transform-origin: 100px 100px;
  animation: bead-breathe 6s var(--hf-ease-in-out) infinite;
}

.bead--focusing .bead-body {
  animation-duration: 10s;
}

@keyframes bead-breathe {
  0%, 100% { transform: scale(0.95); }
  50% { transform: scale(1.04); }
}

.bead-ring {
  transform-origin: 100px 100px;
  animation: ring-pulse 4s var(--hf-ease-in-out) infinite;
}

@keyframes ring-pulse {
  0%, 100% { transform: scale(1.03); opacity: 0.18; }
  50% { transform: scale(1.15); opacity: 0.45; }
}

/* 进度弧 */
.bead-progress {
  transition: stroke-dashoffset var(--hf-motion-xl) var(--hf-ease-base);
}

/* 玉白核：柔和发光心（对调后：大珠 = 月华光晕 + 玉白核） */
.bead-core {
  filter: drop-shadow(0 0 24px rgba(226, 238, 255, 0.9));
}

/* ---- 计时显示 ---- */
.bead-timer {
  cursor: pointer;
  text-align: center;
}

.bead-timer:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
  border-radius: var(--hf-r-sm);
}

.bead-time {
  font-size: var(--hf-f-6xl);
  font-weight: var(--hf-fw-light);
  letter-spacing: 4px;
  font-variant-numeric: tabular-nums;
  font-family: var(--font-body-zh, system-ui, -apple-system, sans-serif);
  color: var(--text-primary);
  opacity: 1;
  transition: opacity calc(var(--hf-motion-2xl) + 100ms);
  /* 独立合成层 + 显式可见：避免首帧被玉珠 filter/drop-shadow 合成层覆盖导致文字缺失 */
  transform: translateZ(0);
}

.bead--paused .bead-time {
  opacity: 0.5;
}

/* ---- 微珠粒子 ---- */
.bead-particles {
  position: absolute;
  inset: -60px;
  pointer-events: none;
}

.bead-particle {
  position: absolute;
  left: calc(50% + cos(var(--orbit-angle)) * var(--orbit-radius));
  top: calc(50% + sin(var(--orbit-angle)) * var(--orbit-radius));
  width: var(--particle-size, 4px);
  height: var(--particle-size, 4px);
  border-radius: 50%;
  background: rgba(180,150,100,0.5);
  animation: particle-twinkle 3s var(--hf-ease-in-out) infinite;
  animation-delay: var(--particle-delay, 0s);
}

.bead--focusing .bead-particle {
  background: rgba(255,200,100,0.6);
}

@keyframes particle-twinkle {
  0%, 100% { opacity: 0.25; }
  50% { opacity: 0.55; }
}

/* ---- 完成脉冲环 ---- */
.pulse-ring {
  position: absolute;
  width: 200px;
  height: 200px;
  border-radius: 50%;
  border: 1px solid rgba(255,200,100,0.5);
  animation: pulse-expand 1.8s var(--hf-ease-out) forwards;
  pointer-events: none;
}

@keyframes pulse-expand {
  0% {
    transform: scale(0.5);
    opacity: 0.9;
  }
  100% {
    transform: scale(2.5);
    opacity: 0;
  }
}

.pulse-enter-active { transition: opacity var(--hf-motion-xs); }
.pulse-leave-active { transition: opacity calc(var(--hf-motion-2xl) + 100ms); }
.pulse-enter-from, .pulse-leave-to { opacity: 0; }

/* ---- 通透玻璃模式（translucent prop）：玻璃层由 OrbShell（暖玉白皮肤）接管，与镜我球同源 ----
   .bead-glass 仅作定位盒（绝对对齐 SVG 珠体圆：viewBox 200 / r62 → 19% 偏移 + 62% 直径），
   内部渲染 OrbShell 充满该盒；SVG 各珠体层在 translucent 下隐藏，进度弧/计时不受影响。 */
.bead-stage {
  position: relative;
}

/* ---- 涟漪：与珠体同心（bead-stage 即珠体盒，inset:0），直径按比例随珠体缩放 ---- */
.bead-ripples {
  position: absolute;
  inset: 0;
  z-index: var(--hf-z-base);
  pointer-events: none;
}
.bead-ripple {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 190%;
  height: 190%;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  border: 1px solid rgba(180, 205, 235, 0.22);
  animation: bead-ripple 7s var(--hf-ease-out) infinite;
  /* scale(0.62→1.5) 大幅缩放：提升合成层，避免每帧重光栅化（移动端闪烁/掉帧） */
  will-change: transform, opacity;
}
.bead-ripple.r2 { animation-delay: 2.33s; border-color: rgba(180, 205, 235, 0.16); }
.bead-ripple.r3 { animation-delay: 4.66s; border-color: rgba(180, 205, 235, 0.12); }

@keyframes bead-ripple {
  0%   { transform: translate(-50%, -50%) scale(0.62); opacity: 0; }
  18%  { opacity: 0.32; }
  100% { transform: translate(-50%, -50%) scale(1.5); opacity: 0; }
}

.bead-glass {
  position: absolute;
  left: 19%;
  top: 19%;
  width: 62%;
  height: 62%;
  border-radius: 50%;
  pointer-events: none;
}

/* translucent 下隐藏 SVG 珠体各层（玻璃层接管）；呼吸环一并隐去（幕僚球无环）。
   注意 bead-ring 的 ring-pulse 动画会覆盖 opacity，须用 display:none */
.bead--translucent .bead-body,
.bead--translucent .bead-gloss,
.bead--translucent .bead-core {
  opacity: 0;
}
.bead--translucent .bead-ring {
  display: none;
}
.bead--translucent .bead-svg {
  filter: none;
}
.bead--translucent .bead-aura {
  background: radial-gradient(circle at 50% 50%, rgba(255, 226, 178, 0.3) 0%, transparent 68%);
}
.bead--translucent .bead-particle {
  background: rgba(255, 224, 170, 0.6);
}
</style>

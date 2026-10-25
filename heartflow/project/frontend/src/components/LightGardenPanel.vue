<!--
  INCR-656 · 光之庭可视化（冥想生长）

  冥想累计时长 → 5 级生长阶段（seed→sprout→sapling→tree→canopy）
  - 被动显示，不过 checkTouchGuard（ADR-5）
  - SVG 树形态随 GrowthStage 变化
  - 进度环显示到下一阶段的百分比
  - 复用 light-garden 纯函数引擎
-->
<script setup lang="ts">
import { computed } from 'vue'
import type { MeditationRecord } from '../modules/light/types'
import {
  computeGrowthMetrics,
  formatMinutes,
  GROWTH_STAGES,
} from '../modules/light/light-garden'

const props = defineProps<{
  records: MeditationRecord[]
}>()

// ---- 一次聚合拿全部 ----
const metrics = computed(() => computeGrowthMetrics(props.records))
const stage = computed(() => metrics.value.stage)

// ---- 视觉参数（传给 SVG）----
const visual = computed(() => metrics.value.stageMeta.visual)

// ---- 树的高度 / 树冠半径 / 树干宽度 从 0-1 映射到 SVG 坐标 ----
const TREE_CENTER_X = 100
const TREE_BASE_Y = 170
const SVG_HEIGHT = 220

const trunkHeight = computed(() => Math.round(SVG_HEIGHT * visual.value.heightRatio))
const trunkTopY = computed(() => TREE_BASE_Y - trunkHeight.value)
const trunkW = computed(() => Math.max(4, Math.round(12 * visual.value.trunkWidth)))

const canopyR = computed(() => Math.round(60 * visual.value.canopyRatio))
const canopyCx = computed(() => TREE_CENTER_X)
const canopyCy = computed(() => trunkTopY.value - canopyR.value * 0.4)

// ---- 进度环参数 ----
const progressPct = computed(() => metrics.value.progressToNext)
const progressRadius = 18
const progressCircumference = 2 * Math.PI * progressRadius
const progressDash = computed(() =>
  Math.round((progressPct.value / 100) * progressCircumference * 100) / 100,
)
const progressDashOffset = computed(() => progressCircumference - progressDash.value)

// ---- 星点位置（canopy leaves 数量 → N 个散点）----
const leaves = computed(() => {
  const n = visual.value.leaves
  if (n === 0) return []
  const result: { x: number; y: number; r: number; delay: number }[] = []
  for (let i = 0; i < n; i++) {
    const angle = (i / n) * Math.PI * 2
    // 用正弦波让散点略有变化（同 seed 下确定性）
    const wobble = Math.sin(i * 1.7) * 8
    const r = canopyR.value * 0.6 + wobble
    result.push({
      x: canopyCx.value + Math.cos(angle) * r,
      y: canopyCy.value + Math.sin(angle) * r * 0.8,
      r: 1 + (i % 3) * 0.8,
      delay: (i * 0.12) % 1.2,
    })
  }
  return result
})
</script>

<template>
  <section data-enter class="panel garden-panel">
    <header class="panel-header">
      <h2 class="panel-title">光之庭</h2>
      <p class="panel-subtitle">每次冥想都是一道光，累计浇灌出自己的生长</p>
    </header>

    <!-- 顶部统计条 -->
    <div class="garden-stats">
      <div class="gs-item">
        <span class="gs-value">{{ formatMinutes(metrics.totalMinutes) }}</span>
        <span class="gs-label">累计冥想</span>
      </div>
      <div class="gs-item">
        <span class="gs-value">{{ metrics.totalSessions }}</span>
        <span class="gs-label">次数</span>
      </div>
      <div class="gs-item">
        <span class="gs-value">{{ metrics.activeDays }}</span>
        <span class="gs-label">活跃天</span>
      </div>
      <div class="gs-item">
        <span class="gs-value">{{ metrics.currentStreak }}d</span>
        <span class="gs-label">连续</span>
      </div>
    </div>

    <!-- SVG 树 + 进度环 -->
    <div class="garden-visual-wrap">
      <!-- 进度环（右上角） -->
      <div class="progress-ring-wrap" v-if="metrics.nextStageMeta">
        <svg class="progress-ring" width="48" height="48" viewBox="0 0 48 48">
          <circle cx="24" cy="24" :r="progressRadius" class="ring-bg" />
          <circle
            cx="24" cy="24" :r="progressRadius"
            class="ring-fill"
            :stroke-dasharray="progressCircumference"
            :stroke-dashoffset="progressDashOffset"
          />
        </svg>
        <span class="ring-text">{{ progressPct }}%</span>
      </div>
      <div v-else class="progress-ring-wrap canopy-badge">
        <span class="canopy-dot">✦</span>
        <span>已满</span>
      </div>

      <!-- 树 SVG -->
      <svg class="garden-svg" viewBox="0 0 200 220" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="canopyGrad" cx="50%" cy="40%" r="60%">
            <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.35"/>
            <stop offset="60%" stop-color="var(--accent)" stop-opacity="0.15"/>
            <stop offset="100%" stop-color="var(--accent)" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="trunkGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#a16207" stop-opacity="0.3"/>
            <stop offset="100%" stop-color="#a16207" stop-opacity="0.08"/>
          </linearGradient>
          <filter id="softGlow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="2" result="blur"/>
            <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>
        </defs>

        <!-- 树干 -->
        <rect
          v-if="trunkHeight > 0"
          :x="TREE_CENTER_X - trunkW / 2"
          :y="trunkTopY"
          :width="trunkW"
          :height="trunkHeight"
          rx="2"
          fill="url(#trunkGrad)"
        />

        <!-- 树冠（圆形光晕）-->
        <circle
          v-if="canopyR > 0"
          :cx="canopyCx"
          :cy="canopyCy"
          :r="canopyR"
          fill="url(#canopyGrad)"
          filter="url(#softGlow)"
        />

        <!-- 种子 -->
        <circle
          v-if="stage === 'seed'"
          :cx="TREE_CENTER_X"
          :cy="TREE_BASE_Y - 8"
          r="6"
          fill="var(--accent)"
          opacity="0.5"
          filter="url(#softGlow)"
        />

        <!-- 星点（叶子/光点） -->
        <circle
          v-for="(leaf, i) in leaves"
          :key="i"
          :cx="leaf.x"
          :cy="leaf.y"
          :r="leaf.r"
          fill="var(--accent)"
          opacity="0.7"
          class="leaf-dot"
          :style="{ animationDelay: leaf.delay + 's' }"
        />

        <!-- 地面 -->
        <ellipse
          :cx="TREE_CENTER_X"
          :cy="TREE_BASE_Y + 2"
          :rx="40 + canopyR * 0.3"
          ry="4"
          fill="var(--accent)"
          opacity="0.08"
        />
      </svg>
    </div>

    <!-- 阶段描述 -->
    <div class="stage-info">
      <span class="stage-icon">{{ metrics.stageMeta.icon }}</span>
      <div class="stage-text">
        <span class="stage-label">{{ metrics.stageMeta.label }}</span>
        <span class="stage-hint">{{ metrics.stageMeta.hint }}</span>
      </div>
      <template v-if="metrics.nextStageMeta">
        <span class="stage-arrow">→</span>
        <span class="stage-next">{{ metrics.nextStageMeta.icon }} {{ metrics.nextStageMeta.label }}</span>
      </template>
      <span v-else class="stage-canopy-mark">光之庭已茂</span>
    </div>

    <!-- 阶段阶梯 -->
    <div class="stage-ladder">
      <button
        v-for="s in GROWTH_STAGES"
        :key="s.stage"
        class="ladder-step"
        :class="{
          done: GROWTH_STAGES.findIndex(x => x.stage === s.stage) < GROWTH_STAGES.findIndex(x => x.stage === metrics.stage),
          current: s.stage === metrics.stage,
          future: GROWTH_STAGES.findIndex(x => x.stage === s.stage) > GROWTH_STAGES.findIndex(x => x.stage === metrics.stage),
        }"
        :title="s.hint"
      >
        <span class="ladder-icon">{{ s.icon }}</span>
        <span class="ladder-label">{{ s.label }}</span>
      </button>
    </div>
  </section>
</template>

<style scoped>
.garden-panel {
  background: var(--glass-bg, rgba(var(--hf-white-rgb), 0.65));
  backdrop-filter: blur(12px);
  border: 1px solid var(--glass-border, var(--hf-overlay-white-10));
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg);
}

.panel-header { margin-bottom: var(--hf-s-md); }
.panel-title { font-size: var(--hf-f-md); font-weight: var(--hf-fw-medium); margin: 0 0 var(--hf-s-xs); }
/* W2：.garden-panel 用 var(--glass-bg)（popover-unify.css :root 覆写为暖琥珀深色
   rgba(36,30,23,.86)，浅底主题下不翻转）——panel-header 位于这块恒深玻璃之内。
   实测 #6b7280 深底 3.52:1 / 浅底 2.26:1（探针 v3），统一收敛为 MeditationCheckinPanel
   先例的恒亮范式 rgba(var(--hf-white-rgb),0.72)（浅底实测 10.93:1）。 */
.panel-subtitle { font-size: var(--hf-f-xs); color: rgba(var(--hf-white-rgb), 0.72); margin: 0; }

.garden-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.gs-item {
  text-align: center;
  padding: var(--hf-s-sm) var(--hf-s-xs);
  background: rgba(var(--hf-white-rgb), 0.6);
  border-radius: var(--hf-r-sm);
}
.gs-value {
  display: block;
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-medium);
  color: #1f2937;
  font-variant-numeric: tabular-nums;
}
.gs-label {
  display: block;
  font-size: var(--hf-f-micro);
  color: #9ca3af;
  margin-top: var(--hf-s-xxs);
}

.garden-visual-wrap {
  position: relative;
  display: flex;
  justify-content: center;
  margin-bottom: var(--hf-s-sm);
}

.garden-svg {
  width: 200px;
  height: auto;
  flex-shrink: 0;
}

.progress-ring-wrap {
  position: absolute;
  top: var(--hf-s-xs);
  right: var(--hf-s-xs);
  width: 48px;
  height: 48px;
}
.progress-ring { transform: rotate(-90deg); }
.ring-bg {
  fill: none;
  stroke: rgba(99, 102, 241, 0.15);
  stroke-width: 4;
}
.ring-fill {
  fill: none;
  stroke: #6366f1;
  stroke-width: 4;
  stroke-linecap: round;
  transition: stroke-dashoffset var(--hf-motion-3xl) var(--hf-ease-base);
}
.ring-text {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--hf-f-micro);
  color: #6366f1;
  font-weight: var(--hf-fw-medium);
}

.canopy-badge {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  font-size: var(--hf-f-micro);
  color: #10b981;
  gap: var(--hf-s-xxs);
}
.canopy-dot { font-size: var(--hf-f-base); animation: pulse 2s infinite; }

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
}

.leaf-dot {
  animation: leafFloat 3s var(--hf-ease-in-out) infinite;
}
@keyframes leafFloat {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-3px); }
}

.stage-info {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  background: rgba(99, 102, 241, 0.06);
  border-radius: var(--hf-r-md);
  margin-bottom: var(--hf-s-md);
}
.stage-icon { font-size: var(--hf-icon-md); }
.stage-text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.stage-label { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-medium); color: #1f2937; }
.stage-hint { font-size: var(--hf-f-xs); color: #6b7280; margin-top: var(--hf-s-xxs); }
.stage-arrow { color: #9ca3af; font-size: var(--hf-f-base); }
.stage-next { font-size: var(--hf-f-xs); color: #6b7280; }
.stage-canopy-mark {
  font-size: var(--hf-f-xs);
  color: #047857;
  background: rgba(16, 185, 129, 0.15);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
}

.stage-ladder {
  display: flex;
  justify-content: space-between;
  gap: var(--hf-s-xs);
}
.ladder-step {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-sm);
  border: 1px solid transparent;
  background: rgba(var(--hf-black-rgb), 0.02);
  cursor: default;
  transition: all var(--hf-motion-md);
}
.ladder-step.done {
  background: rgba(16, 185, 129, 0.1);
  border-color: rgba(16, 185, 129, 0.25);
  opacity: 0.9;
}
.ladder-step.current {
  background: rgba(99, 102, 241, 0.12);
  border-color: rgba(99, 102, 241, 0.35);
  box-shadow: 0 0 0 2px rgba(99, 102, 241, 0.1);
}
.ladder-step.future {
  opacity: 0.35;
}
.ladder-icon { font-size: var(--hf-icon-sm); }
.ladder-label { font-size: var(--hf-f-micro); color: #6b7280; margin-top: var(--hf-s-xxs); }
</style>

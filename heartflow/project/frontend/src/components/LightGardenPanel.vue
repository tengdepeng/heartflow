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
    <header class="hf-panel-head panel-header">
      <h2 class="hf-panel-title panel-title">光之庭</h2>
      <p class="hf-panel-sub panel-subtitle">每次冥想都是一道光，累计浇灌出自己的生长</p>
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
/* W2 第七批：.garden-panel 是 var(--glass-bg) 恒深玻璃（浅底不翻转，实测 rgb(65,60,53)）。
   标题原无 color ⇒ 浅态继承 --text-primary #1f1b16 深字，实测 1.57。按 b6 恒深玻璃
   范式改白 alpha 0.92（浅态实测 9.2；深态由 ~13 变为 13.7，仍过）。 */
.panel-title { font-size: var(--hf-f-md); font-weight: var(--hf-fw-medium); margin: 0 0 var(--hf-s-xs); color: rgba(var(--hf-white-rgb), 0.92); }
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
/* W2 第七批：.gs-item 是 rgba(255,255,255,0.6) 恒浅 chip（深态实测 166 / 浅态 179）。
   原 #9ca3af 双态 1.02 / 1.19。改深墨 #1f2937（深态实测 5.86 / 浅态 6.80）。 */
.gs-label {
  display: block;
  font-size: var(--hf-f-micro);
  color: #1f2937;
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
/* W2 第七批：进度环文字在恒深玻璃上（深态实测 rgb(32,27,22) / 浅态 rgb(65,60,53)）。
   原 #6366f1 双态 3.81 / 2.45。改浅靛 #a5b4fc（深态实测 8.58 / 浅态 5.47），
   与环形 stroke #6366f1 同色系仅提明度（无对应令牌，硬编码同恒深玻璃先例）。 */
.ring-text {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--hf-f-micro);
  color: #a5b4fc;
  font-weight: var(--hf-fw-medium);
}

/* W2 第七批：徽标在恒深玻璃上。原 #10b981 浅态实测 4.27（探针因子元素跳过未报，
   已手算复核）。--success #34d399 双主题同值不翻转（浅态 5.69 / 深态 8.93），
   与已完成态绿同源。 */
.canopy-badge {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  font-size: var(--hf-f-micro);
  color: var(--success);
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
/* W2 第七批：stage-info 条带底 = rgba(99,102,241,0.06) 叠恒深玻璃 ⇒ 恒深条带
   （深态实测 rgb(36,32,35) / 浅态 rgb(67,62,64)），条带内文字须恒浅。
   原 #1f2937 深墨双态 1.10 / 1.41（设计缺陷：给恒深条带配了深字）。
   本组 label/hint/arrow/next/canopy-mark 统一改白 alpha（或亮绿），逐条实测见各批注。 */
.stage-label { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-medium); color: rgba(var(--hf-white-rgb), 0.92); }
.stage-hint { font-size: var(--hf-f-xs); color: rgba(var(--hf-white-rgb), 0.72); margin-top: var(--hf-s-xxs); } /* 白 0.72：深态 9.0 / 浅态 6.4 */
.stage-arrow { color: rgba(var(--hf-white-rgb), 0.6); font-size: var(--hf-f-base); } /* → 为字形（need 3）：白 0.6 深态 6.4 / 浅态 4.6 */
.stage-next { font-size: var(--hf-f-xs); color: rgba(var(--hf-white-rgb), 0.72); } /* 含 emoji 探针跳过（手算复核）：白 0.72 深态 9.0 / 浅态 6.4 */
/* 同在恒深条带（v-else 全成熟态才渲染，探针当前数据态未报，已手算复核）。
   原 #047857 深绿双态 2.31 / 1.56。--success #34d399 在 15% 绿底上浅态仅 4.44 不够亮，
   改亮绿 #4ade80（浅态 4.90 / 深态 7.28，按混色底 rgb(59,81,74)/rgb(33,55,49) 实算）。 */
.stage-canopy-mark {
  font-size: var(--hf-f-xs);
  color: #4ade80;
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
/* W2 第七批：future 态原 opacity 0.7 稀释标签（浅态实测 3.28：白字被拖向浅页），
   与 hmr off 态同根因——opacity 稀释与「恒深玻璃 + 白字」范式冲突。
   ⇒ 删除 opacity，视觉降级改由「标签白 0.72→0.60 + 图标 opacity 0.6」承担
   （future 标签白 0.60 实测：深态 6.91 / 浅态 5.11）。
   ⚠ 原批注「future 0.70 后标签仍有 4.98」失实（浅态实测 3.28）。 */
.ladder-step.future .ladder-label { color: rgba(var(--hf-white-rgb), 0.6); }
.ladder-step.future .ladder-icon { opacity: 0.6; }
.ladder-icon { font-size: var(--hf-icon-sm); }
/* .garden-panel 是 var(--glass-bg) 恒深玻璃（浅底不翻转）：#6b7280 双态实测
   3.13 / 2.06，叠 future 的 0.35 后 1.49 / 1.30。按 b6 恒深玻璃范式改白 alpha
   （深底 8.60 / 浅底 5.63）。 */
.ladder-label { font-size: var(--hf-f-micro); color: rgba(var(--hf-white-rgb), 0.72); margin-top: var(--hf-s-xxs); }
</style>

<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    /** linear（线性）| ring（环形 SVG） */
    variant?: 'linear' | 'ring'
    /** 0 - 100 百分比 */
    percent: number
    /** 语义色：accent | success | warning | danger | neutral */
    tone?: 'accent' | 'success' | 'warning' | 'danger' | 'neutral'
    /** 是否显示百分比文字（linear 在右侧，ring 在中心） */
    showValue?: boolean
    /** 环形尺寸（px），仅 ring 变体 */
    size?: number
    /** 环形描边宽度（px），仅 ring 变体 */
    stroke?: number
    /** aria-label */
    label?: string
    /** indeterminate 态：动画循环 */
    indeterminate?: boolean
  }>(),
  {
    variant: 'linear',
    tone: 'accent',
    showValue: true,
    size: 72,
    stroke: 6,
    label: '进度',
    indeterminate: false,
  },
)

const pct = computed(() => Math.max(0, Math.min(100, props.percent)))
const displayValue = computed(() => `${Math.round(pct.value)}%`)

/* --- 环形进度 --- */
const ringCenter = computed(() => props.size / 2)
const ringRadius = computed(() => props.size / 2 - props.stroke)
const ringCircumference = computed(() => 2 * Math.PI * ringRadius.value)
const ringDashOffset = computed(() =>
  ringCircumference.value * (1 - pct.value / 100),
)
</script>

<template>
  <!-- ===== 线性进度条 ===== -->
  <div
    v-if="variant === 'linear'"
    class="hf-progress hf-progress--linear"
    :class="`hf-progress--${tone}`"
    role="progressbar"
    :aria-valuenow="pct"
    aria-valuemin="0"
    aria-valuemax="100"
    :aria-label="label"
  >
    <div class="hf-progress__track">
      <div
        class="hf-progress__fill"
        :class="{ 'is-indeterminate': indeterminate }"
        :style="{ width: indeterminate ? '40%' : pct + '%' }"
      />
    </div>
    <span v-if="showValue" class="hf-progress__value">{{ displayValue }}</span>
  </div>

  <!-- ===== 环形进度 ===== -->
  <div
    v-else
    class="hf-progress hf-progress--ring"
    :class="`hf-progress--${tone}`"
    role="progressbar"
    :aria-valuenow="indeterminate ? undefined : pct"
    aria-valuemin="0"
    aria-valuemax="100"
    :aria-label="label"
    :style="{ width: size + 'px', height: size + 'px' }"
  >
    <svg
      class="hf-ring-svg"
      :width="size"
      :height="size"
      :viewBox="`0 0 ${size} ${size}`"
    >
      <circle
        class="hf-ring__bg"
        :cx="ringCenter"
        :cy="ringCenter"
        :r="ringRadius"
        :stroke-width="stroke"
      />
      <circle
        class="hf-ring__fill"
        :class="{ 'is-indeterminate': indeterminate }"
        :cx="ringCenter"
        :cy="ringCenter"
        :r="ringRadius"
        :stroke-width="stroke"
        :stroke-dasharray="ringCircumference"
        :stroke-dashoffset="indeterminate ? ringCircumference * 0.6 : ringDashOffset"
        stroke-linecap="round"
        :transform="`rotate(-90 ${ringCenter} ${ringCenter})`"
      />
    </svg>
    <div v-if="showValue || $slots.default" class="hf-ring__center">
      <slot>{{ displayValue }}</slot>
    </div>
  </div>
</template>

<style scoped>
/* === 线性进度条 === */
.hf-progress--linear {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-family: var(--font-body-zh);
  font-size: var(--hf-f-xs);
  color: var(--text-dim);
}
.hf-progress__track {
  flex: 1;
  height: 8px;
  border-radius: var(--hf-r-pill);
  background: var(--hf-overlay-white-4);
  border: 1px solid var(--border-light);
  overflow: hidden;
  position: relative;
}
.hf-progress__fill {
  height: 100%;
  border-radius: var(--hf-r-pill);
  /* 线性进度用 flex 填充（非 transform）避免含其子元素；宽度过渡挂全局调速 */
  transition: width calc(var(--hf-motion-2xl) / var(--hf-animate-speed, 1)) var(--hf-ease-smooth);
  will-change: width;
}
/* indeterminate：左右平移动画 */
.hf-progress__fill.is-indeterminate {
  animation: hf-progress-stripe calc(1.6s / var(--hf-animate-speed, 1)) var(--hf-ease-in-out) infinite;
}
@keyframes hf-progress-stripe {
  0% { transform: translateX(-100%); }
  100% { transform: translateX(250%); }
}
.hf-progress__value {
  flex: none;
  min-width: 36px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

/* === 环形进度 === */
.hf-progress--ring {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.hf-ring-svg {
  position: absolute;
  inset: 0;
  transform: rotate(0);
}
.hf-ring__bg {
  fill: none;
  stroke: var(--hf-overlay-white-5);
}
.hf-ring__fill {
  fill: none;
  /* dashoffset 过渡驱动环形进度；indeterminate 时取消过渡用动画 */
  transition: stroke-dashoffset calc(var(--hf-motion-2xl) / var(--hf-animate-speed, 1)) var(--hf-ease-smooth);
  will-change: stroke-dashoffset;
}
.hf-ring__fill.is-indeterminate {
  animation: hf-ring-spin calc(1.4s / var(--hf-animate-speed, 1)) var(--hf-ease-linear) infinite;
  transition: none;
}
@keyframes hf-ring-spin {
  0% { stroke-dashoffset: 0; }
  100% { stroke-dashoffset: var(--hf-ring-circumference, 100); }
}
.hf-ring__center {
  font-family: var(--font-body-zh);
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-bright);
  text-align: center;
  font-variant-numeric: tabular-nums;
}

/* === 语义色调（linear + ring 共用 fill/bg stroke）=== */
/* accent 琥珀 */
.hf-progress--accent .hf-progress__fill,
.hf-progress--accent .hf-ring__fill {
  background: var(--accent);
  stroke: var(--accent-text);
}
.hf-progress--accent .hf-ring__bg {
  stroke: rgba(var(--accent-text-rgb), 0.1);
}
/* success 绿 */
.hf-progress--success .hf-progress__fill,
.hf-progress--success .hf-ring__fill {
  background: #58ae70;
  stroke: #58ae70;
}
.hf-progress--success .hf-ring__bg { stroke: rgba(88, 174, 112, 0.12); }
/* warning 橙黄 */
.hf-progress--warning .hf-progress__fill,
.hf-progress--warning .hf-ring__fill {
  background: #e0aa47;
  stroke: #e0aa47;
}
.hf-progress--warning .hf-ring__bg { stroke: rgba(224, 170, 71, 0.12); }
/* danger 红 */
.hf-progress--danger .hf-progress__fill,
.hf-progress--danger .hf-ring__fill {
  background: var(--danger);
  stroke: var(--danger);
}
.hf-progress--danger .hf-ring__bg { stroke: rgba(var(--danger-rgb, 210, 82, 82), 0.12); }
/* neutral 中性 */
.hf-progress--neutral .hf-progress__fill,
.hf-progress--neutral .hf-ring__fill {
  background: var(--text-medium);
  stroke: var(--text-medium);
}

/* 减少动态：过渡去掉，indeterminate 动画保留（是功能态而非装饰） */
@media (prefers-reduced-motion: reduce) {
  .hf-progress__fill:not(.is-indeterminate),
  .hf-ring__fill:not(.is-indeterminate) { transition: none; }
}
</style>

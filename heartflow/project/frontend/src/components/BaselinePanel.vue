<template>
  <section data-enter class="baseline-panel">
    <header class="hf-panel-head bln-head">
      <span class="hf-panel-title bln-title">📏 个人基线</span>
      <span class="bln-hint">参考区间 · 非医疗</span>
    </header>
    <p class="bln-note">{{ disclaimer }} 记录仅存本机，可随时删除。</p>

    <!-- 基线对照 -->
    <div class="bln-block" v-if="rows.length || accumulating.length">
      <div class="bln-block-head">
        <span class="bln-block-title">基线对照</span>
        <span class="bln-block-sub">近 {{ windowDays }} 日为观察窗口 · 满 {{ minSamples }} 次建立</span>
      </div>

      <div class="bln-row" v-for="r in rows" :key="r.type">
        <span class="bln-label">{{ r.label }}</span>
        <span class="bln-track" role="img" :aria-label="r.aria">
          <span class="bln-band" :style="{ left: r.left + '%', width: r.width + '%' }"></span>
          <span class="bln-dot" :style="{ left: r.dot + '%', background: r.color }"></span>
        </span>
        <span class="bln-range">{{ r.bandText }}</span>
        <span class="bln-current">
          当前 {{ r.current }}
          <em class="bln-level" :style="{ color: r.color }">{{ r.levelLabel }}</em>
        </span>
        <span class="bln-count">{{ r.count }} 次</span>
      </div>

      <div class="bln-row bln-row-accum" v-for="b in accumulating" :key="'accum-' + b.type">
        <span class="bln-label">{{ b.label }}</span>
        <span class="bln-accum-text">记录待积累 {{ b.sampleCount }}/{{ b.minSamples }}</span>
        <span class="bln-count">{{ b.sampleCount }} 次</span>
      </div>
    </div>
    <p class="bln-empty" v-else>还没有可对照的指标记录，记录几次之后这里会给出你自己的平常范围。</p>

    <!-- 偏离提示 -->
    <div class="bln-block" v-if="rows.length">
      <div class="bln-block-head">
        <span class="bln-block-title">偏离提示</span>
        <span class="bln-block-sub">只呈现与自身平常范围的差异</span>
      </div>
      <div class="bln-deviations" v-if="deviations.length">
        <p class="bln-dev-line" v-for="d in deviations" :key="'dev-' + d.type">
          <span class="bln-dev-dot" :style="{ background: d.color }"></span>
          <span>{{ d.label }}：当前 {{ d.value }}{{ d.unit }}，{{ d.detail }}</span>
        </p>
      </div>
      <p class="bln-empty" v-else>近 {{ windowDays }} 日各类指标都在个人平常范围内。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { BodyMetric } from '../modules/body/types'
import type { PersonalBaseline, BaselineInsight } from '../modules/body'
import {
  buildPersonalBaseline,
  baselineInsights,
  BASELINE_LEVEL_META,
  BASELINE_DISCLAIMER,
  BASELINE_WINDOW_DAYS,
  BASELINE_MIN_SAMPLES,
  formatBaselineValue,
} from '../modules/body'

const props = withDefaults(defineProps<{
  metrics?: ReadonlyArray<BodyMetric>
}>(), {
  metrics: () => [],
})

const disclaimer = BASELINE_DISCLAIMER
const windowDays = BASELINE_WINDOW_DAYS
const minSamples = BASELINE_MIN_SAMPLES

const baselines = computed(() => buildPersonalBaseline(props.metrics ?? []))
const established = computed(() => baselines.value.filter(b => b.established))
const accumulating = computed(() => baselines.value.filter(b => !b.established))

const insights = computed(() => baselineInsights(props.metrics ?? []))
const insightMap = computed(() => new Map(insights.value.map(i => [i.type, i] as const)))

/** 带宽对照的横向几何：把带与当前值映射到 4%~96% 的轨道上 */
function bandGeometry(b: PersonalBaseline, value: number | null) {
  const lo = Math.min(b.band[0], value ?? b.band[0])
  const hi = Math.max(b.band[1], value ?? b.band[1])
  const span = hi - lo
  const pos = (v: number) =>
    span <= 0 ? 50 : Math.max(4, Math.min(96, ((v - lo) / span) * 100))
  const left = pos(b.band[0])
  const right = pos(b.band[1])
  return { left, width: Math.max(6, right - left), dot: pos(value ?? b.mean) }
}

interface BaselineRow {
  type: string
  label: string
  count: number
  bandText: string
  current: string
  levelLabel: string
  color: string
  left: number
  width: number
  dot: number
  aria: string
}

const rows = computed<BaselineRow[]>(() =>
  established.value.map(b => {
    const ins: BaselineInsight | null = insightMap.value.get(b.type) ?? null
    const meta = BASELINE_LEVEL_META[ins?.level ?? 'within']
    const geo = bandGeometry(b, ins?.value ?? null)
    const bandText = `${formatBaselineValue(b.band[0])}~${formatBaselineValue(b.band[1])}${b.unit}`
    const current = ins ? `${formatBaselineValue(ins.value)}${b.unit}` : '—'
    return {
      type: b.type,
      label: b.label,
      count: b.sampleCount,
      bandText,
      current,
      levelLabel: meta.label,
      color: meta.color,
      left: geo.left,
      width: geo.width,
      dot: geo.dot,
      aria: `${b.label}个人平常范围 ${bandText}，当前 ${current}，${meta.label}`,
    }
  }),
)

const deviations = computed(() =>
  insights.value
    .filter(i => i.level !== 'within')
    .map(i => ({
      type: i.type,
      label: i.label,
      unit: i.unit,
      value: formatBaselineValue(i.value),
      detail: i.detail,
      color: BASELINE_LEVEL_META[i.level].color,
    })),
)
</script>

<style scoped>
.baseline-panel {
  margin-bottom: var(--hf-s-2xl);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-6);
}
.bln-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: var(--hf-s-xs);
}
.bln-title { font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); }
.bln-hint { font-size: var(--hf-f-xs); color: var(--w2-bln-hint-fg, #c8a24a); }
.bln-note {
  margin: 0 0 var(--hf-s-md);
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.62;
}

.bln-block {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-4);
  margin-bottom: var(--hf-s-md);
}
.bln-block-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: var(--hf-s-sm);
}
.bln-block-title { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); }
.bln-block-sub { font-size: var(--hf-f-xs); opacity: 0.55; }

.bln-row {
  display: grid;
  grid-template-columns: 56px 1fr 104px auto 44px;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) 0;
  font-size: var(--hf-f-xs);
  border-bottom: 1px solid var(--hf-overlay-white-3);
}
.bln-row:last-of-type { border-bottom: none; }
.bln-label { opacity: 0.85; }
.bln-row-accum { grid-template-columns: 56px 1fr auto; }
.bln-accum-text { font-size: var(--hf-f-xs); opacity: 0.5; }

.bln-track {
  position: relative;
  height: 8px;
  border-radius: var(--hf-r-xs);
  background: var(--hf-overlay-white-5);
  overflow: hidden;
}
.bln-band {
  position: absolute;
  top: 0;
  bottom: 0;
  border-radius: var(--hf-r-xs);
  background: rgba(107, 159, 196, 0.35);
}
.bln-dot {
  position: absolute;
  top: 50%;
  width: 8px;
  height: 8px;
  margin-left: -4px;
  border-radius: 50%;
  transform: translateY(-50%);
}

.bln-range { font-size: var(--hf-f-xs); opacity: 0.7; white-space: nowrap; }
.bln-current { white-space: nowrap; }
.bln-level { font-style: normal; font-size: var(--hf-f-xs); margin-left: var(--hf-s-xs); }
.bln-count { font-size: var(--hf-f-xs); opacity: 0.5; text-align: right; white-space: nowrap; }

.bln-deviations { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.bln-dev-line {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.85;
}
.bln-dev-dot {
  flex: 0 0 auto;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  transform: translateY(-2px);
}
.bln-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.55;
}

/* 移动端适配 */
@media (max-width: 560px) {
  .bln-row {
    grid-template-columns: 52px 1fr auto;
    row-gap: var(--hf-s-xs);
  }
  .bln-track { grid-column: 2 / 3; }
  .bln-range { grid-column: 3 / 4; }
  .bln-current { grid-column: 1 / 4; opacity: 0.8; }
  .bln-count { display: none; }
  .bln-row-accum { grid-template-columns: 52px 1fr; }
  .bln-row-accum .bln-count { display: inline; grid-column: 2 / 3; text-align: left; }
}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .bln-hint { --w2-bln-hint-fg: #806527; }
[data-bg="light"] .bln-empty { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.9); opacity: 0.8; } /* 0.55 稀释 3.15→6.23 */
</style>
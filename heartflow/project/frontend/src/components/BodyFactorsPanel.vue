<template>
  <section data-enter class="bf-panel">
    <header class="hf-panel-head bf-head">
      <span class="hf-panel-title bf-title">🔗 因素关联</span>
      <span class="bf-hint">同期差异 · 非因果</span>
    </header>
    <p class="bf-note">{{ disclaimer }} 记录仅存本机。</p>

    <!-- 关联榜 -->
    <div class="bf-block" v-if="rows.length">
      <div class="bf-block-head">
        <span class="bf-block-title">关联榜</span>
        <span class="bf-block-sub">近 {{ windowDays }} 天 · 有该因素 vs 没有该因素</span>
      </div>

      <div class="bf-row" v-for="r in rows" :key="r.factor">
        <span class="bf-label">{{ r.label }}</span>
        <span class="bf-bars">
          <span class="bf-bar" role="img" :aria-label="`有${r.label}的日子身体自评均值 ${r.withText}`">
            <span class="bf-bar-fill bf-with" :style="{ width: r.withW + '%' }"></span>
            <span class="bf-bar-text">有 {{ r.withText }}</span>
          </span>
          <span class="bf-bar" role="img" :aria-label="`没有${r.label}的日子身体自评均值 ${r.withoutText}`">
            <span class="bf-bar-fill bf-without" :style="{ width: r.withoutW + '%' }"></span>
            <span class="bf-bar-text">无 {{ r.withoutText }}</span>
          </span>
        </span>
        <span class="bf-delta" :class="r.deltaClass">{{ r.deltaText }}</span>
        <span class="bf-count">{{ r.withDays }}/{{ r.withoutDays }} 天</span>
      </div>

      <p class="bf-insight">{{ insight }}</p>
    </div>

    <p class="bf-empty" v-else>{{ emptyText }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { BodyFactorEntry, BodySelfRating } from '../modules/body'
import {
  analyzeBodyFactors,
  bodyFactorsInsight,
  BODY_FACTORS_DISCLAIMER,
  BODY_FACTORS_MIN_RATED_DAYS,
} from '../modules/body'

const props = withDefaults(defineProps<{
  /** 跨域因素记录（睡眠 / 运动 / 饮水 / 专注 / 情绪，由视图经桥接取数后传入） */
  entries?: ReadonlyArray<BodyFactorEntry>
  /** 当日身体自评 0-100（由视图从当天精力 / 心情归一化后传入） */
  ratings?: ReadonlyArray<BodySelfRating>
}>(), {
  entries: () => [],
  ratings: () => [],
})

const disclaimer = BODY_FACTORS_DISCLAIMER

const result = computed(() => analyzeBodyFactors(props.entries ?? [], props.ratings ?? []))
const windowDays = computed(() => result.value.windowDays)
const insight = computed(() => bodyFactorsInsight(result.value))

interface FactorRow {
  factor: string
  label: string
  withText: string
  withoutText: string
  withW: number
  withoutW: number
  deltaText: string
  deltaClass: string
  withDays: number
  withoutDays: number
}

/** 有对照意义（两侧样本均达标）的行 */
const rows = computed<FactorRow[]>(() =>
  result.value.impacts
    .filter(i => i.hasSignal && i.delta !== null)
    .map(i => {
      const w = i.withFactor ?? 0
      const wo = i.withoutFactor ?? 0
      const d = i.delta as number
      return {
        factor: i.factor,
        label: i.label,
        withText: w.toFixed(1),
        withoutText: wo.toFixed(1),
        withW: Math.max(0, Math.min(100, w)),
        withoutW: Math.max(0, Math.min(100, wo)),
        deltaText: (d >= 0 ? '+' : '') + d.toFixed(1),
        deltaClass: d > 0 ? 'bf-up' : d < 0 ? 'bf-down' : 'bf-flat',
        withDays: i.withDays,
        withoutDays: i.withoutDays,
      }
    }),
)

const emptyText = computed(() =>
  result.value.ratedDays < BODY_FACTORS_MIN_RATED_DAYS
    ? `先积累 ${BODY_FACTORS_MIN_RATED_DAYS} 天以上的身体自评（精力 / 心情），这里会给出因素对照。`
    : '目前各因素在有 / 无两侧的天数都还不多，暂时看不出同期差异。',
)
</script>

<style scoped>
.bf-panel {
  margin-bottom: var(--hf-s-2xl);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-6);
}
.bf-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: var(--hf-s-xs);
}
.bf-title { font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); }
.bf-hint { font-size: var(--hf-f-xs); color: var(--w2-bf-hint-fg, #c8a24a); }
.bf-note {
  margin: 0 0 var(--hf-s-md);
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.62;
}

.bf-block {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-4);
}
.bf-block-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: var(--hf-s-sm);
}
.bf-block-title { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); }
.bf-block-sub { font-size: var(--hf-f-xs); opacity: 0.55; }

.bf-row {
  display: grid;
  grid-template-columns: 44px 1fr 48px 62px;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) 0;
  font-size: var(--hf-f-xs);
  border-bottom: 1px solid var(--hf-overlay-white-3);
}
.bf-row:last-of-type { border-bottom: none; }
.bf-label { opacity: 0.85; }

.bf-bars { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.bf-bar {
  position: relative;
  height: 12px;
  border-radius: var(--hf-r-xs);
  background: var(--hf-overlay-white-4);
  overflow: hidden;
}
.bf-bar-fill {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  border-radius: var(--hf-r-xs);
}
.bf-with { background: rgba(124, 182, 142, 0.55); }
.bf-without { background: rgba(107, 142, 155, 0.45); }
.bf-bar-text {
  position: relative;
  display: block;
  padding-left: var(--hf-s-sm);
  line-height: 12px;
  font-size: var(--hf-f-micro);
  opacity: 0.9;
}

.bf-delta { text-align: right; font-size: var(--hf-f-xs); white-space: nowrap; }
.bf-up { color: rgba(var(--hf-ink-sand-124-182-142-rgb), 0.95); }
.bf-down { color: rgba(107, 142, 155, 0.95); }
.bf-flat { opacity: 0.6; }
.bf-count { font-size: var(--hf-f-xs); opacity: 0.5; text-align: right; white-space: nowrap; }

.bf-insight {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.72;
}
.bf-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.55;
}

/* 移动端适配 */
@media (max-width: 560px) {
  .bf-row {
    grid-template-columns: 40px 1fr auto;
    row-gap: var(--hf-s-xs);
  }
  .bf-bars { grid-column: 2 / 4; }
  .bf-delta { grid-column: 1 / 2; }
  .bf-count { display: none; }
}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .bf-hint { --w2-bf-hint-fg: #806527; }
[data-bg="light"] .bf-empty { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.9); opacity: 0.8; } /* 0.55 稀释 3.15→6.23 */
</style>

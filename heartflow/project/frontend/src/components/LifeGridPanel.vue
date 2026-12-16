<template>
  <section class="lgrid" aria-label="生命格子">
    <div class="hf-panel-head lgrid-head">
      <div class="lgrid-titles">
        <span class="hf-panel-title lgrid-title">◍ 生命格子</span>
        <span class="hf-panel-sub lgrid-sub">把度过的时光，铺成一片星光</span>
      </div>
      <div class="lgrid-gran" role="group" aria-label="粒度切换">
        <button type="button" :class="{ active: gran === 'week' }" @click="gran = 'week'">周</button>
        <button type="button" :class="{ active: gran === 'month' }" @click="gran = 'month'">月</button>
      </div>
    </div>

    <p v-if="isDefaultBirth" class="lgrid-hint">尚未设置真实出生日期，先在下面对齐你的生辰。</p>

    <div class="lgrid-setup">
      <label class="lgrid-field">
        <span>出生日期</span>
        <input type="date" :value="config.birthDate" @change="onBirth" />
      </label>
      <span class="lgrid-summary">已度过 {{ overview.elapsed.years }} 年 {{ overview.elapsed.months }} 个月</span>
    </div>

    <div class="lgrid-legend" aria-hidden="true">
      <span><i class="sw sw-lived"></i>已度</span>
      <span><i class="sw sw-current"></i>当下</span>
      <span><i class="sw sw-milestone"></i>里程碑</span>
      <span><i class="sw sw-future"></i>未来</span>
    </div>

    <div
      class="lgrid-grid"
      :style="{ gridTemplateColumns: `repeat(${grid.perRow}, 1fr)` }"
      role="img"
      :aria-label="`生命格子（${gran === 'week' ? '周' : '月'}粒度），已度 ${grid.livedCount} / ${grid.totalCells}`"
    >
      <span
        v-for="c in grid.cells"
        :key="c.index"
        class="lgrid-cell"
        :class="{ lived: c.lived, current: c.isCurrent, milestone: !!c.milestone }"
        :title="cellTitle(c)"
      ></span>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useLifeEpoch, buildLifeGrid, DEFAULT_LIFE_CONFIG } from '../modules/life-epoch/life-epoch'

const { config, overview, setBirthDate } = useLifeEpoch()

const gran = ref<'week' | 'month'>('week')
const isDefaultBirth = computed(() => config.value.birthDate === DEFAULT_LIFE_CONFIG.birthDate)

const grid = computed(() => buildLifeGrid(config.value, gran.value))

function onBirth(e: Event): void {
  const v = (e.target as HTMLInputElement).value
  if (v) setBirthDate(v)
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

function cellTitle(c: { start: Date; milestone: string | null; isCurrent: boolean }): string {
  const d = c.start
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  const parts = [date]
  if (c.milestone) parts.push(c.milestone)
  if (c.isCurrent) parts.push('当下')
  return parts.join(' · ')
}
</script>

<style scoped>
.lgrid {
  position: relative;
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}

.lgrid-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.lgrid-titles {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.lgrid-title {
  font-size: var(--hf-f-base);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 2px;
}

.lgrid-sub {
  font-size: var(--hf-f-xs);
  color: var(--w2-lgrid-sub-fg, rgba(var(--accent-text-rgb), 0.85));
  letter-spacing: 1px;
}

.lgrid-gran {
  display: inline-flex;
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  border-radius: var(--hf-r-sm);
  overflow: hidden;
}

.lgrid-gran button {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  color: rgba(var(--accent-text-rgb), 0.85);
  background: transparent;
  border: none;
  cursor: pointer;
  transition: background var(--hf-motion-sm) var(--hf-ease-base), color var(--hf-motion-sm) var(--hf-ease-base);
}

.lgrid-gran button + button {
  border-left: 1px solid rgba(var(--accent-rgb), 0.18);
}

.lgrid-gran button.active {
  color: var(--accent-text);
  background: rgba(var(--accent-rgb), 0.14);
}

.lgrid-hint {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  color: var(--w2-lgrid-hint-fg, rgba(var(--accent-text-rgb), 0.85));
}

.lgrid-setup {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
  margin-top: var(--hf-s-md);
}

.lgrid-field {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.lgrid-field input {
  background: var(--hf-overlay-black-7);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--text, #e8e4dc);
}

.lgrid-summary {
  font-size: var(--hf-f-xs);
  color: var(--w2-lgrid-summary-fg, rgba(var(--accent-text-rgb), 0.85));
}

.lgrid-legend {
  display: flex;
  gap: var(--hf-s-md);
  flex-wrap: wrap;
  margin: var(--hf-s-md) 0 var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.lgrid-legend span {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
}

.sw {
  width: 10px;
  height: 10px;
  border-radius: var(--hf-r-hair);
  display: inline-block;
}

.sw-lived {
  background: rgba(var(--accent-rgb), 0.45);
}

.sw-current {
  background: var(--accent);
  box-shadow: 0 0 0 1px var(--accent);
}

.sw-milestone {
  background: var(--accent);
}

.sw-future {
  background: rgba(var(--accent-rgb), 0.08);
}

.lgrid-grid {
  display: grid;
  gap: var(--hf-s-xxs);
  max-height: 46vh;
  overflow-y: auto;
  padding-right: var(--hf-s-xxs);
}

.lgrid-cell {
  aspect-ratio: 1;
  min-width: 0;
  border-radius: var(--hf-r-hair);
  background: rgba(var(--accent-rgb), 0.06);
}

.lgrid-cell.lived {
  background: rgba(var(--accent-rgb), 0.45);
}

.lgrid-cell.milestone {
  background: var(--accent);
}

.lgrid-cell.current {
  background: var(--accent);
  box-shadow: 0 0 0 1.5px var(--accent), 0 0 7px rgba(var(--accent-rgb), 0.7);
}

/* 细滚动条 */
.lgrid-grid::-webkit-scrollbar {
  width: 6px;
}

.lgrid-grid::-webkit-scrollbar-thumb {
  background: rgba(var(--accent-rgb), 0.2);
  border-radius: var(--hf-r-hair);
}

@media (prefers-reduced-motion: reduce) {
  .lgrid-gran button {
    transition: none;
  }
}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .lgrid-sub { --w2-lgrid-sub-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .lgrid-hint { --w2-lgrid-hint-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .lgrid-summary { --w2-lgrid-summary-fg: rgba(32, 20, 123, 0.9); }
</style>

<template>
  <section class="vcp" data-testid="vcp" aria-label="可视化·图表渲染">
    <header class="hf-panel-head vcp-head">
      <div class="vcp-head-text">
        <h3 class="hf-panel-title vcp-title">图表渲染</h3>
        <p class="hf-panel-sub vcp-sub">用现今数据的真切形状，把七维星场再译成折线、柱条与环影</p>
      </div>
      <span class="vcp-tag">svg 图表管线</span>
    </header>

    <!-- 空态 -->
    <p v-if="isEmpty" class="vcp-empty" data-testid="vcp-empty">
      尚无该主题的数据。先接入数据源或在心流里留下记录，图表将在画布上显影。
    </p>

    <template v-else>
      <!-- 控制条 -->
      <div class="vcp-bar">
        <label class="vcp-ctl">
          <span class="vcp-ctl-label">数值字段</span>
          <select v-model="field" class="vcp-select" data-testid="vcp-field">
            <option v-for="f in fields" :key="f" :value="f">{{ fieldLabel(f) }}</option>
          </select>
        </label>

        <div class="vcp-ctl">
          <span class="vcp-ctl-label">图型</span>
          <div class="vcp-chips" data-testid="vcp-charttype">
            <button
              v-for="t in chartTypes" :key="t.key"
              class="vcp-chip" :class="{ 'is-active': chartType === t.key }"
              type="button" @click="chartType = t.key"
            >
              {{ t.label }}
            </button>
          </div>
        </div>

        <div v-if="chartType === 'line'" class="vcp-ctl">
          <span class="vcp-ctl-label">曲线</span>
          <div class="vcp-chips" data-testid="vcp-interp">
            <button
              v-for="m in interpModes" :key="m.key"
              class="vcp-chip" :class="{ 'is-active': interp === m.key }"
              type="button" @click="interp = m.key"
            >
              {{ m.label }}
            </button>
          </div>
        </div>

        <!-- 边界适配仅对折线有意义：柱条须零基准、环影无坐标轴 -->
        <label v-if="chartType === 'line'" class="vcp-ctl vcp-ctl--auto">
          <input v-model="fit" type="checkbox" class="vcp-check" data-testid="vcp-fit" />
          <span class="vcp-ctl-label">边界适配</span>
        </label>
      </div>

      <!-- 数据边界 -->
      <p class="vcp-bbox" data-testid="vcp-bbox">
        {{ bboxLabel }}
      </p>

      <!-- SVG 图表 -->
      <div class="vcp-canvas" v-html="svgMarkup" data-testid="vcp-svg"></div>

      <!-- 图例说明 -->
      <p class="vcp-note" data-testid="vcp-note">{{ note }}</p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import type { SevenDimensionDataItem } from '../modules/visualization/dimension-mapping/seven-dimensions'
import {
  cssColorToHex,
  readChartCustomColors,
  readChartPaletteScheme,
  resolveChartPalette,
  type ChartPaletteScheme,
} from '../theme/chart-palette'
import { useVisualChartData } from './visual-chart/use-visual-chart-data'
import {
  chartTypes,
  interpModes,
  fieldLabel,
  buildSvgMarkup,
  buildBboxLabel,
  type TChartType,
  type TInterpKey,
} from './visual-chart/visual-chart-svg'

const props = defineProps<{ items: SevenDimensionDataItem[]; palette?: string[] }>()

const { items: resolvedItems, fields, field, isEmpty, devFallbackItems } = useVisualChartData(() => props.items)

// 全局图表配色偏好：默认 default 原暖金；用户切过方案后所有图表同步。
const paletteScheme = ref<ChartPaletteScheme>(readChartPaletteScheme())
const customColors = reactive(readChartCustomColors())
const accentHex = ref('')
onMounted(() => {
  accentHex.value = cssColorToHex(getComputedStyle(document.documentElement).getPropertyValue('--accent'))
})
const palette = computed(() => props.palette ?? resolveChartPalette(paletteScheme.value, {
  accent: accentHex.value,
  custom: { ...customColors },
}))

const chartType = ref<TChartType>('line')
const interp = ref<TInterpKey>('catmull-rom')
const fit = ref(true)

const renderCtx = computed(() => ({
  items: resolvedItems.value,
  field: field.value,
  chartType: chartType.value,
  interp: interp.value,
  fit: fit.value,
  isEmpty: isEmpty.value,
  isSample: devFallbackItems.value.length > 0,
  palette: palette.value,
}))
const svgMarkup = computed(() => buildSvgMarkup(renderCtx.value))
const bboxLabel = computed(() => buildBboxLabel(renderCtx.value))

const note = computed(() => {
  const n = resolvedItems.value.length
  const typeLabel = chartTypes.find((c) => c.key === chartType.value)?.label
  const interpLabel = chartType.value === 'line' ? ' · ' + interpModes.find((m) => m.key === interp.value)?.label : ''
  // 仅折线受「边界适配」影响；柱条恒零基准，环影无坐标轴
  const axisNote = chartType.value === 'bar' ? ' · 柱条零基准' : chartType.value === 'line' && fit.value ? ' · 边界适配开' : ''
  return `基于 ${n} 条记录 · 字段「${fieldLabel(field.value)}」 · ${typeLabel}${interpLabel}${axisNote}`
})
</script>

<style scoped>
.vcp {
  position: relative;
  margin: var(--hf-s-xl) 0;
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  border: 1px solid var(--border, rgba(var(--accent-rgb), 0.18));
  background: rgba(var(--bg-panel-rgb), 0.45);
}

.vcp-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-md);
}

.vcp-title {
  margin: 0 0 var(--hf-s-xs);
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}

.vcp-sub {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  max-width: 480px;
  line-height: 1.6;
}

.vcp-tag {
  flex: none;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid var(--border, rgba(var(--accent-rgb), 0.3));
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  font-size: var(--hf-f-xs);
  white-space: nowrap;
}

.vcp-empty {
  margin: var(--hf-s-xs) 0 var(--hf-s-sm);
  font-size: var(--hf-f-sm);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}

.vcp-bar {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-md);
  align-items: flex-end;
  margin-bottom: var(--hf-s-sm);
}

.vcp-ctl {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.vcp-ctl--auto {
  flex-direction: row;
  align-items: center;
  gap: var(--hf-s-xs);
  padding-bottom: var(--hf-s-xs);
}

.vcp-ctl-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}

.vcp-select {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--border, rgba(var(--accent-rgb), 0.25));
  background: rgba(15, 12, 10, 0.6);
  color: var(--text-primary);
  font-size: var(--hf-f-xs);
}

.vcp-chips {
  display: flex;
  gap: var(--hf-s-xs);
}

.vcp-chip {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid var(--border, rgba(var(--accent-rgb), 0.22));
  background: rgba(var(--accent-rgb), 0.05);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}

.vcp-chip.is-active {
  background: rgba(var(--accent-rgb), 0.2);
  color: var(--text-primary);
  border-color: rgba(var(--accent-rgb), 0.85);
}

.vcp-check {
  accent-color: var(--accent);
}

.vcp-bbox {
  margin: 0 0 var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  font-family: ui-monospace, monospace;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}

.vcp-canvas :deep(svg) {
  display: block;
  width: 100%;
  max-width: 640px;
  height: auto;
  margin: 0 auto;
  border-radius: var(--hf-r-md);
  background: rgba(15, 12, 10, 0.5);
}

.vcp-canvas :deep(.vcp-legend) {
  width: auto;
  max-width: 100%;
  height: 18px;
  margin: 0 0 var(--hf-s-sm);
  border-radius: 0;
  background: none;
}

.vcp-note {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  text-align: right;
}
</style>
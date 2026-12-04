<template>
  <section class="as-attn-charts" data-testid="as-attn-charts">
    <div class="as-attn-trend-head">
      <span>近 7 日专注趋势</span>
      <span>合计 {{ totalFocusMinutes }} 分钟 · 日均 {{ avgFocusMinutes }}</span>
    </div>

    <div class="as-chart-controls">
      <div class="as-chart-ctl">
        <span class="as-chart-ctl-label">图型</span>
        <div class="as-chart-chips" data-testid="as-chart-types">
          <button
            v-for="t in chartTypes"
            :key="t.key"
            type="button"
            class="as-chart-chip"
            :class="{ 'is-active': chartType === t.key }"
            :data-testid="'as-chart-type-' + t.key"
            @click="chartType = t.key"
          >{{ t.label }}</button>
        </div>
      </div>

      <label class="as-chart-ctl">
        <span class="as-chart-ctl-label">数值字段</span>
        <select class="as-chart-select" data-testid="as-chart-field" :value="field" @change="onFieldChange">
          <option v-for="f in attentionChartFields" :key="f.key" :value="f.key">{{ f.label }}</option>
        </select>
      </label>

      <div class="as-chart-ctl">
        <span class="as-chart-ctl-label">配色</span>
        <div class="as-chart-chips" data-testid="as-chart-palette-chips">
          <button
            v-for="s in CHART_PALETTE_SCHEMES"
            :key="s.key"
            type="button"
            class="as-chart-chip as-chart-chip--palette"
            :class="{ 'is-active': paletteScheme === s.key }"
            :data-testid="'as-chart-palette-' + s.key"
            :title="s.hint"
            @click="setPaletteScheme(s.key)"
          >
            <span class="as-chart-chip-dot" :style="{ backgroundColor: schemeSwatch(s.key) }"></span>{{ s.label }}
          </button>
        </div>
      </div>

      <div v-if="paletteScheme === 'custom'" class="as-chart-ctl as-chart-ctl--colors">
        <span class="as-chart-ctl-label">自定义三色</span>
        <div class="as-chart-color-row">
          <label class="as-chart-color-item">
            <input v-model="customColors.primary" type="color" data-testid="as-chart-color-primary" />
            <span>主色</span>
          </label>
          <label class="as-chart-color-item">
            <input v-model="customColors.secondary" type="color" data-testid="as-chart-color-secondary" />
            <span>辅色</span>
          </label>
          <label class="as-chart-color-item">
            <input v-model="customColors.accent" type="color" data-testid="as-chart-color-accent" />
            <span>点缀</span>
          </label>
        </div>
      </div>

      <div v-if="chartType === 'line'" class="as-chart-ctl">
        <span class="as-chart-ctl-label">曲线</span>
        <div class="as-chart-chips" data-testid="as-chart-interps">
          <button
            v-for="m in interpModes"
            :key="m.key"
            type="button"
            class="as-chart-chip"
            :class="{ 'is-active': interp === m.key }"
            :data-testid="'as-chart-interp-' + m.key"
            @click="interp = m.key"
          >{{ m.label }}</button>
        </div>
      </div>

      <label v-if="chartType === 'line'" class="as-chart-ctl as-chart-ctl--check">
        <input v-model="fit" type="checkbox" data-testid="as-chart-fit" />
        <span class="as-chart-ctl-label">边界适配</span>
      </label>
    </div>

    <div class="as-chart-swatches" data-testid="as-chart-swatches" aria-hidden="true">
      <span v-for="(c, i) in palette" :key="i" :style="{ backgroundColor: c }"></span>
    </div>

    <p class="as-chart-bbox" data-testid="as-chart-bbox">{{ bboxLabel }}</p>
    <div class="as-chart-canvas" v-html="svgMarkup" data-testid="as-chart-svg"></div>
    <p class="as-chart-note" data-testid="as-chart-note">{{ note }}</p>

    <p v-if="weekOverWeek !== null" class="as-attn-trend-compare">
      较前 7 日 {{ weekOverWeek >= 0 ? '+' : '' }}{{ weekOverWeek }}%
    </p>

    <details class="as-chart-table-wrap" data-testid="as-chart-table">
      <summary>查看逐日明细表</summary>
      <table class="as-chart-table">
        <thead>
          <tr>
            <th>日期</th><th>专注分钟</th><th>数字健康</th><th>注意力</th><th>样本</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in points" :key="p.dateStr">
            <td>{{ p.dateStr }}</td>
            <td>{{ p.focusMinutes }}</td>
            <td>{{ p.wellbeingIndex }}</td>
            <td>{{ p.score }}</td>
            <td>{{ p.hasSample ? '有' : '无' }}</td>
          </tr>
        </tbody>
      </table>
    </details>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import type { AttentionTrendPoint } from '../modules/attention/attention-model'
import {
  attentionChartFields,
  buildAttentionChartItems,
  type AttentionChartField,
} from '../modules/attention/attention-chart-data'
import {
  CHART_PALETTE_SCHEMES,
  cssColorToHex,
  readChartCustomColors,
  readChartPaletteScheme,
  resolveChartPalette,
  writeChartCustomColors,
  writeChartPaletteScheme,
  type ChartPaletteScheme,
} from '../theme/chart-palette'
import {
  chartTypes,
  interpModes,
  buildBboxLabel,
  buildSvgMarkup,
  type IVisualChartRenderCtx,
  type TChartType,
  type TInterpKey,
} from './visual-chart/visual-chart-svg'

const props = defineProps<{
  points: AttentionTrendPoint[]
  totalFocusMinutes: number
  avgFocusMinutes: number
  weekOverWeek: number | null
}>()

// 默认保持原有柱状图口径；其余图型由用户主动切换，不改任何采集与存储行为。
const chartType = ref<TChartType>('bar')
const field = ref<AttentionChartField>('focusMinutes')
const interp = ref<TInterpKey>('catmull-rom')
const fit = ref(true)

// 配色偏好：默认 default = 原暖金，用户主动选方案/自定义色才分叉并落盘。
const paletteScheme = ref<ChartPaletteScheme>(readChartPaletteScheme())
const customColors = reactive(readChartCustomColors())
const accentHex = ref('')

function refreshAccent(): void {
  if (typeof document === 'undefined') return
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--accent')
  accentHex.value = cssColorToHex(raw)
}
onMounted(refreshAccent)

function setPaletteScheme(scheme: ChartPaletteScheme): void {
  paletteScheme.value = scheme
  if (scheme === 'theme') refreshAccent()
}

/** 配色按钮上的小色点，直接反映该方案的第一个颜色。 */
function schemeSwatch(scheme: ChartPaletteScheme): string {
  return resolveChartPalette(scheme, { accent: accentHex.value, custom: { ...customColors } })[0]
}

watch(paletteScheme, (v) => writeChartPaletteScheme(v))
watch(
  () => [customColors.primary, customColors.secondary, customColors.accent] as const,
  () => writeChartCustomColors({ ...customColors }),
)

const palette = computed(() => resolveChartPalette(paletteScheme.value, {
  accent: accentHex.value,
  custom: { ...customColors },
}))

function onFieldChange(event: Event): void {
  const value = (event.target as HTMLSelectElement).value
  if (attentionChartFields.some((f) => f.key === value)) field.value = value as AttentionChartField
}

const items = computed(() => buildAttentionChartItems(props.points))
const renderCtx = computed<IVisualChartRenderCtx>(() => ({
  items: items.value,
  field: field.value,
  chartType: chartType.value,
  interp: interp.value,
  fit: fit.value,
  isEmpty: items.value.length === 0,
  isSample: false,
  palette: palette.value,
}))
const svgMarkup = computed(() => buildSvgMarkup(renderCtx.value))
const bboxLabel = computed(() => buildBboxLabel(renderCtx.value))

const note = computed(() => {
  const typeLabel = chartTypes.find((c) => c.key === chartType.value)?.label ?? ''
  const fieldLabel = attentionChartFields.find((f) => f.key === field.value)?.label ?? ''
  const interpLabel = chartType.value === 'line'
    ? ' · ' + (interpModes.find((m) => m.key === interp.value)?.label ?? '')
    : ''
  const axisNote = chartType.value === 'bar'
    ? ' · 柱条零基准'
    : chartType.value === 'line' && fit.value ? ' · 边界适配开' : ''
  const schemeLabel = CHART_PALETTE_SCHEMES.find((s) => s.key === paletteScheme.value)?.label ?? ''
  return `基于 ${props.points.length} 日样本 · ${fieldLabel} · ${typeLabel}${interpLabel}${axisNote} · 配色「${schemeLabel}」`
})
</script>

<style scoped>
.as-attn-charts { margin: 0 0 var(--hf-s-md); }
.as-attn-trend-head {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  font-size: var(--hf-f-xs);
  color: var(--accent-text);
  margin-bottom: var(--hf-s-xs);
}
.as-attn-trend-compare {
  font-size: var(--hf-f-micro);
  color: var(--accent-text);
  margin: 6px 0 0;
}

.as-chart-controls {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs) var(--hf-s-md);
  align-items: flex-end;
  margin-bottom: var(--hf-s-xs);
}
.as-chart-ctl { display: flex; flex-direction: column; gap: 4px; }
.as-chart-ctl--check { flex-direction: row; align-items: center; gap: 6px; padding-bottom: 4px; }
.as-chart-ctl-label {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.85);
}
.as-chart-chips { display: flex; flex-wrap: wrap; gap: 4px; }
.as-chart-chip {
  white-space: nowrap;
  padding: 4px 10px;
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--accent-rgb), 0.25);
  background: rgba(var(--accent-rgb), 0.06);
  color: rgba(var(--accent-text-rgb), 0.85);
  font-size: var(--hf-f-micro);
  cursor: pointer;
}
.as-chart-chip.is-active {
  background: rgba(var(--accent-rgb), 0.22);
  border-color: var(--accent);
  color: var(--accent-text);
}
.as-chart-chip--palette { display: inline-flex; align-items: center; gap: 4px; }
.as-chart-chip-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  border: 1px solid rgba(var(--accent-text-rgb), 0.35);
  flex: none;
}
.as-chart-select {
  padding: 4px 8px;
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.25);
  background: var(--bg-card);
  color: var(--accent-text);
  font-size: var(--hf-f-micro);
}
.as-chart-color-row { display: flex; flex-wrap: wrap; gap: 8px; }
.as-chart-color-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.85);
}
.as-chart-color-item input {
  width: 34px;
  height: 24px;
  padding: 0;
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  border-radius: var(--hf-r-sm);
  background: transparent;
  cursor: pointer;
}
.as-chart-swatches {
  display: flex;
  gap: 3px;
  margin: 0 0 var(--hf-s-xs);
}
.as-chart-swatches span {
  width: 18px;
  height: 6px;
  border-radius: 3px;
}
.as-chart-bbox {
  margin: 0 0 var(--hf-s-xs);
  font-family: ui-monospace, monospace;
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.75);
}
.as-chart-canvas :deep(svg) {
  display: block;
  width: 100%;
  max-width: 640px;
  height: auto;
  margin: 0 auto;
  color: var(--accent-text);
  background: rgba(var(--bg-panel-rgb), 0.35);
  border-radius: var(--hf-r-md);
}
.as-chart-canvas :deep(svg.vcp-legend) {
  height: 18px;
  max-width: 100%;
  margin: 0 0 var(--hf-s-xs);
  background: none;
}
.as-chart-note {
  margin: var(--hf-s-xs) 0 0;
  font-size: var(--hf-f-micro);
  text-align: right;
  color: rgba(var(--accent-text-rgb), 0.75);
}
.as-chart-table-wrap { margin-top: var(--hf-s-sm); }
.as-chart-table-wrap summary {
  cursor: pointer;
  font-size: var(--hf-f-xs);
  color: var(--accent-text);
}
.as-chart-table {
  width: 100%;
  border-collapse: collapse;
  margin-top: var(--hf-s-xs);
  font-size: var(--hf-f-micro);
}
.as-chart-table th,
.as-chart-table td {
  padding: 6px 8px;
  border-bottom: 1px solid rgba(var(--accent-rgb), 0.12);
  text-align: left;
  color: rgba(var(--accent-text-rgb), 0.85);
}
.as-chart-table th { color: var(--accent-text); font-weight: var(--hf-fw-medium); }
</style>

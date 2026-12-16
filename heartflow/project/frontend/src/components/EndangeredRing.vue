<template>
  <section class="er-wrap" data-test="endangered-ring" aria-label="濒危仪式岁环">
    <div class="hf-panel-head er-head">
      <h2 class="hf-panel-title er-title">🕯 濒危仪式 · 岁时环</h2>
      <button
        type="button"
        class="er-toggle"
        data-test="er-toggle"
        :aria-pressed="enabled"
        @click="onToggle"
      >
        {{ enabled ? '暗点已显示' : '暗点已收起' }}
      </button>
    </div>

    <template v-if="enabled">
      <p class="er-note">
        家中记下的濒危技艺与仪式，若能对应到真实节令，便在岁环的那一月亮起一点微光。
        对不上节令的，如实记在环外，不替它安一个月份。
      </p>

      <div v-if="data.total" class="er-body">
        <svg
          class="er-svg"
          :viewBox="`0 0 ${SIZE} ${SIZE}`"
          preserveAspectRatio="xMidYMid meet"
          role="img"
          :aria-label="`濒危仪式岁环，共 ${data.total} 项，${datedCount} 项入岁，${data.undated.length} 项岁时未定`"
        >
          <!-- 12 月刻度环 -->
          <circle :cx="C" :cy="C" :r="R" class="er-track" />
          <g v-for="(label, i) in LUNAR_MONTH_LABELS" :key="label">
            <line
              :x1="C + Math.sin(i * TAU / 12) * (R - 8)"
              :y1="C - Math.cos(i * TAU / 12) * (R - 8)"
              :x2="C + Math.sin(i * TAU / 12) * (R + 8)"
              :y2="C - Math.cos(i * TAU / 12) * (R + 8)"
              class="er-tick"
            />
            <text
              :x="C + Math.sin(i * TAU / 12) * (R + 22)"
              :y="C - Math.cos(i * TAU / 12) * (R + 22)"
              class="er-month-label"
              text-anchor="middle"
              dominant-baseline="middle"
            >{{ label }}</text>
          </g>

          <!-- 濒危暗点：按农历月落位，同月多仪式沿半径错层 -->
          <g
            v-for="dot in dots"
            :key="dot.id"
            class="er-dot"
            :class="{ 'er-dot--faded': dot.faded }"
          >
            <circle :cx="dot.x" :cy="dot.y" :r="dot.r" class="er-dot-glow" />
            <circle :cx="dot.x" :cy="dot.y" :r="dot.r * 0.5" class="er-dot-core" />
            <title>{{ dot.title }}</title>
          </g>

          <!-- 环心摘要 -->
          <text :x="C" :y="C - 6" class="er-center-num" text-anchor="middle">{{ data.total }}</text>
          <text :x="C" :y="C + 14" class="er-center-label" text-anchor="middle">项濒危</text>
        </svg>

        <!-- 岁时未定区：匹配不到真实节日的条目，如实标注，不造月份 -->
        <div v-if="data.undated.length" class="er-undated" data-test="er-undated">
          <span class="er-undated-title">岁时未定 · {{ data.undated.length }} 项</span>
          <span
            v-for="u in data.undated"
            :key="u.id"
            class="er-undated-chip"
            :title="`${u.name}：名称/标签/描述里没有可对应的真实节令，暂不归入任何月份`"
          >{{ u.name }}</span>
        </div>
      </div>

      <p v-else class="er-empty">
        还没有濒危的仪式。当某条根系被标记濒危，这里会亮起它在岁环上的位置。
      </p>
    </template>

    <p v-else class="er-off">暗点已收起。可在上方重新开启（设置会记住你的选择）。</p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { storage } from '../engine/storage'
import { useTraditions } from '../modules/traditions'
import {
  buildEndangeredRing,
  LUNAR_MONTH_LABELS,
} from '../modules/almanac/endangered-ring'

const ON_KEY = 'hf:seasonal:endangered-ring-on'
const SIZE = 300
const C = SIZE / 2
const R = 96
const TAU = Math.PI * 2

/** 纯装饰开关：默认开、可关、持久化；不改任何业务数据，零强制（fail-soft） */
const enabled = ref(true)
try { enabled.value = storage.getKV<boolean>(ON_KEY, true) !== false } catch { enabled.value = true }
function onToggle(): void {
  enabled.value = !enabled.value
  try { storage.setKV(ON_KEY, enabled.value) } catch { /* fail-soft */ }
}

/** 只读消费文明根系的濒危条目；不回写、不触发 reload（entries 是模块级 ref） */
const { entries } = useTraditions()
const data = computed(() => buildEndangeredRing(entries.value))
const datedCount = computed(() => data.value.total - data.value.undated.length)

interface Dot {
  id: string
  x: number
  y: number
  r: number
  faded: boolean
  title: string
}

/** 同月多仪式：沿半径方向错层，避免光点重叠 */
const dots = computed<Dot[]>(() => {
  const out: Dot[] = []
  for (const [month, rituals] of data.value.byMonth) {
    const angle = (month - 1) * TAU / 12
    rituals.forEach((ritual, i) => {
      const radius = R - Math.min(i, 4) * 13
      out.push({
        id: ritual.id,
        x: C + Math.sin(angle) * radius,
        y: C - Math.cos(angle) * radius,
        r: 6,
        faded: true,
        title: `${ritual.name} · 农历${LUNAR_MONTH_LABELS[month - 1]} · 依据真实节日「${ritual.festivalName}」`,
      })
    })
  }
  return out
})
</script>

<style scoped>
.er-wrap { margin: var(--hf-s-lg) 0; padding: var(--hf-s-lg); border-radius: var(--hf-r-lg); border: 1px solid rgba(var(--accent-rgb, 184, 160, 128), 0.14); background: rgba(var(--bg-primary-rgb, 20, 16, 12), 0.22); }
.er-head { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-md); flex-wrap: wrap; }
.er-title { margin: 0; font-size: var(--hf-f-md); color: var(--sr-accent, var(--accent-text, var(--accent))); letter-spacing: 1px; text-shadow: 0 1px 3px rgba(0, 0, 0, 0.8); }
.er-toggle { padding: 3px 10px; border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--accent-rgb, 184, 160, 128), 0.3); background: rgba(var(--accent-rgb, 184, 160, 128), 0.08); color: var(--accent-text, var(--accent)); font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer; }
.er-toggle:hover { border-color: rgba(var(--accent-rgb, 184, 160, 128), 0.85); }
.er-toggle:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.er-note, .er-empty, .er-off { margin: var(--hf-s-sm) 0 0; font-size: var(--hf-f-xs); color: var(--text-secondary, rgba(232, 221, 208, 0.75)); line-height: 1.7; text-shadow: 0 1px 3px rgba(0, 0, 0, 0.8); }
.er-body { display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-md); margin-top: var(--hf-s-sm); }
.er-svg { width: min(100%, 360px); height: auto; overflow: visible; }
.er-track { fill: none; stroke: rgba(var(--accent-rgb, 184, 160, 128), 0.22); stroke-width: 1; stroke-dasharray: 2 5; }
.er-tick { stroke: rgba(var(--accent-rgb, 184, 160, 128), 0.3); stroke-width: 1; }
.er-month-label { fill: var(--text-secondary, rgba(232, 221, 208, 0.7)); font-size: 11px; paint-order: stroke; stroke: rgba(0, 0, 0, 0.65); stroke-width: 2.5px; stroke-linejoin: round; }
.er-dot-glow { fill: rgba(var(--hf-accent-rgb, 212,165,116), 0.28); }
.er-dot-core { fill: rgba(var(--hf-accent-rgb, 212,165,116), 0.85); }
.er-dot--faded .er-dot-core { fill: rgba(150, 120, 92, 0.9); }
.er-dot { cursor: help; }
.er-center-num { fill: var(--text-bright, rgba(232, 232, 237, 0.9)); font-size: 30px; font-weight: 600; paint-order: stroke; stroke: rgba(0, 0, 0, 0.6); stroke-width: 3px; stroke-linejoin: round; }
.er-center-label { fill: var(--text-secondary, rgba(232, 221, 208, 0.7)); font-size: 11px; paint-order: stroke; stroke: rgba(0, 0, 0, 0.6); stroke-width: 2.5px; stroke-linejoin: round; }
.er-undated { display: flex; flex-wrap: wrap; align-items: center; gap: var(--hf-s-xs); justify-content: center; width: 100%; }
.er-undated-title { font-size: var(--hf-f-xs); color: var(--text-secondary, rgba(232, 221, 208, 0.7)); }
.er-undated-chip { padding: 2px 8px; border-radius: var(--hf-r-pill); border: 1px dashed rgba(var(--hf-accent-rgb, 212,165,116), 0.4); font-size: var(--hf-f-micro); color: rgba(var(--hf-accent-rgb, 212,165,116), 0.85); cursor: help; }
@media (prefers-reduced-motion: reduce) { .er-dot { transition: none; } }
</style>

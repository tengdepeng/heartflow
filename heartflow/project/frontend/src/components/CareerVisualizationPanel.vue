<template>
  <section class="cvp" aria-label="可视化数据">
    <div class="hf-panel-head cvp-head">
      <div class="cvp-title-wrap">
        <span class="hf-panel-title cvp-title">📊 可视化数据</span>
        <span class="hf-panel-sub cvp-sub">把技能与职业路径画成图形，让结构一目了然</span>
      </div>
      <span v-if="radar.length" class="cvp-tag">{{ radar.length }} 个维度</span>
    </div>

    <!-- 空态 -->
    <div v-if="!props.skills.length" class="cvp-empty">
      <span class="cvp-empty-icon">📊</span>
      <p class="cvp-empty-text">先在技能图谱中录入技能，才能生成能力雷达</p>
    </div>

    <template v-else>
      <!-- 技能雷达 -->
      <div class="cvp-block">
        <span class="cvp-block-label">技能雷达 · 当前 vs 目标</span>
        <div class="cvp-radar-wrap">
          <svg
            v-if="radar.length"
            class="cvp-radar"
            :viewBox="`0 0 ${SIZE} ${SIZE}`"
            role="img"
            aria-label="技能能力雷达图"
          >
            <!-- 网格 -->
            <g v-for="ring in 4" :key="ring" class="cvp-grid">
              <polygon
                :points="gridPoints(ring / 4)"
                fill="none"
                stroke="rgba(232,221,208,0.08)"
                stroke-width="1"
              />
            </g>
            <!-- 轴线 -->
            <g class="cvp-axes">
              <line
                v-for="i in radar.length"
                :key="'ax' + i"
                :x1="cx"
                :y1="cy"
                :x2="axisPoint(i - 1, 1).x"
                :y2="axisPoint(i - 1, 1).y"
                stroke="rgba(232,221,208,0.1)"
                stroke-width="1"
              />
            </g>
            <!-- 目标多边形 -->
            <polygon
              v-if="radar.some(r => r.targetScore > 0)"
              :points="polyPoints('target')"
              fill="rgba(240,192,64,0.08)"
              stroke="#f0c040"
              stroke-width="1.5"
              stroke-dasharray="4 3"
            />
            <!-- 当前多边形 -->
            <polygon
              :points="polyPoints('current')"
              fill="rgba(138,154,122,0.16)"
              stroke="#8a9a7a"
              stroke-width="2"
            />
            <!-- 当前顶点 -->
            <g class="cvp-dots">
              <circle
                v-for="i in radar.length"
                :key="'dot' + i"
                :cx="axisPoint(i - 1, radar[i - 1].currentScore / 100).x"
                :cy="axisPoint(i - 1, radar[i - 1].currentScore / 100).y"
                r="3"
                fill="#8a9a7a"
              />
            </g>
            <!-- 标签 -->
            <g class="cvp-labels">
              <text
                v-for="i in radar.length"
                :key="'lb' + i"
                :x="axisPoint(i - 1, 1.22).x"
                :y="axisPoint(i - 1, 1.22).y"
                text-anchor="middle"
                dominant-baseline="middle"
              >
                {{ radar[i - 1].label }}
              </text>
            </g>
          </svg>
          <div v-if="radar.length" class="cvp-legend">
            <span class="cvp-legend-item"><i class="is-current"></i>当前</span>
            <span class="cvp-legend-item"><i class="is-target"></i>目标</span>
          </div>
        </div>

        <!-- 维度明细 -->
        <div v-if="radar.length" class="cvp-dims">
          <div v-for="r in radar" :key="r.category" class="cvp-dim">
            <span class="cvp-dim-name">{{ r.label }}</span>
            <div class="cvp-dim-bar">
              <i class="is-current" :style="{ width: r.currentScore + '%' }"></i>
              <i class="is-target" :style="{ width: r.targetScore + '%' }"></i>
            </div>
            <span class="cvp-dim-val">{{ r.currentScore }}<em>/{{ r.targetScore }}</em></span>
          </div>
        </div>
      </div>

      <!-- 职业路径 -->
      <div class="cvp-block">
        <span class="cvp-block-label">职业路径</span>
        <div v-if="!pathViz || !pathViz.nodes.length" class="cvp-path-empty">
          <span class="cvp-path-empty-icon">🛤</span>
          <p class="cvp-path-empty-text">暂无职位记录，职业路径将在录入职位后生成</p>
        </div>
        <div v-else class="cvp-path">
          <div
            v-for="(n, i) in pathViz.nodes"
            :key="n.id"
            class="cvp-path-node"
            :class="{ pivot: n.isPivot }"
          >
            <div class="cvp-path-line" v-if="i > 0"></div>
            <div class="cvp-path-dot">
              <span class="cvp-path-dot-core"></span>
            </div>
            <div class="cvp-path-body">
              <div class="cvp-path-head">
                <b>{{ n.label }}</b>
                <span v-if="n.isPivot" class="cvp-path-pivot">转折</span>
              </div>
              <span class="cvp-path-org">{{ n.organization }}</span>
              <span class="cvp-path-duration">{{ n.duration }}</span>
            </div>
          </div>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useCareerVisualization } from '../modules/career/skill-path'
import { useCareerPath } from '../modules/career/path'
import type { SkillNode } from '../modules/career/skill-map'

const props = defineProps<{ skills: SkillNode[] }>()

const viz = useCareerVisualization()
const careerPath = useCareerPath()

const radar = computed(() => viz.buildSkillRadar(props.skills))
const pathViz = computed(() => {
  const positions = careerPath.positions.value
  if (!positions.length) return null
  return viz.buildCareerPathVisualization(positions.map(p => ({
    id: p.id,
    title: p.title,
    organization: p.organization,
    startDate: p.startDate,
    endDate: p.endDate,
  })))
})

onMounted(() => {
  careerPath.load()
})

// ---- 雷达图几何 ----
const SIZE = 260
const cx = SIZE / 2
const cy = SIZE / 2
const RADIUS = 86

function angle(i: number) {
  const n = radar.value.length || 5
  return (2 * Math.PI * i) / n - Math.PI / 2
}

function axisPoint(i: number, ratio: number) {
  return {
    x: cx + Math.cos(angle(i)) * RADIUS * ratio,
    y: cy + Math.sin(angle(i)) * RADIUS * ratio,
  }
}

function gridPoints(ratio: number) {
  const n = radar.value.length || 5
  return Array.from({ length: n }, (_, i) => {
    const p = axisPoint(i, ratio)
    return `${p.x},${p.y}`
  }).join(' ')
}

function polyPoints(kind: 'current' | 'target') {
  const n = radar.value.length || 5
  return Array.from({ length: n }, (_, i) => {
    const r = radar.value[i]
    const score = kind === 'current' ? r.currentScore : r.targetScore
    const p = axisPoint(i, score / 100)
    return `${p.x},${p.y}`
  }).join(' ')
}
</script>

<style scoped>
.cvp {
  margin: var(--hf-s-sm) 0 0;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg, rgba(18, 14, 11, 0.6));
  border: 1px solid var(--border, rgba(255, 255, 255, 0.08));
}
.cvp-head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--hf-s-md); margin-bottom: var(--hf-s-md); }
.cvp-title-wrap { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.cvp-title { font-size: var(--hf-f-sm); letter-spacing: 2px; color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.cvp-sub { font-size: var(--hf-f-xs); color: rgba(var(--accent-text-rgb), 0.85); } /* W2: accent-rgb 3.53 on deep -> accent-text-rgb; light unchanged */
.cvp-tag { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-md); background: rgba(var(--accent-rgb), 0.12); color: #e0b88a; white-space: nowrap; }

.cvp-empty { display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-3xl) 0; text-align: center; }
.cvp-empty-icon { font-size: var(--hf-icon-xl); opacity: 0.5; }
.cvp-empty-text { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); margin: 0; }
/* 浅底：暖墨 0.5 压白卡仅 1.13 ⇒ 深墨 0.9 抬到 8.66；深底 base 不动 */
[data-bg="light"] .cvp-empty-text { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }

.cvp-block { display: flex; flex-direction: column; gap: var(--hf-s-md); margin-bottom: var(--hf-s-lg); padding-top: var(--hf-s-md); border-top: 1px solid rgba(var(--accent-rgb), 0.1); }
.cvp-block-label { font-size: var(--hf-f-xs); letter-spacing: 1px; color: rgba(var(--accent-rgb), 0.85); }

.cvp-radar-wrap { display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-sm); }
.cvp-radar { width: 100%; max-width: 300px; height: auto; }
.cvp-labels text { font-size: var(--hf-f-micro); fill: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.55); }
.cvp-legend { display: flex; gap: var(--hf-s-md); }
.cvp-legend-item { display: inline-flex; align-items: center; gap: var(--hf-s-xs); font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5); }
.cvp-legend-item i { width: 12px; height: 4px; border-radius: var(--hf-r-hair); }
.cvp-legend-item .is-current { background: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.cvp-legend-item .is-target { background: var(--warning); }

.cvp-dims { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.cvp-dim { display: flex; align-items: center; gap: var(--hf-s-sm); }
.cvp-dim-name { width: 56px; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.65); flex-shrink: 0; }
.cvp-dim-bar { flex: 1; height: 7px; border-radius: var(--hf-r-pill); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05); position: relative; overflow: hidden; }
.cvp-dim-bar i { position: absolute; top: 0; left: 0; height: 100%; border-radius: var(--hf-r-pill); }
.cvp-dim-bar .is-current { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.85); }
.cvp-dim-bar .is-target { background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.4); }
.cvp-dim-val { width: 52px; text-align: right; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.7); font-variant-numeric: tabular-nums; flex-shrink: 0; }
.cvp-dim-val em { font-style: normal; color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.35); }

.cvp-path-empty { display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-xl) 0; text-align: center; }
.cvp-path-empty-icon { font-size: var(--hf-icon-lg); opacity: 0.5; }
.cvp-path-empty-text { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.45); margin: 0; }

.cvp-path { display: flex; flex-direction: column; gap: 0; }
.cvp-path-node { display: flex; gap: var(--hf-s-md); padding: var(--hf-s-sm) 0; position: relative; }
.cvp-path-line { position: absolute; left: 5px; top: -2px; bottom: -2px; width: 1px; background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.15); }
.cvp-path-dot { width: 11px; height: 11px; border-radius: 50%; background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.15); display: flex; align-items: center; justify-content: center; flex-shrink: 0; margin-top: var(--hf-s-xxs); }
.cvp-path-dot-core { width: 5px; height: 5px; border-radius: 50%; background: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.cvp-path-node.pivot .cvp-path-dot { background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.2); }
.cvp-path-node.pivot .cvp-path-dot-core { background: var(--warning); }
.cvp-path-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.cvp-path-head { display: flex; align-items: center; gap: var(--hf-s-sm); }
.cvp-path-head b { font-size: var(--hf-f-sm); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); font-weight: var(--hf-fw-medium); }
.cvp-path-pivot { font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-xs); border-radius: var(--hf-r-xs); background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.16); color: var(--warning); }
.cvp-path-org { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5); }
.cvp-path-duration { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.35); }

@media (max-width: 639px) {
  .cvp { padding: var(--hf-s-md) var(--hf-s-md); }
}
</style>

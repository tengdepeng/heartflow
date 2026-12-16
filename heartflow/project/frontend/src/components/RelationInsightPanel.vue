<template>
  <!-- 羁绊之厅 · 关系可视化洞察（INCR-367 补挂载孤儿引擎 relation-visualization.ts，薄委托直引） -->
  <section class="rip" data-enter aria-label="关系可视化洞察">
    <header class="hf-panel-head rip-head">
      <span class="hf-panel-title rip-title">🕸 关系洞察</span>
      <span class="hf-panel-sub rip-sub">力导向网络 · 交互热力 · 关系时间线 · 关系雷达</span>
    </header>

    <!-- ================= 力导向网络 ================= -->
    <div class="rip-block">
      <h3 class="rip-btitle">力导向网络</h3>
      <p class="rip-hint">按亲密度与共同标签自动布局的人物关系网</p>
      <svg :viewBox="forceViewBox" class="rip-force-svg" role="img" aria-label="力导向网络图">
        <defs>
          <radialGradient id="rip-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="rgba(var(--accent-rgb), 0.25)" />
            <stop offset="100%" stop-color="rgba(var(--accent-rgb), 0)" />
          </radialGradient>
        </defs>
        <template v-for="edge in force.edges" :key="edge.source + '-' + edge.target">
          <line
            v-if="nodePos(edge.source) && nodePos(edge.target)"
            :x1="nodePos(edge.source)!.x" :y1="nodePos(edge.source)!.y"
            :x2="nodePos(edge.target)!.x" :y2="nodePos(edge.target)!.y"
            class="rip-edge"
            :stroke-opacity="0.06 + edge.strength * 0.25"
          />
        </template>
        <circle :cx="250" :cy="190" r="120" fill="url(#rip-glow)" />
        <!-- 中心：我 -->
        <g>
          <circle cx="250" cy="190" r="18" class="rip-self" />
          <text x="250" y="195" text-anchor="middle" class="rip-self-label">我</text>
        </g>
        <!-- 人物节点 -->
        <g v-for="n in personNodes" :key="n.id" class="rip-node-group">
          <circle :cx="n.x" :cy="n.y" :r="n.size" :fill="n.color" opacity="0.18" />
          <circle :cx="n.x" :cy="n.y" :r="Math.max(4, n.size * 0.45)" :fill="n.color" opacity="0.6" />
          <text :x="n.x" :y="n.y + (n.size + 14)" text-anchor="middle" class="rip-node-label">{{ n.name }}</text>
        </g>
      </svg>
    </div>

    <!-- ================= 交互热力图 ================= -->
    <div class="rip-block">
      <h3 class="rip-btitle">交互热力</h3>
      <template v-if="heatmap.total > 0">
        <div class="rip-heat-grid" data-test="heatmap">
          <span class="rip-heat-day" />
          <span v-for="h in HOUR_TICKS" :key="'h'+h" class="rip-heat-h" :class="{ minor: h % 6 !== 0 }">{{ h % 6 === 0 ? h : '' }}</span>
          <template v-for="d in 7" :key="'day'+d">
            <span class="rip-heat-day">{{ DAY_LABELS[d - 1] }}</span>
            <span
              v-for="h in 24"
              :key="d + '-' + h"
              class="rip-heat-cell"
              :class="{ hot: heatCell(d - 1, h - 1).intensity > 0.5 }"
              :style="{ background: cellColor(heatCell(d - 1, h - 1).intensity) }"
              :title="`${DAY_LABELS[d - 1]} ${String(h - 1).padStart(2, '0')}:00 · ${heatCell(d - 1, h - 1).count} 次`"
            />
          </template>
        </div>
        <div class="rip-heat-meta" data-test="heatmeta">
          <span>最活跃：{{ DAY_LABELS[heatmap.peakHour.dayOfWeek] }} {{ String(heatmap.peakHour.hourOfDay).padStart(2, '0') }}:00 · {{ heatmap.peakHour.count }} 次</span>
          <span v-if="heatmap.quietestHour.count === 0">尚未覆盖的时段还很多</span>
          <span v-else>最安静：{{ DAY_LABELS[heatmap.quietestHour.dayOfWeek] }} {{ String(heatmap.quietestHour.hourOfDay).padStart(2, '0') }}:00</span>
        </div>
      </template>
      <p v-else class="rip-empty">还没有互动记录，热力图将在记录互动后点亮。</p>
    </div>

    <!-- ================= 关系时间线 ================= -->
    <div class="rip-block">
      <h3 class="rip-btitle">关系时间线</h3>
      <template v-if="timeline.events.length > 0">
        <div class="rip-tl-meta" data-test="tlmeta">
          <span>跨度 {{ timeline.timeSpan.start }} ~ {{ timeline.timeSpan.end }}</span>
          <span>事件密度 {{ timeline.eventDensity.toFixed(1) }} 条/月 · 共 {{ timeline.events.length }} 条</span>
        </div>
        <div class="rip-tl-filter" data-test="tlfilter">
          <button
            v-for="f in SOURCE_FILTERS"
            :key="f.key"
            class="rip-tl-chip"
            :class="{ active: sourceFilter === f.key }"
            :style="sourceFilter === f.key ? { borderColor: f.color, color: f.color } : {}"
            @click="sourceFilter = f.key"
          >
            {{ f.label }}<span class="rip-tl-chip-n">{{ f.count }}</span>
          </button>
        </div>
        <ol class="rip-tl-list" data-test="timeline">
          <li v-for="ev in recentEvents" :key="ev.id" class="rip-tl-item">
            <span class="rip-tl-date">{{ ev.date }}</span>
            <span class="rip-tl-badge" :class="'rip-type-' + ev.type">{{ TYPE_LABEL[ev.type] }}</span>
            <span class="rip-tl-body">
              <strong>{{ ev.personName }}</strong>
              <em>{{ ev.title }}</em>
              <span v-if="ev.description" class="rip-tl-desc">{{ ev.description }}</span>
            </span>
          </li>
        </ol>
        <p v-if="recentEvents.length === 0" class="rip-empty" data-test="tlfilterempty">该来源暂无事件。</p>
      </template>
      <p v-else class="rip-empty" data-test="tlempty">还没有互动与纪念日记录，时间线将随记录沉淀。</p>
    </div>

    <!-- ================= 关系雷达 ================= -->
    <div class="rip-block">
      <h3 class="rip-btitle">关系雷达</h3>
      <div class="rip-radar-head" v-if="radar">
        <select v-model="radarTargetId" class="rip-radar-select" data-test="radarselect">
          <option v-for="p in persons" :key="p.id" :value="p.id">{{ p.name }}</option>
        </select>
        <div class="rip-radar-score">
          <span>综合评分</span>
          <strong>{{ radar.overallScore }}<em>/10</em></strong>
        </div>
      </div>
      <template v-if="radar">
        <svg :viewBox="radarViewBox" class="rip-radar-svg" data-test="radarsvg" role="img" aria-label="关系质量雷达图">
          <g v-for="lv in [0.33, 0.66, 1]" :key="lv">
            <polygon :points="radarRing(lv)" class="rip-radar-grid" />
          </g>
          <line v-for="(d, i) in radar.dimensions" :key="'ax'+d.key"
            :x1="radarAxes[i].x" :y1="radarAxes[i].y"
            :x2="radarAxes[i].x" :y2="radarAxes[i].y"
            class="rip-radar-axis" />
          <polygon :points="radarValue" class="rip-radar-value" />
          <g v-for="(d, i) in radar.dimensions" :key="'pt'+d.key">
            <circle :cx="radarPts[i].x" :cy="radarPts[i].y" r="3" class="rip-radar-dot" />
            <text :x="radarLabels[i].x" :y="radarLabels[i].y" text-anchor="middle" class="rip-radar-dim">{{ d.label }}</text>
          </g>
        </svg>
        <div class="rip-radar-verdict" data-test="radarverdict">
          <span v-for="s in radar.strengths" :key="'s'+s" class="rip-tag rip-tag-s">▲ {{ s }}</span>
          <span v-for="w in radar.weaknesses" :key="'w'+w" class="rip-tag rip-tag-w">▼ {{ w }}</span>
        </div>
        <ul v-if="radar.suggestions.length" class="rip-suggest" data-test="suggest">
          <li v-for="(sg, i) in radar.suggestions" :key="i">{{ sg }}</li>
        </ul>
      </template>
    </div>

    <!-- ================= 关系分层（INCR-547） ================= -->
    <div class="rip-block">
      <h3 class="rip-btitle">关系分层</h3>
      <p class="rip-hint">按强度把联系人分为核心圈 / 活跃 / 温热 / 沉寂</p>
      <template v-if="tierBoard.total > 0">
        <div class="rip-tier" data-test="tiers">
          <svg viewBox="0 0 160 160" class="rip-tier-svg" role="img" aria-label="关系分层环图">
            <circle cx="80" cy="80" :r="DONUT_R" class="rip-tier-track" />
            <circle
              v-for="s in donutSegments"
              :key="s.tier"
              cx="80" cy="80" :r="DONUT_R"
              class="rip-tier-arc"
              :stroke="s.color"
              :stroke-dasharray="`${s.len} ${DONUT_C - s.len}`"
              :stroke-dashoffset="-s.offset"
            />
            <text x="80" y="78" text-anchor="middle" class="rip-tier-center-num">{{ tierBoard.total }}</text>
            <text x="80" y="94" text-anchor="middle" class="rip-tier-center-label">位联系人</text>
          </svg>
          <ul class="rip-tier-legend" data-test="tierlegend">
            <li v-for="g in tierBoard.groups" :key="g.tier" class="rip-tier-li">
              <span class="rip-tier-dot" :style="{ background: g.color }" />
              <span class="rip-tier-name">{{ g.label }}</span>
              <span class="rip-tier-en">{{ g.en }}</span>
              <span class="rip-tier-count">{{ g.count }} 人 · {{ g.pct }}%</span>
            </li>
          </ul>
        </div>
      </template>
      <p v-else class="rip-empty" data-test="tiersempty">还没有可分层的联系人，添加后在此看到关系分层。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { storageVersion } from '../engine/storage'
import { useInteractionJournal, useAnniversaries } from '../modules/relation/interaction-journal'
import {
  computeForceLayout,
  buildInteractionHeatmap,
  buildRelationshipTimeline,
  computeRelationshipRadar,
  DAY_LABELS,
  RADAR_DIMENSIONS,
  TIMELINE_SOURCE_META,
  TIMELINE_SOURCE_ORDER,
} from '../modules/relation/relation-visualization'
import type { Person } from '../modules/relation/types'
import type { TimelineSource } from '../modules/relation/relation-visualization'
import { buildTierBoard, summarizeTiers } from '../modules/relation/relation-tiers'

const props = defineProps<{ persons: Person[] }>()

const journal = useInteractionJournal()
const anniversaries = useAnniversaries()
onMounted(() => {
  journal.loadInteractions()
  anniversaries.loadAnniversaries()
  if (props.persons.length && !radarTargetId.value) {
    radarTargetId.value = props.persons[0].id
  }
})
watch(
  () => props.persons,
  (list) => {
    if (!list.length) radarTargetId.value = null
    else if (!list.some(p => p.id === radarTargetId.value)) radarTargetId.value = list[0].id
  },
)

const radarTargetId = ref<string | null>(null)

const interactions = computed(() => journal.interactions.value)

const force = computed(() => {
  storageVersion.value
  return computeForceLayout(props.persons, { width: 500, height: 380 })
})
const forceViewBox = '0 0 500 380'

interface Pos { x: number; y: number }
const nodeMap = computed<Record<string, Pos>>(() => {
  const map: Record<string, Pos> = {}
  for (const n of force.value.nodes) map[n.id] = { x: n.x, y: n.y }
  return map
})
function nodePos(id: string): Pos | undefined { return nodeMap.value[id] }
const personNodes = computed(() => force.value.nodes.filter(n => n.id !== 'self'))

const heatmap = computed(() => {
  storageVersion.value
  const hm = buildInteractionHeatmap(interactions.value)
  return { ...hm, total: interactions.value.length }
})
const HOUR_TICKS = [0, 3, 6, 9, 12, 15, 18, 21, 23]
function heatCell(day: number, hour: number) {
  return heatmap.value.cells.find(c => c.dayOfWeek === day && c.hourOfDay === hour)
    ?? { dayOfWeek: day, hourOfDay: hour, count: 0, intensity: 0 }
}
function cellColor(intensity: number): string {
  return `rgba(var(--accent-rgb), ${(0.05 + intensity * 0.5).toFixed(2)})`
}

const timeline = computed(() => {
  storageVersion.value
  return buildRelationshipTimeline(props.persons, interactions.value, anniversaries.anniversaries.value)
})
const TYPE_LABEL: Record<string, string> = {
  interaction: '互动', anniversary: '纪念', contact: '初识', milestone: '告别', seat: '留座',
}
// ---- 多源筛选（INCR-543）----
const sourceFilter = ref<'all' | TimelineSource>('all')
const SOURCE_FILTERS = computed(() => {
  const counts: Partial<Record<TimelineSource, number>> = {}
  for (const ev of timeline.value.events) counts[ev.source] = (counts[ev.source] ?? 0) + 1
  return [
    { key: 'all' as const, label: '全部', color: 'var(--accent)', count: timeline.value.events.length },
    ...TIMELINE_SOURCE_ORDER.map((s) => ({
      key: s,
      label: TIMELINE_SOURCE_META[s].label,
      color: TIMELINE_SOURCE_META[s].color,
      count: counts[s] ?? 0,
    })),
  ]
})
const recentEvents = computed(() => {
  const evs = sourceFilter.value === 'all'
    ? timeline.value.events
    : timeline.value.events.filter((e) => e.source === sourceFilter.value)
  return [...evs].reverse().slice(0, 10)
})

const radarPerson = computed<Person | null>(() => {
  storageVersion.value
  if (!props.persons.length) return null
  return props.persons.find(p => p.id === radarTargetId.value) ?? props.persons[0]
})
const radar = computed(() => {
  if (!radarPerson.value) return null
  return computeRelationshipRadar(radarPerson.value, interactions.value)
})

const RADAR_CX = 130
const RADAR_CY = 130
const RADAR_R = 92
const radarViewBox = `0 0 260 260`
function radarPoint(index: number, ratio: number): Pos {
  const angle = -Math.PI / 2 + index * (Math.PI * 2 / RADAR_DIMENSIONS.length)
  return {
    x: RADAR_CX + Math.cos(angle) * RADAR_R * ratio,
    y: RADAR_CY + Math.sin(angle) * RADAR_R * ratio,
  }
}
const radarAxes = computed<Pos[]>(() =>
  RADAR_DIMENSIONS.map((_, i) => radarPoint(i, 1)),
)
const radarPts = computed<Pos[]>(() => {
  if (!radar.value) return []
  return radar.value.dimensions.map((d, i) => radarPoint(i, d.value / d.maxValue))
})
const radarLabels = computed<Pos[]>(() => {
  if (!radar.value) return []
  return radar.value.dimensions.map((_, i) => {
    const angle = -Math.PI / 2 + i * (Math.PI * 2 / RADAR_DIMENSIONS.length)
    return {
      x: RADAR_CX + Math.cos(angle) * (RADAR_R + 24),
      y: RADAR_CY + Math.sin(angle) * (RADAR_R + 24),
    }
  })
})
function radarRing(level: number): string {
  return RADAR_DIMENSIONS.map((_, i) => {
    const p = radarPoint(i, level)
    return `${p.x},${p.y}`
  }).join(' ')
}
const radarValue = computed(() => {
  if (!radar.value) return ''
  return radar.value.dimensions.map((d, i) => {
    const p = radarPoint(i, d.value / d.maxValue)
    return `${p.x},${p.y}`
  }).join(' ')
})

// ---- 关系分层（INCR-547）----
const tierBoard = computed(() => {
  storageVersion.value
  return summarizeTiers(buildTierBoard(props.persons, interactions.value), props.persons)
})

const DONUT_R = 60
const DONUT_C = 2 * Math.PI * DONUT_R
/** 环图分段：按各层人数占比切弧，从 12 点方向顺时针排布 */
const donutSegments = computed(() => {
  const total = tierBoard.value.total || 1
  let acc = 0
  return tierBoard.value.groups
    .filter((g) => g.count > 0)
    .map((g) => {
      const len = (g.count / total) * DONUT_C
      const seg = { tier: g.tier, color: g.color, len, offset: acc }
      acc += len
      return seg
    })
})
</script>

<style scoped>
.rip {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-lg);
  margin-bottom: var(--hf-s-2xl);
  padding: var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--bg-card-rgb), 0.35);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}
.rip-head {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.rip-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-high);
  letter-spacing: 1px;
}
.rip-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
  letter-spacing: 0.5px;
}
.rip-block {
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--bg-card-rgb), 0.3);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
}
.rip-btitle {
  margin: 0 0 var(--hf-s-xs);
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-high);
}
.rip-hint {
  margin: 0 0 var(--hf-s-md);
  font-size: var(--hf-f-xs);
  color: var(--text-faint);
}
.rip-force-svg {
  width: 100%;
  height: auto;
}
.rip-edge {
  stroke: var(--accent-text);
  stroke-width: 1;
}
.rip-self {
  fill: var(--accent-text);
  opacity: 0.9;
}
.rip-self-label {
  fill: var(--bg-primary);
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  dominant-baseline: middle;
}
.rip-node-group {
  cursor: default;
}
.rip-node-label {
  font-size: var(--hf-f-micro);
  font-weight: var(--hf-fw-medium);
  fill: rgba(var(--text-primary-rgb), 0.6);
}
/* 热力 */
.rip-heat-grid {
  display: grid;
  grid-template-columns: 44px repeat(24, 1fr);
  gap: var(--hf-s-xxs);
  align-items: center;
}
.rip-heat-day {
  font-size: var(--hf-f-micro);
  color: var(--text-faint);
  text-align: right;
  padding-right: var(--hf-s-xs);
  line-height: 1;
}
.rip-heat-h {
  font-size: var(--hf-f-micro);
  color: var(--text-faint);
  text-align: center;
  line-height: 1;
}
.rip-heat-h.minor { opacity: 0.5; }
.rip-heat-cell {
  height: 14px;
  border-radius: var(--hf-r-hair);
  background: rgba(var(--accent-rgb), 0.05);
}
.rip-heat-meta {
  margin-top: var(--hf-s-md);
  display: flex;
  gap: var(--hf-s-md);
  flex-wrap: wrap;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}
/* 时间线 */
.rip-tl-meta {
  display: flex;
  gap: var(--hf-s-md);
  flex-wrap: wrap;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  margin-bottom: var(--hf-s-md);
}
.rip-tl-filter {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-md);
}
.rip-tl-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  background: transparent;
  color: var(--text-secondary);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: border-color var(--hf-motion-sm), color var(--hf-motion-sm);
}
.rip-tl-chip.active {
  border-color: var(--accent);
  color: var(--accent-text);
}
.rip-tl-chip-n {
  font-variant-numeric: tabular-nums;
  opacity: 0.7;
}
.rip-tl-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  max-height: 260px;
  overflow-y: auto;
}
.rip-tl-item {
  display: flex;
  align-items: flex-start;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--bg-card-rgb), 0.25);
}
.rip-tl-date {
  font-size: var(--hf-f-micro);
  color: var(--text-dim);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  padding-top: var(--hf-s-xxs);
}
.rip-tl-badge {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  white-space: nowrap;
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  color: var(--text-secondary);
}
.rip-type-interaction { color: var(--accent); }
.rip-type-anniversary { color: var(--warning); }
.rip-type-seat { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.rip-tl-body {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  min-width: 0;
}
.rip-tl-body em {
  font-style: normal;
  color: var(--text-medium);
}
.rip-tl-desc {
  font-size: var(--hf-f-xs);
  color: var(--text-faint);
}
/* 雷达 */
.rip-radar-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-md);
}
.rip-radar-select {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-sm);
  background: var(--card-bg);
  color: var(--text-secondary);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  outline: none;
}
.rip-radar-score {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--text-low);
}
.rip-radar-score strong {
  font-size: var(--hf-f-xl);
  color: var(--accent-text);
  font-weight: var(--hf-fw-semibold);
}
.rip-radar-score em {
  font-style: normal;
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-regular);
  color: var(--text-faint);
}
.rip-radar-svg {
  width: 100%;
  max-width: 300px;
  height: auto;
  margin: 0 auto;
  display: block;
}
.rip-radar-grid {
  fill: none;
  stroke: rgba(var(--accent-text-rgb), 0.14);
  stroke-width: 0.6;
}
.rip-radar-axis {
  stroke: rgba(var(--accent-text-rgb), 0.1);
  stroke-width: 0.6;
  opacity: 0.35;
}
.rip-radar-value {
  fill: rgba(var(--accent-text-rgb), 0.16);
  stroke: var(--accent-text);
  stroke-width: 1.4;
  stroke-linejoin: round;
}
.rip-radar-dot {
  fill: var(--accent-text);
}
.rip-radar-dim {
  font-size: var(--hf-f-micro);
  fill: var(--text-secondary);
}
.rip-radar-verdict {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-sm);
  justify-content: center;
}
.rip-tag {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
}
.rip-tag-s {
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.3);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.08);
}
.rip-tag-w {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  border: 1px solid rgba(var(--hf-ink-warm-196-106-90-rgb), 0.3);
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.08);
}
.rip-suggest {
  margin: var(--hf-s-md) 0 0;
  padding-left: var(--hf-s-lg);
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
  line-height: 1.8;
}
/* 分层（INCR-547） */
.rip-tier {
  display: flex;
  align-items: center;
  gap: var(--hf-s-lg);
  flex-wrap: wrap;
}
.rip-tier-svg {
  width: 160px;
  height: 160px;
  flex-shrink: 0;
}
.rip-tier-track {
  fill: none;
  stroke: rgba(var(--accent-text-rgb), 0.08);
  stroke-width: 16;
}
.rip-tier-arc {
  fill: none;
  stroke-width: 16;
  transform: rotate(-90deg);
  transform-origin: 80px 80px;
}
.rip-tier-center-num {
  fill: var(--text-high);
  font-size: var(--hf-f-2xl);
  font-weight: var(--hf-fw-semibold);
}
.rip-tier-center-label {
  fill: var(--text-faint);
  font-size: var(--hf-f-micro);
}
.rip-tier-legend {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  flex: 1;
  min-width: 180px;
}
.rip-tier-li {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}
.rip-tier-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}
.rip-tier-name {
  color: var(--text-high);
  font-weight: var(--hf-fw-semibold);
}
.rip-tier-en {
  color: var(--text-faint);
  font-size: var(--hf-f-micro);
}
.rip-tier-count {
  margin-left: auto;
  color: var(--text-secondary);
  font-variant-numeric: tabular-nums;
}
.rip-empty {
  margin: 0;
  padding: var(--hf-s-lg) 0;
  text-align: center;
  font-size: var(--hf-f-xs);
  color: var(--text-faint);
}
</style>
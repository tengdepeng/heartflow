<template>
  <section class="sg-panel">
    <header class="sg-head">
      <div>
        <h4 class="sg-title">🌌 时间星图</h4>
        <p class="sg-hint">观星/AR星座式 · 本地赤道→地平投影 · 四季轮转「时间回溯」</p>
        <p class="sg-spot" v-if="selectedSpot">📍 观测地：{{ selectedSpot.name }} · {{ selectedSpot.bortle }} 级暗夜</p>
      </div>
      <span class="sg-meta">{{ visibleStars }} 星可见</span>
    </header>

    <!-- 季节 / 时间切换 -->
    <div class="sg-toolbar">
      <div class="sg-seasons">
        <button
          v-for="s in seasons"
          :key="s.key"
          class="sg-season"
          :class="{ active: season === s.key }"
          @click="season = s.key"
        >{{ s.icon }}<span>{{ s.label }}</span></button>
      </div>
      <label class="sg-time">
        <span class="sg-time-icon">🕒</span>
        <input class="sg-range" type="range" min="18" max="30" step="1" v-model.number="nightSlot"
          @input="onHourChange" />
        <code class="sg-clock">{{ displayHour }}</code>
      </label>
    </div>

    <!-- AR 姿态（借鉴 AR星座：陀螺仪朝向驱动视野投影，纯本地读取） -->
    <div class="sg-ar-row">
      <button
        class="sg-ar-btn"
        :class="{ active: arOn }"
        :aria-pressed="arOn"
        @click="toggleAR"
      >🧭 {{ arOn ? 'AR 姿态已开 · 点此关闭' : 'AR 姿态（跟随手机朝向）' }}</button>
      <span v-if="arOn && pose" class="sg-ar-pose" aria-live="polite">
        朝向 {{ pose.heading.toFixed(0) }}° {{ headingLabel(pose.heading) }} · 俯仰 {{ pose.pitch.toFixed(0) }}°
      </span>
      <span v-else-if="arOn" class="sg-ar-pose">{{ arMsg || '等待方向传感器…' }}</span>
      <span v-else-if="arMsg" class="sg-ar-warn">{{ arMsg }}</span>
    </div>

    <!-- 星图 SVG -->
    <div class="sg-stage" :class="{ 'ar-on': arOn && !!pose }">
      <svg :viewBox="`0 0 ${vw} ${vh}`" class="sg-svg" role="img" aria-label="可交互星座星图">
        <defs>
          <radialGradient id="skyCard" cx="50%" cy="42%" r="75%">
            <stop offset="0%" stop-color="rgba(30,24,60,0.55)" />
            <stop offset="100%" stop-color="rgba(10,10,24,0.85)" />
          </radialGradient>
        </defs>

        <circle :cx="cx" :cy="cy" :r="radius" fill="url(#skyCard)" stroke="rgba(148,163,184,0.28)" />
        <circle v-if="!arView" :cx="cx" :cy="cy" :r="radius * 0.5" fill="none" stroke="rgba(148,163,184,0.16)" stroke-dasharray="3 5" />

        <!-- AR 视野：视场圆 + 中心准星（视线指向） -->
        <g v-if="arView" class="sg-reticle" aria-hidden="true">
          <circle :cx="cx" :cy="cy" :r="radius" fill="none" stroke="rgba(138,180,255,0.4)" stroke-dasharray="4 6" />
          <line :x1="cx - 12" :y1="cy" :x2="cx + 12" :y2="cy" />
          <line :x1="cx" :y1="cy - 12" :x2="cx" :y2="cy + 12" />
          <circle :cx="cx" :cy="cy" :r="3" fill="none" />
        </g>

        <!-- 方位标记 -->
        <text v-for="d in cardinals" :key="d.label" :x="d.x" :y="d.y"
          class="sg-cardinal" text-anchor="middle">{{ d.label }}</text>

        <!-- 星座连线 -->
        <polyline
          v-for="(c, i) in groupedConstellations"
          :key="'line-' + c.constellation.id + i"
          :points="c.linePoints"
          class="sg-link" />
        <!-- 星座分组标签 -->
        <g v-for="c in groupedConstellations" :key="c.constellation.id"
          @mouseenter="hover = c.constellation" @mouseleave="hover = null">
          <!-- 星点 -->
          <circle
            v-for="s in c.visibleStars" :key="s.star.name"
            :cx="s.x" :cy="s.y" :r="s.size"
            :class="['sg-star', { dim: s.size < 1.6 }]" />
          <!-- 星名（亮星标注） -->
          <template v-for="s in c.visibleStars" :key="'t' + s.star.name">
            <text
              v-if="s.size > 2.5"
              :x="s.x" :y="s.y - s.size - 4"
              class="sg-star-label" text-anchor="middle">{{ s.star.name }}</text>
          </template>
        </g>
      </svg>

      <!-- 星座故事卡 -->
      <div v-if="hover" class="sg-card" :style="cardPos">
        <span class="sg-card-icon">{{ hover.icon }}</span>
        <div>
          <b>{{ hover.name }} <i>{{ hover.alias }}</i></b>
          <p>{{ hover.myth }}</p>
          <small>{{ hover.stars.length }} 颗亮星 · {{ hoverSeasonLabel(hover) }}</small>
        </div>
      </div>
    </div>

    <!-- 北斗时刻语 -->
    <p v-if="ladleNote" class="sg-ladle">🧭 {{ ladleNote }}</p>
  </section>
</template>

<script setup lang="ts">
import { ref, computed, onUnmounted } from 'vue'
import {
  seasonAtMonth,
  SEASONS,
  skyMapAt,
  starToViewCanvas,
  ladlePointSeason,
  useStargazingSpots,
} from '../modules/sky'
import type { SeasonKey, Constellation, ProjectedStar, ProjectedConstellation, SkyViewConfig } from '../modules/sky'
import { subscribeDevicePose, headingLabel, isOrientationSupported } from '../modules/safety/device-orientation'
import type { IDevicePose } from '../modules/safety'

const cx = 205
const cy = 205
const radius = 156
const vw = 410
const vh = 410

const today = new Date()
const season = ref<SeasonKey>(seasonAtMonth(today.getMonth()))
const nightSlot = ref(22) // 18..30（余数即小时）
const hover = ref<Constellation | null>(null)

const seasons = SEASONS

// INCR-511：观测地来源于观星地点库（选中即驱动投影，否则默认北京）
const { selectedSpot } = useStargazingSpots()

// AR 姿态（借鉴 AR星座「GPS + 陀螺仪朝向」）：手动开启，离场即移除监听，纯本地不落盘
const arOn = ref(false)
const pose = ref<IDevicePose | null>(null)
const arMsg = ref('')
let stopPose: (() => void) | null = null

const arView = computed<SkyViewConfig | undefined>(() =>
  arOn.value && pose.value
    ? { headingDeg: pose.value.heading, pitchDeg: pose.value.pitch, fovDeg: 90 }
    : undefined,
)

function stopAR(): void {
  if (stopPose) {
    stopPose()
    stopPose = null
  }
  arOn.value = false
  pose.value = null
}

function toggleAR(): void {
  if (arOn.value) {
    stopAR()
    return
  }
  if (!isOrientationSupported()) {
    arMsg.value = '本设备未暴露方向传感器（DeviceOrientation），暂无法开启 AR 姿态；全天地平星图仍可用'
    return
  }
  arMsg.value = ''
  arOn.value = true
  pose.value = null
  stopPose = subscribeDevicePose(p => {
    pose.value = p
  })
}

onUnmounted(stopAR)

const skyDate = computed<Date>(() => {
  const d = new Date()
  d.setHours(nightSlot.value % 24, 0, 0, 0)
  return d
})

const map = computed(() => skyMapAt(skyDate.value, {
  latDeg: selectedSpot.value ? selectedSpot.value.lat : 39.9,
  lngDeg: selectedSpot.value ? selectedSpot.value.lng : 116.4,
  cx, cy, radius,
  season: season.value,
  view: arView.value,
}))

const visibleStars = computed(() => map.value.visibleStars)

const displayHour = computed(() => {
  const h = nightSlot.value % 24
  return `${String(h).padStart(2, '0')}:00`
})

function onHourChange() {
  hover.value = null
}

const CARDINAL_AZ: Array<{ label: string; az: number }> = [
  { label: '北', az: 0 },
  { label: '东', az: 90 },
  { label: '南', az: 180 },
  { label: '西', az: 270 },
]

const cardinals = computed(() => {
  const view = arView.value
  if (view) {
    return CARDINAL_AZ.map(d => {
      const p = starToViewCanvas(0, d.az, view, cx, cy, radius)
      return { label: d.label, x: p.x, y: p.y, inView: p.inView }
    }).filter(d => d.inView)
  }
  const r = radius + 20
  return [
    { label: '北', x: cx, y: cy - r },
    { label: '东', x: cx + r, y: cy },
    { label: '南', x: cx, y: cy + r },
    { label: '西', x: cx - r, y: cy },
  ]
})

interface Grouped {
  constellation: ProjectedConstellation['constellation']
  visibleStars: ProjectedStar[]
  linePoints: string
}

const groupedConstellations = computed<Grouped[]>(() =>
  map.value.constellations.map(c => {
    const visible = c.stars.filter(s => s.visible)
    const linePoints = visible
      .map(s => `${round(s.x)},${round(s.y)}`)
      .join(' ')
    return { constellation: c.constellation, visibleStars: visible, linePoints }
  }),
)

const ladleNote = computed(() => {
  const major = map.value.constellations.find(c => c.constellation.id === 'ursa-major')
  const s = major?.stars.find(x => x.visible)
  if (!s) return ''
  return `${ladlePointSeason(s.altDeg)} · 本地恒星时 ${Math.round(map.value.lstDeg / 15)}h`
})

const cardPos = computed(() => {
  const x = (cx / vw) * 100
  return { left: `${x}%`, top: '4px' }
})

function round(v: number): string {
  return v.toFixed(1)
}

function hoverSeasonLabel(c: Constellation): string {
  const s = SEASONS.find(x => x.key === c.season)
  return s ? `${s.label} · 最佳` : '终年可见'
}
</script>

<style scoped>
.sg-panel {
  margin-top: var(--hf-s-xl); padding-top: var(--hf-s-lg); border-top: 1px dashed rgba(var(--hf-ink-gray-255-255-255-rgb), 0.14);
}
.sg-head { display: flex; align-items: baseline; justify-content: space-between; gap: var(--hf-s-sm); }
.sg-title { margin: 0; }
.sg-spot { margin: var(--hf-s-xs) 0 0; font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-azure-138-180-255-rgb)); opacity: 0.9; }
.sg-hint { margin: var(--hf-s-xs) 0 var(--hf-s-md); font-size: var(--hf-f-xs); opacity: 0.62; }
.sg-meta { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-azure-138-180-255-rgb)); opacity: 0.9; white-space: nowrap; }
.sg-toolbar { display: flex; align-items: center; gap: var(--hf-s-md); flex-wrap: wrap; margin-bottom: var(--hf-s-md); }
.sg-ar-row { display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap; margin-bottom: var(--hf-s-md); }
.sg-ar-btn {
  padding: var(--hf-s-xs) var(--hf-s-sm); font-size: var(--hf-f-xs); border-radius: var(--hf-r-pill);
  border: 1px solid rgba(148, 163, 184, 0.3); background: var(--bg-surface); color: inherit; cursor: pointer;
  transition: all calc(var(--hf-motion-sm) + 10ms);
}
.sg-ar-btn.active { border-color: rgb(var(--hf-ink-azure-138-180-255-rgb)); color: rgb(var(--hf-ink-azure-138-180-255-rgb)); background: rgba(138, 180, 255, 0.12); }
.sg-ar-pose { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-azure-138-180-255-rgb)); }
.sg-ar-warn { font-size: var(--hf-f-xs); color: var(--hf-ink-warn, #fbbf24); }
.sg-reticle line { stroke: rgba(138, 180, 255, 0.55); stroke-width: 1; }
.sg-reticle circle { stroke: rgba(138, 180, 255, 0.55); stroke-width: 1; }
.sg-seasons { display: flex; gap: var(--hf-s-sm); }
.sg-season {
  display: inline-flex; align-items: center; gap: var(--hf-s-xxs); padding: var(--hf-s-xs) var(--hf-s-sm); font-size: var(--hf-f-xs);
  border: 1px solid rgba(148, 163, 184, 0.25); border-radius: var(--hf-r-pill); background: var(--bg-surface);
  color: inherit; cursor: pointer; transition: all calc(var(--hf-motion-sm) + 10ms);
}
.sg-season.active { border-color: rgb(var(--hf-ink-azure-138-180-255-rgb)); color: rgb(var(--hf-ink-azure-138-180-255-rgb)); background: rgba(138, 180, 255, 0.12); }
.sg-time { display: inline-flex; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); }
.sg-range { width: 130px; accent-color: rgb(var(--hf-ink-azure-138-180-255-rgb)); }
.sg-clock { font-size: var(--hf-f-sm); color: rgb(var(--hf-ink-azure-138-180-255-rgb)); letter-spacing: 0.5px; }
.sg-stage { position: relative; max-width: 430px; }
.sg-svg { width: 100%; height: auto; display: block; }
.sg-cardinal { font-size: var(--hf-f-xs); fill: rgba(226, 232, 240, 0.5); }
.sg-link { fill: none; stroke: rgba(138, 180, 255, 0.5); stroke-width: 1; }
.sg-star { fill: #eaf0ff; stroke: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.25); stroke-width: 0.4; filter: drop-shadow(0 0 2px rgba(160, 190, 255, 0.5)); cursor: pointer; }
.sg-star.dim { opacity: 0.62; }
.sg-star-label { font-size: var(--hf-f-micro); fill: rgba(200, 214, 240, 0.75); pointer-events: none; }
.sg-ladle { margin: var(--hf-s-md) 0 var(--hf-s-xs); font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-azure-138-180-255-rgb)); opacity: 0.9; }
.sg-card {
  position: absolute; transform: translateX(-14px); z-index: calc(var(--hf-z-raised) + 4);
  display: flex; gap: var(--hf-s-sm); max-width: 300px; padding: var(--hf-s-sm) var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), .4); border-radius: var(--hf-r-md);
  background: rgba(14, 18, 34, 0.92); box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
}
.sg-card-icon { font-size: var(--hf-icon-md); }
.sg-card b { font-size: var(--hf-f-sm); }
.sg-card b i { font-style: normal; font-weight: var(--hf-fw-regular); opacity: 0.6; font-size: var(--hf-f-xs); margin-left: var(--hf-s-xs); }
.sg-card p { margin: var(--hf-s-xs) 0; font-size: var(--hf-f-xs); line-height: 1.5; opacity: 0.85; }
.sg-card small { font-size: var(--hf-f-xs); opacity: 0.6; }
/* W2 time-corridor 浅底：亮蓝 #8ab4ff 压浅底 1.76 → 深蓝保语义 */
[data-bg="light"] .sg-meta,
[data-bg="light"] .sg-season.active { color: #1a4fb0; }
</style>
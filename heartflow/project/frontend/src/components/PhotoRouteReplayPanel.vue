<template>
  <div class="rt" data-test="rt-panel">
    <label class="rt-toggle">
      <input type="checkbox" data-test="rt-toggle" :checked="settings.enabled" @change="onToggle" />
      地图轨迹回放（默认关 · 纯本地）
    </label>

    <p v-if="!settings.enabled" class="rt-hint" data-test="rt-hint">
      默认关闭。开启前不产生任何轨迹派生结果，也不写入本功能配置。
    </p>

    <template v-else>
      <p class="rt-hint" data-test="rt-hint">
        按时间顺序串起有坐标的照片点位；拖动时间轴逐日查看，不自动播放、无定时器、零网络。
      </p>

      <div v-if="!points.length" class="rt-hint" data-test="rt-empty">数据不足：至少需要 1 个带有效坐标的地点。</div>

      <template v-else>
        <div class="rt-section">
          <span class="rt-label">时间轴（{{ currentIndex + 1 }} / {{ points.length }}）</span>
          <input type="range" min="0" :max="points.length - 1" step="1" data-test="rt-timeline"
            :value="currentIndex" @change="onTimeline(($event.target as HTMLInputElement).value)" />
          <span class="rt-current-date">{{ points[currentIndex]?.date }}</span>
        </div>

        <svg class="rt-svg" data-test="rt-svg" viewBox="0 0 1000 600" preserveAspectRatio="xMidYMid meet">
          <line v-for="(seg, i) in segments" :key="`l${i}`" class="rt-leg"
            :class="{ active: i < currentIndex }" :data-test="`rt-leg-${i}`"
            :x1="seg.x1" :y1="seg.y1" :x2="seg.x2" :y2="seg.y2" />
          <g v-for="(node, i) in nodes" :key="`n${i}`" :data-test="`rt-node-${i}`"
            :class="{ active: i === currentIndex }">
            <circle :cx="node.x" :cy="node.y" :r="i === currentIndex ? 18 : 12" />
            <text :x="node.x" :y="node.y - 24" text-anchor="middle">{{ i + 1 }}</text>
            <text class="rt-node-name" :x="node.x" :y="node.y + 34" text-anchor="middle">{{ node.name }}</text>
          </g>
          <circle v-if="nodes[currentIndex]" class="rt-current"
            data-test="rt-current" :cx="nodes[currentIndex].x" :cy="nodes[currentIndex].y" r="24" />
        </svg>

        <div class="rt-summary" data-test="rt-summary">
          <p><span class="rt-label">去过地点</span><span data-test="rt-stops">{{ summary.stops.join(' → ') || '—' }}</span></p>
          <p><span class="rt-label">起止日期</span><span data-test="rt-range">{{ summary.startDate }} ~ {{ summary.endDate }}</span></p>
          <p><span class="rt-label">跨度天数</span><span data-test="rt-span">{{ summary.spanDays }} 天</span></p>
          <p><span class="rt-label">轨迹照片</span><span data-test="rt-photos">{{ summary.photoCount }} 张</span></p>
          <p><span class="rt-label">总距离</span><span data-test="rt-distance">{{ summary.totalDistanceKm.toFixed(2) }} km</span></p>
          <div data-test="rt-stay">
            <span class="rt-label">每日停留</span>
            <div v-for="(days, name) in summary.stayDays" :key="name" class="rt-stay-row">
              {{ name }} · {{ days }} 天
            </div>
          </div>
        </div>
      </template>

      <p v-if="error" class="rt-error" data-test="rt-error">{{ error }}</p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { trackStorage } from '../engine/storage'
import type { PhotoEntry } from '../modules/anchor/photo-diary'
import { useMap } from '../modules/map/map'
import {
  buildRouteSummary,
  buildRouteTimeline,
  routePointAtDay,
  type RouteEntry,
} from '../modules/anchor/photo-route-replay'
import {
  loadRouteReplayConfig,
  setRouteReplayEnabled,
  setRouteReplaySelectedDate,
} from '../modules/anchor/photo-route-replay-store'

const props = defineProps<{ entries: PhotoEntry[] }>()
const { places, load: loadPlaces } = useMap()
onMounted(() => { loadPlaces() })

const settings = computed(() => { trackStorage(); return loadRouteReplayConfig() })
const error = ref('')

const points = computed(() => {
  trackStorage() // 地点表写在独立 KV，变化时重算
  const entries: RouteEntry[] = (props.entries ?? []).map(e => ({
    date: e.date, locationId: e.locationId, locationName: e.locationName,
    latlng: e.latlng, images: e.images,
  }))
  return buildRouteTimeline(entries, places.value.map(p => ({
    id: p.id, name: p.name, city: p.city, lat: p.lat, lng: p.lng,
  })))
})
const summary = computed(() => buildRouteSummary(points.value))

const currentIndex = computed(() => {
  if (!points.value.length) return 0
  const hit = routePointAtDay(points.value, settings.value.selectedDate)
  if (!hit) return 0
  const i = points.value.findIndex(p => p.date === hit.date)
  return i >= 0 ? i : 0
})

/** 等距线性投影到 1000×600 画布，退化维度落在中线；纯几何、无外部地图服务 */
const nodes = computed(() => {
  const list = points.value
  if (!list.length) return [] as Array<{ x: number; y: number; name: string }>
  const lngs = list.map(p => p.lng)
  const lats = list.map(p => p.lat)
  const minLng = Math.min(...lngs)
  const maxLng = Math.max(...lngs)
  const minLat = Math.min(...lats)
  const maxLat = Math.max(...lats)
  const spanLng = maxLng - minLng || 1
  const spanLat = maxLat - minLat || 1
  return list.map(p => ({
    x: Math.round(80 + ((p.lng - minLng) / spanLng) * 840),
    y: Math.round(500 - ((p.lat - minLat) / spanLat) * 400),
    name: p.name,
  }))
})
const segments = computed(() => nodes.value.slice(1).map((n, i) => ({
  x1: nodes.value[i].x, y1: nodes.value[i].y, x2: n.x, y2: n.y,
})))

function onToggle(e: Event): void {
  setRouteReplayEnabled((e.target as HTMLInputElement).checked)
  error.value = ''
}
function onTimeline(raw: string): void {
  const i = Number(raw)
  const p = points.value[i]
  if (!p) { error.value = '时间轴定位失败'; return }
  error.value = ''
  setRouteReplaySelectedDate(p.date)
}
</script>

<style scoped>
.rt { margin-bottom: var(--hf-s-md); }
.rt-toggle { font-size: var(--hf-f-sm); color: rgb(var(--hf-ink-azure-220-228-240-rgb)); cursor: pointer; }
.rt-hint { font-size: var(--hf-f-xs); color: var(--text-secondary, #8a97ad); margin: 4px 0; }
.rt-section { margin-top: var(--hf-s-sm); display: flex; flex-direction: column; gap: 4px; }
.rt-label { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-azure-170-182-201-rgb)); }
.rt-current-date { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-azure-220-228-240-rgb)); }
.rt-svg { width: 100%; height: 240px; margin: var(--hf-s-sm) 0; background: rgba(8, 10, 14, 0.45); border-radius: var(--hf-r-md); }
.rt-svg circle { fill: rgba(120, 150, 200, 0.35); stroke: rgb(var(--hf-ink-azure-138-151-173-rgb)); stroke-width: 2; }
.rt-svg g.active circle { fill: rgba(120, 180, 240, 0.75); stroke: rgb(var(--hf-ink-azure-220-228-240-rgb)); }
.rt-svg text { fill: rgb(var(--hf-ink-azure-220-228-240-rgb)); font-size: 20px; }
.rt-svg .rt-node-name { font-size: 16px; fill: rgb(var(--hf-ink-azure-170-182-201-rgb)); }
.rt-svg .rt-current { fill: none; stroke: #8fd3a0; stroke-width: 3; }
.rt-svg .rt-leg { stroke: rgba(140, 160, 190, 0.35); stroke-width: 3; }
.rt-svg .rt-leg.active { stroke: #8fd3a0; }
.rt-summary { display: flex; flex-direction: column; gap: 4px; font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-azure-220-228-240-rgb)); }
.rt-summary p { display: flex; gap: var(--hf-s-sm); margin: 0; }
.rt-stay-row { color: rgb(var(--hf-ink-azure-170-182-201-rgb)); }
.rt-error { font-size: var(--hf-f-xs); color: #e08a8a; margin: 4px 0; }
</style>

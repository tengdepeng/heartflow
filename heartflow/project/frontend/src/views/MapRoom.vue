<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance mr">
    <div data-enter class="mr-ambient">
      <div class="mr-glow-left" />
      <div class="mr-glow-right" />
    </div>

    <RoomLayout title="地图室" kicker="你的足迹 · 所有去过的地方" size="hero" data-enter>
      <template #meta>
        <div class="mr-overview">
          <article class="ov-card">
            <span class="ov-label">地点</span>
            <strong class="ov-value">{{ places.length }}</strong>
          </article>
          <article class="ov-card">
            <span class="ov-label">城市</span>
            <strong class="ov-value">{{ uniqueCities }}</strong>
          </article>
          <article class="ov-card">
            <span class="ov-label">到访次</span>
            <strong class="ov-value">{{ totalVisits }}</strong>
          </article>
          <article class="ov-card">
            <span class="ov-label">已定位</span>
            <strong class="ov-value">{{ locatedCount }}</strong>
          </article>
        </div>
      </template>

    <!-- 足迹星图（本地坐标绘制，无外部瓦片） -->
    <section data-enter class="mr-section">
      <h3 class="section-title">足迹星图 · 本地坐标绘制</h3>
      <div class="map-wrap">
        <svg class="mr-map" viewBox="0 0 360 180" preserveAspectRatio="xMidYMid meet" @click="focusedId = ''">
          <rect x="0" y="0" width="360" height="180" class="map-bg" />
          <g class="graticule">
            <line v-for="x in lngLines" :key="'v' + x" :x1="x" y1="0" :x2="x" y2="180" :class="{ eq: x === 180 }" />
            <line v-for="y in latLines" :key="'h' + y" :x1="0" :y1="y" x2="360" :y2="y" :class="{ eq: y === 90 }" />
          </g>
          <polyline v-if="plotted.length > 1" class="map-journey" :points="journeyPoints" />
          <g v-for="p in plotted" :key="p.id" class="map-point" role="button" tabindex="0" :aria-label="`查看地点 ${p.name}${p.city ? '，' + p.city : ''}`" @click.stop="focusPlace(p.id)" @keydown.enter.prevent="focusPlace(p.id)" @keydown.space.prevent="focusPlace(p.id)">
            <circle :cx="ptX(p)" :cy="ptY(p)" :r="2 + Math.sqrt(p.visitCount)" :fill="typeColor(p.type)" :class="{ focused: p.id === focusedId }">
              <title>{{ p.name }} · {{ p.city }}{{ p.visitCount > 1 ? ' · ' + p.visitCount + '次' : '' }}</title>
            </circle>
          </g>
        </svg>
      </div>
      <p class="map-hint" v-if="!plotted.length">添加带城市（或经纬度）的地点后，将在此自动落点。</p>
      <p class="map-hint" v-else>共 {{ plotted.length }} 个地点已定位 · 点击圆点可在下方展开</p>
    </section>

    <!-- 城市热度榜 -->
    <section data-enter class="mr-section">
      <h3 class="section-title">城市热度榜</h3>
      <div class="heatmap-grid">
        <div v-for="city in topCities" :key="city.name" class="heat-cell" :style="{ background: city.color, opacity: 0.3 + city.pct * 0.7 }" :title="`${city.name} ${city.count}次`">
          <span class="heat-city">{{ city.name }}</span>
          <span class="heat-count">{{ city.count }}</span>
        </div>
      </div>
    </section>

    <!-- 添加地点 -->
    <section data-enter class="mr-section">
      <h3 class="section-title">记录地点</h3>
      <div class="add-row">
        <input v-model="form.name" placeholder="地点名称" aria-label="地点名称" class="mr-input" />
        <input v-model="form.city" placeholder="城市（可联想）" aria-label="城市" class="mr-input" list="cityList" />
        <select v-model="form.type" aria-label="地点类型" class="mr-select">
          <option value="city">🏙 城市</option><option value="nature">🏔 自然</option>
          <option value="coast">🏖 海岸</option><option value="cultural">🏛 人文</option>
          <option value="abroad">✈ 境外</option>
        </select>
        <input v-model.number="form.lng" type="number" step="0.01" placeholder="经度" aria-label="经度" class="mr-input mr-coord" />
        <input v-model.number="form.lat" type="number" step="0.01" placeholder="纬度" aria-label="纬度" class="mr-input mr-coord" />
        <button type="button" aria-label="添加地点" @click="addPlace" class="mr-btn" :disabled="!form.name">+</button>
      </div>
      <textarea v-model="form.note" placeholder="备注（选填）" aria-label="地点备注（选填）" class="mr-input mr-note" rows="2"></textarea>
      <datalist id="cityList">
        <option v-for="c in cityNames" :key="c" :value="c" />
      </datalist>
      <div class="coord-fill" data-testid="map-coord-fill">
        <div class="coord-fill-row">
          <button type="button" class="mr-btn" data-testid="map-fill-coords-btn" :disabled="!unlocatedCount && !ignoredPlaces.length" @click="previewCoordFill">
            批量补全坐标<span v-if="unlocatedCount">（{{ unlocatedCount }}）</span>
          </button>
          <span class="coord-fill-hint">按城市名离线匹配 · 已有坐标不会被覆盖</span>
        </div>
        <div v-if="coordPreviewOpen" class="coord-fill-preview" data-testid="map-fill-coords-preview">
          <p class="coord-fill-summary">可补全 {{ coordPlan.matched.length }} 个 · 待手填 {{ coordPlan.unmatched.length }} 个 · 已有坐标 {{ coordPlan.located }} 个</p>
          <ul v-if="coordPlan.matched.length" class="coord-fill-list">
            <li v-for="m in coordPlan.matched" :key="m.id">{{ m.name }} · {{ m.city || '地点名' }} → {{ m.lng.toFixed(2) }}, {{ m.lat.toFixed(2) }}</li>
          </ul>
          <ul v-if="coordPlan.unmatched.length" class="coord-fill-list coord-fill-unmatched-list" data-testid="map-fill-unmatched-list">
            <li v-for="u in coordPlan.unmatched" :key="u.id">
              <span>未能匹配：{{ u.name }} · {{ u.city || '地点名' }}</span>
              <button type="button" class="coord-fill-mini" :data-testid="'map-fill-ignore-' + u.id" @click="ignoreCoord(u.id)">不再提示</button>
            </li>
          </ul>
          <p v-if="ignoredPlaces.length" class="coord-fill-ignored" data-testid="map-fill-ignored">
            <span>已忽略 {{ ignoredPlaces.length }} 个（不参与补全）：</span>
            <button v-for="ip in ignoredPlaces" :key="ip.id" type="button" class="coord-fill-mini" :data-testid="'map-fill-unignore-' + ip.id" @click="unignoreCoord(ip.id)">{{ ip.name }} · 恢复提示</button>
          </p>
          <div class="coord-fill-actions">
            <button type="button" class="mr-btn" data-testid="map-fill-coords-confirm" :disabled="!coordPlan.matched.length" @click="confirmCoordFill">确认补全</button>
            <button type="button" class="mr-btn" @click="cancelCoordFill">取消</button>
          </div>
        </div>
      </div>
    </section>

    <!-- 地点列表 -->
    <section data-enter class="mr-section">
      <h3 class="section-title">地点记录</h3>
      <div class="filter-row">
        <select v-model="typeFilter" aria-label="按地点类型筛选" class="mr-select">
          <option value="">全部类型</option>
          <option value="city">🏙 城市</option><option value="nature">🏔 自然</option>
          <option value="coast">🏖 海岸</option><option value="cultural">🏛 人文</option>
          <option value="abroad">✈ 境外</option>
        </select>
        <input v-model="searchQ" placeholder="搜索地点…" aria-label="搜索地点" class="mr-input" />
      </div>
      <div class="place-list" v-if="filteredPlaces.length">
        <article v-for="p in filteredPlaces" :key="p.id" class="place-card hf-press hf-lift" :class="{ expanded: p._expanded, focused: p.id === focusedId }">
          <div class="place-card-header">
            <button type="button" class="place-toggle" :aria-expanded="!!p._expanded" :aria-label="'展开或收起地点 ' + p.name" @click.stop="p._expanded = !p._expanded">
              <span class="place-icon">{{ typeIcon(p.type) }}</span>
              <div class="place-info">
                <span class="place-name">{{ p.name }}</span>
                <span class="place-city">{{ p.city }}{{ p.visitCount > 1 ? ` · ${p.visitCount}次` : '' }}{{ isLocated(p) ? ' · 📍' : '' }}</span>
              </div>
            </button>
            <span class="place-date">{{ fmt(p.at) }}</span>
            <button v-if="p._expanded && editingId !== p.id" class="mr-btn mr-edit" @click.stop="startEdit(p)">编辑</button>
            <button aria-label="删除地点" class="mr-del" @click.stop="removePlace(p.id)"><UiIcon name="close" /></button>
          </div>
          <div v-if="p._expanded && editingId !== p.id && p.note" class="place-detail"><p>{{ p.note }}</p></div>
          <div v-if="p._expanded && editingId !== p.id && journalsAt(p.id).length" class="place-journals">
            <div class="pj-title">此地的手札 · {{ journalsAt(p.id).length }}</div>
            <button v-for="j in journalsAt(p.id)" :key="j.anchorId" type="button" class="pj-item" @click.stop="goJournal(j.anchorId)">
              <span class="pj-date">{{ journalDateKey(j.createdAt) }}</span>
              <span class="pj-excerpt">{{ (j.content || '（空手札）').slice(0, 40) }}</span>
              <span class="pj-go">→</span>
            </button>
          </div>
          <div v-if="p._expanded && editingId === p.id" class="edit-form" @click.stop>
            <input v-model="editForm.name" placeholder="编辑名称" aria-label="编辑地点名称" class="mr-input" />
            <input v-model="editForm.city" placeholder="编辑城市" aria-label="编辑城市" class="mr-input" list="cityList" />
            <select v-model="editForm.type" aria-label="编辑地点类型" class="mr-select">
              <option value="city">🏙 城市</option><option value="nature">🏔 自然</option>
              <option value="coast">🏖 海岸</option><option value="cultural">🏛 人文</option>
              <option value="abroad">✈ 境外</option>
            </select>
            <textarea v-model="editForm.note" placeholder="编辑备注" aria-label="编辑地点备注" class="mr-input mr-note" rows="2"></textarea>
            <input v-model.number="editForm.lng" type="number" step="0.01" placeholder="编辑经度" aria-label="编辑经度" class="mr-input mr-coord" />
            <input v-model.number="editForm.lat" type="number" step="0.01" placeholder="编辑纬度" aria-label="编辑纬度" class="mr-input mr-coord" />
            <div class="edit-actions">
              <button class="mr-btn" @click="saveEdit(p.id)">保存</button>
              <button class="mr-btn" @click="cancelEdit">取消</button>
            </div>
          </div>
        </article>
      </div>
      <EmptyState v-else title="还没有记录地点" :glow="false" cta-label="" />
    </section>

    <!-- 人生节点时间线 -->
    <section data-enter class="mr-section">
      <h3 class="section-title">人生节点</h3>
      <div class="node-list" v-if="lifeNodes.length">
        <div v-for="n in lifeNodes" :key="n.id" class="node-card hf-press hf-lift" :style="{ borderLeftColor: n.color }">
          <span class="node-year">{{ n.year }}</span>
          <div class="node-body">
            <strong>{{ n.text }}</strong>
            <p v-if="n.detail">{{ n.detail }}</p>
          </div>
          <button aria-label="删除节点" class="mr-del" @click.stop="removeNode(n.id)"><UiIcon name="close" /></button>
        </div>
        <div class="add-row" style="margin-top:var(--hf-s-sm)">
          <input v-model="nodeForm.year" placeholder="年份" aria-label="人生节点年份" class="mr-input" style="width:60px" />
          <input v-model="nodeForm.text" placeholder="事件" aria-label="人生节点事件" class="mr-input" />
          <button aria-label="添加节点" @click="addNode" class="mr-btn" :disabled="!nodeForm.year || !nodeForm.text">+</button>
        </div>
      </div>
      <div v-else class="empty-hint">
        <EmptyState title="标记人生中重要的迁居、远行或转折" :glow="false" cta-label="" />
        <div class="add-row" style="margin-top:var(--hf-s-sm)">
          <input v-model="nodeForm.year" placeholder="年份" aria-label="人生节点年份" class="mr-input" style="width:60px" />
          <input v-model="nodeForm.text" placeholder="事件" aria-label="人生节点事件" class="mr-input" />
          <button aria-label="添加节点" @click="addNode" class="mr-btn" :disabled="!nodeForm.year || !nodeForm.text">+</button>
        </div>
      </div>
    </section>

    <!-- 足迹志 -->
    <FootprintPanel />

    <!-- 旅程档案（journey 引擎：足迹聚类/统计/跨度，INCR-58 设计，INCR-195 恢复挂载） -->
    <JourneyArchivePanel :records="records" />

    <!-- 观星指数 -->
    <ObservingPanel />

    <!-- 足迹分析 -->
    <TravelAnalyticsPanel :places="places" />

    <!-- 空间格局 -->
    <SpatialPatternPanel :places="places" />

    <!-- 环球投影 -->
    <GeoProjectionPanel :places="places" />

    <!-- 3D 地球：环球立体标记（INCR-299 补挂载孤儿组件 Globe3D：WebGL 三维地球 + 经纬度地点立体标记，薄委托化 places 注入，与环球投影(2D 正射) 形成 2D/3D 互补；无 WebGL 环境优雅降级） -->
    <section data-enter class="mr-section">
      <h3 class="section-title">3D 地球 · 环球立体标记</h3>
      <Globe3D :places="globePlaces" />
    </section>

    <!-- 相关房间 -->
    <section data-enter class="mr-section mr-related">
      <h3 class="section-title">相关房间</h3>
      <div class="related-row">
        <button class="mr-btn" @click="goRoom('/timeline')">时间线枢纽</button>
        <button class="mr-btn" @click="goRoom('/capsule')">时光胶囊</button>
        <button class="mr-btn" @click="goRoom('/star-map')">知识星图</button>
      </div>
    </section>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '../components/ui/UiIcon.vue'
import { ref, reactive, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { useViewEntrance } from '../composables/useViewEntrance'
// R5: AR 悬浮标注球 —— 地图室激活时显示透明 80x80 小球窗悬浮
import { showARBubble, hideARBubble } from '../composables/useARBubble'
import RoomLayout from '../components/RoomLayout.vue'
import { useMap, CITY_COORDS, planCoordFill, applyCoordFill, useCoordIgnore } from '../modules/map'
import type { Place } from '../modules/map'
import { useFootprint } from '../modules/footprint'
import { useAnchorJournals, journalDateKey } from '../modules/anchor/anchor-journals'
import type { AnchorJournal } from '../modules/anchor/anchor-journals'
import FootprintPanel from '../components/FootprintPanel.vue'
import JourneyArchivePanel from '../components/JourneyArchivePanel.vue'
import ObservingPanel from '../components/ObservingPanel.vue'
import TravelAnalyticsPanel from '../components/TravelAnalyticsPanel.vue'
import SpatialPatternPanel from '../components/SpatialPatternPanel.vue'
import GeoProjectionPanel from '../components/GeoProjectionPanel.vue'
import Globe3D from '../components/Globe3D.vue'
import EmptyState from '../components/EmptyState.vue'

const { entranceRef, entranceClass } = useViewEntrance()
const router = useRouter()
function goRoom(path: string) { router.push(path) }
const { places, lifeNodes, load, save, loadNodes, saveNodes } = useMap()
const { records } = useFootprint()
// G1：地图 × 手札联动——按地点聚合关联手札
const anchorJournals = useAnchorJournals()
function journalsAt(placeId: string): AnchorJournal[] {
  return anchorJournals.items.value.filter(j => j.locationId === placeId)
}
function goJournal(anchorId: string) {
  router.push({ path: '/anchor', query: { journal: anchorId } })
}

const cityNames = Object.keys(CITY_COORDS)

interface MapForm { name: string; city: string; type: string; note: string; lng: number | null; lat: number | null }
const form = reactive<MapForm>({ name: '', city: '', type: 'city', note: '', lng: null, lat: null })
const editForm = reactive<MapForm>({ name: '', city: '', type: 'city', note: '', lng: null, lat: null })
const editingId = ref('')
const nodeForm = reactive({ year: '', text: '', detail: '' })
const typeFilter = ref('')
const searchQ = ref('')
const focusedId = ref('')

const typeIcons: Record<string, string> = { city: '🏙', nature: '🏔', coast: '🏖', cultural: '🏛', abroad: '✈' }
function typeIcon(t: string) { return typeIcons[t] || '📍' }
const typeColors: Record<string, string> = { city: '#6b9fc4', nature: '#5ab8a0', coast: '#6b9fc4', cultural: '#d4a574', abroad: '#a07c8c' }
function typeColor(t: string) { return typeColors[t] || '#c4956a' }

const uniqueCities = computed(() => new Set(places.value.map(p => p.city).filter(Boolean)).size)
const totalVisits = computed(() => places.value.reduce((s, p) => s + p.visitCount, 0))
const locatedCount = computed(() => places.value.filter(p => isFinite(p.lng ?? NaN) && isFinite(p.lat ?? NaN)).length)
const plotted = computed(() => places.value.filter(p => isFinite(p.lng ?? NaN) && isFinite(p.lat ?? NaN)))

// 批量补全坐标：先预览、再确认；已有坐标永不覆盖，全程本地匹配
// 「不再提示」只记地点 id 到独立 KV，不改地点实体，可随时恢复
const { ignoredIds, load: loadCoordIgnore, add: addCoordIgnore, remove: removeCoordIgnore } = useCoordIgnore()
const coordPreviewOpen = ref(false)
const coordPlan = computed(() => planCoordFill(places.value, ignoredIds.value))
const ignoredPlaces = computed(() => places.value.filter(p => ignoredIds.value.includes(p.id)))
const unlocatedCount = computed(() => coordPlan.value.matched.length + coordPlan.value.unmatched.length)
function previewCoordFill() { coordPreviewOpen.value = true }
function confirmCoordFill() {
  if (!coordPlan.value.matched.length) return
  places.value = applyCoordFill(places.value, coordPlan.value)
  save()
  coordPreviewOpen.value = false
}
function cancelCoordFill() { coordPreviewOpen.value = false }
function ignoreCoord(id: string) { addCoordIgnore(id) }
function unignoreCoord(id: string) { removeCoordIgnore(id) }

// INCR-299：喂给 Globe3D 的已定位地点（仅带经纬度的点可立体标记）
const globePlaces = computed(() =>
  plotted.value.map(p => ({
    id: p.id,
    name: p.name,
    city: p.city,
    lng: p.lng as number,
    lat: p.lat as number,
    type: p.type,
    visitCount: p.visitCount,
  })),
)

const topCities = computed(() => {
  const map = new Map<string, number>()
  places.value.forEach(p => {
    const c = p.city || p.name
    map.set(c, (map.get(c) || 0) + p.visitCount)
  })
  const max = Math.max(...map.values(), 1)
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([name, count]) => ({ name, count, pct: count / max, color: pickColor(name) }))
})

function pickColor(s: string) {
  const colors = ['#d4a574', '#5ab8a0', '#6b9fc4', '#f0c040', '#a07c8c', '#c4956a', '#e8c8a8', '#7a9a8a']
  const hash = s.split('').reduce((a, c) => a + c.charCodeAt(0), 0)
  return colors[hash % colors.length]
}

const filteredPlaces = computed(() => {
  return places.value.filter(p => {
    if (typeFilter.value && p.type !== typeFilter.value) return false
    if (searchQ.value && !p.name.includes(searchQ.value) && !p.city.includes(searchQ.value)) return false
    return true
  })
})

// ---- 本地坐标星图 ----
function isFiniteCoord(v: number | undefined): v is number { return typeof v === 'number' && isFinite(v) }
function isLocated(p: Place) { return isFiniteCoord(p.lng) && isFiniteCoord(p.lat) }
function projX(lng: number) { return lng + 180 }
function projY(lat: number) { return 90 - lat }
function ptX(p: Place) { return projX(p.lng as number) }
function ptY(p: Place) { return projY(p.lat as number) }

const lngLines = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330, 360]
const latLines = [0, 30, 60, 90, 120, 150, 180]
const journeyPoints = computed(() =>
  plotted.value.slice().sort((a, b) => a.at.localeCompare(b.at))
    .map(p => `${projX(p.lng as number)} ${projY(p.lat as number)}`).join(' '),
)

function toNum(v: unknown): number | undefined {
  if (v === null || v === undefined) return undefined
  const s = String(v).trim()
  if (s === '') return undefined
  const n = Number(s)
  return isFinite(n) ? n : undefined
}

function addPlace() {
  if (!form.name.trim()) return
  const city = form.city.trim()
  const known = CITY_COORDS[city]
  const lng = toNum(form.lng) ?? known?.lng
  const lat = toNum(form.lat) ?? known?.lat
  const place: Place = {
    id: `pl${Date.now()}${Math.random().toString(36).slice(2, 4)}`,
    name: form.name.trim(),
    city,
    type: form.type,
    note: form.note.trim(),
    visitCount: 1,
    at: new Date().toISOString(),
    _expanded: false,
  }
  if (isFiniteCoord(lng)) place.lng = lng
  if (isFiniteCoord(lat)) place.lat = lat
  places.value.unshift(place)
  save()
  form.name = ''; form.city = ''; form.type = 'city'; form.note = ''; form.lng = null; form.lat = null
}

function removePlace(id: string) { places.value = places.value.filter(p => p.id !== id); save() }

function startEdit(p: Place) {
  editingId.value = p.id
  editForm.name = p.name
  editForm.city = p.city
  editForm.type = p.type
  editForm.note = p.note || ''
  editForm.lng = p.lng ?? null
  editForm.lat = p.lat ?? null
}

function cancelEdit() { editingId.value = '' }

function saveEdit(id: string) {
  const p = places.value.find(x => x.id === id)
  if (!p || !editForm.name.trim()) return
  const city = editForm.city.trim()
  const known = CITY_COORDS[city]
  const lng = toNum(editForm.lng) ?? known?.lng
  const lat = toNum(editForm.lat) ?? known?.lat
  // 原地修改，保留 id / visitCount / at / _expanded
  p.name = editForm.name.trim()
  p.city = city
  p.type = editForm.type
  p.note = editForm.note.trim()
  if (isFiniteCoord(lng)) p.lng = lng
  else delete p.lng
  if (isFiniteCoord(lat)) p.lat = lat
  else delete p.lat
  editingId.value = ''
  save()
}

function focusPlace(id: string) {
  focusedId.value = id
  const p = places.value.find(x => x.id === id)
  if (p) p._expanded = true
}

function addNode() {
  if (!nodeForm.year.trim() || !nodeForm.text.trim()) return
  lifeNodes.value.unshift({
    id: `ln${Date.now()}`,
    year: nodeForm.year.trim(),
    text: nodeForm.text.trim(),
    detail: nodeForm.detail.trim(),
    color: pickColor(nodeForm.text),
    at: new Date().toISOString(),
  })
  saveNodes()
  nodeForm.year = ''; nodeForm.text = ''; nodeForm.detail = ''
}

function removeNode(id: string) { lifeNodes.value = lifeNodes.value.filter(n => n.id !== id); saveNodes() }

function fmt(iso: string) {
  const d = new Date(iso); const diff = Date.now() - d.getTime()
  if (diff < 60000) return '刚刚'
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`
  return `${d.getMonth() + 1}/${d.getDate()}`
}

onMounted(() => {
  load()
  loadNodes()
  loadCoordIgnore()
  anchorJournals.load()
  // R5: 进入地图室时激活 AR 悬浮标注球（透明 80x80 小窗悬浮 + 点击穿透）
  void showARBubble()
})
onBeforeUnmount(() => {
  // R5: 离开地图室时收起标注球
  void hideARBubble()
})
</script>

<style scoped>
/* ============================================================
   容器 & 氛围
   ============================================================ */
.mr {
  max-width: 560px;
  margin: 0 auto;
  position: relative;
  z-index: var(--hf-z-raised);
}

/* 桌面宽屏试点：窄屏保持 560px 原值，仅宽屏放宽 */
@media (min-width: 1024px) {
  .mr { max-width: var(--hf-content-width-wide, 860px); }
}
.mr-ambient {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: var(--hf-z-base);
}
.mr-glow-left {
  position: absolute;
  top: 0;
  left: -5%;
  width: 35%;
  height: 55%;
  background: radial-gradient(ellipse at 30% 20%, rgba(var(--accent-rgb), 0.04), transparent 60%);
}
.mr-glow-right {
  position: absolute;
  bottom: 0;
  right: -5%;
  width: 40%;
  height: 45%;
  background: radial-gradient(ellipse at 70% 80%, rgba(90, 184, 160, 0.03), transparent 60%);
}

.mr-overview {
  width: 100%;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-xs);
}
.ov-card {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  text-align: center;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}
.ov-card:hover {
  background: rgba(var(--bg-card-hover-rgb), 0.5);
  border-color: rgba(var(--accent-rgb), 0.15);
}
.ov-label {
  font-size: var(--hf-f-micro);
  color: var(--text-low);
  letter-spacing: 0.5px;
}
.ov-value {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--text-primary-rgb), 0.85);
}

/* ============================================================
   Sections
   ============================================================ */
.mr-section {
  position: relative;
  z-index: var(--hf-z-raised);
  margin-bottom: var(--hf-s-2xl);
}
.section-title {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  color: var(--text-dim);
  margin: 0 0 var(--hf-s-md);
  letter-spacing: 0.5px;
}

/* ---- 本地坐标星图 ---- */
.map-wrap {
  border-radius: var(--hf-r-md);
  overflow: hidden;
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  background: linear-gradient(180deg, rgba(var(--bg-deep), 0.6), rgba(var(--bg-deepest), 0.6));
}
.mr-map {
  width: 100%;
  display: block;
  aspect-ratio: 2 / 1;
}
.map-bg { fill: rgba(var(--accent-rgb), 0.02); }
.graticule line { stroke: rgba(var(--text-primary-rgb), 0.08); stroke-width: 0.3; }
.graticule line.eq { stroke: rgba(var(--accent-rgb), 0.28); stroke-width: 0.5; }
.map-journey { fill: none; stroke: rgba(var(--accent-rgb), 0.4); stroke-width: 0.6; stroke-dasharray: 2 2; }
.map-point circle {
  stroke: var(--hf-overlay-black-9);
  stroke-width: 0.3;
  cursor: pointer;
  transition: r var(--hf-motion-md) var(--hf-ease-base);
}
.map-point circle.focused { stroke: var(--hf-white); stroke-width: 0.9; }
.map-point:focus-visible { outline: none; }
.map-point:focus-visible circle { stroke: var(--accent, #d4a15a); stroke-width: 1.2; }
.map-hint {
  font-size: var(--hf-f-xs);
  color: var(--text-faint);
  text-align: center;
  margin: var(--hf-s-sm) 0 0;
}

/* ---- 热力图 ---- */
.heatmap-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-sm);
}
.heat-cell {
  padding: var(--hf-s-md) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  transition: all var(--hf-motion-md);
}
.heat-cell:hover {
  transform: scale(1.05);
}
.heat-city {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--text-primary-rgb), 0.85);
}
.heat-count {
  font-size: var(--hf-f-micro);
  opacity: 0.5;
  color: rgba(var(--text-primary-rgb), 0.6);
}

/* ---- 输入 ---- */
.add-row {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.coord-fill { margin-top: var(--hf-s-sm); }
.coord-fill-row { display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap; }
.coord-fill-hint { color: rgba(var(--text-primary-rgb), 0.55); font-size: var(--hf-f-xs); }
.coord-fill-preview {
  margin-top: var(--hf-s-sm);
  padding: var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  border-radius: var(--hf-r-sm);
  background: var(--card-bg);
}
.coord-fill-summary, .coord-fill-unmatched {
  margin: 0 0 var(--hf-s-xs);
  color: rgba(var(--text-primary-rgb), 0.72);
  font-size: var(--hf-f-xs);
}
.coord-fill-list { margin: 0 0 var(--hf-s-xs); padding-left: 1.2em; color: rgba(var(--text-primary-rgb), 0.8); font-size: var(--hf-f-xs); }
.coord-fill-unmatched-list li { display: flex; align-items: center; gap: var(--hf-s-xs); flex-wrap: wrap; }
.coord-fill-ignored { display: flex; align-items: center; gap: var(--hf-s-xs); flex-wrap: wrap; }
.coord-fill-mini {
  padding: 2px 6px;
  border: 1px solid rgba(var(--accent-rgb), 0.24);
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: rgba(var(--accent-rgb), 0.9);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.coord-fill-actions { display: flex; gap: var(--hf-s-xs); }
.mr-input {
  flex: 1;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  border-radius: var(--hf-r-sm);
  background: var(--card-bg);
  color: rgba(var(--text-primary-rgb), 0.65);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  outline: none;
  min-width: 60px;
  transition: border-color var(--hf-motion-md);
}
.mr-input.mr-coord { flex: 0 0 72px; min-width: 72px; }
.mr-note {
  display: block;
  width: 100%;
  box-sizing: border-box;
  min-height: 56px;
  resize: vertical;
  line-height: 1.5;
}
.mr-input:focus {
  border-color: rgba(var(--accent-rgb), 0.25);
}
.mr-input::placeholder {
  color: rgba(var(--text-primary-rgb), 0.18);
}
.mr-select {
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  border-radius: var(--hf-r-sm);
  background: var(--card-bg);
  color: rgba(var(--text-primary-rgb), 0.65);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
  transition: border-color var(--hf-motion-md);
}
.mr-select:focus {
  border-color: rgba(var(--accent-rgb), 0.25);
}
.mr-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--accent-text);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.mr-btn:hover {
  background: rgba(var(--accent-rgb), 0.14);
}
.mr-btn:disabled {
  opacity: 0.35;
  cursor: default;
}

/* ---- 筛选 ---- */
.filter-row {
  display: flex;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-sm);
}

/* ---- 地点列表 ---- */
.place-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.place-card {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb), 0.35);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.place-card:hover {
  background: rgba(var(--bg-card-hover-rgb), 0.45);
}
.place-card.focused {
  border-color: rgba(var(--accent-rgb), 0.85);
  background: rgba(var(--accent-rgb), 0.06);
}
.place-card-header {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.place-toggle {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex: 1;
  min-width: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.place-toggle:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.place-icon {
  font-size: var(--hf-icon-sm);
}
.place-info {
  flex: 1;
}
.place-name {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  display: block;
  color: rgba(var(--text-primary-rgb), 0.85);
}
.place-city {
  font-size: var(--hf-f-xs);
  opacity: 0.4;
  color: var(--text-dim);
}
.place-date {
  font-size: var(--hf-f-xs);
  color: var(--text-faint);
}
.place-detail {
  margin-top: var(--hf-s-xs);
  padding-left: var(--hf-s-2xl);
}
.place-detail p {
  font-size: var(--hf-f-xs);
  line-height: 1.5;
  color: rgba(var(--text-primary-rgb), 0.45);
  margin: 0;
}

/* ---- G1：此地的手札 ---- */
.place-journals {
  margin-top: var(--hf-s-sm);
  padding-left: var(--hf-s-2xl);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.pj-title {
  font-size: var(--hf-f-xs);
  color: var(--accent-text);
  margin-bottom: var(--hf-s-xxs);
}
.pj-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  width: 100%;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.05);
  color: var(--text-primary);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  text-align: left;
  cursor: pointer;
}
.pj-item:hover {
  border-color: rgba(var(--accent-rgb), 0.35);
  background: rgba(var(--accent-rgb), 0.1);
}
.pj-date {
  color: var(--text-faint);
  flex: 0 0 auto;
}
.pj-excerpt {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.pj-go {
  color: var(--accent-text);
  flex: 0 0 auto;
}

/* ---- 编辑态 ---- */
.mr-edit {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  white-space: nowrap;
}
.edit-form {
  margin-top: var(--hf-s-xs);
  padding-top: var(--hf-s-xs);
  border-top: 1px solid rgba(var(--accent-rgb), 0.08);
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}
.edit-form .mr-input { flex: 1 1 120px; }
.edit-form .mr-select { flex: 1 1 100px; }
.edit-form .mr-note { flex: 1 1 100%; }
.edit-actions {
  width: 100%;
  display: flex;
  gap: var(--hf-s-xs);
}

/* ---- 删除按钮 ---- */
.mr-del {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: rgba(var(--text-primary-rgb), 0.15);
  cursor: pointer;
  font-size: var(--hf-f-xs);
  opacity: 0;
  transition: all var(--hf-motion-md);
  display: flex;
  align-items: center;
  justify-content: center;
}
.place-card:hover .mr-del,
.node-card:hover .mr-del {
  opacity: 0.5;
}
.mr-del:hover {
  color: #e06b6b;
  opacity: 1 !important;
}

/* ---- 相关房间 ---- */
.related-row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}

/* ---- 人生节点 ---- */
.node-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.node-card {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb), 0.35);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
  border-left: 3px solid;
  transition: all var(--hf-motion-md);
}
.node-card:hover {
  background: rgba(var(--bg-card-hover-rgb), 0.45);
}
.node-year {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
  font-variant-numeric: tabular-nums;
  min-width: 40px;
}
.node-body {
  flex: 1;
}
.node-body strong {
  font-size: var(--hf-f-sm);
  color: rgba(var(--text-primary-rgb), 0.8);
  font-weight: var(--hf-fw-medium);
}
.node-body p {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
  margin: var(--hf-s-xxs) 0 0;
}

/* ---- 空状态 ---- */
.empty-hint {
  font-size: var(--hf-f-xs);
  color: var(--text-faint);
  text-align: center;
  padding: var(--hf-s-xl) 0;
  line-height: 1.8;
}

/* ============================================================
   响应式
   ============================================================ */
@media (max-width: 860px) {
  .mr-overview { grid-template-columns: repeat(4, 1fr); }
  .heatmap-grid { grid-template-columns: repeat(4, 1fr); }
}
@media (max-width: 480px) {
  .mr-overview { grid-template-columns: repeat(2, 1fr); }
  .heatmap-grid { grid-template-columns: repeat(2, 1fr); }
}
:deep(.room-layout){position:relative;z-index: var(--hf-z-raised)}
</style>

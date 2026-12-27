<template>
  <div ref="rootRef" class="hall-3d-surface" :class="timeClass" aria-label="3D 院落 · 可环视可点触">
    <canvas ref="canvasRef" class="hall-3d-canvas" aria-hidden="true"></canvas>

    <!-- 院落标注：键盘可达、与 3D 区域同一热点（点击进入对应房间 / 影壁收回屏风） -->
    <div v-if="ready && !error" class="hall-labels">
      <button
        v-for="z in ZONES"
        :key="z.id"
        type="button"
        class="hall-label"
        :class="{ 'is-active': hoveredId === z.id }"
        :style="labelStyle(z.id)"
        :aria-label="zoneAria(z)"
        @mouseenter="setHovered(z.id)"
        @mouseleave="setHovered(null)"
        @focus="setHovered(z.id)"
        @blur="setHovered(null)"
        @click="enter(z)"
      >
        <span class="hall-label-dot" aria-hidden="true"></span>
        <span class="hall-label-name">{{ z.name }}</span>
        <span class="hall-label-hint">{{ zoneHint(z) }}</span>
      </button>
    </div>

    <!-- WebGL 不可用时的纯 DOM 降级：仍能进入各功能 -->
    <div v-if="error" class="hall-fallback" role="status">
      <p class="hall-fallback-title">3D 院落暂不可用</p>
      <p class="hall-fallback-sub">当前设备未启用 WebGL，可直接进入：</p>
      <div class="hall-fallback-list">
        <button v-for="z in ZONES" :key="z.id" type="button" class="hall-fallback-btn" @click="enter(z)">
          {{ z.name }} · {{ zoneHint(z) }}
        </button>
      </div>
    </div>

    <div class="surface-hint">3D 院落 · 拖拽环视 ±22° · 点建筑 / 院落进入</div>

    <!-- 四维时间环：往回是已发生记录（只读）；往前是近 7 天记录推算的预判；与 3D 深房共用游标 -->
    <div
      v-if="ready && !error"
      class="hall-time"
      :class="timeClass"
      :data-offset="timeOffset"
      data-testid="hall-time"
      role="group"
      aria-label="院落四维时间环：往回看真实记录，往前看预判"
    >
      <div class="hall-time-head">
        <span class="hall-time-badge">{{ timeModeText }}</span>
        <strong class="hall-time-date" data-testid="hall-time-label">{{ timeFacts.label }}</strong>
        <span class="hall-time-summary" data-testid="hall-time-summary">{{ timeSummary }}</span>
        <button
          type="button"
          class="hall-time-ledger-btn hall-time-tour-btn"
          data-testid="hall-tour-start"
          aria-label="按拼图顺序开始六房巡礼（保留当前四维时间）"
          title="按拼图顺序开始六房巡礼 · 保留当前四维时间"
          @click="startTour"
        >巡礼</button>
        <button
          type="button"
          class="hall-time-ledger-btn"
          data-testid="hall-time-ledger-btn"
          aria-haspopup="dialog"
          :aria-expanded="ledgerOpen"
          aria-label="打开当天时间账本"
          @click="openLedger"
        >账本</button>
      </div>
      <div class="hall-time-controls">
        <button type="button" class="hall-time-arrow" aria-label="往回看一天（记录）" @click="stepTime(-1)">‹</button>
        <input
          class="hall-time-range"
          type="range"
          :min="SPATIAL_DAY_MIN"
          :max="SPATIAL_DAY_MAX"
          step="1"
          :value="timeOffset"
          aria-label="四维时间：过去是记录，未来是预判"
          data-testid="hall-time-range"
          @input="onTimeRangeInput"
        />
        <button type="button" class="hall-time-arrow" aria-label="往前看一天（预判）" @click="stepTime(1)">›</button>
        <button type="button" class="hall-time-today" :class="{ 'is-current': timeOffset === 0 }" data-testid="hall-time-today" @click="resetTime">今天</button>
      </div>
      <div class="hall-time-legend" aria-hidden="true"><span>← 过去 · 记录</span><span>未来 · 预判 →</span></div>
    </div>

    <!-- 时间账本：给“这一天”一份可逐条核对的账；过去/今天只列真实记录，未来只列依据与公式 -->
    <div
      v-if="ready && !error && ledgerOpen && timeLedger"
      class="hall-ledger-backdrop"
      data-testid="hall-ledger-backdrop"
      @click.self="closeLedger"
    >
      <section
        class="hall-ledger"
        :class="timeClass"
        role="dialog"
        aria-modal="true"
        aria-labelledby="hall-ledger-title"
        data-testid="hall-ledger"
      >
        <header class="hall-ledger-head">
          <div class="hall-ledger-title-wrap">
            <span class="hall-ledger-stamp">{{ timeModeText }}</span>
            <h2 id="hall-ledger-title" data-testid="hall-ledger-title"><b class="hall-ledger-title-date">{{ timeLedger.facts.label }}</b><span class="hall-ledger-title-sub"> · 时间账本</span></h2>
          </div>
          <button
            type="button"
            class="hall-ledger-close"
            data-testid="hall-ledger-close"
            aria-label="关闭时间账本"
            @click="closeLedger"
          >×</button>
        </header>
        <p class="hall-ledger-summary" data-testid="hall-ledger-summary">{{ timeSummary }}</p>

        <template v-if="!timeLedger.facts.isFuture">
          <template v-if="timeLedger.recentDays.length">
            <div class="hall-ledger-week-head">
              <span>近 7 天记录</span>
              <small>只列已发生 · 点日期回看</small>
            </div>
            <div class="hall-ledger-week" data-testid="hall-ledger-week" role="group" aria-label="近 7 天真实记录（点击切换查看某一天）">
              <button
                v-for="day in timeLedger.recentDays"
                :key="day.dateKey"
                type="button"
                class="hall-ledger-day"
                :class="{ 'is-active': day.offset === timeLedger.facts.offset, 'is-empty': !day.count }"
                data-testid="hall-ledger-day"
                :data-offset="day.offset"
                :data-count="day.count"
                :data-rooms="day.rooms.join(',')"
                :aria-pressed="day.offset === timeLedger.facts.offset"
                :aria-label="`${day.offset === 0 ? '今天 ' : ''}${day.label} 真实记录 ${day.count} 条${day.count ? `，${day.roomCount} 间房` : '，无记录'}；点击查看`"
                :title="day.count ? `${day.label} · ${day.count} 条真实记录 · ${day.roomCount} 间房` : `${day.label} · 无记录`"
                @click="selectLedgerDay(day.offset)"
              >
                <span class="hall-ledger-day-date">{{ day.label }}</span>
                <span class="hall-ledger-day-count">{{ day.count ? `${day.count} 条` : '无记录' }}</span>
              </button>
            </div>
          </template>
          <div class="hall-ledger-scroll" data-testid="hall-ledger-scroll">
          <div v-if="timeTrail.length" class="hall-ledger-trail" data-testid="hall-ledger-trail">
            <span class="hall-ledger-trail-label">{{ timeLedger.facts.offset === 0 ? '今日足迹' : '当日足迹' }}</span>
            <span v-for="(stop, idx) in timeTrail" :key="stop.id" class="hall-ledger-stop-wrap">
              <span v-if="idx > 0" class="hall-ledger-arrow" aria-hidden="true">→</span>
              <button
                type="button"
                class="hall-ledger-stop"
                data-testid="hall-ledger-stop"
                :data-room="stop.roomId"
                :aria-label="`进入${stop.label}（来自${stop.time || '当天'}真实记录，保留 ${timeLedger.facts.label} 日期）`"
                :title="`进入${stop.label} · ${stop.time || '当天'}${stop.count > 1 ? ` 起 ${stop.count} 条记录` : ''}`"
                @click="goLedgerItem({ roomId: stop.roomId })"
              >
                <small v-if="stop.time">{{ stop.time }}</small>
                <span>{{ stop.label }}</span>
                <em v-if="stop.count > 1">×{{ stop.count }}</em>
              </button>
            </span>
          </div>
          <h3 class="hall-ledger-h3">
            <span>这一天的真实记录</span>
            <small>{{ timeLedger.items.length }} 条</small>
          </h3>
          <ul v-if="timeLedger.items.length" class="hall-ledger-list" data-testid="hall-ledger-list">
            <li
              v-for="item in timeLedger.items"
              :key="item.id"
              :class="[`is-${item.kind}`, 'is-linkable']"
              :data-room="item.roomId"
              role="button"
              tabindex="0"
              :aria-label="`进入${SPATIAL_ROOM_NAMES[item.roomId]}（保留 ${timeLedger.facts.label} 日期）`"
              :title="`进入${SPATIAL_ROOM_NAMES[item.roomId]} · 保留当天四维日期`"
              data-testid="hall-ledger-item"
              @click="goLedgerItem(item)"
              @keydown="onLedgerRowKeydown($event, item)"
            >
              <span class="hall-ledger-time">{{ item.time || '—' }}</span>
              <span class="hall-ledger-kind">{{ item.label }}</span>
              <div class="hall-ledger-body">
                <strong>{{ item.title }}</strong>
                <small>{{ item.detail }}</small>
              </div>
              <span class="hall-ledger-go" aria-hidden="true">进房 ›</span>
            </li>
          </ul>
          <p v-else class="hall-ledger-empty" data-testid="hall-ledger-empty">这一天没有留下记录。没有记录就是没有，不补写、不借用别的日期。</p>
          <div v-if="timeLedger.plannedItems.length" class="hall-ledger-planned" data-testid="hall-ledger-planned">
            已排计划（不是已完成，也不是预判）：
            <span v-for="p in timeLedger.plannedItems" :key="p.id">「{{ p.text }}」</span>
          </div>
          <p class="hall-ledger-note">过去与今天均为已发生记录；此页只读，不改写任何档案。</p>
          </div>
        </template>

        <template v-else>
          <div class="hall-ledger-scroll hall-ledger-scroll-future" data-testid="hall-ledger-scroll">
          <h3 class="hall-ledger-h3">
            <span>预判依据 · 最近 7 天</span>
            <small>{{ timeLedger.basisActiveDays }} 天有记录</small>
          </h3>
          <div class="hall-ledger-basis" data-testid="hall-ledger-basis">
            <div
              v-for="d in timeLedger.basisDays"
              :key="d.dateKey"
              class="hall-ledger-basis-row"
              :class="{ 'is-empty': !d.records }"
              data-testid="hall-ledger-basis-row"
            >
              <span class="basis-date">{{ d.label }}</span>
              <span class="basis-bars" aria-hidden="true">
                <i class="basis-bar-focus" :style="{ width: barWidth(d.focusMinutes, basisMax.focus) + '%' }"></i>
                <i class="basis-bar-reading" :style="{ width: barWidth(d.readingPages, basisMax.pages) + '%' }"></i>
              </span>
              <span class="basis-text">
                {{ d.records ? `专注 ${d.focusMinutes} · 阅 ${d.readingPages} 页${d.restBreaks ? ` · 休 ${d.restBreaks}` : ''}${d.advisorMessages ? ` · 幕 ${d.advisorMessages}` : ''}${d.studyNotes ? ` · 思 ${d.studyNotes}` : ''} · ${d.records} 条` : '无记录' }}
              </span>
            </div>
          </div>
          <div class="hall-ledger-legend" aria-hidden="true">
            <span><i class="is-focus"></i>专注分钟</span>
            <span><i class="is-reading"></i>阅读页数</span>
          </div>
          <h3 class="hall-ledger-h3">
            <span>推算过程</span>
            <small>分母固定按 7 天计</small>
          </h3>
          <ul class="hall-ledger-formulas" data-testid="hall-ledger-formulas">
            <li v-for="f in timeLedger.formulas" :key="f">{{ f }}</li>
          </ul>
          <div v-if="timeLedger.plannedItems.length" class="hall-ledger-planned" data-testid="hall-ledger-planned">
            已排心锚（计划，不是预判）：
            <span v-for="p in timeLedger.plannedItems" :key="p.id">「{{ p.text }}」</span>
          </div>
          <p class="hall-ledger-note">预判只是近 7 天记录的线性外推，不是承诺；没有记录就暂不预判。只有今天可写入。</p>
          </div>
        </template>
      </section>
    </div>

    <!-- 拖动环视后出现：一键回正（双击空白也可回正） -->
    <button
      v-if="ready && !error && isRotated"
      type="button"
      class="hall-reset"
      aria-label="复位院落视角"
      @click="resetView"
    >
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M4 4v6h6" />
        <path d="M20 20v-6h-6" />
        <path d="M5.5 15a7.5 7.5 0 0 0 12.9 2.3" />
        <path d="M18.5 9A7.5 7.5 0 0 0 5.6 6.7" />
      </svg>
      <span>回正</span>
    </button>
  </div>
</template>

<script setup lang="ts">
// ============================================================
// 中层交互面 · 3D 院落（宋明留白风微缩庭院 · 建筑/院落即入口）
// 走查后按用户反馈重做：不是室内单间，而是完整院子——
//   后墙/侧墙/前矮墙围合的院落，中轴正堂 + 东西厢房 + 后花园 + 影壁 + 角门，
//   中央石板庭院、松树、石灯、竹影；斜 45° 固定机位，拖拽仅水平 ±22° / 俯仰小范围。
// 交互：影壁→收回屏风；前院→3D 情绪花房；正堂→3D 思绪书房；西厢→3D 阅览殿；
//       东厢→3D 幕僚阁；后院→3D 息壤；角门→3D 时间长廊（六画框与 3D 拼图地图）。
//       六间 4D 深房与院落 / 长廊组成闭环：院落可直进五间 + 经长廊进逐日心锚，各房顶栏一键回院落 / 长廊。
//       v1.4 头部「巡礼」按已保存的拼图顺序首间进入六房巡礼（保留四维游标），与长廊 / 拼图同序。
//       所有 3D 深房与 app 共用同一份 localStorage 真实档案，旧版 2D 路由仍保留可经侧栏进入。
// 性能：静止不跑 rAF（仅拖拽 / hover / resize / 视口变化渲一帧）；DPR ≤ 1.5；
//       低算力/移动端关抗锯齿；按视口宽高比自适应相机距离（竖屏不裁切、不挤标注）；
//       three.js 随本异步组件拆包，屏风态零成本；无 WebGL 降级为 DOM 入口。
// ============================================================

import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import * as THREE from 'three'
import { useConfigStore } from '../../stores/config'
import { GARDEN_CYCLE_TARGET_MINUTES, useGardenPlantGrowth } from '../garden/plant-growth'
import {
  SPATIAL_DAY_MAX,
  SPATIAL_DAY_MIN,
  SPATIAL_DAY_OFFSET_KEY,
  SPATIAL_ROOM_NAMES,
  buildSpatialDayTrail,
  buildSpatialTimeSummary,
  clampSpatialDayOffset,
  loadSpatialDayFacts,
  loadSpatialDayLedger,
  readSpatialDayOffset,
  resolveBootSpatialDayOffset,
  writeSpatialDayOffset,
} from './spatial-time'
import type { TSpatialRoomId } from './spatial-time'
import { buildReading3DHref } from './reading-3d-entry'
import { rememberFourDSpaceMode, rememberLegacySpaceMode } from './space-mode'

type ZoneId = 'screen' | 'front' | 'hall' | 'west' | 'east' | 'back' | 'corner'

interface CourtyardZone {
  id: ZoneId
  name: string
  hint: string
  /** 缺省表示特殊动作（影壁→收回屏风） */
  path?: string
  /** true 表示跳出 Vue 外壳进入同源静态 3D 深房页面 */
  external?: boolean
}

const ZONES: CourtyardZone[] = [
  { id: 'screen', name: '影壁', hint: '回到屏风' },
  { id: 'front', name: '前院', hint: '3D 情绪花房', path: 'reading-3d.html?start=room&room=garden&from=courtyard', external: true },
  { id: 'hall', name: '正堂', hint: '3D 思绪书房', path: 'reading-3d.html?start=room&room=study&from=courtyard', external: true },
  { id: 'west', name: '西厢', hint: '3D 阅览殿', path: 'reading-3d.html?start=room&room=reading&from=courtyard', external: true },
  { id: 'east', name: '东厢', hint: '3D 幕僚阁', path: 'reading-3d.html?start=room&room=advisor&from=courtyard', external: true },
  { id: 'back', name: '后院', hint: '3D 息壤', path: 'reading-3d.html?start=room&room=rest&from=courtyard', external: true },
  { id: 'corner', name: '角门', hint: '3D 时间长廊', path: 'reading-3d.html?start=gallery&from=courtyard', external: true },
]

function zoneAria(z: CourtyardZone) {
  return z.path ? `进入${z.name}（${zoneHint(z)}）` : `${z.name} · ${zoneHint(z)}`
}

// 世界锚点（标注投影 + 悬停光圈中心 + 半径）
const LAYOUT: Record<ZoneId, { anchor: [number, number, number]; ring: [number, number, number]; radius: number }> = {
  screen: { anchor: [3.2, 2.65, 4.15], ring: [3.2, 0.085, 4.1], radius: 1.25 },
  front: { anchor: [-0.5, 0.72, 1.15], ring: [0, 0.085, 1.0], radius: 2.35 },
  hall: { anchor: [0, 3.68, -3.55], ring: [0, 0.085, -2.25], radius: 2.95 },
  west: { anchor: [-4.92, 2.85, -0.3], ring: [-4.92, 0.085, -0.3], radius: 1.85 },
  east: { anchor: [4.95, 2.85, -0.55], ring: [4.95, 0.085, -0.55], radius: 1.85 },
  back: { anchor: [4.15, 2.05, -3.55], ring: [4.15, 0.085, -3.4], radius: 1.45 },
  corner: { anchor: [4.95, 2.5, 5.05], ring: [5.35, 0.085, 3.5], radius: 1.2 },
}

// 视角基准：斜 45° 固定机位 + 水平 ±22° 受限环视
const BASE_AZIMUTH = 0.62
const BASE_POLAR = 1.0
const MAX_AZIMUTH_DELTA = (22 * Math.PI) / 180
const MAX_POLAR_DELTA = 0.07
const BASE_RADIUS = 16.8
const BASE_FOV = 34
// 院落含檐口与标注的包围半宽/半高（世界单位）：窄屏（竖屏手机）按水平视场推远相机
const SCENE_FIT_HALF_W = 10.1
const SCENE_FIT_HALF_H = 6.3
const TARGET = new THREE.Vector3(0, 1.05, 0.55)

function fittedRadius(aspect: number) {
  const vTan = Math.tan((BASE_FOV * Math.PI) / 360)
  const hTan = Math.max(0.01, vTan * aspect)
  const needW = SCENE_FIT_HALF_W / hTan
  const needH = SCENE_FIT_HALF_H / vTan
  return Math.min(72, Math.max(BASE_RADIUS, needW, needH))
}

const rootRef = ref<HTMLElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const ready = ref(false)
const error = ref(false)
const hoveredId = ref<ZoneId | null>(null)
const isRotated = ref(false)
const labelPos = reactive<Record<string, { x: number; y: number }>>({})

const router = useRouter()
const configStore = useConfigStore()
const garden = useGardenPlantGrowth()
garden.reload()

// ---- 四维时间轴（院落与 3D 阅览殿 / 长廊共用同一游标）----
const timeOffset = ref(resolveBootSpatialDayOffset())
const timeClass = computed(() => (timeOffset.value < 0 ? 'is-past' : timeOffset.value > 0 ? 'is-future' : 'is-today'))
const timeModeText = computed(() => (timeOffset.value < 0 ? '过去 · 记录' : timeOffset.value > 0 ? '未来 · 预判' : '今天 · 现在'))
const timeFacts = computed(() => {
  // 触摸花园响应式状态：从花园直接进入院落时拿到最新今日生长
  void garden.growth.value
  return loadSpatialDayFacts(timeOffset.value)
})
const timeSummary = computed(() => buildSpatialTimeSummary(timeFacts.value))
const ledgerOpen = ref(false)
const timeLedger = computed(() => {
  if (!ledgerOpen.value) return null
  // 触摸花园响应式状态：账本里的今日花园条目与真实数据保持一致
  void garden.growth.value
  return loadSpatialDayLedger(timeOffset.value)
})
const timeTrail = computed(() => {
  const ledger = timeLedger.value
  if (!ledger || ledger.facts.isFuture) return []
  return buildSpatialDayTrail(ledger.items)
})
const basisMax = computed(() => {
  const ledger = timeLedger.value
  if (!ledger) return { focus: 1, pages: 1 }
  let focus = 1
  let pages = 1
  for (const day of ledger.basisDays) {
    focus = Math.max(focus, day.focusMinutes)
    pages = Math.max(pages, day.readingPages)
  }
  return { focus, pages }
})

function barWidth(value: number, max: number): number {
  if (value <= 0) return 0
  return Math.max(8, Math.min(100, Math.round((value / Math.max(1, max)) * 100)))
}

const gardenHint = computed(() => {
  const f = timeFacts.value
  const slots = Object.values(garden.growth.value)
  if (f.isFuture) {
    if (!f.forecast.hasBasis || f.forecast.avgFocusMinutes <= 0) return '3D 心流花园 · 暂无足够记录'
    const active = slots[0]
    const activeKey = garden.activeSlot.value
    const cycle = Number(garden.growth.value[activeKey]?.cycleMinutes ?? active?.cycleMinutes ?? 0)
    if (slots.some(g => garden.isReady(g))) return '3D 心流花园 · 已可收成'
    const remaining = Math.max(0, GARDEN_CYCLE_TARGET_MINUTES - cycle)
    const days = Math.max(1, Math.ceil(remaining / f.forecast.avgFocusMinutes))
    return `3D 心流花园 · 预判 ${days} 天后可收成`
  }
  if (f.isToday) {
    if (slots.some(g => garden.isReady(g))) return `3D 心流花园 · 今日 ${Math.round(Math.max(f.gardenTodayMinutes, f.focusMinutes))} 分 · 可收成`
    const today = Math.round(Math.max(f.gardenTodayMinutes, f.focusMinutes))
    return today > 0 ? `3D 心流花园 · 今日 ${today} 分` : '3D 心流花园 · 今日无记录'
  }
  return f.focusMinutes > 0 ? `3D 心流花园 · 专注 ${f.focusMinutes} 分` : '3D 心流花园 · 当日无记录'
})

function zoneHint(z: CourtyardZone) {
  const f = timeFacts.value
  if (z.id === 'front') return gardenHint.value
  if (z.id === 'screen') return z.hint
  if (z.id === 'east') {
    if (f.isFuture) {
      return f.forecast.hasBasis && f.forecast.forecastAdvisorMessages > 0
        ? `3D 幕僚阁 · 预判 +${f.forecast.forecastAdvisorMessages} 条`
        : '3D 幕僚阁 · 暂无记录'
    }
    return f.advisorMessages > 0 ? `3D 幕僚阁 · 对白 ${f.advisorMessages} 条` : '3D 幕僚阁 · 当日无对白'
  }
  if (f.isFuture) {
    if (!f.forecast.hasBasis) {
      return z.id === 'west' ? '3D 阅览殿 · 暂无记录' : z.id === 'hall' ? '3D 思绪书房 · 暂无记录' : z.id === 'back' ? '3D 息壤 · 暂无记录' : '3D 时间长廊 · 暂无记录'
    }
    if (z.id === 'west') {
      return f.forecast.forecastReadingPages > 0 || f.forecast.forecastReadingMinutes > 0
        ? `3D 阅览殿 · 预判 +${f.forecast.forecastReadingPages} 页`
        : '3D 阅览殿 · 暂无记录'
    }
    if (z.id === 'hall') {
      if (f.forecast.forecastStudyNotes > 0) return `3D 思绪书房 · 预判 +${f.forecast.forecastStudyNotes} 篇`
      return f.forecast.forecastJournals > 0 ? `3D 思绪书房 · 手札预判 +${f.forecast.forecastJournals} 篇` : '3D 思绪书房 · 暂无记录'
    }
    if (z.id === 'back') {
      if (f.forecast.forecastRestMinutes > 0) return `3D 息壤 · 预判 +${f.forecast.forecastRestMinutes} 分`
      if (f.forecast.forecastRestBreaks > 0) return `3D 息壤 · 预判 +${f.forecast.forecastRestBreaks} 次`
      return f.forecast.forecastNapMinutes > 0 ? `3D 息壤 · 预判 +${f.forecast.forecastNapMinutes} 分` : '3D 息壤 · 暂无记录'
    }
    return f.forecast.forecastRecords > 0 ? `3D 时间长廊 · 预判 +${f.forecast.forecastRecords} 条` : '3D 时间长廊 · 暂无记录'
  }
  if (z.id === 'west') {
    return f.readingMinutes > 0 || f.readingPages > 0 ? `3D 阅览殿 · 阅读 ${f.readingMinutes} 分 / ${f.readingPages} 页` : '3D 阅览殿 · 当日无阅读'
  }
  if (z.id === 'hall') {
    if (f.studyNotes > 0) return `3D 思绪书房 · 思绪 ${f.studyNotes} 篇`
    return f.journals > 0 ? `3D 思绪书房 · 手札 ${f.journals} 篇` : '3D 思绪书房 · 当日无思绪'
  }
  if (z.id === 'back') {
    if (f.restBreaks > 0 || f.restMinutes > 0) return `3D 息壤 · 休憩 ${f.restBreaks} 次 / ${f.restMinutes} 分`
    return f.napMinutes > 0 ? `3D 息壤 · 小憩 ${f.napMinutes} 分` : '3D 息壤 · 当日无休憩'
  }
  return f.totalRecords > 0 ? `3D 时间长廊 · ${f.totalRecords} 条记录` : '3D 时间长廊 · 当日无记录'
}

function setTimeOffset(value: number) {
  timeOffset.value = writeSpatialDayOffset(clampSpatialDayOffset(value))
  applyTimeMood()
  requestRender()
}

function stepTime(delta: number) {
  setTimeOffset(timeOffset.value + delta)
}

function selectLedgerDay(offset: number) {
  if (offset === timeOffset.value) return
  setTimeOffset(offset)
}

function resetTime() {
  setTimeOffset(0)
}

function onTimeRangeInput(e: Event) {
  setTimeOffset(Number((e.target as HTMLInputElement).value))
}

function openLedger() {
  // 打开账本前读一次最新真实档案；计算全部发生在 loadSpatialDayLedger 内，不在 3D 帧循环里
  garden.reload()
  ledgerOpen.value = true
}

function closeLedger() {
  ledgerOpen.value = false
}

/** v1.5 记录即门：点真实记录条目，直达发生这件事的 4D 房；日期偏移已写入 localStorage，进房保留同一 T */
function goLedgerItem(item: { roomId?: TSpatialRoomId }) {
  const roomId = item?.roomId
  if (!roomId) return
  ledgerOpen.value = false
  configStore.setSurfaceState('screen')
  rememberFourDSpaceMode()
  const path = `reading-3d.html?start=room&room=${encodeURIComponent(roomId)}&from=courtyard&record=1`
  window.location.href = new URL(path, window.location.href).href
}

function onLedgerRowKeydown(e: KeyboardEvent, item: { roomId?: TSpatialRoomId }) {
  if (e.key !== 'Enter' && e.key !== ' ') return
  e.preventDefault()
  goLedgerItem(item)
}

function syncExternalTimeState() {
  // 从 3D 深房返回（含浏览器后退 bfcache）或另一标签页改动四维游标时同步，不重置用户视图
  const next = readSpatialDayOffset()
  if (next !== timeOffset.value) {
    timeOffset.value = next
    applyTimeMood()
    requestRender()
  }
  garden.reload()
}

function onStorageSync(e: StorageEvent) {
  if (!e.key || e.key === SPATIAL_DAY_OFFSET_KEY || e.key === 'heartflow:storage') syncExternalTimeState()
}

function onPageShow() {
  syncExternalTimeState()
}

function onLedgerKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && ledgerOpen.value) closeLedger()
}

let renderer: THREE.WebGLRenderer | null = null
let scene: THREE.Scene | null = null
let camera: THREE.PerspectiveCamera | null = null
let raycaster: THREE.Raycaster | null = null
let pickMeshes: THREE.Mesh[] = []
let rings = new Map<ZoneId, THREE.Object3D>()
let anchorVecs = new Map<ZoneId, THREE.Vector3>()
let sharedHit: HTMLElement | null = null
let resizeObs: ResizeObserver | null = null
let disposed = false
let renderQueued = false
let rafId = 0
let boundCanvas: HTMLCanvasElement | null = null

let azimuth = BASE_AZIMUTH
let polar = BASE_POLAR
let drag: { id: number; lastX: number; lastY: number; moved: boolean } | null = null
let suppressClick = false

function labelStyle(id: ZoneId) {
  const p = labelPos[id]
  if (!p) return { opacity: 0, left: '0', top: '0' }
  return {
    opacity: 1,
    left: '0',
    top: '0',
    transform: `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-50%, -100%)`,
  }
}

function enter(z: CourtyardZone) {
  configStore.setSurfaceState('screen')
  if (!z.path) {
    // 影壁 = 明确退出 3D 院落回到屏风：持久化 legacy，回去后再点房间也不再被拽回 4D。
    rememberLegacySpaceMode()
    return
  }
  // 点建筑 = 明确进入 4D 深房：恢复 4D 主体验模式。
  rememberFourDSpaceMode()
  if (z.external) {
    // WebGL 降级入口直接进深房素页；正常院落尊重用户已保存的素页偏好，未选过则保持 3D。
    window.location.href = buildReading3DHref(z.path, { plain: error.value ? true : undefined })
    return
  }
  void router.push(z.path)
}

// 六房巡礼：与长廊 / 拼图共用 hf:longhall:puzzle-order（损坏或长度不符时回退默认顺序），时间游标原样保留在 localStorage
const TOUR_FALLBACK_ORDER = ['reading', 'garden', 'anchor', 'study', 'rest', 'advisor']
function readTourOrderIds(): string[] {
  try {
    const raw = localStorage.getItem('hf:longhall:puzzle-order')
    if (!raw) return TOUR_FALLBACK_ORDER
    const list = JSON.parse(raw)
    if (
      Array.isArray(list) &&
      list.length === TOUR_FALLBACK_ORDER.length &&
      new Set(list).size === TOUR_FALLBACK_ORDER.length &&
      list.every(id => TOUR_FALLBACK_ORDER.includes(id))
    ) return list
  } catch {
    // ignore
  }
  return TOUR_FALLBACK_ORDER
}
function startTour() {
  configStore.setSurfaceState('screen')
  rememberFourDSpaceMode()
  const first = readTourOrderIds()[0]
  const path = `reading-3d.html?start=room&room=${encodeURIComponent(first)}&from=courtyard&tour=1`
  window.location.href = new URL(path, window.location.href).href
}

function syncRotated() {
  const changed = Math.abs(azimuth - BASE_AZIMUTH) > 0.015 || Math.abs(polar - BASE_POLAR) > 0.012
  if (isRotated.value !== changed) isRotated.value = changed
}

function resetView() {
  azimuth = BASE_AZIMUTH
  polar = BASE_POLAR
  setHovered(null)
  syncRotated()
  requestRender()
}

function setHovered(id: ZoneId | null) {
  if (hoveredId.value === id) return
  hoveredId.value = id
  rings.forEach((ring, key) => { ring.visible = key === id })
  requestRender()
}

// ---------- 场景搭建 ----------
// 宋式庭院：粉墙黛瓦、木构檐廊、格扇门窗、翘角垂脊、曲池太湖石、松竹石灯。
// 全部程序化几何 + 一张 128px 瓦垄纹理，无外部资源；总面数低，静止零渲染。

const WALL = 0xd3c9b6
const WALL_DADO = 0x7b7263
const WOOD = 0x402b20
const WOOD_LIGHT = 0x5a4030
const ROOF = 0x27313a
const RIDGE = 0x5d6a75
const BRONZE = 0x9a7c54
const STONE = 0x726d63
const STONE_LIGHT = 0x918a7c
const PAPER = 0xf3d095
const MOSS = 0x3d5644

let roofTexShared: THREE.CanvasTexture | null = null
let roofMatShared: THREE.MeshStandardMaterial | null = null
let hemiMoodLight: THREE.HemisphereLight | null = null
let moonMoodLight: THREE.DirectionalLight | null = null

function getRoofTexture() {
  if (roofTexShared) return roofTexShared
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 128
  const ctx = c.getContext('2d')
  if (ctx) {
    ctx.fillStyle = '#28323b'
    ctx.fillRect(0, 0, 128, 128)
    // 瓦垄：竖向筒瓦明暗条纹
    for (let x = 0; x < 128; x += 8) {
      const g = ctx.createLinearGradient(x, 0, x + 8, 0)
      g.addColorStop(0, '#1b232b')
      g.addColorStop(0.4, '#3b4752')
      g.addColorStop(0.65, '#323d47')
      g.addColorStop(1, '#1b232b')
      ctx.fillStyle = g
      ctx.fillRect(x, 0, 8, 128)
    }
    // 瓦片叠压横线
    ctx.strokeStyle = 'rgba(8, 12, 16, 0.42)'
    ctx.lineWidth = 1.5
    for (let y = 4; y < 128; y += 24) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(128, y)
      ctx.stroke()
    }
  }
  roofTexShared = new THREE.CanvasTexture(c)
  roofTexShared.wrapS = roofTexShared.wrapT = THREE.RepeatWrapping
  roofTexShared.colorSpace = THREE.SRGBColorSpace
  roofTexShared.anisotropy = 2
  return roofTexShared
}

function getRoofMaterial() {
  if (roofMatShared) return roofMatShared
  roofMatShared = new THREE.MeshStandardMaterial({
    map: getRoofTexture(),
    roughness: 0.8,
    metalness: 0.06,
    side: THREE.DoubleSide,
    flatShading: true,
  })
  return roofMatShared
}

const MAT_CACHE = new Map<string, THREE.MeshStandardMaterial>()
function std(
  color: number,
  opts: { emissive?: number; emissiveIntensity?: number; roughness?: number; metalness?: number; transparent?: boolean; opacity?: number; flatShading?: boolean; side?: THREE.Side } = {},
) {
  const key = `${color}-${JSON.stringify(opts)}`
  const hit = MAT_CACHE.get(key)
  if (hit) return hit
  const m = new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.88,
    metalness: opts.metalness ?? 0.02,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    flatShading: opts.flatShading ?? false,
    side: opts.side ?? THREE.FrontSide,
  })
  MAT_CACHE.set(key, m)
  return m
}

function box(
  parent: THREE.Object3D,
  w: number, h: number, d: number,
  color: number,
  x: number, y: number, z: number,
  opts?: Parameters<typeof std>[1],
) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), std(color, opts))
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

function cylinder(
  parent: THREE.Object3D,
  rTop: number, rBottom: number, h: number, seg: number,
  color: number,
  x: number, y: number, z: number,
  opts?: Parameters<typeof std>[1],
) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, seg), std(color, opts))
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

function rock(
  parent: THREE.Object3D,
  x: number, y: number, z: number,
  sx: number, sy: number, sz: number,
  color = STONE_LIGHT,
  rotY = 0,
) {
  const mesh = new THREE.Mesh(
    new THREE.DodecahedronGeometry(1, 0),
    std(color, { roughness: 0.96, flatShading: true }),
  )
  mesh.position.set(x, y, z)
  mesh.scale.set(sx, sy, sz)
  mesh.rotation.y = rotY
  parent.add(mesh)
  return mesh
}

/** 四坡宋式屋顶：程序化瓦垄纹理 + 浅色正脊 + 四角起翘垂脊 */
function hipRoof(
  parent: THREE.Object3D,
  w: number,
  d: number,
  h: number,
  x: number, y: number, z: number,
  upturn = true,
) {
  const hw = w / 2
  const hd = d / 2
  const rw = w * 0.31
  const verts: [number, number, number][] = [
    // 后坡
    [-hw, 0, -hd], [hw, 0, -hd], [rw, h, 0],
    [-hw, 0, -hd], [rw, h, 0], [-rw, h, 0],
    // 前坡
    [hw, 0, hd], [-hw, 0, hd], [-rw, h, 0],
    [hw, 0, hd], [-rw, h, 0], [rw, h, 0],
    // 左坡
    [-hw, 0, hd], [-hw, 0, -hd], [-rw, h, 0],
    // 右坡
    [hw, 0, -hd], [hw, 0, hd], [rw, h, 0],
  ]
  const pos = new Float32Array(verts.length * 3)
  const uv = new Float32Array(verts.length * 2)
  verts.forEach(([vx, vy, vz], i) => {
    pos[i * 3] = vx
    pos[i * 3 + 1] = vy
    pos[i * 3 + 2] = vz
    uv[i * 2] = (vx + hw) / (2 * hw)
    uv[i * 2 + 1] = (vz + hd) / (2 * hd)
  })
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  geo.computeVertexNormals()
  const mesh = new THREE.Mesh(geo, getRoofMaterial())
  mesh.position.set(x, y, z)
  parent.add(mesh)

  // 正脊 + 两端鸱尾意象（青铜色小件）
  box(parent, rw * 2 + 0.34, 0.15, 0.2, RIDGE, x, y + h + 0.03, z, { roughness: 0.7, metalness: 0.08 })
  box(parent, 0.18, 0.28, 0.18, BRONZE, x - rw - 0.14, y + h + 0.1, z, { roughness: 0.55, metalness: 0.35 })
  box(parent, 0.18, 0.28, 0.18, BRONZE, x + rw + 0.14, y + h + 0.1, z, { roughness: 0.55, metalness: 0.35 })

  // 檐下木枋（前后左右一圈，压住瓦口）
  box(parent, w + 0.05, 0.09, 0.1, WOOD, x, y - 0.03, z + d / 2 - 0.03)
  box(parent, w + 0.05, 0.09, 0.1, WOOD, x, y - 0.03, z - d / 2 + 0.03)
  box(parent, 0.1, 0.09, d + 0.05, WOOD, x + w / 2 - 0.03, y - 0.03, z)
  box(parent, 0.1, 0.09, d + 0.05, WOOD, x - w / 2 + 0.03, y - 0.03, z)

  // 四角垂脊 + 檐角起翘
  if (upturn) {
    const ridgeMat = std(0x4c5964, { roughness: 0.68, metalness: 0.1 })
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const tipPts = [
          new THREE.Vector3(sx * rw, h + 0.09, 0),
          new THREE.Vector3(sx * (hw * 0.7), h * 0.58 + 0.08, sz * hd * 0.62),
          new THREE.Vector3(sx * hw, 0.09, sz * hd),
          new THREE.Vector3(sx * (hw + 0.13), 0.15, sz * (hd + 0.13)),
          new THREE.Vector3(sx * (hw + 0.24), 0.31, sz * (hd + 0.24)),
        ]
        const curve = new THREE.CatmullRomCurve3(tipPts, false, 'catmullrom', 0.45)
        const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.058, 4, false), ridgeMat)
        tube.position.set(x, y, z)
        parent.add(tube)
      }
    }
  }
  return mesh
}

/** 格扇门窗：发暖光纸面 + 细木棂格（cols×rows 小格） */
function latticePanel(
  parent: THREE.Object3D,
  x: number, y: number, w: number, h: number, z: number,
  cols = 2,
  rows = 4,
  dark = false,
) {
  const glowMat = dark
    ? new THREE.MeshBasicMaterial({ color: 0x18232a })
    : new THREE.MeshBasicMaterial({ color: PAPER, transparent: true, opacity: 0.92 })
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glowMat)
  glow.position.set(x, y, z)
  parent.add(glow)

  const ft = 0.045
  const fz = z + 0.028
  const frameColor = WOOD
  // 外框
  box(parent, w + ft, ft, 0.055, frameColor, x, y + h / 2, fz)
  box(parent, w + ft, ft, 0.055, frameColor, x, y - h / 2, fz)
  box(parent, ft, h + ft, 0.055, frameColor, x - w / 2, y, fz)
  box(parent, ft, h + ft, 0.055, frameColor, x + w / 2, y, fz)
  // 内棂
  const bar = 0.022
  for (let c = 1; c < cols; c++) {
    const bx = x - w / 2 + (w * c) / cols
    box(parent, bar, h, 0.032, WOOD_LIGHT, bx, y, z + 0.018)
  }
  for (let r = 1; r < rows; r++) {
    const by = y - h / 2 + (h * r) / rows
    box(parent, w, bar, 0.032, WOOD_LIGHT, x, by, z + 0.018)
  }
}

/** 檐下简化的宋式斗拱：小坐斗 + 横栱 */
function bracketRow(parent: THREE.Object3D, count: number, span: number, y: number, z: number) {
  for (let i = 0; i < count; i++) {
    const px = count === 1 ? 0 : -span / 2 + (span * i) / (count - 1)
    box(parent, 0.14, 0.1, 0.13, WOOD, px, y, z)
    box(parent, 0.32, 0.06, 0.15, WOOD_LIGHT, px, y + 0.08, z)
    box(parent, 0.2, 0.05, 0.17, WOOD, px, y + 0.135, z)
  }
}

/** 檐下纸灯笼（暖光小点） */
function lantern(parent: THREE.Object3D, x: number, topY: number, z: number) {
  cylinder(parent, 0.012, 0.012, 0.24, 5, 0x2a201a, x, topY - 0.12, z)
  cylinder(parent, 0.09, 0.1, 0.06, 8, WOOD, x, topY - 0.25, z)
  cylinder(parent, 0.12, 0.12, 0.26, 8, 0xffb168, x, topY - 0.42, z, {
    emissive: 0xff9a45,
    emissiveIntensity: 1.25,
    roughness: 0.62,
  })
  cylinder(parent, 0.09, 0.08, 0.05, 8, WOOD, x, topY - 0.57, z)
  box(parent, 0.025, 0.13, 0.025, 0x8a3f2c, x, topY - 0.66, z)
}

/** 宋式厅堂/厢房：石台基 + 前阶 + 檐廊木柱 + 格扇 + 斗拱 + 瓦顶 */
function house(
  parent: THREE.Object3D,
  cfg: {
    x: number
    z: number
    w: number
    d: number
    bodyH: number
    roofH: number
    rotY?: number
    kind?: 'main' | 'wing'
  },
) {
  const { x, z, w, d, bodyH, roofH, rotY = 0, kind = 'wing' } = cfg
  const g = new THREE.Group()
  g.position.set(x, 0, z)
  g.rotation.y = rotY
  parent.add(g)

  const baseY = 0.26
  // 台基（前出檐廊） + 压边石
  box(g, w + 0.98, baseY, d + 0.96, STONE, 0, baseY / 2, 0.16)
  box(g, w + 1.02, 0.045, 0.1, STONE_LIGHT, 0, baseY, d / 2 + 0.62)
  // 前阶两级
  box(g, Math.min(1.65, w * 0.34), 0.09, 0.3, 0x7e786d, 0, 0.045, d / 2 + 0.8)
  box(g, Math.min(1.38, w * 0.29), 0.1, 0.26, 0x8b8477, 0, 0.13, d / 2 + 0.61)

  // 墙身：石墙裙 + 粉墙
  const dadoH = 0.3
  box(g, w + 0.04, dadoH, d + 0.04, WALL_DADO, 0, baseY + dadoH / 2, 0)
  box(g, w, bodyH - dadoH, d, WALL, 0, baseY + dadoH + (bodyH - dadoH) / 2, 0)

  // 四角木柱 + 上下枋 + 墙裙木线
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      box(g, 0.15, bodyH + 0.06, 0.15, WOOD, sx * (w / 2 - 0.02), baseY + bodyH / 2, sz * (d / 2 - 0.02))
    }
  }
  box(g, w + 0.16, 0.12, 0.14, WOOD, 0, baseY + bodyH - 0.04, d / 2 + 0.02)
  box(g, w + 0.16, 0.12, 0.14, WOOD, 0, baseY + bodyH - 0.04, -d / 2 - 0.02)
  box(g, w + 0.06, 0.07, d + 0.06, WOOD, 0, baseY + dadoH + 0.03, 0)

  // 檐廊：四根木柱落在台基上，撑起出檐
  const porchZ = d / 2 + 0.36
  const colXs = [-w / 2 + 0.24, -w * 0.17, w * 0.17, w / 2 - 0.24]
  for (const cx of colXs) {
    cylinder(g, 0.12, 0.14, 0.09, 8, STONE_LIGHT, cx, baseY + 0.045, porchZ)
    cylinder(g, 0.07, 0.082, bodyH - 0.02, 8, WOOD, cx, baseY + (bodyH - 0.02) / 2 + 0.04, porchZ)
  }
  box(g, w + 0.04, 0.15, 0.16, WOOD, 0, baseY + bodyH - 0.08, porchZ)
  // 廊内挂落（细木条）
  box(g, w - 0.5, 0.035, 0.035, WOOD_LIGHT, 0, baseY + bodyH - 0.34, porchZ)
  for (let i = 0; i < 6; i++) {
    const bx = -w / 2 + 0.5 + ((w - 1.0) * i) / 5
    box(g, 0.03, 0.24, 0.03, WOOD_LIGHT, bx, baseY + bodyH - 0.22, porchZ)
  }

  // 格扇门窗
  const faceZ = d / 2 + 0.032
  const panelCount = kind === 'main' ? 4 : 3
  const panelW = kind === 'main' ? 0.45 : 0.43
  const gap = 0.045
  const panelH = Math.min(1.42, bodyH * 0.72)
  const totalW = panelCount * panelW + (panelCount - 1) * gap
  const baseDoorY = baseY + 0.16 + panelH / 2
  for (let i = 0; i < panelCount; i++) {
    const px = -totalW / 2 + panelW / 2 + i * (panelW + gap)
    latticePanel(g, px, baseDoorY, panelW, panelH, faceZ, 2, 4)
    // 门裙板
    box(g, panelW - 0.02, 0.2, 0.045, WOOD, px, baseY + 0.2, faceZ + 0.02)
  }
  // 门框横楣
  box(g, totalW + 0.22, 0.1, 0.08, WOOD, 0, baseY + 0.16 + panelH + 0.09, faceZ + 0.02)

  // 两侧直棂窗
  const sideWinW = kind === 'main' ? 1.05 : 0.68
  const sideWinH = kind === 'main' ? 0.86 : 0.66
  const sideX = w / 2 - sideWinW / 2 - 0.4
  if (sideX > totalW / 2 + 0.18) {
    for (const sx of [-1, 1]) {
      latticePanel(g, sx * sideX, baseY + bodyH * 0.6, sideWinW, sideWinH, faceZ, 3, 3)
      box(g, sideWinW + 0.14, 0.07, 0.11, STONE_LIGHT, sx * sideX, baseY + bodyH * 0.6 - sideWinH / 2 - 0.045, faceZ + 0.03)
    }
  }

  // 檐下斗拱
  const roofY = baseY + bodyH
  bracketRow(g, kind === 'main' ? 5 : 3, w - 0.6, roofY - 0.15, d / 2 + 0.72)

  // 屋顶（前出檐盖住檐廊）
  const roofOffZ = 0.2
  hipRoof(g, w + 1.12, d + 1.46, roofH, 0, roofY, roofOffZ)

  // 正堂檐下两盏灯笼
  if (kind === 'main') {
    lantern(g, -1.55, roofY - 0.16, d / 2 + 0.66)
    lantern(g, 1.55, roofY - 0.16, d / 2 + 0.66)
  }
  return g
}

/** 宋式松：弯曲主干 + 层叠平展松云 */
function pine(parent: THREE.Object3D, x: number, z: number) {
  // 石砌树池 + 土面 + 苔
  cylinder(parent, 0.68, 0.78, 0.22, 10, STONE, x, 0.11, z)
  cylinder(parent, 0.58, 0.58, 0.05, 10, 0x3a4638, x, 0.235, z)
  // 主干两段微弯
  const t1 = cylinder(parent, 0.09, 0.16, 0.95, 8, 0x4b3627, x, 0.72, z)
  t1.rotation.z = 0.08
  const t2 = cylinder(parent, 0.065, 0.1, 0.85, 8, 0x4b3627, x - 0.1, 1.55, z + 0.04)
  t2.rotation.z = -0.28
  const b1 = cylinder(parent, 0.045, 0.075, 0.8, 6, 0x4b3627, x + 0.32, 1.62, z + 0.02)
  b1.rotation.z = -0.85
  const b2 = cylinder(parent, 0.04, 0.065, 0.65, 6, 0x4b3627, x - 0.38, 1.72, z - 0.02)
  b2.rotation.z = 0.75
  // 松云：扁平多面体分层
  const pad = (px: number, py: number, pz: number, sx: number, sy: number, sz: number, color: number, rotY = 0) => {
    const m = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1, 1),
      std(color, { roughness: 0.95, flatShading: true }),
    )
    m.position.set(px, py, pz)
    m.scale.set(sx, sy, sz)
    m.rotation.y = rotY
    parent.add(m)
  }
  pad(x - 0.62, 2.1, z + 0.04, 0.8, 0.26, 0.66, 0x3a5644, 0.3)
  pad(x + 0.1, 2.38, z, 0.92, 0.28, 0.74, 0x446251, 0.6)
  pad(x + 0.74, 1.98, z + 0.02, 0.68, 0.22, 0.6, 0x395341, -0.4)
  pad(x - 0.18, 1.78, z - 0.26, 0.62, 0.2, 0.5, 0x3f5c49, 0.9)
  pad(x + 0.35, 1.68, z + 0.28, 0.52, 0.18, 0.46, 0x36503f, -0.2)
  // 松下置石
  rock(parent, x - 0.78, 0.16, z + 0.52, 0.32, 0.22, 0.26, 0x6d685e, 0.5)
  rock(parent, x - 0.48, 0.11, z + 0.68, 0.2, 0.14, 0.18, 0x7d766a, 1.1)
}

/** 庭院石桌石凳（左前松旁，宋人煮茶小景） */
function stoneTable(parent: THREE.Object3D, x: number, z: number) {
  // 石墩 + 石桌面
  cylinder(parent, 0.28, 0.34, 0.44, 8, STONE, x, 0.22, z)
  cylinder(parent, 0.44, 0.4, 0.09, 10, STONE_LIGHT, x, 0.48, z)
  // 茶壶与两只小杯
  cylinder(parent, 0.08, 0.1, 0.1, 8, 0x46574f, x - 0.1, 0.575, z + 0.04, { roughness: 0.5 })
  cylinder(parent, 0.06, 0.06, 0.035, 8, 0x46574f, x - 0.1, 0.645, z + 0.04, { roughness: 0.5 })
  cylinder(parent, 0.022, 0.025, 0.07, 6, 0x46574f, x - 0.2, 0.585, z + 0.04).rotation.z = 1.05
  cylinder(parent, 0.045, 0.035, 0.05, 7, 0x59665c, x + 0.12, 0.55, z - 0.08, { roughness: 0.5 })
  cylinder(parent, 0.045, 0.035, 0.05, 7, 0x59665c, x + 0.05, 0.55, z + 0.16, { roughness: 0.5 })
  // 两只石凳
  cylinder(parent, 0.19, 0.23, 0.34, 8, STONE, x + 0.78, 0.17, z + 0.06)
  cylinder(parent, 0.19, 0.23, 0.34, 8, STONE, x - 0.5, 0.17, z + 0.58)
}

/** 后院竹丛：竹节 + 顶部扁平叶簇 */
function bamboo(parent: THREE.Object3D, x: number, z: number, h: number, lean: number) {
  const g = new THREE.Group()
  g.position.set(x, 0, z)
  g.rotation.z = lean
  g.rotation.x = lean * 0.45
  parent.add(g)
  const culmColor = 0x5c7658
  cylinder(g, 0.038, 0.055, h, 6, culmColor, 0, h / 2 + 0.03, 0)
  // 竹节
  for (let y = 0.55; y < h - 0.2; y += 0.55) {
    cylinder(g, 0.058, 0.058, 0.035, 6, 0x3f5a44, 0, y, 0)
  }
  const leaf = (lx: number, ly: number, lz: number, s: number, ry: number) => {
    const m = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1, 0),
      std(0x4a6953, { roughness: 0.95, flatShading: true }),
    )
    m.position.set(lx, ly, lz)
    m.scale.set(0.34 * s, 0.07 * s, 0.15 * s)
    m.rotation.y = ry
    g.add(m)
  }
  leaf(0.12, h - 0.12, 0.04, 1.15, 0.4)
  leaf(-0.2, h - 0.28, -0.06, 0.95, -0.7)
  leaf(0.28, h - 0.46, -0.04, 0.8, 0.2)
  leaf(-0.06, h - 0.64, 0.16, 0.75, 1.2)
}

/** 曲池 · 太湖石 · 汀步 · 睡莲 */
function pond(parent: THREE.Object3D, cx: number, cz: number, rx: number, rz: number) {
  const flat = (geo: THREE.BufferGeometry, color: number, y: number, opacity?: number) => {
    const mat = std(color, {
      roughness: color === 0x1e464d ? 0.14 : 0.9,
      metalness: color === 0x1e464d ? 0.42 : 0.02,
      transparent: opacity !== undefined,
      opacity: opacity ?? 1,
      side: THREE.DoubleSide,
    })
    const m = new THREE.Mesh(geo, mat)
    m.rotation.x = -Math.PI / 2
    m.position.set(cx, y, cz)
    m.scale.set(rx, rz, 1)
    parent.add(m)
    return m
  }
  // 石岸 + 暗色水岸 + 水面
  flat(new THREE.RingGeometry(0.93, 1.16, 48), 0x777268, 0.058)
  flat(new THREE.RingGeometry(0.82, 0.95, 48), 0x36443a, 0.062)
  flat(new THREE.CircleGeometry(0.85, 48), 0x1e464d, 0.066)
  // 水面两道微光涟漪
  flat(new THREE.RingGeometry(0.28, 0.31, 28), 0x739894, 0.071, 0.28)
  flat(new THREE.RingGeometry(0.55, 0.57, 36), 0x5e8380, 0.07, 0.18)
  // 池岸散石
  const rimStones: [number, number, number, number, number, number][] = [
    [-0.95, -0.45, 0.26, 0.16, 0.2, 0.3],
    [-0.55, -0.82, 0.2, 0.12, 0.15, 0.9],
    [0.35, -0.86, 0.3, 0.18, 0.22, 1.6],
    [0.95, -0.42, 0.24, 0.15, 0.2, 2.2],
    [1.05, 0.34, 0.22, 0.14, 0.18, 0.7],
    [0.5, 0.84, 0.26, 0.15, 0.2, 1.2],
    [-0.35, 0.86, 0.22, 0.13, 0.18, 2.6],
    [-0.92, 0.4, 0.25, 0.16, 0.2, 0.1],
  ]
  for (const [ox, oz, sx, sy, sz, ry] of rimStones) {
    rock(parent, cx + ox * rx, sy, cz + oz * rz, sx, sy, sz, 0x736e64, ry)
  }
  // 汀步三块
  const steps: [number, number, number][] = [
    [cx - 0.78, cz + 0.14, 0.22],
    [cx - 0.12, cz - 0.06, 0.24],
    [cx + 0.52, cz + 0.1, 0.21],
  ]
  for (const [sx, sz, r] of steps) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.08, 0.065, 7), std(0x928b7d, { roughness: 0.92, flatShading: true }))
    m.position.set(sx, 0.078, sz)
    m.rotation.y = r * 7
    parent.add(m)
  }
  // 睡莲叶
  for (const [dx, dz, r] of [[0.35, 0.3, 0.17], [0.6, 0.12, 0.13], [-0.3, -0.38, 0.12], [0.62, 0.52, 0.1]] as const) {
    const pad = new THREE.Mesh(new THREE.CircleGeometry(r, 10, 0.35, Math.PI * 1.72), std(0x4e6f58, { roughness: 0.85, side: THREE.DoubleSide }))
    pad.rotation.x = -Math.PI / 2
    pad.position.set(cx + dx, 0.076, cz + dz)
    parent.add(pad)
  }
  // 两朵半开白莲（花瓣耐看点，别抢暖灯）
  const lotus = (dx: number, dz: number) => {
    const bx = cx + dx
    const bz = cz + dz
    const petalMat = std(0xf0d6cb, { roughness: 0.72, flatShading: true })
    for (let i = 0; i < 5; i++) {
      const a = (Math.PI * 2 * i) / 5
      const petal = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.11, 5), petalMat)
      petal.position.set(bx + Math.cos(a) * 0.035, 0.14, bz + Math.sin(a) * 0.035)
      petal.rotation.x = Math.sin(a) * 0.42
      petal.rotation.z = -Math.cos(a) * 0.42
      parent.add(petal)
    }
    const core = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.085, 5), std(0xe9b7a8, { roughness: 0.7 }))
    core.position.set(bx, 0.145, bz)
    parent.add(core)
  }
  lotus(0.35, 0.3)
  lotus(-0.3, -0.38)
  // 池边菖蒲几茎（细叶，不占地）
  for (const [dx, dz, h, lean] of [[0.98, -0.62, 0.52, 0.16], [1.1, -0.48, 0.44, 0.22], [-0.82, -0.72, 0.48, -0.18]] as const) {
    const blade = cylinder(parent, 0.012, 0.024, h, 4, 0x506f52, cx + dx * rx, h / 2 + 0.06, cz + dz * rz)
    blade.rotation.z = lean
  }
  // 太湖石（瘦皱漏透意象）：叠石成峰
  const tx = cx + rx * 0.72
  const tz = cz - rz * 0.5
  rock(parent, tx, 0.42, tz, 0.34, 0.46, 0.3, 0x807b70, 0.4)
  rock(parent, tx + 0.08, 0.86, tz + 0.06, 0.25, 0.4, 0.22, 0x8d877b, 1.1)
  rock(parent, tx - 0.06, 1.22, tz - 0.02, 0.17, 0.34, 0.16, 0x767166, 0.7)
  rock(parent, tx - 0.34, 0.24, tz + 0.28, 0.22, 0.24, 0.2, 0x6e6a61, 1.6)
}

/** 石灯：石座 + 暖光灯室 + 四坡小顶 */
function stoneLantern(parent: THREE.Object3D, x: number, z: number) {
  cylinder(parent, 0.24, 0.32, 0.14, 6, STONE, x, 0.07, z)
  cylinder(parent, 0.09, 0.13, 0.56, 6, STONE_LIGHT, x, 0.42, z)
  box(parent, 0.32, 0.34, 0.32, 0xffc27a, x, 0.86, z, {
    emissive: 0xffa24c,
    emissiveIntensity: 1.15,
    roughness: 0.62,
  })
  // 灯室四角小木框
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      box(parent, 0.035, 0.36, 0.035, WOOD, x + sx * 0.17, 0.86, z + sz * 0.17)
    }
  }
  box(parent, 0.46, 0.07, 0.46, ROOF, x, 1.06, z, { roughness: 0.8 })
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.2, 4), std(0x3a4650, { roughness: 0.8, flatShading: true }))
  cap.rotation.y = Math.PI / 4
  cap.position.set(x, 1.19, z)
  parent.add(cap)
  cylinder(parent, 0.03, 0.04, 0.1, 5, BRONZE, x, 1.33, z, { metalness: 0.4, roughness: 0.5 })
}

/** 影壁：须弥座 + 粉墙 + 圆光砖雕 + 瓦顶翘角 */
function screenWall(parent: THREE.Object3D, x: number, z: number) {
  box(parent, 2.9, 0.18, 0.68, STONE, x, 0.09, z)
  box(parent, 2.55, 0.14, 0.5, STONE_LIGHT, x, 0.25, z)
  box(parent, 2.15, 0.32, 0.26, WALL_DADO, x, 0.48, z)
  box(parent, 2.1, 0.96, 0.22, WALL, x, 1.1, z)
  // 中央圆光（正面 + 背面）
  for (const sz of [1, -1]) {
    const zz = z + sz * 0.125
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.27, 20), std(0x243238, { roughness: 0.7 }))
    disc.position.set(x, 1.1, zz + sz * 0.004)
    if (sz < 0) disc.rotation.y = Math.PI
    parent.add(disc)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.035, 6, 24), std(BRONZE, { roughness: 0.5, metalness: 0.35 }))
    ring.position.set(x, 1.1, zz)
    parent.add(ring)
  }
  // 瓦顶压檐 + 两端小翘角
  box(parent, 2.52, 0.13, 0.46, ROOF, x, 1.67, z, { roughness: 0.82 })
  box(parent, 2.3, 0.08, 0.12, RIDGE, x, 1.77, z, { roughness: 0.7, metalness: 0.08 })
  for (const sx of [-1, 1]) {
    box(parent, 0.14, 0.16, 0.44, BRONZE, x + sx * 1.27, 1.73, z, { roughness: 0.55, metalness: 0.35 })
  }
}

/** 角门：石门枕 + 木门楼 + 门簪 + 格心横披 + 翘角小顶 */
function cornerGate(parent: THREE.Object3D, x: number, z: number) {
  const g = new THREE.Group()
  g.position.set(x, 0, z)
  g.rotation.y = Math.PI / 2
  parent.add(g)
  box(g, 1.95, 0.2, 0.78, STONE, 0, 0.1, 0)
  box(g, 1.35, 0.08, 0.28, STONE_LIGHT, 0, 0.04, 0.46)
  // 门枕石 / 抱鼓石
  for (const sx of [-1, 1]) {
    cylinder(g, 0.2, 0.2, 0.16, 10, STONE_LIGHT, sx * 0.92, 0.28, 0).rotation.z = Math.PI / 2
    box(g, 0.22, 0.18, 0.32, STONE, sx * 0.92, 0.1, 0)
  }
  // 立柱 + 门槛 + 额枋
  for (const sx of [-1, 1]) {
    box(g, 0.16, 1.78, 0.18, WOOD, sx * 0.72, 0.98, 0)
    box(g, 0.22, 0.08, 0.24, STONE_LIGHT, sx * 0.72, 0.12, 0)
  }
  box(g, 1.8, 0.18, 0.24, WOOD, 0, 1.8, 0)
  box(g, 1.45, 0.1, 0.24, WOOD_LIGHT, 0, 1.58, 0)
  box(g, 1.26, 0.12, 0.2, STONE, 0, 0.14, 0)
  // 两扇木门 + 门钉 + 铺首
  for (const sx of [-1, 1]) {
    box(g, 0.55, 1.34, 0.1, 0x5e3f2c, sx * 0.3, 0.83, 0)
    box(g, 0.5, 0.025, 0.115, 0x4a3122, sx * 0.3, 1.26, 0)
    box(g, 0.5, 0.025, 0.115, 0x4a3122, sx * 0.3, 0.44, 0)
    for (const [dx, dy] of [[-0.12, 0.96], [0.12, 0.96], [-0.12, 0.76], [0.12, 0.76]] as const) {
      cylinder(g, 0.03, 0.03, 0.03, 6, BRONZE, sx * 0.3 + dx, dy, 0.065, { metalness: 0.45, roughness: 0.45 })
    }
  }
  const pull = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.018, 5, 12), std(BRONZE, { metalness: 0.5, roughness: 0.4 }))
  pull.position.set(0.07, 0.82, 0.065)
  g.add(pull)
  // 门楣上方横披格心（暖光）
  latticePanel(g, 0, 1.7, 1.12, 0.17, 0.02, 4, 1)
  // 门楼屋顶
  hipRoof(g, 2.0, 1.26, 0.5, 0, 1.9, 0)
  lantern(g, -0.98, 1.94, 0.32)
}

/** 月洞门（后院粉墙上的圆洞意象） */
function moonGate(parent: THREE.Object3D, x: number, y: number, z: number) {
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.56, 24), new THREE.MeshBasicMaterial({ color: 0x0a0f14 }))
  hole.position.set(x, y, z + 0.005)
  parent.add(hole)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.055, 6, 28), std(0xa39b8b, { roughness: 0.85 }))
  ring.position.set(x, y, z + 0.02)
  parent.add(ring)
}

/** 粉墙：石墙裙 + 白粉墙 + 瓦顶压檐 */
function wallRun(
  parent: THREE.Object3D,
  len: number,
  x: number, z: number,
  rotY = 0,
  h = 1.85,
) {
  const g = new THREE.Group()
  g.position.set(x, 0, z)
  g.rotation.y = rotY
  parent.add(g)
  const dadoH = Math.min(0.42, h * 0.26)
  box(g, len, dadoH, 0.28, WALL_DADO, 0, dadoH / 2, 0)
  box(g, len, h - dadoH, 0.24, WALL, 0, dadoH + (h - dadoH) / 2, 0)
  // 瓦顶压檐 + 脊
  box(g, len + 0.14, 0.13, 0.52, ROOF, 0, h + 0.065, 0, { roughness: 0.82 })
  box(g, len + 0.1, 0.07, 0.12, RIDGE, 0, h + 0.16, 0, { roughness: 0.7, metalness: 0.08 })
  return g
}

/** 墙面漏窗（暗色格心，仅装饰） */
function wallLattice(parent: THREE.Object3D, x: number, y: number, z: number, rotY: number) {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  g.rotation.y = rotY
  parent.add(g)
  latticePanel(g, 0, 0, 0.92, 0.56, 0, 3, 2, true)
  box(g, 1.04, 0.06, 0.1, WOOD, 0, -0.33, 0.03)
}

function buildCourtyard() {
  const s = new THREE.Scene()
  s.background = null

  // 暮色冷月主光 + 暖灯点光（无阴影，单帧成本低）；时间轴只调色温/曝光，不伪造任何内容
  const hemi = new THREE.HemisphereLight(0xdfe9f4, 0x2b2118, 1.22)
  s.add(hemi)
  hemiMoodLight = hemi
  const moon = new THREE.DirectionalLight(0xe2ecf8, 1.35)
  moon.position.set(-5.5, 7.5, 4.5)
  s.add(moon)
  moonMoodLight = moon
  const hallGlow = new THREE.PointLight(0xffbe7c, 6.8, 8.5, 2)
  hallGlow.position.set(0, 2.0, -1.35)
  s.add(hallGlow)
  const courtGlow = new THREE.PointLight(0xffb570, 4.0, 5.5, 2)
  courtGlow.position.set(1.25, 1.05, 1.85)
  s.add(courtGlow)
  const gateGlow = new THREE.PointLight(0xffb570, 2.6, 4.5, 2)
  gateGlow.position.set(4.35, 1.45, 4.1)
  s.add(gateGlow)

  // 胡桃木托盘底座 + 铜线压边 + 院内地面
  box(s, 14.0, 0.46, 12.6, 0x1e1813, 0, -0.23, 0, { roughness: 0.82 })
  box(s, 13.56, 0.03, 0.07, 0x8a7051, 0, 0.005, 6.02, { metalness: 0.3, roughness: 0.55 })
  box(s, 13.56, 0.03, 0.07, 0x8a7051, 0, 0.005, -6.02, { metalness: 0.3, roughness: 0.55 })
  box(s, 0.07, 0.03, 12.0, 0x8a7051, 6.74, 0.005, 0, { metalness: 0.3, roughness: 0.55 })
  box(s, 0.07, 0.03, 12.0, 0x8a7051, -6.74, 0.005, 0, { metalness: 0.3, roughness: 0.55 })
  box(s, 13.2, 0.05, 11.9, 0x413b32, 0, -0.005, 0, { roughness: 1 })
  // 墙根与庭角苔痕
  box(s, 10.6, 0.025, 0.42, MOSS, -0.4, 0.026, -5.18)
  box(s, 0.42, 0.025, 9.8, MOSS, -5.9, 0.026, 0)
  box(s, 2.3, 0.025, 0.34, MOSS, 3.2, 0.026, -1.68)

  // ---- 围墙（粉墙黛瓦）：后墙 / 左墙 / 右墙（留角门）/ 前矮墙剖切 ----
  wallRun(s, 12.5, 0, -5.55, 0, 1.95)
  wallRun(s, 10.9, -6.2, 0, Math.PI / 2, 1.72)
  // 右墙两段，中间留角门 z∈[2.85,4.15]
  wallRun(s, 8.45, 6.2, -1.375, Math.PI / 2, 1.72)
  wallRun(s, 1.45, 6.2, 4.875, Math.PI / 2, 1.72)
  // 前矮墙（剖切，不挡院内）
  wallRun(s, 12.5, 0, 5.55, 0, 0.98)
  // 左墙漏窗 + 后院月洞门
  wallLattice(s, -6.05, 1.02, 3.75, Math.PI / 2)
  moonGate(s, 4.15, 0.98, -5.4)

  // ---- 建筑：中轴正堂 / 西厢（阅览殿）/ 东厢（幕僚阁） ----
  house(s, { x: 0, z: -3.55, w: 5.4, d: 2.35, bodyH: 1.9, roofH: 1.12, kind: 'main' })
  house(s, { x: -4.95, z: -0.3, w: 3.4, d: 1.8, bodyH: 1.5, roofH: 0.78, rotY: Math.PI / 2, kind: 'wing' })
  house(s, { x: 4.95, z: -0.55, w: 3.3, d: 1.8, bodyH: 1.5, roofH: 0.78, rotY: -Math.PI / 2, kind: 'wing' })

  // ---- 前院：方砖庭院 + 中轴石径 + 砖缝 ----
  box(s, 5.1, 0.035, 4.15, 0x6d685f, 0, 0.04, 1.0)
  box(s, 1.12, 0.03, 4.5, 0x8d8374, 0, 0.058, 0.42)
  box(s, 0.07, 0.025, 4.5, 0x5c574e, -0.63, 0.064, 0.42)
  box(s, 0.07, 0.025, 4.5, 0x5c574e, 0.63, 0.064, 0.42)
  // 方砖缝：横向 5 条 / 纵向 4 条
  for (const gz of [-0.9, 0.1, 1.1, 2.1, 3.0]) {
    box(s, 5.02, 0.012, 0.025, 0x4b4741, 0, 0.06, gz)
  }
  for (const gx of [-1.85, -0.75, 0.75, 1.85]) {
    box(s, 0.025, 0.012, 4.08, 0x4b4741, gx, 0.06, 1.0)
  }

  // ---- 影壁（右前角门内，面对角门） ----
  screenWall(s, 3.2, 4.15)

  // ---- 角门（右侧围墙，小门楼） ----
  cornerGate(s, 6.2, 3.5)

  // ---- 庭院松树（左前）+ 曲池（右中）+ 石灯 ----
  pine(s, -2.65, 2.2)
  stoneTable(s, -4.2, 3.35)
  pond(s, 2.45, 0.45, 1.32, 0.92)
  stoneLantern(s, 1.25, 1.85)

  // ---- 后院：竹丛 + 石水钵 + 苔地 + 小径 ----
  box(s, 2.55, 0.035, 2.7, 0x35493b, 4.15, 0.042, -3.55)
  box(s, 1.5, 0.025, 2.2, 0x777065, 3.35, 0.048, -2.9)
  bamboo(s, 3.95, -4.18, 2.35, -0.04)
  bamboo(s, 4.22, -4.34, 2.6, 0.03)
  bamboo(s, 4.48, -4.08, 2.15, 0.06)
  bamboo(s, 4.72, -4.32, 2.45, -0.02)
  bamboo(s, 4.06, -3.86, 1.85, 0.08)
  // 石水钵
  cylinder(s, 0.42, 0.48, 0.36, 9, STONE, 4.55, 0.2, -2.72)
  cylinder(s, 0.35, 0.35, 0.03, 9, 0x2f5b5e, 4.55, 0.39, -2.72, { roughness: 0.18, metalness: 0.35 })
  box(s, 0.55, 0.045, 0.055, WOOD_LIGHT, 4.55, 0.46, -2.72).rotation.z = 0.25
  rock(s, 3.35, 0.14, -3.1, 0.26, 0.2, 0.22, 0x6f6a60, 0.8)

  return s
}
function addPickTargets(s: THREE.Scene) {
  // 透明命中盒：只给 Raycaster 用，不参与观感
  const pickMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  const specs: [ZoneId, number, number, number, number, number, number][] = [
    ['screen', 2.6, 1.65, 0.7, 3.2, 0.86, 4.15],
    ['front', 4.9, 0.6, 4.3, 0, 0.32, 0.9],
    ['hall', 6.3, 3.2, 3.2, 0, 1.6, -3.55],
    ['west', 2.3, 2.5, 3.9, -4.95, 1.25, -0.3],
    ['east', 2.0, 2.5, 3.6, 4.95, 1.25, -0.55],
    ['back', 2.9, 2.0, 2.8, 4.15, 1.0, -3.55],
    ['corner', 2.0, 2.1, 1.5, 6.15, 1.05, 3.5],
  ]
  for (const [id, w, h, d, x, y, z] of specs) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), pickMat)
    m.position.set(x, y, z)
    m.userData.hallZoneId = id
    s.add(m)
    pickMeshes.push(m)
  }
}

function addRings(s: THREE.Scene) {
  for (const z of ZONES) {
    const layout = LAYOUT[z.id]
    const geo = new THREE.RingGeometry(layout.radius - 0.05, layout.radius, 48)
    const mat = new THREE.MeshBasicMaterial({
      color: 0xe0b57d,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
    const ring = new THREE.Mesh(geo, mat)
    ring.rotation.x = -Math.PI / 2
    ring.position.set(layout.ring[0], layout.ring[1], layout.ring[2])
    ring.visible = hoveredId.value === z.id
    s.add(ring)
    rings.set(z.id, ring)
  }
}

function addAnchors() {
  for (const z of ZONES) {
    anchorVecs.set(z.id, new THREE.Vector3(...LAYOUT[z.id].anchor))
  }
}

// ---------- 渲染（按需单帧） ----------

function updateCamera() {
  if (!camera) return
  const r = fittedRadius(camera.aspect)
  const sinP = Math.sin(polar)
  camera.position.set(
    TARGET.x + r * sinP * Math.sin(azimuth),
    TARGET.y + r * Math.cos(polar),
    TARGET.z + r * sinP * Math.cos(azimuth),
  )
  camera.lookAt(TARGET)
}

/** 3D 画布实际可绘制区域：矮横屏时顶部让出四维时间条，投影/拾取/尺寸都以画布矩形为准 */
function canvasRect(): { left: number; top: number; width: number; height: number } {
  const rect = boundCanvas?.getBoundingClientRect?.()
  if (rect && rect.width > 0 && rect.height > 0) {
    return { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
  }
  return { left: 0, top: 0, width: Math.max(1, window.innerWidth), height: Math.max(1, window.innerHeight) }
}

type ProjectedLabelBox = { left: number; right: number; top: number; bottom: number }

function labelBoxesOverlap(a: ProjectedLabelBox, b: ProjectedLabelBox, gap: number) {
  return a.left < b.right + gap && a.right + gap > b.left && a.top < b.bottom + gap && a.bottom + gap > b.top
}

// 底部浮岛实际顶沿：真机上 bottom 含 safe-area-inset-bottom，会随导航条/旋转在 304~335px 间变化，
// 不能写死 vh-100（曾导致角门底沿 311 与浮岛顶 304 叠 7px）。用计算后的 bottom + 实际高度反推。
function bottomDockTop(vh: number) {
  let top = vh
  if (typeof document === 'undefined') return top
  document.querySelectorAll<HTMLElement>('.bar-cluster').forEach((el) => {
    const cs = window.getComputedStyle(el)
    if (cs.display === 'none' || cs.visibility === 'hidden') return
    const h = el.offsetHeight || el.getBoundingClientRect().height
    const bottom = Number.parseFloat(cs.bottom)
    if (h > 0 && Number.isFinite(bottom)) top = Math.min(top, vh - bottom - h)
  })
  return top
}

function projectLabels() {
  if (!camera) return
  const rect = canvasRect()
  const w = rect.width
  const h = rect.height
  const v = new THREE.Vector3()
  // 矮横屏真机（触屏）上标注受 44px 触控下限钳制，投影锚点又密集；这里按真实盒子做避让，
  // 并把底沿抬到底部浮岛上方，避免「后院/东厢」叠字和「角门」被浮岛盖住。
  const compactLandscape = typeof window.matchMedia === 'function'
    && window.matchMedia('(orientation: landscape) and (max-height: 520px)').matches
  const labelEls = compactLandscape ? rootRef.value?.querySelectorAll<HTMLElement>('.hall-label') : null
  const vh = window.innerHeight
  const regularMinY = rect.top > 0 ? rect.top + 36 : 0
  const regularMaxY = rect.top + h - 6
  const compactMaxY = Math.min(regularMaxY, vh - 100, bottomDockTop(vh) - 12)
  const placed: ProjectedLabelBox[] = []
  ZONES.forEach((z, index) => {
    const anchor = anchorVecs.get(z.id)
    if (!anchor) return
    v.copy(anchor).project(camera!)
    const rawX = (v.x * 0.5 + 0.5) * w
    const rawY = (-v.y * 0.5 + 0.5) * h
    let x = rect.left + Math.min(w - 8, Math.max(8, rawX))
    let y = Math.min(regularMaxY, Math.max(regularMinY, rect.top + rawY))
    if (compactLandscape) {
      const el = labelEls?.[index]
      const lw = Math.max(44, el?.offsetWidth || 56)
      const lh = Math.max(28, el?.offsetHeight || 30)
      const gap = 4
      const clampX = (candidate: number) => rect.left + Math.min(w - 8 - lw / 2, Math.max(8 + lw / 2, candidate))
      const clampY = (candidate: number) => Math.min(compactMaxY, Math.max(rect.top + 4 + lh, candidate))
      x = clampX(x)
      y = clampY(y)
      let box: ProjectedLabelBox = { left: x - lw / 2, right: x + lw / 2, top: y - lh, bottom: y }
      const collides = (candidate: ProjectedLabelBox) => placed.some((p) => labelBoxesOverlap(p, candidate, gap))
      if (collides(box)) {
        const candidates: { x: number; y: number }[] = []
        for (const p of placed) {
          if (!labelBoxesOverlap(p, box, gap)) continue
          // 0.5px 余量：候选盒子恰好贴边时浮点误差会让 collides 误判，导致只能往上跳
          candidates.push({ x: clampX(p.left - gap - lw / 2 - 0.5), y })
          candidates.push({ x: clampX(p.right + gap + lw / 2 + 0.5), y })
          candidates.push({ x, y: clampY(p.top - gap - 0.5) })
        }
        let best: { x: number; y: number } | null = null
        let bestCost = Number.POSITIVE_INFINITY
        for (const candidate of candidates) {
          const nextBox: ProjectedLabelBox = {
            left: candidate.x - lw / 2,
            right: candidate.x + lw / 2,
            top: candidate.y - lh,
            bottom: candidate.y,
          }
          if (collides(nextBox)) continue
          const cost = Math.abs(candidate.x - x) + Math.abs(candidate.y - y) * 1.5
          if (cost < bestCost) {
            bestCost = cost
            best = candidate
          }
        }
        if (best) {
          x = best.x
          y = best.y
          box = { left: x - lw / 2, right: x + lw / 2, top: y - lh, bottom: y }
        }
      }
      placed.push(box)
    }
    const prev = labelPos[z.id]
    if (!prev) {
      labelPos[z.id] = { x, y }
    } else if (Math.abs(prev.x - x) > 0.3 || Math.abs(prev.y - y) > 0.3) {
      prev.x = x
      prev.y = y
    }
  })
}

function applyTimeMood() {
  const offset = timeOffset.value
  const strength = Math.min(1, Math.abs(offset) / 7)
  if (moonMoodLight && hemiMoodLight) {
    if (offset < 0) {
      // 回看：偏暖旧宣纸色温，越往回越沉静
      moonMoodLight.color.setHex(0xdcc7a6)
      moonMoodLight.intensity = 1.35 - strength * 0.22
      hemiMoodLight.intensity = 1.22 - strength * 0.18
    } else if (offset > 0) {
      // 预判：偏冷晨曦色温，越往前越亮（仍是同一院落，不是“未来特效”）
      moonMoodLight.color.setHex(0xe9f0f9)
      moonMoodLight.intensity = 1.35 + strength * 0.24
      hemiMoodLight.intensity = 1.22 + strength * 0.18
    } else {
      moonMoodLight.color.setHex(0xe2ecf8)
      moonMoodLight.intensity = 1.35
      hemiMoodLight.intensity = 1.22
    }
  }
  if (renderer) {
    renderer.toneMappingExposure = offset < 0 ? 1.12 - strength * 0.1 : offset > 0 ? 1.12 + strength * 0.1 : 1.12
  }
}

function renderFrame() {
  if (!renderer || !scene || !camera) return
  updateCamera()
  renderer.render(scene, camera)
  projectLabels()
  if (!ready.value) ready.value = true
}

function requestRender() {
  if (disposed || renderQueued || !renderer) return
  renderQueued = true
  rafId = requestAnimationFrame(() => {
    renderQueued = false
    renderFrame()
  })
}

// ---------- 交互（经由 SurfaceStage 共享命中层） ----------

function pickAt(clientX: number, clientY: number): ZoneId | null {
  if (!raycaster || !camera) return null
  const rect = canvasRect()
  if (clientX < rect.left || clientX > rect.left + rect.width || clientY < rect.top || clientY > rect.top + rect.height) return null
  const nx = ((clientX - rect.left) / rect.width) * 2 - 1
  const ny = -((clientY - rect.top) / rect.height) * 2 + 1
  raycaster.setFromCamera(new THREE.Vector2(nx, ny), camera)
  const hits = raycaster.intersectObjects(pickMeshes, false)
  const id = hits[0]?.object.userData.hallZoneId as ZoneId | undefined
  return id ?? null
}

function onPointerDown(e: PointerEvent) {
  if (e.button !== 0 && e.pointerType === 'mouse') return
  drag = { id: e.pointerId, lastX: e.clientX, lastY: e.clientY, moved: false }
  suppressClick = false
  if (sharedHit) sharedHit.style.cursor = 'grabbing'
  try { sharedHit?.setPointerCapture(e.pointerId) } catch { /* noop */ }
}

function onPointerMove(e: PointerEvent) {
  if (drag && drag.id === e.pointerId) {
    const dx = e.clientX - drag.lastX
    const dy = e.clientY - drag.lastY
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true
    drag.lastX = e.clientX
    drag.lastY = e.clientY
    if (sharedHit) sharedHit.style.cursor = 'grabbing'
    azimuth = Math.min(BASE_AZIMUTH + MAX_AZIMUTH_DELTA, Math.max(BASE_AZIMUTH - MAX_AZIMUTH_DELTA, azimuth - dx * 0.0038))
    polar = Math.min(BASE_POLAR + MAX_POLAR_DELTA, Math.max(BASE_POLAR - MAX_POLAR_DELTA, polar + dy * 0.0014))
    syncRotated()
    requestRender()
    return
  }
  const hit = pickAt(e.clientX, e.clientY)
  if (sharedHit) sharedHit.style.cursor = hit ? 'pointer' : 'grab'
  if (hit !== hoveredId.value) setHovered(hit)
}

function endDrag(e: PointerEvent) {
  if (!drag || drag.id !== e.pointerId) return
  suppressClick = drag.moved
  drag = null
  if (sharedHit) sharedHit.style.cursor = 'grab'
  try { sharedHit?.releasePointerCapture(e.pointerId) } catch { /* noop */ }
  if (suppressClick) setTimeout(() => { suppressClick = false }, 0)
}

function onPointerLeave() {
  if (!drag) {
    setHovered(null)
    if (sharedHit) sharedHit.style.cursor = 'grab'
  }
}

/** 双击空白处回正视角（点到物件/标注时不触发，避免误跳转） */
function onDblClick(e: MouseEvent) {
  if (pickAt(e.clientX, e.clientY) === null && isRotated.value) resetView()
}

/** WebGL 上下文丢失：降级到 DOM 入口，避免留一块黑屏且无法操作 */
function onContextLost(e: Event) {
  e.preventDefault()
  if (disposed) return
  cancelAnimationFrame(rafId)
  renderQueued = false
  error.value = true
  ready.value = false
  renderer?.dispose()
  renderer = null
}

function onClick(e: MouseEvent) {
  if (suppressClick) return
  const id = pickAt(e.clientX, e.clientY)
  if (!id) return
  const zone = ZONES.find(z => z.id === id)
  if (zone) enter(zone)
}

let resizeSettleTimer = 0
let resizeSettleLateTimer = 0
function onResize() {
  if (!renderer || !camera) return
  const rect = canvasRect()
  const w = rect.width
  const h = rect.height
  renderer.setSize(w, h, false)
  camera.aspect = w / Math.max(1, h)
  camera.updateProjectionMatrix()
  requestRender()
  // 旋转/返回院落时安全区与海报模式底栏 bottom 往往晚几帧才稳定，补两次重投影，避免标注压到底栏
  window.clearTimeout(resizeSettleTimer)
  window.clearTimeout(resizeSettleLateTimer)
  resizeSettleTimer = window.setTimeout(() => {
    if (!disposed) requestRender()
  }, 180)
  resizeSettleLateTimer = window.setTimeout(() => {
    if (!disposed) requestRender()
  }, 700)
}

onMounted(() => {
  const canvas = canvasRef.value
  if (!canvas) return
  boundCanvas = canvas
  canvas.addEventListener('webglcontextlost', onContextLost)
  const startRect = canvasRect()
  const w = window.innerWidth || startRect.width
  const h = startRect.height
  const lowPower = w < 768 || (navigator.hardwareConcurrency || 4) <= 4
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !lowPower,
      alpha: true,
      powerPreference: 'low-power',
    })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
    renderer.setSize(startRect.width, h, false)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.12

    scene = buildCourtyard()
    addPickTargets(scene)
    addRings(scene)
    addAnchors()

    camera = new THREE.PerspectiveCamera(BASE_FOV, startRect.width / Math.max(1, h), 0.3, 200)
    raycaster = new THREE.Raycaster()
    applyTimeMood()
    updateCamera()
    renderFrame()
  } catch {
    error.value = true
    ready.value = false
    renderer?.dispose()
    renderer = null
    return
  }

  if (disposed) {
    cleanup()
    return
  }

  // 共享命中层：拖拽环视 + hover + 点击区域；标注按钮自身可点
  sharedHit = (rootRef.value?.closest('.surface-stage') as HTMLElement | null)
    ?.querySelector('.shell-hit-layer') as HTMLElement | null
  if (sharedHit) {
    sharedHit.style.touchAction = 'none'
    sharedHit.style.userSelect = 'none'
    sharedHit.style.cursor = 'grab'
    sharedHit.addEventListener('pointerdown', onPointerDown)
    sharedHit.addEventListener('pointermove', onPointerMove)
    sharedHit.addEventListener('pointerup', endDrag)
    sharedHit.addEventListener('pointercancel', endDrag)
    sharedHit.addEventListener('pointerleave', onPointerLeave)
    sharedHit.addEventListener('click', onClick)
    sharedHit.addEventListener('dblclick', onDblClick)
  }
  window.addEventListener('resize', onResize)
  window.addEventListener('storage', onStorageSync)
  window.addEventListener('pageshow', onPageShow)
  window.addEventListener('keydown', onLedgerKeydown)
  resizeObs = new ResizeObserver(() => onResize())
  resizeObs.observe(document.documentElement)
  resizeObs.observe(canvas)

  // v1.6 回程门：从 3D 房间点「← 时间账本」回到院落时，自动打开同一天时间账本（T 已保存在 localStorage）
  if (router.currentRoute.value.query.ledger === '1') {
    window.setTimeout(() => {
      if (disposed) return
      openLedger()
      const q = { ...router.currentRoute.value.query }
      delete q.ledger
      delete q.surface
      void router.replace({ path: router.currentRoute.value.path, query: q })
    }, 320)
  }
})

function cleanup() {
  disposed = true
  cancelAnimationFrame(rafId)
  window.clearTimeout(resizeSettleTimer)
  window.clearTimeout(resizeSettleLateTimer)
  resizeObs?.disconnect()
  resizeObs = null
  window.removeEventListener('resize', onResize)
  window.removeEventListener('storage', onStorageSync)
  window.removeEventListener('pageshow', onPageShow)
  window.removeEventListener('keydown', onLedgerKeydown)
  ledgerOpen.value = false
  if (sharedHit) {
    sharedHit.removeEventListener('pointerdown', onPointerDown)
    sharedHit.removeEventListener('pointermove', onPointerMove)
    sharedHit.removeEventListener('pointerup', endDrag)
    sharedHit.removeEventListener('pointercancel', endDrag)
    sharedHit.removeEventListener('pointerleave', onPointerLeave)
    sharedHit.removeEventListener('click', onClick)
    sharedHit.removeEventListener('dblclick', onDblClick)
    sharedHit.style.touchAction = ''
    sharedHit.style.userSelect = ''
    sharedHit.style.cursor = ''
    sharedHit = null
  }
  boundCanvas?.removeEventListener('webglcontextlost', onContextLost)
  boundCanvas = null
  pickMeshes = []
  rings.clear()
  anchorVecs.clear()
  if (scene) {
    scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh
      if (mesh.geometry) mesh.geometry.dispose()
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined
      if (Array.isArray(mat)) mat.forEach(m => m.dispose())
      else if (mat) mat.dispose()
    })
  }
  MAT_CACHE.forEach(m => m.dispose())
  MAT_CACHE.clear()
  roofMatShared?.dispose()
  roofMatShared = null
  roofTexShared?.dispose()
  roofTexShared = null
  renderer?.dispose()
  renderer = null
  scene = null
  camera = null
  raycaster = null
}

onUnmounted(cleanup)
</script>

<style scoped>
.hall-3d-surface {
  --hall-canvas-top: 0px;
  position: fixed;
  inset: 0;
  /* 高于 SurfaceStage 的共享命中层（raised+4），否则标注按钮会被命中层盖住；
     根节点 pointer-events:none，空白处事件穿透给命中层处理拖拽/点击 */
  z-index: calc(var(--hf-z-raised) + 5);
  pointer-events: none;
  overflow: hidden;
  user-select: none;
  -webkit-user-select: none;
  background:
    radial-gradient(62% 46% at 70% 4%, rgba(170, 192, 214, 0.14), transparent 68%),
    radial-gradient(120% 90% at 30% 8%, #28323d 0%, #141b23 52%, #070a0e 100%);
}
.hall-3d-canvas {
  position: fixed;
  top: var(--hall-canvas-top, 0px);
  left: 0;
  right: 0;
  bottom: auto;
  width: 100%;
  height: calc(100% - var(--hall-canvas-top, 0px));
  display: block;
  pointer-events: none;
}
.hall-labels {
  position: fixed;
  inset: 0;
  pointer-events: none;
}
.hall-label {
  position: fixed;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(212, 165, 116, 0.28);
  background: rgba(12, 11, 10, 0.74);
  color: #efe0c7;
  font-size: var(--hf-f-xs);
  line-height: 1;
  letter-spacing: 0.4px;
  cursor: pointer;
  pointer-events: auto;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.32);
  transition: background 160ms ease, border-color 160ms ease, color 160ms ease;
}
.hall-label:hover,
.hall-label:focus-visible,
.hall-label.is-active {
  border-color: rgba(212, 165, 116, 0.86);
  background: rgba(46, 33, 22, 0.92);
  color: #fff3de;
}
.hall-label-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--accent, #d4a574);
  box-shadow: 0 0 8px rgba(212, 165, 116, 0.7);
}
.hall-label-hint {
  color: rgba(239, 224, 199, 0.52);
  font-size: var(--hf-f-xs);
  margin-left: 2px;
}
.surface-hint {
  position: fixed;
  left: 50%;
  /* 置顶居中：避免与院落底部的前景标注及底部浮岛重叠 */
  top: calc(10px + env(safe-area-inset-top, 0px));
  transform: translateX(-50%);
  font-size: var(--hf-f-xs);
  letter-spacing: 0.5px;
  color: color-mix(in srgb, var(--accent-text, var(--accent)) 80%, transparent);
  background: rgba(8, 11, 20, 0.5);
  padding: 4px var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  backdrop-filter: blur(4px);
  pointer-events: none;
  opacity: 0.62;
  white-space: nowrap;
}
.hall-3d-surface.is-past {
  background:
    radial-gradient(62% 46% at 70% 4%, rgba(208, 180, 132, 0.16), transparent 68%),
    radial-gradient(120% 90% at 30% 8%, #35302a 0%, #1d1812 52%, #0a0806 100%);
}
.hall-3d-surface.is-future {
  background:
    radial-gradient(62% 46% at 70% 4%, rgba(194, 216, 236, 0.2), transparent 68%),
    radial-gradient(120% 90% at 30% 8%, #2c3b45 0%, #17232c 52%, #080f14 100%);
}
.hall-time {
  position: fixed;
  left: 50%;
  top: calc(40px + env(safe-area-inset-top, 0px));
  transform: translateX(-50%);
  width: min(520px, calc(100vw - 24px));
  box-sizing: border-box;
  padding: 9px 13px 7px;
  border-radius: 14px;
  border: 1px solid rgba(212, 165, 116, 0.32);
  background: rgba(9, 11, 15, 0.82);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.38);
  backdrop-filter: blur(10px);
  color: #efe0c7;
  pointer-events: auto;
  z-index: 3;
}
.hall-time.is-future {
  border-color: rgba(156, 190, 218, 0.42);
  background: rgba(9, 15, 21, 0.84);
}
.hall-time-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 8px;
}
.hall-time-badge {
  flex: 0 0 auto;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(212, 165, 116, 0.18);
  color: #f0d0a2;
  font-size: 10.5px;
  line-height: 1.3;
  letter-spacing: 0.4px;
}
.hall-time.is-past .hall-time-badge {
  background: rgba(198, 160, 106, 0.24);
  color: #f6dcb4;
}
.hall-time.is-future .hall-time-badge {
  background: rgba(140, 180, 212, 0.24);
  color: #d6e9f8;
}
.hall-time-date {
  flex: 0 0 auto;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.4px;
  color: #f7ebd7;
}
.hall-time-summary {
  flex: 1 1 180px;
  min-width: 0;
  font-size: 11.5px;
  line-height: 1.35;
  color: rgba(241, 228, 208, 0.8);
}
.hall-time-ledger-btn {
  flex: 0 0 auto;
  height: 22px;
  padding: 0 8px;
  border-radius: 999px;
  border: 1px solid rgba(212, 165, 116, 0.34);
  background: rgba(212, 165, 116, 0.12);
  color: #f2d8b2;
  font-size: 10.5px;
  line-height: 1;
  letter-spacing: 0.3px;
  cursor: pointer;
  pointer-events: auto;
}
.hall-time-ledger-btn:hover,
.hall-time-ledger-btn:focus-visible {
  border-color: rgba(212, 165, 116, 0.88);
  background: rgba(56, 40, 26, 0.94);
  outline: none;
}
.hall-time.is-future .hall-time-ledger-btn {
  border-color: rgba(156, 190, 218, 0.42);
  background: rgba(140, 180, 212, 0.14);
  color: #dcebf7;
}
.hall-time-controls {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 5px;
}
.hall-time-arrow,
.hall-time-today {
  flex: 0 0 auto;
  height: 24px;
  border-radius: 999px;
  border: 1px solid rgba(212, 165, 116, 0.3);
  background: rgba(34, 25, 18, 0.78);
  color: #f0dcc0;
  font-size: 12px;
  line-height: 1;
  cursor: pointer;
  pointer-events: auto;
}
.hall-time-arrow {
  width: 24px;
  padding: 0;
  font-size: 15px;
}
.hall-time-today {
  padding: 0 9px;
  letter-spacing: 0.3px;
}
.hall-time-arrow:hover,
.hall-time-arrow:focus-visible,
.hall-time-today:hover,
.hall-time-today:focus-visible {
  border-color: rgba(212, 165, 116, 0.86);
  background: rgba(56, 40, 26, 0.92);
  outline: none;
}
.hall-time-today.is-current {
  opacity: 0.55;
}
.hall-time.is-future .hall-time-arrow,
.hall-time.is-future .hall-time-today {
  border-color: rgba(156, 190, 218, 0.36);
  background: rgba(18, 31, 42, 0.82);
  color: #dcebf7;
}
.hall-time-range {
  flex: 1 1 auto;
  min-width: 0;
  height: 24px;
  margin: 0;
  accent-color: #d4a574;
  cursor: pointer;
  pointer-events: auto;
}
.hall-time.is-future .hall-time-range {
  accent-color: #9cc2dc;
}
.hall-time-legend {
  display: flex;
  justify-content: space-between;
  margin-top: 1px;
  padding: 0 2px;
  font-size: 10px;
  letter-spacing: 0.3px;
  color: rgba(239, 224, 199, 0.48);
}
.hall-time.is-future .hall-time-legend {
  color: rgba(198, 222, 240, 0.56);
}
.hall-ledger-backdrop {
  position: fixed;
  inset: 0;
  z-index: 8;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  padding: 18px;
  background: rgba(4, 5, 8, 0.62);
  backdrop-filter: blur(3px);
  pointer-events: auto;
}
.hall-ledger {
  width: min(560px, 100%);
  max-height: min(76vh, 660px);
  overflow-y: auto;
  overscroll-behavior: contain;
  box-sizing: border-box;
  padding: 16px 18px 14px;
  border-radius: 18px;
  border: 1px solid rgba(147, 108, 66, 0.36);
  background: linear-gradient(180deg, #f5ebda 0%, #eadbc2 100%);
  color: #2f2418;
  box-shadow: 0 22px 60px rgba(0, 0, 0, 0.52);
  text-align: left;
}
.hall-ledger.is-future {
  border-color: rgba(92, 126, 154, 0.42);
  background: linear-gradient(180deg, #eef1ef 0%, #dee5e2 100%);
  color: #22303a;
}
.hall-ledger-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}
.hall-ledger-title-wrap {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.hall-ledger-stamp {
  align-self: flex-start;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(122, 66, 34, 0.12);
  color: #8a4f31;
  font-size: 10.5px;
  line-height: 1.3;
  letter-spacing: 0.5px;
}
.hall-ledger.is-future .hall-ledger-stamp {
  background: rgba(44, 87, 112, 0.12);
  color: #2c5970;
}
.hall-ledger h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 0.5px;
}
.hall-ledger-close {
  flex: 0 0 auto;
  width: 28px;
  height: 28px;
  padding: 0;
  border-radius: 50%;
  border: 1px solid rgba(95, 70, 45, 0.28);
  background: rgba(255, 255, 255, 0.35);
  color: inherit;
  font-size: 19px;
  line-height: 1;
  cursor: pointer;
}
.hall-ledger-close:hover,
.hall-ledger-close:focus-visible {
  border-color: rgba(95, 70, 45, 0.7);
  background: rgba(255, 255, 255, 0.62);
  outline: none;
}
.hall-ledger-summary {
  margin: 8px 0 12px;
  padding: 8px 10px;
  border-left: 2px solid rgba(145, 96, 54, 0.45);
  background: rgba(255, 255, 255, 0.28);
  font-size: 12px;
  line-height: 1.5;
}
.hall-ledger.is-future .hall-ledger-summary {
  border-left-color: rgba(51, 100, 126, 0.45);
}
.hall-ledger-week-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
  margin: 0 0 4px;
  font-size: 10px;
  letter-spacing: 0.4px;
  color: #6b543c;
}
.hall-ledger-week-head small {
  font-size: 9.5px;
  opacity: 0.62;
  letter-spacing: 0;
}
.hall-ledger-week {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 4px;
  margin: 0 0 8px;
}
.hall-ledger-day {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  min-width: 0;
  padding: 4px 2px;
  border: 1px solid rgba(120, 85, 50, 0.16);
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.24);
  color: #4a3522;
  font: inherit;
  line-height: 1.2;
  cursor: pointer;
  transition: background 0.18s, border-color 0.18s;
}
.hall-ledger-day-date {
  font-size: 10px;
  font-variant-numeric: tabular-nums;
  opacity: 0.78;
  white-space: nowrap;
}
.hall-ledger-day-count {
  font-size: 9.5px;
  opacity: 0.62;
  white-space: nowrap;
}
.hall-ledger-day.is-empty {
  opacity: 0.62;
}
.hall-ledger-day.is-active {
  border-color: rgba(120, 80, 45, 0.62);
  background: rgba(255, 246, 225, 0.78);
  box-shadow: inset 0 0 0 1px rgba(120, 80, 45, 0.2);
  opacity: 1;
}
.hall-ledger-day.is-active .hall-ledger-day-count {
  opacity: 0.82;
  color: #7a4e26;
}
.hall-ledger-day:hover,
.hall-ledger-day:focus-visible {
  border-color: rgba(120, 85, 50, 0.52);
  background: rgba(255, 250, 238, 0.72);
  outline: none;
}
.hall-ledger-trail {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 3px;
  margin: 0 0 8px;
  font-size: 10.5px;
  line-height: 1.3;
  color: #6b543c;
}
.hall-ledger-trail-label {
  margin-right: 3px;
  font-size: 10px;
  letter-spacing: 0.5px;
  opacity: 0.72;
}
.hall-ledger-stop-wrap {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex: 0 0 auto;
  white-space: nowrap;
}
.hall-ledger-arrow {
  opacity: 0.42;
  font-size: 10px;
}
.hall-ledger-stop {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  flex: 0 0 auto;
  white-space: nowrap;
  line-height: 1.2;
  padding: 2px 7px;
  border: 1px solid rgba(120, 85, 50, 0.22);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.36);
  color: #4a3522;
  font: inherit;
  font-size: 10.5px;
  cursor: pointer;
  transition: background 0.18s, border-color 0.18s;
}
.hall-ledger-stop small {
  font-size: 9.5px;
  opacity: 0.62;
  font-variant-numeric: tabular-nums;
}
.hall-ledger-stop em {
  font-style: normal;
  font-size: 9.5px;
  color: #8a5628;
}
.hall-ledger-stop:hover,
.hall-ledger-stop:focus-visible {
  border-color: rgba(120, 85, 50, 0.52);
  background: rgba(255, 250, 238, 0.72);
  outline: none;
}
.hall-ledger-h3 {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin: 12px 0 6px;
  font-size: 12.5px;
  font-weight: 700;
  letter-spacing: 0.4px;
}
.hall-ledger-h3 small {
  font-size: 10.5px;
  font-weight: 400;
  opacity: 0.62;
}
.hall-ledger-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.hall-ledger-list li {
  display: grid;
  grid-template-columns: 42px 40px 1fr;
  align-items: start;
  gap: 8px;
  padding: 7px 8px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.38);
  border: 1px solid rgba(120, 85, 50, 0.12);
}
.hall-ledger-list li.is-linkable {
  position: relative;
  padding-right: 52px;
  cursor: pointer;
  transition: background 0.18s, border-color 0.18s;
}
.hall-ledger-list li.is-linkable:hover,
.hall-ledger-list li.is-linkable:focus-visible {
  background: rgba(255, 255, 255, 0.68);
  border-color: rgba(120, 85, 50, 0.38);
  outline: none;
}
.hall-ledger-go {
  position: absolute;
  right: 9px;
  top: 50%;
  transform: translateY(-50%);
  font-size: 10px;
  color: #7d4a23;
  opacity: 0.72;
  white-space: nowrap;
  pointer-events: none;
}
.hall-ledger-time {
  padding-top: 1px;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  opacity: 0.68;
}
.hall-ledger-kind {
  justify-self: start;
  padding: 2px 6px;
  border-radius: 999px;
  background: rgba(140, 94, 48, 0.14);
  color: #7d4a23;
  font-size: 10px;
  line-height: 1.2;
  white-space: nowrap;
}
.hall-ledger-list li.is-reading .hall-ledger-kind {
  background: rgba(54, 96, 82, 0.13);
  color: #2f6152;
}
.hall-ledger-list li.is-journal .hall-ledger-kind {
  background: rgba(96, 86, 44, 0.14);
  color: #655a2c;
}
.hall-ledger-list li.is-anchor .hall-ledger-kind {
  background: rgba(130, 58, 48, 0.13);
  color: #7c3a32;
}
.hall-ledger-list li.is-nap .hall-ledger-kind {
  background: rgba(68, 84, 104, 0.13);
  color: #41566b;
}
.hall-ledger-list li.is-garden .hall-ledger-kind {
  background: rgba(55, 104, 58, 0.14);
  color: #356a39;
}
.hall-ledger-list li.is-rest .hall-ledger-kind {
  background: rgba(46, 98, 98, 0.14);
  color: #2c6060;
}
.hall-ledger-list li.is-advisor .hall-ledger-kind {
  background: rgba(98, 74, 128, 0.14);
  color: #5e467e;
}
.hall-ledger-list li.is-study .hall-ledger-kind {
  background: rgba(64, 100, 92, 0.14);
  color: #3c665c;
}
.hall-ledger-body {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.hall-ledger-body strong {
  font-size: 12px;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.hall-ledger-body small {
  font-size: 10.5px;
  line-height: 1.4;
  opacity: 0.72;
  overflow-wrap: anywhere;
}
.hall-ledger-empty {
  margin: 0;
  padding: 14px 12px;
  border-radius: 10px;
  border: 1px dashed rgba(120, 85, 50, 0.32);
  background: rgba(255, 255, 255, 0.22);
  font-size: 12px;
  line-height: 1.5;
}
.hall-ledger-basis {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.hall-ledger-basis-row {
  display: grid;
  grid-template-columns: 42px minmax(40px, 1fr) 142px;
  align-items: center;
  gap: 8px;
  padding: 4px 6px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.24);
  font-size: 10.5px;
}
.hall-ledger-basis-row.is-empty {
  opacity: 0.58;
}
.basis-date {
  font-variant-numeric: tabular-nums;
}
.basis-bars {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.basis-bars i {
  display: block;
  height: 5px;
  border-radius: 999px;
}
.basis-bar-focus {
  background: linear-gradient(90deg, #b77a3e, #d6a45f);
}
.basis-bar-reading {
  background: linear-gradient(90deg, #3e7a69, #6ea691);
}
.basis-text {
  text-align: right;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  opacity: 0.86;
}
.hall-ledger-legend {
  display: flex;
  gap: 12px;
  margin-top: 6px;
  font-size: 10px;
  opacity: 0.68;
}
.hall-ledger-legend span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.hall-ledger-legend i {
  display: inline-block;
  width: 12px;
  height: 5px;
  border-radius: 999px;
}
.hall-ledger-legend .is-focus {
  background: #b77a3e;
}
.hall-ledger-legend .is-reading {
  background: #3e7a69;
}
.hall-ledger-formulas {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.hall-ledger-formulas li {
  padding: 5px 8px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.28);
  font-size: 11px;
  line-height: 1.45;
  font-variant-numeric: tabular-nums;
}
.hall-ledger-planned {
  margin-top: 8px;
  padding: 7px 9px;
  border-radius: 10px;
  border: 1px dashed rgba(100, 80, 50, 0.28);
  background: rgba(255, 255, 255, 0.22);
  font-size: 11px;
  line-height: 1.5;
}
.hall-ledger-planned span {
  display: inline-block;
  margin: 2px 4px 0 0;
  font-weight: 600;
}
.hall-ledger-note {
  margin: 10px 0 0;
  padding-top: 8px;
  border-top: 1px solid rgba(100, 80, 50, 0.16);
  font-size: 10.5px;
  line-height: 1.5;
  opacity: 0.7;
}
.hall-reset {
  position: fixed;
  left: calc(14px + env(safe-area-inset-left, 0px));
  top: calc(10px + env(safe-area-inset-top, 0px));
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 10px;
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(212, 165, 116, 0.34);
  background: rgba(10, 12, 16, 0.58);
  color: color-mix(in srgb, var(--accent-text, var(--accent)) 86%, #fff 14%);
  font-size: var(--hf-f-xs);
  line-height: 1;
  letter-spacing: 0.5px;
  cursor: pointer;
  pointer-events: auto;
  opacity: 0.78;
  transition: opacity 160ms ease, border-color 160ms ease, background 160ms ease;
}
.hall-reset:hover,
.hall-reset:focus-visible {
  opacity: 1;
  border-color: rgba(212, 165, 116, 0.86);
  background: rgba(34, 25, 18, 0.88);
  outline: none;
}
.hall-fallback {
  position: fixed;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  color: #efe0c7;
  padding: 24px;
  text-align: center;
  pointer-events: auto;
}
.hall-fallback-title { margin: 0; font-size: 16px; letter-spacing: 1px; }
.hall-fallback-sub { margin: 0; font-size: var(--hf-f-sm); opacity: 0.68; }
.hall-fallback-list { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; margin-top: 6px; }
.hall-fallback-btn {
  padding: 8px 14px;
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--accent-rgb), .35);
  background: rgba(24, 19, 15, 0.85);
  color: var(--accent-text);
  font-size: var(--hf-f-sm);
  cursor: pointer;
}
.hall-fallback-btn:hover,
.hall-fallback-btn:focus-visible { border-color: rgba(var(--accent-rgb), .9); }

@media (max-width: 640px) {
  .hall-label { padding: 5px 8px; }
  .hall-label-hint { display: none; }
  .surface-hint { font-size: 11px; }
  .hall-time {
    top: calc(38px + env(safe-area-inset-top, 0px));
    width: calc(100vw - 20px);
    padding: 7px 10px 5px;
    border-radius: 12px;
  }
  .hall-time-head { gap: 3px 6px; }
  .hall-time-summary { flex-basis: 100%; padding-right: 100px; font-size: 10.5px; }
  .hall-time-ledger-btn { position: absolute; right: 9px; top: 7px; height: 24px; padding: 0 9px; }
  /* 两个按钮并排固定在右上：账本占 right:9px，巡礼让位到其左侧，互不遮挡 */
  .hall-time-tour-btn { right: 56px; }
  .hall-time-controls { margin-top: 3px; gap: 5px; }
  .hall-time-arrow, .hall-time-today { height: 26px; }
  .hall-time-arrow { width: 26px; }
  .hall-time-legend { display: none; }
  .hall-ledger-backdrop { padding: 10px; }
  .hall-ledger { width: 100%; max-height: 74vh; padding: 13px 13px 12px; border-radius: 16px; }
  .hall-ledger h2 { font-size: 15px; }
  .hall-ledger-summary { margin: 6px 0 8px; padding: 6px 8px; font-size: 11px; }
  .hall-ledger-week-head { margin-bottom: 3px; font-size: 9.5px; }
  .hall-ledger-week-head small { font-size: 9px; }
  .hall-ledger-week { gap: 3px; margin-bottom: 6px; }
  .hall-ledger-day { padding: 2px 1px; border-radius: 8px; }
  .hall-ledger-day-date { font-size: 9.5px; }
  .hall-ledger-day-count { font-size: 9px; }
  .hall-ledger-trail { gap: 4px 3px; margin-bottom: 6px; font-size: 10px; }
  .hall-ledger-arrow { display: none; }
  .hall-ledger-stop { padding: 2px 7px; font-size: 10px; }
  .hall-ledger-stop small, .hall-ledger-stop em { font-size: 9px; }
  .hall-ledger-list li { grid-template-columns: 38px 38px 1fr; gap: 6px; padding: 6px 7px; }
  .hall-ledger-list li.is-linkable { padding-right: 44px; }
  .hall-ledger-go { right: 6px; font-size: 9.5px; }
  .hall-ledger-basis-row { grid-template-columns: 34px minmax(32px, 1fr) 118px; gap: 6px; font-size: 10px; }
  /* 窄屏回正键移到左下，避开顶部四维时间卡 */
  .hall-reset {
    top: auto;
    bottom: calc(16px + env(safe-area-inset-bottom, 0px));
    left: calc(12px + env(safe-area-inset-left, 0px));
  }
}

/* 竖屏手机：院落横向较宽、按宽度适配后标注会挤在一起，
   改为院落下方两行胶囊入口，点位仍与 3D 区域 hover 联动 */
@media (max-width: 520px) and (orientation: portrait) {
  .hall-labels {
    inset: auto 16px auto 16px;
    top: 63%;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 6px;
  }
  .hall-label {
    position: static !important;
    transform: none !important;
    opacity: 1 !important;
    padding: 6px 8px;
    font-size: 12px;
  }
  .hall-label-dot { width: 4px; height: 4px; }
}

/* 矮横屏（安卓真机 914×411 等）：四维时间条压成顶栏一行，3D 画布让出顶栏高度，
   投影与拾取按画布实际矩形计算，避免时间面板盖住院落、标注被压住或掉出视口 */
@media (orientation: landscape) and (max-height: 520px) {
  .hall-3d-surface {
    --hall-canvas-top: calc(50px + env(safe-area-inset-top, 0px));
  }
  .surface-hint { display: none; }
  .hall-time {
    top: calc(6px + env(safe-area-inset-top, 0px));
    width: min(760px, calc(100vw - 24px));
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(180px, 230px);
    align-items: center;
    gap: 8px;
    padding: 4px 10px;
    border-radius: 10px;
  }
  .hall-time-head {
    flex-wrap: nowrap;
    gap: 4px 6px;
    min-width: 0;
    overflow: hidden;
  }
  .hall-time-summary {
    flex: 1 1 auto;
    min-width: 0;
    padding-right: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: 10.5px;
  }
  .hall-time-ledger-btn {
    position: static;
    right: auto;
    top: auto;
    height: 20px;
    padding: 0 7px;
  }
  .hall-time-tour-btn { right: auto; }
  .hall-time-controls {
    margin-top: 0;
    gap: 4px;
  }
  .hall-time-arrow,
  .hall-time-today { height: 22px; }
  .hall-time-arrow { width: 22px; }
  .hall-time-legend { display: none; }
  .hall-label {
    padding: 4px 8px;
    font-size: 11px;
  }
  .hall-label-hint { display: none; }
  .hall-reset {
    left: auto;
    top: auto;
    right: calc(12px + env(safe-area-inset-right, 0px));
    bottom: calc(10px + env(safe-area-inset-bottom, 0px));
  }
}

/* 触屏矮横屏：全局触控下限会把顶栏按钮抬到 44px、顶栏实际高约 54px，
   画布让到 62px；标注也受 44px 下限影响变得臃肿，这里保留 44px 命中区
   但把可见胶囊压回 30px 高，配合 projectLabels 的盒子避让避免叠字 */
@media (orientation: landscape) and (max-height: 520px) and (pointer: coarse) {
  .hall-3d-surface {
    --hall-canvas-top: calc(62px + env(safe-area-inset-top, 0px));
  }
  .hall-3d-surface .hall-labels .hall-label {
    min-height: 30px !important;
    min-width: 44px !important;
    padding: 4px 9px;
  }
  .hall-3d-surface .hall-labels .hall-label::before {
    content: '';
    position: absolute;
    inset: -7px -2px;
  }
}

/* ============================================================
   v1.8 视觉整容 · 墨金时鉴
   夜庭深色漆面 + 铜金发丝线 + 宋体日期 + 星轨式 7 天条；
   去掉浅色通用弹窗感，让账本像夜色庭院里的一只时鉴匣。
   ============================================================ */
.hall-ledger-backdrop {
  padding: 24px;
  background:
    radial-gradient(ellipse at 50% 34%, rgba(10, 16, 26, 0.42), rgba(3, 5, 9, 0.8) 74%);
  backdrop-filter: blur(8px) saturate(0.82);
  -webkit-backdrop-filter: blur(8px) saturate(0.82);
}
.hall-ledger {
  position: relative;
  display: flex;
  flex-direction: column;
  width: min(640px, 100%);
  max-height: min(80vh, 720px);
  padding: 22px 22px 0;
  overflow: hidden;
  border-radius: 22px;
  border: 1px solid rgba(222, 184, 112, 0.28);
  background:
    radial-gradient(120% 80% at 100% 0%, rgba(226, 184, 102, 0.1), transparent 46%),
    radial-gradient(90% 60% at 0% 100%, rgba(92, 130, 124, 0.08), transparent 55%),
    linear-gradient(168deg, #151a23 0%, #0f131b 46%, #0a0d14 100%);
  color: #f1e7d7;
  box-shadow:
    0 32px 90px rgba(0, 0, 0, 0.72),
    0 0 0 1px rgba(0, 0, 0, 0.55),
    inset 0 1px 0 rgba(255, 236, 200, 0.08);
  text-align: left;
}
.hall-ledger::before {
  content: "";
  position: absolute;
  inset: 7px;
  border: 1px solid rgba(226, 184, 102, 0.11);
  border-radius: 16px;
  pointer-events: none;
}
.hall-ledger > * { position: relative; z-index: 1; }
.hall-ledger.is-future {
  border-color: rgba(150, 190, 220, 0.28);
  background:
    radial-gradient(120% 80% at 100% 0%, rgba(140, 186, 224, 0.13), transparent 48%),
    linear-gradient(168deg, #131c27 0%, #0d141d 48%, #090e15 100%);
  color: #edf2f6;
}
.hall-ledger.is-future::before { border-color: rgba(150, 190, 220, 0.11); }

.hall-ledger-head { align-items: flex-start; gap: 12px; }
.hall-ledger-title-wrap { gap: 6px; }
.hall-ledger-stamp {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px 3px 8px;
  border-radius: 999px;
  border: 1px solid rgba(226, 184, 102, 0.28);
  background: rgba(226, 184, 102, 0.09);
  color: #e5c487;
  font-size: 10px;
  line-height: 1.35;
  letter-spacing: 1.4px;
}
.hall-ledger-stamp::before {
  content: "";
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #e2b866;
  box-shadow: 0 0 8px rgba(226, 184, 102, 0.85);
}
.hall-ledger.is-future .hall-ledger-stamp {
  border-color: rgba(156, 198, 230, 0.3);
  background: rgba(140, 186, 224, 0.1);
  color: #cfe5f6;
}
.hall-ledger.is-future .hall-ledger-stamp::before {
  background: #9cc8e6;
  box-shadow: 0 0 8px rgba(156, 200, 230, 0.8);
}
.hall-ledger h2 {
  margin: 0;
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 0 2px;
  font-family: "Songti SC", "STSong", "Noto Serif SC", Georgia, serif;
  font-weight: 600;
  letter-spacing: 0.6px;
  color: inherit;
}
.hall-ledger-title-date {
  font-size: 30px;
  line-height: 1.15;
  font-weight: 600;
  letter-spacing: 1px;
  color: #fbf1df;
}
.hall-ledger.is-future .hall-ledger-title-date { color: #f3f8fc; }
.hall-ledger-title-sub {
  font-size: 14px;
  font-weight: 400;
  letter-spacing: 1.2px;
  color: #b9aa93;
}
.hall-ledger.is-future .hall-ledger-title-sub { color: #9eb3c4; }
.hall-ledger-close {
  flex: 0 0 auto;
  width: 34px;
  height: 34px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border-radius: 50%;
  border: 1px solid rgba(226, 184, 102, 0.22);
  background: rgba(255, 245, 225, 0.045);
  color: #d8c6aa;
  font-size: 20px;
  font-weight: 300;
  line-height: 1;
  transition: border-color 0.18s, background 0.18s, color 0.18s;
}
.hall-ledger-close:hover,
.hall-ledger-close:focus-visible {
  border-color: rgba(226, 184, 102, 0.62);
  background: rgba(226, 184, 102, 0.14);
  color: #ffe4b4;
  outline: none;
}
.hall-ledger-summary {
  margin: 12px 0 14px;
  padding: 10px 13px;
  border-left: 2px solid rgba(226, 184, 102, 0.62);
  border-radius: 0 10px 10px 0;
  background: linear-gradient(90deg, rgba(226, 184, 102, 0.09), rgba(226, 184, 102, 0.025));
  color: #d9cbb6;
  font-size: 12.5px;
  line-height: 1.65;
  letter-spacing: 0.2px;
}
.hall-ledger.is-future .hall-ledger-summary {
  border-left-color: rgba(156, 198, 230, 0.6);
  background: linear-gradient(90deg, rgba(140, 186, 224, 0.1), rgba(140, 186, 224, 0.025));
  color: #cbd9e4;
}

.hall-ledger-week-head {
  margin: 0 2px 7px;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 1px;
  color: #d8b981;
}
.hall-ledger-week-head small {
  font-size: 10px;
  letter-spacing: 0.2px;
  color: #8d8478;
  opacity: 1;
}
.hall-ledger-week {
  position: relative;
  gap: 2px;
  margin: 0 0 12px;
  padding: 5px 5px 4px;
  border-radius: 14px;
  border: 1px solid rgba(226, 184, 102, 0.13);
  background: linear-gradient(180deg, rgba(255, 240, 212, 0.055), rgba(255, 240, 212, 0.018));
  overflow: visible;
}
.hall-ledger-week::before {
  content: "";
  position: absolute;
  left: 26px;
  right: 26px;
  top: 13px;
  height: 1px;
  background: linear-gradient(90deg, rgba(226, 184, 102, 0.08), rgba(226, 184, 102, 0.22) 55%, rgba(226, 184, 102, 0.45));
  pointer-events: none;
}
.hall-ledger-day {
  position: relative;
  z-index: 1;
  gap: 3px;
  padding: 5px 2px 4px;
  border: 1px solid transparent;
  border-radius: 11px;
  background: transparent;
  color: #c7bba8;
  opacity: 1;
  transition: background 0.18s, border-color 0.18s, color 0.18s;
}
.hall-ledger-day::before {
  content: "";
  width: 6px;
  height: 6px;
  margin-bottom: 2px;
  border-radius: 50%;
  background: #4d5662;
  border: 1px solid rgba(226, 184, 102, 0.25);
  transition: background 0.18s, border-color 0.18s, box-shadow 0.18s;
}
.hall-ledger-day-date {
  font-size: 10.5px;
  font-family: "Songti SC", "STSong", Georgia, serif;
  letter-spacing: 0.3px;
  color: #b9ad9a;
  opacity: 1;
}
.hall-ledger-day-count {
  font-size: 9.5px;
  letter-spacing: 0.2px;
  color: #7f786d;
  opacity: 1;
}
.hall-ledger-day.is-empty { opacity: 1; }
.hall-ledger-day.is-empty .hall-ledger-day-date { color: #8d8579; }
.hall-ledger-day.is-empty .hall-ledger-day-count { color: #655f56; }
.hall-ledger-day.is-empty::before { background: #2d3641; border-color: rgba(255, 255, 255, 0.08); }
.hall-ledger-day.is-active {
  border-color: rgba(226, 184, 102, 0.42);
  background: linear-gradient(180deg, rgba(226, 184, 102, 0.22), rgba(226, 184, 102, 0.06));
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.28), inset 0 1px 0 rgba(255, 236, 196, 0.14);
  opacity: 1;
}
.hall-ledger-day.is-active::before {
  background: #f2cb82;
  border-color: #ffe9bd;
  box-shadow: 0 0 10px rgba(242, 203, 130, 0.85);
}
.hall-ledger-day.is-active .hall-ledger-day-date { color: #ffe8bc; }
.hall-ledger-day.is-active .hall-ledger-day-count { color: #e6c07a; opacity: 1; }
.hall-ledger-day:hover,
.hall-ledger-day:focus-visible {
  border-color: rgba(226, 184, 102, 0.34);
  background: rgba(255, 240, 212, 0.07);
  outline: none;
}
.hall-ledger-day.is-active:hover {
  background: linear-gradient(180deg, rgba(226, 184, 102, 0.27), rgba(226, 184, 102, 0.09));
}

.hall-ledger-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  margin: 0 -8px;
  padding: 2px 8px 18px;
  scrollbar-width: thin;
  scrollbar-color: rgba(226, 184, 102, 0.32) transparent;
  -webkit-mask-image: linear-gradient(180deg, #000 0, #000 calc(100% - 16px), transparent 100%);
  mask-image: linear-gradient(180deg, #000 0, #000 calc(100% - 16px), transparent 100%);
}
.hall-ledger-scroll::-webkit-scrollbar { width: 5px; }
.hall-ledger-scroll::-webkit-scrollbar-thumb { background: rgba(226, 184, 102, 0.28); border-radius: 999px; }
.hall-ledger-scroll::-webkit-scrollbar-track { background: transparent; }

.hall-ledger-trail {
  align-items: center;
  gap: 6px 4px;
  margin: 0 0 12px;
  padding: 9px 10px 10px;
  border-radius: 12px;
  border: 1px solid rgba(226, 184, 102, 0.12);
  background: linear-gradient(90deg, rgba(226, 184, 102, 0.075), rgba(226, 184, 102, 0.012));
  color: #b9ad9a;
  font-size: 10.5px;
  line-height: 1.3;
}
.hall-ledger-trail-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-right: 3px;
  font-size: 10px;
  letter-spacing: 1.1px;
  color: #d9b97f;
  opacity: 1;
  white-space: nowrap;
}
.hall-ledger-trail-label::before {
  content: "";
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: #e2b866;
  box-shadow: 0 0 7px rgba(226, 184, 102, 0.7);
}
.hall-ledger-stop-wrap { gap: 2px; }
.hall-ledger-arrow {
  flex: 0 0 auto;
  width: 10px;
  height: 1px;
  overflow: hidden;
  font-size: 0;
  color: transparent;
  opacity: 1;
  background: linear-gradient(90deg, rgba(226, 184, 102, 0.2), rgba(226, 184, 102, 0.55));
}
.hall-ledger-stop {
  gap: 4px;
  padding: 4px 8px;
  border-radius: 8px;
  border: 1px solid rgba(226, 184, 102, 0.13);
  background: rgba(255, 244, 224, 0.045);
  color: #eadeca;
  font-size: 10.5px;
  line-height: 1.25;
  letter-spacing: 0.2px;
  transition: background 0.18s, border-color 0.18s, color 0.18s;
}
.hall-ledger-stop small {
  font-size: 9px;
  letter-spacing: 0.3px;
  color: #c7a46a;
  opacity: 1;
}
.hall-ledger-stop em {
  font-style: normal;
  font-size: 9px;
  color: #e7bf7b;
  padding-left: 1px;
}
.hall-ledger-stop:hover,
.hall-ledger-stop:focus-visible {
  border-color: rgba(226, 184, 102, 0.5);
  background: rgba(226, 184, 102, 0.15);
  color: #fff1d8;
  outline: none;
}

.hall-ledger-h3 {
  align-items: baseline;
  margin: 15px 0 8px;
  padding-bottom: 6px;
  border-bottom: 1px solid rgba(226, 184, 102, 0.12);
  font-family: "Songti SC", "STSong", Georgia, serif;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.8px;
  color: #eedec5;
}
.hall-ledger-h3 small {
  font-family: "PingFang SC", "Microsoft YaHei", sans-serif;
  font-size: 10px;
  font-weight: 400;
  letter-spacing: 0.3px;
  color: #9b9080;
  opacity: 1;
}
.hall-ledger-list { gap: 6px; }
.hall-ledger-list li {
  grid-template-columns: 42px 42px minmax(0, 1fr);
  align-items: center;
  gap: 9px;
  padding: 9px 12px;
  border-radius: 11px;
  background: linear-gradient(180deg, rgba(255, 244, 224, 0.052), rgba(255, 244, 224, 0.022));
  border: 1px solid rgba(226, 184, 102, 0.085);
}
.hall-ledger-list li.is-linkable {
  padding-right: 58px;
  transition: background 0.18s, border-color 0.18s;
}
.hall-ledger-list li.is-linkable:hover,
.hall-ledger-list li.is-linkable:focus-visible {
  background: linear-gradient(180deg, rgba(226, 184, 102, 0.13), rgba(226, 184, 102, 0.055));
  border-color: rgba(226, 184, 102, 0.38);
  outline: none;
}
.hall-ledger-time {
  padding-top: 0;
  font-size: 11.5px;
  font-weight: 500;
  letter-spacing: 0.2px;
  color: #cfb78d;
  opacity: 1;
}
.hall-ledger-kind {
  justify-self: start;
  padding: 2px 7px;
  border-radius: 999px;
  border: 1px solid rgba(226, 184, 102, 0.22);
  background: rgba(226, 184, 102, 0.11);
  color: #e8c480;
  font-size: 9.5px;
  line-height: 1.35;
  letter-spacing: 0.4px;
}
.hall-ledger-list li.is-reading .hall-ledger-kind { background: rgba(104, 176, 152, 0.14); border-color: rgba(104, 176, 152, 0.28); color: #94d0bb; }
.hall-ledger-list li.is-journal .hall-ledger-kind { background: rgba(196, 166, 96, 0.14); border-color: rgba(196, 166, 96, 0.28); color: #dfc98f; }
.hall-ledger-list li.is-anchor .hall-ledger-kind { background: rgba(214, 110, 96, 0.14); border-color: rgba(214, 110, 96, 0.28); color: #efa594; }
.hall-ledger-list li.is-nap .hall-ledger-kind { background: rgba(136, 158, 186, 0.14); border-color: rgba(136, 158, 186, 0.28); color: #aec4dc; }
.hall-ledger-list li.is-garden .hall-ledger-kind { background: rgba(114, 168, 116, 0.14); border-color: rgba(114, 168, 116, 0.28); color: #9fd0a1; }
.hall-ledger-list li.is-rest .hall-ledger-kind { background: rgba(92, 164, 164, 0.14); border-color: rgba(92, 164, 164, 0.28); color: #92cfcf; }
.hall-ledger-list li.is-advisor .hall-ledger-kind { background: rgba(154, 122, 196, 0.15); border-color: rgba(154, 122, 196, 0.3); color: #c7b0e8; }
.hall-ledger-list li.is-study .hall-ledger-kind { background: rgba(116, 162, 150, 0.14); border-color: rgba(116, 162, 150, 0.28); color: #9ccfc2; }
.hall-ledger-body { gap: 2px; }
.hall-ledger-body strong { font-size: 12.5px; font-weight: 550; letter-spacing: 0.2px; color: #f4ead9; }
.hall-ledger-body small { font-size: 10.5px; line-height: 1.45; color: #9f9482; opacity: 1; }
.hall-ledger-go { right: 12px; font-size: 10px; letter-spacing: 0.3px; color: #d9b26f; opacity: 0.9; }
.hall-ledger-empty {
  margin: 0;
  padding: 22px 16px;
  border-radius: 12px;
  border: 1px dashed rgba(226, 184, 102, 0.22);
  background: rgba(255, 240, 212, 0.025);
  color: #b7ab98;
  font-size: 12px;
  line-height: 1.8;
  text-align: center;
  letter-spacing: 0.3px;
}
.hall-ledger-planned {
  margin-top: 10px;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px dashed rgba(226, 184, 102, 0.2);
  background: rgba(255, 240, 212, 0.03);
  color: #cbbda7;
  font-size: 11px;
  line-height: 1.55;
}
.hall-ledger-note {
  margin: 14px 0 0;
  padding-top: 9px;
  border-top: 1px solid rgba(226, 184, 102, 0.1);
  color: #837a6d;
  font-size: 10px;
  line-height: 1.55;
  letter-spacing: 0.2px;
  opacity: 1;
}

.hall-ledger.is-future .hall-ledger-h3 { color: #e6f0f8; border-bottom-color: rgba(156, 198, 230, 0.14); }
.hall-ledger.is-future .hall-ledger-h3 small { color: #8da2b3; }
.hall-ledger-basis { gap: 5px; }
.hall-ledger-basis-row {
  grid-template-columns: 42px minmax(42px, 1fr) 152px;
  gap: 9px;
  padding: 6px 8px;
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.035);
  color: #cfdbe5;
  font-size: 10.5px;
}
.hall-ledger-basis-row.is-empty { opacity: 0.55; }
.basis-date { color: #c8b48e; }
.basis-bars i { height: 4px; }
.basis-bar-focus { background: linear-gradient(90deg, #c58f4d, #ecc27e); }
.basis-bar-reading { background: linear-gradient(90deg, #4f9282, #8bc4b1); }
.basis-text { color: #c7d4de; opacity: 0.92; }
.hall-ledger-legend { gap: 14px; margin-top: 8px; color: #8da0b0; opacity: 1; }
.hall-ledger-formulas li {
  padding: 7px 10px;
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.035);
  border: 1px solid rgba(156, 198, 230, 0.08);
  color: #c9d6e0;
  font-size: 11px;
  line-height: 1.55;
}
.hall-ledger.is-future .hall-ledger-note { color: #7d8e9d; border-top-color: rgba(156, 198, 230, 0.1); }

@media (max-width: 640px) {
  .hall-ledger-backdrop { padding: 56px 10px 116px; }
  .hall-ledger {
    width: 100%;
    max-height: 100%;
    padding: 16px 14px 0;
    border-radius: 18px;
  }
  .hall-ledger::before { inset: 5px; border-radius: 14px; }
  .hall-ledger-stamp { padding: 2px 8px 2px 7px; font-size: 9px; letter-spacing: 1.1px; }
  .hall-ledger-title-date { font-size: 23px; }
  .hall-ledger-title-sub { font-size: 12px; }
  .hall-ledger-close { width: 32px; height: 32px; font-size: 18px; }
  .hall-ledger-summary { margin: 9px 0 11px; padding: 8px 10px; font-size: 11px; line-height: 1.6; }
  .hall-ledger-week-head { margin-bottom: 5px; font-size: 10px; letter-spacing: 0.6px; }
  .hall-ledger-week-head small { font-size: 9px; }
  .hall-ledger-week { gap: 2px; padding: 4px 4px 3px; margin-bottom: 10px; border-radius: 12px; }
  .hall-ledger-week::before { left: 22px; right: 22px; top: 11px; }
  .hall-ledger-day { padding: 4px 1px 3px; gap: 2px; border-radius: 10px; }
  .hall-ledger-day::before { width: 5px; height: 5px; margin-bottom: 1px; }
  .hall-ledger-day-date { font-size: 9.5px; }
  .hall-ledger-day-count { font-size: 8.5px; }
  .hall-ledger-scroll { margin: 0 -5px; padding: 2px 5px 16px; }
  .hall-ledger-trail { gap: 4px 3px; margin-bottom: 10px; padding: 7px 8px 8px; border-radius: 11px; font-size: 9.5px; }
  .hall-ledger-trail-label { margin-right: 2px; font-size: 9px; letter-spacing: 0.6px; }
  .hall-ledger-arrow { display: none; }
  .hall-ledger-stop { gap: 3px; padding: 3px 6px; border-radius: 7px; font-size: 10px; }
  .hall-ledger-stop small { font-size: 8.5px; }
  .hall-ledger-stop em { font-size: 8.5px; }
  .hall-ledger-h3 { margin: 12px 0 7px; padding-bottom: 5px; font-size: 12.5px; }
  .hall-ledger-h3 small { font-size: 9.5px; }
  .hall-ledger-list { gap: 5px; }
  .hall-ledger-list li { grid-template-columns: 36px 38px minmax(0, 1fr); gap: 6px; padding: 7px 8px; border-radius: 10px; }
  .hall-ledger-list li.is-linkable { padding-right: 44px; }
  .hall-ledger-time { font-size: 10.5px; }
  .hall-ledger-kind { padding: 1px 5px; font-size: 9px; }
  .hall-ledger-body strong { font-size: 12px; }
  .hall-ledger-body small { font-size: 10px; line-height: 1.4; }
  .hall-ledger-go { right: 7px; font-size: 9.5px; }
  .hall-ledger-empty { padding: 16px 12px; font-size: 11.5px; line-height: 1.7; }
  .hall-ledger-basis-row { grid-template-columns: 34px minmax(32px, 1fr) 116px; gap: 6px; padding: 5px 6px; font-size: 10px; }
  .hall-ledger-note { margin-top: 12px; padding-top: 8px; font-size: 9.5px; }
}
</style>
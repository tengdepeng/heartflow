<!--
  星盘 · 二十八宿星官天区图（本地静态数据 · 零联网）

  数据源：civilization/xingguan-data.ts（XINGGUAN.length 条星官，含三垣与近南极星区，含赤经赤纬）
  投影：civilization/starchart.ts 的 gnomonic 投影（可旋转 / 缩放）

  三条核心宪法的落法：
   ① 本地私有 —— 全部来自本地静态表，无任何网络请求
   ② 超级自定义 —— 视场中心赤经/视角/观测纬度/是否显示宿界 均可调，且可一键复位
   ③ 心流第一 —— 就地展开详情，不弹窗、不推送、不自动旋转

  说明：星官连线与宿界仅作**传统星空秩序的呈现**，不代表现代天文学的星座边界；
  赤经赤纬为 J2000 近似值（源 App 提供），精度约 0.01°。
-->
<script setup lang="ts">
import { ref, computed } from 'vue'
import { XINGGUAN, THREE_ENCLOSURES } from '../modules/civilization/xingguan-data'
import {
  projectXingguan,
  visibleStars,
  groupByMansion,
  clampFov,
  DEFAULT_LATITUDE,
  DEFAULT_CENTER_RA,
  MAX_FOV_DEG,
} from '../modules/civilization/starchart'

const SIZE = 320
const R = SIZE / 2

// ---- 视场参数（超级自定义：全部可调） ----
const centerRa = ref(DEFAULT_CENTER_RA)
const fovDeg = ref(120)
const latitude = ref(DEFAULT_LATITUDE)
const showMansionLink = ref(true)
const showGrid = ref(true)
/**
 * 全天模式：关闭地平线裁剪，纯按天球位置绘制。
 * 默认关闭时只看地平线以上的星（真实肉眼可见范围），
 * 但那样北纬 40° 只能看到约 1/4 的星官，看不到星宿全貌。
 */
const allSky = ref(false)

const svgRef = ref<SVGSVGElement | null>(null)
const dragging = ref(false)
const lastPointer = ref<{ x: number; y: number } | null>(null)

const projected = computed(() =>
  projectXingguan(XINGGUAN, {
    centerRa: centerRa.value,
    fovDeg: fovDeg.value,
    latitude: latitude.value,
  }),
)

/** 应渲染的点：全天模式不做地平裁剪 */
const shown = computed(() =>
  allSky.value
    ? projected.value.filter((s) => Math.hypot(s.x, s.y) <= 1)
    : visibleStars(projected.value),
)

/** 宿界连线：把同宿的可见星按角距顺序首尾相连 */
const mansionLinks = computed(() =>
  showMansionLink.value
    ? groupByMansion(shown.value)
        .map((g) => ({
          mansion: g.mansion,
          d: g.stars
            .slice()
            .sort((a, b) => a.azimuth - b.azimuth)
            .map((s, i) => `${i === 0 ? 'M' : 'L'}${px(s.x)},${px(s.y)}`)
            .join(' '),
        }))
        .filter((l) => l.d.includes('L'))
    : [],
)

/** 投影坐标 → SVG 像素（y 取负，因为屏幕 y 向下） */
function px(x: number): number {
  return R + x * R
}
function py(y: number): number {
  return R - y * R
}

/** 每 15° 一条经线（赤经圈），30° 一条纬线（赤纬圈），画成同心/放射参考 */
const gridLines = computed(() => {
  const rad = (d: number) => (d * Math.PI) / 180
  const out: string[] = []
  const half = fovDeg.value / 2
  // 纬线：角距 = half 的同心圆（每 30°）
  for (let d = 30; d < half; d += 30) {
    const k = Math.tan(rad(d)) / Math.tan(rad(half))
    out.push(`M${R + k * R},${R} a${k * R},${k * R} 0 1,0 ${-2 * k * R},0`)
  }
  // 经线：每 2h 一条放射线
  for (let h = -6; h <= 6; h += 2) {
    if (h === 0) continue
    const th = rad(h * 15)
    out.push(`M${R},${R} L${px(Math.sin(th))},${py(Math.cos(th))}`)
  }
  return out
})

// ---- 点选 ----
/**
 * 星官唯一身份。⚠️ 不能用 name 单独作 key/选中值：数据里有 9 个**重名星官**
 *   （如「柱」在角宿与毕宿各一、「天田」在角宿与牛宿各一），单用 name 会
 *   ① Vue 重复 key 警告/漏渲染 ② 点一个却高亮两个 ③ 详情永远显示第一个。
 *   用「名|宿」区分（每个 (名,宿) 配对唯一）。
 */
function starId(s: { name: string; mansion: string }): string {
  return `${s.name}|${s.mansion}`
}

const selected = ref<string | null>(null)
const selectedDetail = computed(() =>
  selected.value ? shown.value.find((s) => starId(s) === selected.value) ?? null : null,
)

function pick(s: { name: string; mansion: string }) {
  const id = starId(s)
  selected.value = selected.value === id ? null : id
}

/** 关闭详情（模板里 ref 会自动解包，不能写 selected.value = null） */
function closeDetail() {
  selected.value = null
}

// ---- 拖拽旋转（就地交互，不自动转） ----
function onPointerDown(e: PointerEvent) {
  dragging.value = true
  lastPointer.value = { x: e.clientX, y: e.clientY }
  ;(e.target as Element).setPointerCapture?.(e.pointerId)
}
function onPointerMove(e: PointerEvent) {
  if (!dragging.value || !lastPointer.value) return
  const dx = e.clientX - lastPointer.value.x
  // 横向拖 1 像素 ≈ 视场的 0.6°（缩放感知的换算）
  const degPerPx = fovDeg.value / SIZE
  centerRa.value =
    (((centerRa.value + (dx * degPerPx) / 15) % 24) + 24) % 24
  lastPointer.value = { x: e.clientX, y: e.clientY }
}
function onPointerUp() {
  dragging.value = false
  lastPointer.value = null
}

// ---- 键盘可达（无障碍） ----
function nudge(delta: number) {
  centerRa.value = (((centerRa.value + delta) % 24) + 24) % 24
}

function resetView() {
  centerRa.value = DEFAULT_CENTER_RA
  fovDeg.value = 120
  latitude.value = DEFAULT_LATITUDE
  selected.value = null
}

// 外部把 fov 设成非法值时（如滑杆边界）也夹紧，避免坐标退化
function safeFov(v: number): number {
  return clampFov(v)
}

/** 当前视场中心附近的宿（用于标题） */
const centerMansion = computed(() => {
  let best: { name: string; d: number } | null = null
  for (const s of shown.value) {
    if (!best || s.angularDist < best.d) best = { name: s.mansion, d: s.angularDist }
  }
  return best?.name ?? '—'
})

const enclosures = THREE_ENCLOSURES
</script>

<template>
  <section class="sc" data-test="star-chart">
    <header class="sc-head">
      <h4 class="sc-title">星盘 · 二十八宿天区</h4>
      <p class="sc-sub">
        本地静态星官数据（{{ XINGGUAN.length }} 条，含三垣 {{ enclosures.join(' / ') }}）· 拖动旋转
      </p>
    </header>

    <div class="sc-stage">
      <svg
        ref="svgRef"
        class="sc-svg"
        :viewBox="`0 0 ${SIZE} ${SIZE}`"
        role="img"
        :aria-label="`星盘：视场中心赤经 ${centerRa.toFixed(1)} 时，${shown.length} 个星官在视场内`"
        data-test="sc-svg"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
      >
        <!-- 星空底 + 地平圈 -->
        <defs>
          <radialGradient id="sc-sky" cx="50%" cy="45%" r="60%">
            <stop offset="0%" stop-color="#1b2233" />
            <stop offset="100%" stop-color="#0b0e16" />
          </radialGradient>
        </defs>
        <circle :cx="R" :cy="R" :r="R" fill="url(#sc-sky)" class="sc-disc" />

        <!-- 参考网格 -->
        <g v-if="showGrid" class="sc-grid">
          <path v-for="(d, i) in gridLines" :key="`g${i}`" :d="d" />
        </g>

        <!-- 宿界连线 -->
        <g v-if="showMansionLink" class="sc-link">
          <path v-for="l in mansionLinks" :key="l.mansion" :d="l.d" />
        </g>

        <!-- 星官点 -->
        <g>
          <circle
            v-for="s in shown"
            :key="starId(s)"
            :cx="px(s.x)"
            :cy="py(s.y)"
            :r="selected === starId(s) ? 4.5 : 2.2"
            :class="['sc-star', { 'is-sel': selected === starId(s) }]"
            :data-test="`sc-star-${starId(s)}`"
            @click.stop="pick(s)"
          />
        </g>

        <!-- 中心十字（视场中心） -->
        <g class="sc-center">
          <line :x1="R - 6" :y1="R" :x2="R + 6" :y2="R" />
          <line :x1="R" :y1="R - 6" :x2="R" :y2="R + 6" />
        </g>
      </svg>

      <!-- 就地详情（心流第一：不弹窗） -->
      <div v-if="selectedDetail" class="sc-detail" data-test="sc-detail">
        <div class="sc-d-head">
          <b>{{ selectedDetail.name }}</b>
          <span class="sc-d-mansion">{{ selectedDetail.mansion }}</span>
          <button class="sc-d-close" aria-label="关闭详情" data-test="sc-close" @click="closeDetail()">×</button>
        </div>
        <dl class="sc-d-rows">
          <div><dt>高度角</dt><dd>{{ selectedDetail.altitude.toFixed(1) }}°</dd></div>
          <div><dt>方位角</dt><dd>{{ selectedDetail.azimuth.toFixed(1) }}°</dd></div>
          <div><dt>与中心角距</dt><dd>{{ selectedDetail.angularDist.toFixed(1) }}°</dd></div>
          <div>
            <dt>赤经赤纬</dt>
            <dd>α{{ selectedDetail.source.ra }} δ{{ selectedDetail.source.dec }}</dd>
          </div>
        </dl>
        <p v-if="selectedDetail.desc" class="sc-d-desc">{{ selectedDetail.desc }}</p>
      </div>
    </div>

    <!-- 控制区（超级自定义） -->
    <div class="sc-ctrl">
      <label class="sc-ctl">
        <span>视场中心赤经 {{ centerRa.toFixed(1) }}h</span>
        <input
          v-model.number="centerRa"
          type="range"
          min="0"
          max="23.9"
          step="0.1"
          aria-label="视场中心赤经"
          data-test="sc-ra"
        />
      </label>
      <label class="sc-ctl">
        <span>视角 {{ fovDeg }}°</span>
        <input
          v-model.number="fovDeg"
          @input="fovDeg = safeFov(fovDeg)"
          type="range"
          min="40"
          :max="MAX_FOV_DEG"
          step="10"
          aria-label="视角"
          data-test="sc-fov"
        />
      </label>
      <label class="sc-ctl">
        <span>观测纬度 {{ latitude }}°</span>
        <input
          v-model.number="latitude"
          type="range"
          min="-60"
          max="60"
          step="5"
          aria-label="观测纬度"
          data-test="sc-lat"
        />
      </label>
      <div class="sc-ctl-row">
        <button
          class="sc-chip"
          :class="{ 'is-on': showGrid }"
          data-test="sc-toggle-grid"
          @click="showGrid = !showGrid"
        >参考圈</button>
        <button
          class="sc-chip"
          :class="{ 'is-on': showMansionLink }"
          data-test="sc-toggle-link"
          @click="showMansionLink = !showMansionLink"
        >宿界连线</button>
        <button class="sc-chip" data-test="sc-nudge-w" aria-label="向西" @click="nudge(-1)">← 1h</button>
        <button class="sc-chip" data-test="sc-nudge-e" aria-label="向东" @click="nudge(1)">1h →</button>
        <button
          class="sc-chip"
          :class="{ 'is-on': allSky }"
          data-test="sc-toggle-allsky"
          @click="allSky = !allSky"
        >全天模式</button>
        <button class="sc-chip" data-test="sc-reset" @click="resetView">复位</button>
      </div>
      <p class="sc-meta" data-test="sc-meta">
        {{ allSky ? '全天' : '地平以上' }}可见 {{ shown.length }} / {{ XINGGUAN.length }} 星官 · 最近宿{{ centerMansion }} ·
        全部数据本地静态，零联网
      </p>
    </div>
  </section>
</template>

<style scoped>
.sc {
  margin-bottom: var(--hf-s-md);
  padding: var(--hf-s-md);
  border: 1px solid var(--glass-border, rgba(212, 165, 116, 0.18));
  border-radius: var(--glass-radius, 16px);
  background: var(--glass-bg, rgba(20, 18, 16, 0.86));
}

.sc-head { margin-bottom: var(--hf-s-md); }
.sc-title {
  margin: 0;
  font-size: var(--hf-f-sm);
  color: var(--text-primary, #e8e0d8);
  letter-spacing: 0.06em;
}
.sc-sub {
  margin: var(--hf-s-xs) 0 0;
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(232, 224, 216, 0.6));
}

.sc-stage {
  position: relative;
  display: flex;
  gap: var(--hf-s-md);
  align-items: flex-start;
}

.sc-svg {
  width: 320px;
  height: 320px;
  max-width: 100%;
  flex: none;
  cursor: grab;
  touch-action: none;
  border-radius: 50%;
  border: 1px solid rgba(212, 165, 116, 0.22);
}
.sc-svg:active { cursor: grabbing; }

.sc-disc { stroke: rgba(212, 165, 116, 0.18); }

.sc-grid path {
  fill: none;
  stroke: rgba(232, 224, 216, 0.1);
  stroke-width: 0.6;
}

.sc-link path {
  fill: none;
  stroke: rgba(212, 165, 116, 0.3);
  stroke-width: 0.9;
  stroke-dasharray: 2 2;
}

.sc-star {
  fill: rgba(232, 224, 216, 0.82);
  cursor: pointer;
  transition: r 0.15s ease;
}
.sc-star:hover { fill: var(--accent, #d4a574); }
.sc-star.is-sel {
  fill: var(--accent, #d4a574);
  stroke: var(--accent, #d4a574);
  stroke-width: 1;
}

.sc-center line {
  stroke: rgba(212, 165, 116, 0.5);
  stroke-width: 0.8;
}

.sc-detail {
  flex: 1;
  min-width: 0;
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(0, 0, 0, 0.24);
  border: 1px solid rgba(212, 165, 116, 0.14);
}
.sc-d-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--text-primary, #e8e0d8);
  margin-bottom: var(--hf-s-sm);
}
.sc-d-mansion { font-size: var(--hf-f-xs); color: var(--accent, #d4a574); }
.sc-d-close {
  margin-left: auto;
  background: none;
  border: none;
  color: var(--text-dim, rgba(232, 224, 216, 0.6));
  font-size: var(--hf-f-base);
  cursor: pointer;
  line-height: 1;
}
.sc-d-rows { margin: 0; font-size: var(--hf-f-xs); }
.sc-d-rows > div { display: flex; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-xs); }
.sc-d-rows dt { color: var(--text-dim, rgba(232, 224, 216, 0.6)); min-width: 62px; }
.sc-d-rows dd { margin: 0; color: var(--text-primary, #e8e0d8); }
.sc-d-desc {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  line-height: 1.7;
  color: var(--text-dim, rgba(232, 224, 216, 0.72));
  max-height: 8.5em;
  overflow-y: auto;
}

.sc-ctrl { margin-top: var(--hf-s-md); }
.sc-ctl {
  display: block;
  margin-bottom: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(232, 224, 216, 0.7));
}
.sc-ctl span { display: block; margin-bottom: var(--hf-s-xxs); }
.sc-ctl input[type='range'] { width: 100%; }

.sc-ctl-row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-sm);
}
.sc-chip {
  padding: var(--hf-s-xs) 9px;
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(232, 224, 216, 0.75));
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(212, 165, 116, 0.18);
  border-radius: var(--hf-r-pill);
  cursor: pointer;
}
.sc-chip.is-on {
  color: var(--accent, #d4a574);
  border-color: rgba(212, 165, 116, 0.45);
}

.sc-meta {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(232, 224, 216, 0.55));
}
</style>
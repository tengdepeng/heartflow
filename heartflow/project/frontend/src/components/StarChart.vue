<!--
  星盘 · 二十八宿星官天区图（本地静态数据 · 零联网）

  数据源：
    · civilizaton/xingguan-data.ts（XINGGUAN 313 条星官均值点，含三垣与近南极星区）
    · civilizaton/xingguan-stars.ts（3151 颗逐星精位 + 257 组星官连线 + 西文名）
  投影：civilization/starchart.ts 的 gnomonic 投影（可旋转 / 缩放）

  三条核心宪法的落法：
   ① 本地私有 —— 全部来自本地静态表，无任何网络请求
   ② 超级自定义 —— 视场中心赤经/视角/观测纬度/各图层开关均可调，且可一键复位
   ③ 心流第一 —— 就地展开详情，不弹窗、不推送、不自动旋转

  「逐星详图」为**弹性条款**（宪法第 3/4 条：只呈现不评判）：
    · 默认关闭，开启前星盘与旧版完全一致（零行为变化）
    · 开启后渲染 3151 颗逐星 + 星官连线 + 西文专名/拜耳名（纯天文命名，
      与西方占星无涉）
  说明：星官连线与宿界仅作**传统星空秩序的呈现**，不代表现代天文学的星座边界；
  赤经赤纬为 J2000 近似值（源 App 提供），精度约 0.01°。
-->
<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { XINGGUAN, THREE_ENCLOSURES } from '../modules/civilization/xingguan-data'
import {
  projectXingguan,
  visibleStars,
  groupByMansion,
  clampFov,
  DEFAULT_LATITUDE,
  DEFAULT_CENTER_RA,
  MAX_FOV_DEG,
  type ProjectedStar,
} from '../modules/civilization/starchart'
import { WESTERN_CONST_LINES } from '../modules/civilization/western-constellation-lines'
import {
  parseXingguanStars,
  parseStarLines,
  lineEndpointCandidates,
  westernName,
  type XingguanStar,
} from '../modules/civilization/xingguan-stars'
import { starMythOf, xingguanMythOf } from '../modules/civilization/xingguan-myth'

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

/**
 * 逐星详图（弹性条款 · 默认关闭，零行为变化）：
 * 开启后由 313 星官均值点切换为 3151 颗逐星精位 + 星官连线 + 西文名。
 */
const showIndividualStars = ref(false)
/** 逐星模式下是否绘制星官连线（仅在该模式下生效） */
const showStarLines = ref(true)

/**
 * 逐星释义（弹性条款 · 默认关闭，零行为变化）：
 * 开启后点击逐星，详情面板追加该星的中文释义（来自 APK Data_XxStarDescription，
 * 3151 颗全覆盖）。释义表约 870KB，**动态 import 懒加载**，关闭时不进入主包。
 */
const showStarDesc = ref(false)
type StarDescModule = typeof import('../modules/civilization/xingguan-star-desc')
const descModule = ref<StarDescModule | null>(null)
const descLoading = ref(false)
watch(showStarDesc, async (on) => {
  if (!on || descModule.value) return
  descLoading.value = true
  try {
    descModule.value = await import('../modules/civilization/xingguan-star-desc')
  } finally {
    descLoading.value = false
  }
})

/**
 * 逐星「西文视角」（弹性条款 · 默认关闭，零行为变化）：
 * 开启后详情面板追加该星的西方天文描述 / 西文传说（来自 APK
 * Data_HygStarDescription 589 条 + Data_HygStarMyth 16 条，覆盖 601 / 3151 颗星）。
 * 该表约 288KB，同样**动态 import 懒加载**。
 */
const showHygDesc = ref(false)
type StarHygModule = typeof import('../modules/civilization/xingguan-star-hyg')
const hygModule = ref<StarHygModule | null>(null)
const hygLoading = ref(false)
watch(showHygDesc, async (on) => {
  if (!on || hygModule.value) return
  hygLoading.value = true
  try {
    hygModule.value = await import('../modules/civilization/xingguan-star-hyg')
  } finally {
    hygLoading.value = false
  }
})

/**
 * 西方星座连线（弹性条款 · 默认关闭，零行为变化）：
 * 开启后在星盘叠加 88 西方星座的轮廓连线（纯天文图形，与西方占星无涉）。
 * 坐标经 HYG-id 桥接到本项目逐星精位，与中文星官共用同一投影，完美对齐。
 * 默认关闭时此 <g> 不渲染，DOM 与旧版逐字节一致。
 */
const showWesternLines = ref(false)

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

/** 应渲染的点（313 星官均值点）：全天模式不做地平裁剪 */
const shown = computed(() =>
  allSky.value
    ? projected.value.filter((s) => Math.hypot(s.x, s.y) <= 1)
    : visibleStars(projected.value),
)

// ---- 逐星层（弹性条款，默认不进入） ----
const INDIVIDUAL_STARS = parseXingguanStars()
const totalIndividual = INDIVIDUAL_STARS.length

const individualProjected = computed(() =>
  projectXingguan(INDIVIDUAL_STARS, {
    centerRa: centerRa.value,
    fovDeg: fovDeg.value,
    latitude: latitude.value,
  }),
)
const individualShown = computed(() =>
  allSky.value
    ? individualProjected.value.filter((s) => Math.hypot(s.x, s.y) <= 1)
    : visibleStars(individualProjected.value),
)

/** 当前实际渲染的星点：逐星模式开 → 逐星，关 → 313 星官（与旧版一致） */
const displayStars = computed(() =>
  showIndividualStars.value ? individualShown.value : shown.value,
)

/** 宿界连线（313 星官，按同宿角距首尾相连） */
const mansionLinks = computed(() =>
  showMansionLink.value
    ? groupByMansion(shown.value)
        .map((g) => ({
          mansion: g.mansion,
          d: g.stars
            .slice()
            .sort((a, b) => a.azimuth - b.azimuth)
            .map((s, i) => `${i === 0 ? 'M' : 'L'}${px(s.x)},${py(s.y)}`)
            .join(' '),
        }))
        .filter((l) => l.d.includes('L'))
    : [],
)

/**
 * 逐星星官连线：星官内逐星按 Data/Xingguan_Line 的 [A,B] 对连线。
 * ⚠️ APK 连线端点可能是「同星异名」写法（斜杠分隔，如 "云雨三/云雨增十"
 *   指同一颗星的两个名），故端点按候选名列表处理，任一命中即取其坐标。
 */
const individualLines = computed(() => {
  const map = new Map<string, { x: number; y: number }>()
  for (const s of individualShown.value) {
    if (!map.has(s.name)) map.set(s.name, { x: s.x, y: s.y })
  }
  /** 候选名 → 坐标：任一候选命中即可 */
  const resolve = (cell: string): { x: number; y: number } | null => {
    for (const cand of lineEndpointCandidates(cell)) {
      const hit = map.get(cand)
      if (hit) return hit
    }
    return null
  }
  const out: Array<{ group: string; d: string }> = []
  for (const ln of parseStarLines()) {
    const segs: string[] = []
    for (const [a, b] of ln.edges) {
      const pa = resolve(a)
      const pb = resolve(b)
      if (!pa || !pb) continue
      segs.push(`M${px(pa.x)},${py(pa.y)} L${px(pb.x)},${py(pb.y)}`)
    }
    if (segs.length) out.push({ group: ln.group, d: segs.join(' ') })
  }
  return out
})

/** 连线层：逐星模式用星官连线，否则用宿界连线（受各自开关控制） */
const linesToDraw = computed(() => {
  if (showIndividualStars.value) return showStarLines.value ? individualLines.value : []
  return mansionLinks.value
})

/**
 * 西方星座连线（弹性条款）：把每条边的两端顶点经同一 projectXingguan 投影到屏幕，
 * 生成 SVG path。与中文星官共用同一投影函数，故二者完美对齐。
 * 视场外 / 地平线下的边按与星点一致的可见性规则跳过（全天模式仅判视场内）。
 */
const westernSegs = computed<Array<{ d: string; key: string }>>(() => {
  if (!showWesternLines.value) return []
  const keyOf = (ra: number, dec: number) => `${ra.toFixed(4)},${dec.toFixed(4)}`
  const verts: Array<{ ra: number; dec: number }> = []
  const idx = new Map<string, number>()
  for (const c of WESTERN_CONST_LINES) {
    for (const seg of c.segs) {
      for (const v of seg) {
        const k = keyOf(v[0], v[1])
        if (!idx.has(k)) {
          idx.set(k, verts.length)
          verts.push({ ra: v[0], dec: v[1] })
        }
      }
    }
  }
  const projected = projectXingguan(
    verts.map((v, i) => ({ name: String(i), mansion: '', ra: v.ra, dec: v.dec })),
    { centerRa: centerRa.value, fovDeg: fovDeg.value, latitude: latitude.value },
  )
  const byKey = new Map<string, ProjectedStar>()
  for (const p of projected) byKey.set(keyOf(Number(p.source.ra), Number(p.source.dec)), p)
  const out: Array<{ d: string; key: string }> = []
  for (const c of WESTERN_CONST_LINES) {
    for (let si = 0; si < c.segs.length; si++) {
      const [a, b] = c.segs[si]
      const pa = byKey.get(keyOf(a[0], a[1]))
      const pb = byKey.get(keyOf(b[0], b[1]))
      if (!pa || !pb) continue
      const inView = allSky.value
        ? Math.hypot(pa.x, pa.y) <= 1 && Math.hypot(pb.x, pb.y) <= 1
        : pa.visible && pb.visible
      if (!inView) continue
      out.push({ d: `M${px(pa.x)} ${py(pa.y)} L${px(pb.x)} ${py(pb.y)}`, key: `${c.con}-${si}` })
    }
  }
  return out
})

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

/** 逐星按星等定半径（越亮越大）；313 星官无星等，统一 2.2 */
function dotR(s: { source: unknown }): number {
  const mag = (s.source as Partial<XingguanStar>).mag
  if (typeof mag === 'number') return Math.max(1.1, Math.min(3.4, 3.2 - mag * 0.35))
  return 2.2
}

// ---- 点选 ----
/**
 * 星官唯一身份。⚠️ 不能用 name 单独作 key/选中值：数据里有 9 个**重名星官**
 *   （如「柱」在角宿与毕宿各一、「天田」在角宿与牛宿各一），单用 name 会
 *   ① Vue 重复 key 警告/漏渲染 ② 点一个却高亮两个 ③ 详情永远显示第一个。
 *   用「名|宿」区分（每个 (名,宿) 配对唯一）。
 *
 * 逐星模式下宿主是**星官ID**（xg）：同名逐星跨宿时（如「柱一」在角宿与毕宿
 *   各一）用「名|宿名」仍会撞车——三垣内「上卫/少卫」就有 6 处同宿同名，
 *   故逐星一律用「名|xg」（实测 name+xg 3151 行 0 冲突）。
 */
function starId(s: { name: string; mansion: string | number; source?: unknown }): string {
  const xg = (s.source as { xg?: number } | undefined)?.xg
  if (typeof xg === 'number') return `${s.name}|${xg}`
  return `${s.name}|${s.mansion}`
}

const selected = ref<string | null>(null)
const selectedDetail = computed(() =>
  selected.value ? displayStars.value.find((s) => starId(s) === selected.value) ?? null : null,
)

/** 详情：宿名（313 星官与逐星均为中文宿名） */
const selectedMansionLabel = computed(() => {
  const m = selectedDetail.value?.mansion
  return m === undefined ? '' : String(m)
})
/** 详情：西文名（仅逐星有 proper/bayer/con） */
const selectedWestern = computed(() => {
  const s = selectedDetail.value?.source as Partial<XingguanStar> | undefined
  if (!s || !('proper' in s)) return ''
  return westernName(s as XingguanStar)
})
/** 详情：星等（仅逐星有） */
const selectedMag = computed<number | null>(() => {
  const s = selectedDetail.value?.source as Partial<XingguanStar> | undefined
  return typeof s?.mag === 'number' ? s.mag : null
})

/**
 * 当前选中逐星的身份键「名|星官ID」（与释义/西文/传说三张表的键同源）。
 * 星官模式下 source 无 xg（只有 mansion），返回 null ⇒ 逐星专属内容一律不渲染。
 */
const selectedStarKey = computed<string | null>(() => {
  const s = selectedDetail.value
  const src = s?.source as Partial<XingguanStar> | undefined
  if (!s || typeof src?.xg !== 'number') return null
  return `${s.name}|${src.xg}`
})

/** 按字面 '\n'（反斜杠 n）切段——APK 正文的换行是字面两字符，不是真换行 */
function splitSegs(raw: string): string[] {
  return raw ? raw.split('\\n').filter(Boolean) : []
}

/**
 * 详情：逐星中文释义（弹性条款，默认关闭）。
 * 释义里 APK 用字面 "\n"（反斜杠 n）分段，故按 '\\n' 切开逐段渲染。
 */
const selectedDescLines = computed<string[]>(() => {
  if (!showStarDesc.value || !descModule.value || !selectedStarKey.value) return []
  return splitSegs(descModule.value.starDescOf(selectedStarKey.value))
})

/** 详情：逐星传说（弹性条款，与释义同一开关；仅 10 颗星有） */
const selectedMythLines = computed<string[]>(() => {
  if (!showStarDesc.value || !selectedStarKey.value) return []
  return splitSegs(starMythOf(selectedStarKey.value))
})

/** 详情：西文描述（弹性条款，默认关闭；601 / 3151 颗星有） */
const selectedHygLines = computed<string[]>(() => {
  if (!showHygDesc.value || !hygModule.value || !selectedStarKey.value) return []
  return splitSegs(hygModule.value.hygDescOf(selectedStarKey.value))
})

/** 详情：西文传说（仅 16 颗星有，随西文开关一起呈现） */
const selectedHygMythLines = computed<string[]>(() => {
  if (!showHygDesc.value || !hygModule.value || !selectedStarKey.value) return []
  return splitSegs(hygModule.value.hygMythOf(selectedStarKey.value))
})

/**
 * 星官传说（弹性条款 · 默认关闭，零行为变化）：
 * 仅在**星官模式**（非逐星）生效 —— 传说挂在星官名上，逐星层走的是 `starMythOf`。
 * APK 只有 15 / 313 个星官有传说，故无内容时给明确兜底文案。
 */
const showXgMyth = ref(false)
const selectedXgMythLines = computed<string[]>(() => {
  if (!showXgMyth.value || !selectedDetail.value) return []
  const src = selectedDetail.value.source as Partial<XingguanStar> | undefined
  if (typeof src?.xg === 'number') return [] // 逐星层不适用
  return splitSegs(xingguanMythOf(selectedDetail.value.name))
})

function pick(s: { name: string; mansion: string | number }) {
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
  let best: { label: string; d: number } | null = null
  for (const s of displayStars.value) {
    const label = String(s.mansion)
    if (!best || s.angularDist < best.d) best = { label, d: s.angularDist }
  }
  return best?.label ?? '—'
})

const enclosures = THREE_ENCLOSURES
</script>

<template>
  <section class="sc" data-test="star-chart">
    <header class="sc-head">
      <h4 class="sc-title">星盘 · 二十八宿天区</h4>
      <p class="sc-sub">
        本地静态星官数据（{{ showIndividualStars ? `逐星 ${totalIndividual} 颗` : `${XINGGUAN.length} 条星官，含三垣 ${enclosures.join(' / ')}` }}）· 拖动旋转
      </p>
    </header>

    <div class="sc-stage">
      <svg
        ref="svgRef"
        class="sc-svg"
        :viewBox="`0 0 ${SIZE} ${SIZE}`"
        role="img"
        :aria-label="`星盘：视场中心赤经 ${centerRa.toFixed(1)} 时，${displayStars.length} 个${showIndividualStars ? '星点' : '星官'}在视场内`"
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

        <!-- 连线层：逐星模式=星官连线，否则=宿界连线 -->
        <g v-if="linesToDraw.length" class="sc-link">
          <path v-for="(l, i) in linesToDraw" :key="`l${i}`" :d="l.d" />
        </g>

        <!-- 西方星座连线（弹性条款 · 默认关闭；纯天文图形，与西方占星无涉） -->
        <g v-if="westernSegs.length" class="sc-western" data-test="sc-western">
          <path v-for="s in westernSegs" :key="s.key" :d="s.d" />
        </g>

        <!-- 星点层 -->
        <g>
          <circle
            v-for="s in displayStars"
            :key="starId(s)"
            :cx="px(s.x)"
            :cy="py(s.y)"
            :r="selected === starId(s) ? Math.max(dotR(s), 4.5) : dotR(s)"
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
          <span class="sc-d-mansion">{{ selectedMansionLabel }}</span>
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
          <div v-if="selectedWestern"><dt>西文名</dt><dd>{{ selectedWestern }}</dd></div>
          <div v-if="selectedMag !== null"><dt>星等</dt><dd>{{ selectedMag.toFixed(2) }}</dd></div>
        </dl>
        <p v-if="selectedDetail.desc" class="sc-d-desc">{{ selectedDetail.desc }}</p>
        <!-- 星官传说（弹性条款 · 默认关闭；仅星官模式） -->
        <div v-if="showXgMyth" class="sc-d-text" data-test="sc-xgmyth-box">
          <template v-if="selectedXgMythLines.length">
            <p v-for="(d, i) in selectedXgMythLines" :key="i" class="sc-d-para">{{ d }}</p>
          </template>
          <p v-else class="sc-d-empty">本星官暂无传说</p>
        </div>
        <!-- 逐星释义 + 传说（弹性条款 · 默认关闭 + 懒加载） -->
        <div v-if="showStarDesc" class="sc-d-text" data-test="sc-desc-box">
          <template v-if="descLoading">释义载入中…</template>
          <template v-else-if="selectedDescLines.length">
            <p v-for="(d, i) in selectedDescLines" :key="i" class="sc-d-para">{{ d }}</p>
          </template>
          <p v-else class="sc-d-empty">本星暂无释义</p>
          <template v-if="selectedMythLines.length">
            <p class="sc-d-sub" data-test="sc-myth-label">传说</p>
            <p v-for="(d, i) in selectedMythLines" :key="`m${i}`" class="sc-d-para" data-test="sc-myth-para">{{ d }}</p>
          </template>
        </div>
        <!-- 逐星西文视角（弹性条款 · 默认关闭 + 懒加载） -->
        <div v-if="showHygDesc" class="sc-d-text" data-test="sc-hyg-box">
          <template v-if="hygLoading">西文载入中…</template>
          <template v-else-if="selectedHygLines.length">
            <p v-for="(d, i) in selectedHygLines" :key="i" class="sc-d-para">{{ d }}</p>
            <template v-if="selectedHygMythLines.length">
              <p class="sc-d-sub" data-test="sc-hyg-myth-label">西文传说</p>
              <p v-for="(d, i) in selectedHygMythLines" :key="`h${i}`" class="sc-d-para">{{ d }}</p>
            </template>
          </template>
          <p v-else class="sc-d-empty">本星暂无西文描述</p>
        </div>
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
          v-if="!showIndividualStars"
          class="sc-chip"
          :class="{ 'is-on': showMansionLink }"
          data-test="sc-toggle-link"
          @click="showMansionLink = !showMansionLink"
        >宿界连线</button>
        <button
          v-if="!showIndividualStars"
          class="sc-chip"
          :class="{ 'is-on': showXgMyth }"
          data-test="sc-toggle-xgmyth"
          @click="showXgMyth = !showXgMyth"
        >星官传说</button>
        <button
          class="sc-chip"
          :class="{ 'is-on': showWesternLines }"
          data-test="sc-toggle-western"
          title="西方星座轮廓连线（纯天文图形，与西方占星无关）"
          @click="showWesternLines = !showWesternLines"
        >西方星座连线</button>
        <button
          class="sc-chip"
          :class="{ 'is-on': showIndividualStars }"
          data-test="sc-toggle-individual"
          @click="showIndividualStars = !showIndividualStars"
        >逐星详图</button>
        <button
          v-if="showIndividualStars"
          class="sc-chip"
          :class="{ 'is-on': showStarLines }"
          data-test="sc-toggle-starlines"
          @click="showStarLines = !showStarLines"
        >星官连线</button>
        <button
          v-if="showIndividualStars"
          class="sc-chip"
          :class="{ 'is-on': showStarDesc }"
          data-test="sc-toggle-desc"
          @click="showStarDesc = !showStarDesc"
        >逐星释义</button>
        <button
          v-if="showIndividualStars"
          class="sc-chip"
          :class="{ 'is-on': showHygDesc }"
          data-test="sc-toggle-hyg"
          @click="showHygDesc = !showHygDesc"
        >西文视角</button>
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
        {{ allSky ? '全天' : '地平以上' }}可见 {{ displayStars.length }} / {{ showIndividualStars ? totalIndividual : XINGGUAN.length }}
        {{ showIndividualStars ? '颗（逐星·含西名）' : '星官' }} · 最近宿{{ centerMansion }} ·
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

.sc-western path {
  fill: none;
  stroke: rgba(125, 178, 222, 0.42);
  stroke-width: 0.9;
  stroke-linejoin: round;
  stroke-linecap: round;
}

.sc-star {
  fill: rgba(232, 224, 216, 0.82);
  cursor: pointer;
  transition: r 0.15s var(--hf-ease-base);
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
/* 逐星释义（弹性条款）：可滚动，避免长文把星盘撑高 */
.sc-d-text {
  margin-top: var(--hf-s-sm);
  padding-top: var(--hf-s-xs);
  border-top: 1px solid rgba(212, 165, 116, 0.12);
  font-size: var(--hf-f-xs);
  line-height: 1.7;
  color: var(--text-dim, rgba(232, 224, 216, 0.72));
  max-height: 9em;
  overflow-y: auto;
}
.sc-d-para { margin: 0 0 var(--hf-s-xs); }
.sc-d-para:last-child { margin-bottom: 0; }
.sc-d-empty { margin: 0; font-style: italic; }
/* 段内小标题（「传说」/「西文传说」）：与正文区分，但不抢主标题层级 */
.sc-d-sub {
  margin: var(--hf-s-xs) 0 0;
  font-size: var(--hf-f-micro);
  color: var(--accent, #d4a574);
  opacity: 0.85;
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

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
import UiIcon from './ui/UiIcon.vue'
import { ref } from 'vue'
import { XINGGUAN, THREE_ENCLOSURES } from '../modules/civilization/xingguan-data'
import { DEFAULT_CENTER_RA, DEFAULT_LATITUDE, MAX_FOV_DEG } from '../modules/civilization/starchart'
import { WESTERN_CONST_CONTENT } from '../modules/civilization/western-constellation-content'
import { dotRadiusOf, starIdentityOf } from './star-chart/starchart-geometry'
import { useStarChartView, TOTAL_INDIVIDUAL } from './star-chart/use-star-chart-view'
import { useStarSelection } from './star-chart/use-star-selection'
import { useStarDetailContent } from './star-chart/use-star-detail-content'
import { useStarWesternContent } from './star-chart/use-star-western-content'
import { useStarChartInteraction } from './star-chart/use-star-chart-interaction'

const SIZE = 320
const R = SIZE / 2

// ---- 视场参数（超级自定义：全部可调） ----
const centerRa = ref(DEFAULT_CENTER_RA)
const fovDeg = ref(120)
const latitude = ref(DEFAULT_LATITUDE)
const showMansionLink = ref(true)
const showGrid = ref(true)
/** 全天模式：关闭地平线裁剪，纯按天球位置绘制。默认关闭时只看地平线以上的星。 */
const allSky = ref(false)

/** 逐星详图（弹性条款 · 默认关闭，零行为变化） */
const showIndividualStars = ref(false)
/** 逐星模式下是否绘制星官连线（仅在该模式下生效） */
const showStarLines = ref(true)

/** 逐星释义（弹性条款 · 默认关闭，零行为变化） */
const showStarDesc = ref(false)
/** 逐星「西文视角」（弹性条款 · 默认关闭，零行为变化） */
const showHygDesc = ref(false)

/** 西方星座连线（弹性条款 · 默认关闭，零行为变化） */
const showWesternLines = ref(false)
/** 小行星落图（弹性条款 · 默认关闭，零行为变化） */
const showAsteroids = ref(false)
/** 西方星座档案（弹性条款 · 默认关闭，零行为变化） */
const showWesternContent = ref(false)
/** 当前展开的星座档案 key（1..88）；再次点击同一项收起 */
const selectedConstKey = ref<number | null>(null)
/** 星官传说（弹性条款 · 默认关闭，零行为变化） */
const showXgMyth = ref(false)

// ---- 视场 → 投影 / 连线 / 网格 / 小行星（纯计算见 star-chart/*） ----
const view = useStarChartView({
  centerRa,
  fovDeg,
  latitude,
  allSky,
  showMansionLink,
  showIndividualStars,
  showStarLines,
  showWesternLines,
  showAsteroids,
  size: SIZE,
})
const {
  px,
  py,
  displayStars,
  linesToDraw,
  westernSegs,
  asteroidPts,
  gridLines,
  centerMansion,
} = view
const totalIndividual = TOTAL_INDIVIDUAL

// ---- 点选与详情字段 ----
const selection = useStarSelection(() => displayStars.value)
const {
  selected,
  selectedDetail,
  selectedMansionLabel,
  selectedWestern,
  selectedMag,
  selectedStarKey,
  selectedMansion,
  pick,
  closeDetail,
} = selection

// ---- 逐星释义 / 传说 / 西文（分片按需加载，默认不进主包） ----
const {
  descLoading,
  selectedDescLines,
  selectedMythLines,
  hygLoading,
  selectedHygLines,
  selectedHygMythLines,
  selectedXgMythLines,
} = useStarDetailContent({
  showStarDesc,
  showHygDesc,
  showXgMyth,
  selectedStarKey,
  selectedMansion,
  selectedDetail,
})

// ---- 西方星座档案 ----
const {
  westernContentItems,
  selectedConstInfoLines,
  selectedConstMythLines,
  selectedConstHasMyth,
} = useStarWesternContent({ showWesternContent, selectedConstKey })

// ---- 拖拽旋转 / 键盘 / 复位（就地交互，不自动转） ----
const {
  svgRef,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  nudge,
  resetView,
  safeFov,
} = useStarChartInteraction({ centerRa, fovDeg, latitude, selected, size: SIZE })

/** 模板辅助：保持旧的调用形态与符号名（实现收敛在纯模块） */
const starId = starIdentityOf
function dotR(s: { source: unknown }): number {
  return dotRadiusOf(s)
}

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

        <!-- 小行星落图（弹性条款 · 默认关闭；开普勒传播引擎近似位置，低精度地球模型） -->
        <g v-if="asteroidPts.length" class="sc-asteroid" data-test="sc-asteroid">
          <g v-for="a in asteroidPts" :key="a.key" class="sc-asteroid-item">
            <circle
              :cx="a.cx"
              :cy="a.cy"
              :r="a.r"
              class="sc-asteroid-dot"
              :data-test="`sc-asteroid-${a.key}`"
            >
              <title>{{ a.name }}（{{ a.en }}） · a={{ a.a }} AU · e={{ a.e }} · i={{ a.i }}° · H={{ a.H }}</title>
            </circle>
            <text
              v-if="a.major"
              :x="a.cx + a.r + 1.5"
              :y="a.cy + 1"
              class="sc-asteroid-label"
              :data-test="`sc-asteroid-label-${a.key}`"
            >{{ a.name }}</text>
          </g>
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
          <button class="sc-d-close" aria-label="关闭详情" data-test="sc-close" @click="closeDetail()"><UiIcon name="close" /></button>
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

      <!-- 西方星座档案（弹性条款 · 默认关闭；纯天文简介 + 神话叙事，与西方占星无关） -->
      <div v-if="showWesternContent" class="sc-const-content" data-test="sc-const-content">
        <p class="sc-const-hint" data-test="sc-const-hint">
          纯天文简介与神话叙事，与西方占星无关 · 全天 {{ WESTERN_CONST_CONTENT.length }} 座，
          此处列出已绘出连线的 {{ westernContentItems.length }} 座
        </p>
        <ul class="sc-const-list">
          <li
            v-for="c in westernContentItems"
            :key="c.key"
            class="sc-const-item"
            :class="{ 'is-sel': selectedConstKey === c.key }"
            :data-test="`sc-const-item-${c.abbr}`"
          >
            <button
              class="sc-const-btn"
              :data-test="`sc-const-btn-${c.abbr}`"
              @click="selectedConstKey = selectedConstKey === c.key ? null : c.key"
            >{{ c.cn }} · {{ c.en }}</button>
            <template v-if="selectedConstKey === c.key">
              <p
                v-for="(d, i) in selectedConstInfoLines"
                :key="`ci${i}`"
                class="sc-const-info"
                data-test="sc-const-info"
              >{{ d }}</p>
              <p
                v-for="(d, i) in selectedConstMythLines"
                :key="`cm${i}`"
                class="sc-const-myth"
                data-test="sc-const-myth"
              >{{ d }}</p>
              <!-- 无神话兜底：复用既有 .sc-d-empty（与「本星官暂无传说」等三处占位同款斜体） -->
              <p v-if="!selectedConstHasMyth" class="sc-d-empty" data-test="sc-const-myth-empty">
                本座暂无神话记载
              </p>
            </template>
          </li>
        </ul>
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
          :class="{ 'is-on': showAsteroids }"
          data-test="sc-toggle-asteroid"
          title="小行星轨道根数传播至今夜的近似位置（低精度地球模型）"
          @click="showAsteroids = !showAsteroids"
        >小行星</button>
        <button
          class="sc-chip"
          :class="{ 'is-on': showWesternContent }"
          data-test="sc-toggle-western-content"
          title="西方星座档案：简介（纯天文）与神话叙事；与西方占星无关"
          @click="showWesternContent = !showWesternContent"
        >星座档案</button>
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
  color: var(--text-primary);
  letter-spacing: 0.06em;
}
.sc-sub {
  margin: var(--hf-s-xs) 0 0;
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.6));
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
  border: 1px solid rgba(var(--hf-accent-rgb, 212,165,116), 0.22);
}
.sc-svg:active { cursor: grabbing; }

.sc-disc { stroke: rgba(var(--hf-accent-rgb, 212,165,116), 0.18); }

.sc-grid path {
  fill: none;
  stroke: rgba(var(--hf-ink-warm-232-224-216-rgb), 0.1);
  stroke-width: 0.6;
}

.sc-link path {
  fill: none;
  stroke: rgba(var(--hf-accent-rgb, 212,165,116), 0.3);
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

.sc-asteroid-dot {
  fill: rgba(150, 214, 160, 0.9);
  stroke: rgba(150, 214, 160, 0.5);
  stroke-width: 0.4;
  cursor: pointer;
  pointer-events: all;
  transition: fill 0.12s var(--hf-ease-base), stroke 0.12s var(--hf-ease-base);
}
.sc-asteroid-dot:hover {
  fill: rgba(185, 242, 195, 1);
  stroke: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.9);
  stroke-width: 1.3;
}
.sc-asteroid-label {
  fill: rgba(200, 240, 210, 0.95);
  font-size: var(--hf-f-micro);
  font-weight: 500;
  paint-order: stroke;
  stroke: rgba(8, 12, 20, 0.85);
  stroke-width: 1.6px;
  pointer-events: none;
  user-select: none;
}

/* 西方星座档案（弹性条款 · 默认关闭）：列表自带滚动，避免长文把星盘撑高。
   颜色沿用 .sc-western 的冷蓝刻度（内联 rgba，与既有同模式）；缓动走令牌。 */
.sc-const-content {
  flex: 1;
  min-width: 0;
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(0, 0, 0, 0.24);
  border: 1px solid rgba(125, 178, 222, 0.16);
}
.sc-const-hint {
  margin: 0 0 var(--hf-s-sm);
  font-size: var(--hf-f-micro);
  line-height: 1.6;
  color: rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55);
}
.sc-const-list {
  margin: 0;
  padding: 0;
  list-style: none;
  /* 列表容器的基准字号：兜底占位 .sc-d-empty 为「继承父级字号 + 斜体」语义，
     设此值使其与紧邻的 info/myth 段落同字号（8px），无观感落差。
     注意：星座名按钮 .sc-const-btn 自带 font-size: var(--hf-f-xs)，
     直接声明优先于继承 ⇒ 按钮仍是 12px，不受此值影响。 */
  font-size: var(--hf-f-micro);
  max-height: 12em;
  overflow-y: auto;
}
.sc-const-item { border-top: 1px solid rgba(125, 178, 222, 0.1); }
.sc-const-item:first-child { border-top: none; }
.sc-const-btn {
  display: block;
  width: 100%;
  padding: var(--hf-s-xxs) 0;
  text-align: left;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-rgb), .86);
  background: none;
  border: none;
  cursor: pointer;
  transition: color 0.15s var(--hf-ease-base);
}
.sc-const-btn:hover { color: rgba(var(--hf-ink-warm-212-165-116-rgb), 0.95); }
.sc-const-item.is-sel .sc-const-btn { color: rgba(var(--hf-ink-warm-212-165-116-rgb), 1); }
/* 展开后的简介（纯天文）/ 神话段落：神话用暖色与简介区分 */
.sc-const-info,
.sc-const-myth {
  margin: 0 0 var(--hf-s-xs);
  font-size: var(--hf-f-micro);
  line-height: 1.75;
}
.sc-const-info { color: rgba(var(--hf-ink-warm-232-224-216-rgb), 0.72); }
.sc-const-myth { color: rgba(var(--hf-ink-warm-212-165-116-rgb), 0.82); }
.sc-const-info:last-child,
.sc-const-myth:last-child { margin-bottom: 0; }

.sc-star {
  fill: rgba(var(--hf-ink-warm-232-224-216-rgb), 0.82);
  cursor: pointer;
  transition: r 0.15s var(--hf-ease-base);
}
.sc-star:hover { fill: var(--accent); }
.sc-star.is-sel {
  fill: var(--accent-text, var(--accent));
  stroke: var(--accent-text, var(--accent));
  stroke-width: 1;
}

.sc-center line {
  stroke: rgba(var(--hf-accent-rgb, 212,165,116), 0.5);
  stroke-width: 0.8;
}

.sc-detail {
  flex: 1;
  min-width: 0;
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(0, 0, 0, 0.24);
  border: 1px solid rgba(var(--hf-accent-rgb, 212,165,116), 0.14);
}
.sc-d-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--text-primary);
  margin-bottom: var(--hf-s-sm);
}
.sc-d-mansion { font-size: var(--hf-f-xs); color: var(--accent); }
.sc-d-close {
  margin-left: auto;
  background: none;
  border: none;
  color: var(--text-dim, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.6));
  font-size: var(--hf-f-base);
  cursor: pointer;
  line-height: 1;
}
.sc-d-rows { margin: 0; font-size: var(--hf-f-xs); }
.sc-d-rows > div { display: flex; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-xs); }
.sc-d-rows dt { color: var(--text-dim, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.6)); min-width: 62px; }
.sc-d-rows dd { margin: 0; color: var(--text-primary); }
.sc-d-desc {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  line-height: 1.7;
  color: var(--text-dim, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.72));
  max-height: 8.5em;
  overflow-y: auto;
}
/* 逐星释义（弹性条款）：可滚动，避免长文把星盘撑高 */
.sc-d-text {
  margin-top: var(--hf-s-sm);
  padding-top: var(--hf-s-xs);
  border-top: 1px solid rgba(var(--hf-accent-rgb, 212,165,116), 0.12);
  font-size: var(--hf-f-xs);
  line-height: 1.7;
  color: var(--text-dim, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.72));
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
  color: var(--accent-text, var(--accent));
  opacity: 0.85;
}

.sc-ctrl { margin-top: var(--hf-s-md); }
.sc-ctl {
  display: block;
  margin-bottom: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: var(--text-dim, var(--text-bright));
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
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.75));
  background: var(--hf-overlay-white-2);
  border: 1px solid rgba(var(--hf-accent-rgb, 212,165,116), 0.18);
  border-radius: var(--hf-r-pill);
  cursor: pointer;
}
.sc-chip.is-on {
  color: var(--accent-text, var(--accent));
  border-color: rgba(var(--hf-accent-rgb, 212,165,116), 0.45);
}

.sc-meta {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  color: var(--text-dim, var(--text-secondary));
}
/* 恒深玻璃面板的文字通道恢复：.sc 用 var(--glass-bg)（popover-unify.css :root
   rgba(36,30,23,.86)，浅底不翻转）⇒ 浅底主题下 --text-* / --accent-text 被
   applyEnvironmentConfig 翻成深墨/深紫，在这块深玻璃上实测 1.32~1.59 全不可读
   （17 处）。按 b6 恒深玻璃范式在浅底段把文字令牌本地恢复为白 alpha 通道
   （自定义属性沿子树继承，SVG fill/stroke 同通道一并覆盖）；深底下本段不生效，
   渲染逐字节不变。is-on 与基础态的区分由边框 + 0.92/0.72 明度差承担。 */
[data-bg="light"] .sc {
  --text-primary: rgba(var(--hf-white-rgb), 0.92);
  --text-dim: rgba(var(--hf-white-rgb), 0.72);
  --text-secondary: rgba(var(--hf-white-rgb), 0.72);
  --text-bright: rgba(var(--hf-white-rgb), 0.82);
  --accent-text: rgba(var(--hf-white-rgb), 0.92);
}
</style>

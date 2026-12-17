<script setup lang="ts">
/**
 * 每日方位罗盘 · 视图层
 *
 * 宪法口径：只呈现不评判。罗盘如实标出传统历法中的喜神 / 财神 / 福神方位、
 * 煞方、当日日支对冲方位（八卦 8 方位主环 + 地支对冲标记），不对其吉凶做任何判断。
 *
 * 数据来源：
 *   喜神 / 福神 / 财神 → shensha.ts 按日干查八卦方位（见该文件口径声明）；
 *   煞方 → index.ts daySha（日支三合局定方，cardinal）；
 *   冲方 → index.ts dayChong（日支对冲，地支方位）。
 */
import { computed } from 'vue'
import {
  BAGUA_DIRECTIONS,
  dayXiShen,
  dayFuShen,
  dayCaiShen,
  CARDINAL_TO_BAGUA,
  BAGUA_ANGLE,
  yearDirectionMarks,
  yearWuHuang,
  yearErHei,
  dayGuiRenFang,
  type DirectionTarget,
} from '../modules/almanac/shensha'
import { dayGanZhi, daySha, dayChong, EARTHLY_BRANCHES } from '../modules/almanac/index'

const props = withDefaults(
  defineProps<{
    /** 目标日期 */
    date: Date
  }>(),
  {},
)

// ---- 几何 ----
const CX = 150
const CY = 150
const R_OUTER = 120
// 八卦字与方位小字径向间距 ΔR = 119 - 91 = 28px。
// ⚠️ ΔR 不可压回 21（原 98/119）：真机实测八卦框 ascent 16.47 单位 + 方位框 descent 2 单位
//    = 18.47 单位是「零重叠所需的最小 baseline 间距」，而斜向（45°）时 ΔR 的 y 投影只有
//    ΔR×cos45° + baseline 修正差(6-4=2)。ΔR=21 ⇒ 16.85 < 18.47 ⇒ 东北/西北必相交 1.4px
//    （东西向余量也仅 1.9px）。ΔR=28 ⇒ 21.8 > 18.47，斜向余量 3.3 单位、正交余量 6px。
//    内环半径写死为 R_BAGUA - 14（=77），与八卦字的相对关系恒定，勿改成固定值。
const R_BAGUA = 91
const R_BAGUA_SUB = 119
const R_TICK_OUT = 120
const R_TICK_IN = 112
const R_ARROW = 86
const R_HUB = 20
const R_LABEL = 64
/** 煞标签内带半径：介于中心干支（≤20）与喜/财/福标签（64）之间，两侧各留 20px+。
 *  ⚠️ 不能放外带——煞必落四正卦（坎离震兑），与该方向方位小字（119）结构性同角，
 *  外带 129 会撞上；内带 44 与箭头标签径向距 20px，探针实测零重叠。 */
const R_SHA_LABEL = 44
/** 年方层标记半径（外环之外；同角度两个标记时内外错开） */
const R_YEAR_IN = 126
const R_YEAR_OUT = 138

/** 极坐标 → SVG 坐标（0° = 正北，顺时针） */
function polar(angleDeg: number, r: number): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180
  return { x: CX + r * Math.sin(rad), y: CY - r * Math.cos(rad) }
}

// ---- 数据 ----
const ganzhi = computed(() => dayGanZhi(props.date))
const dayBranch = computed(() => dayChong(props.date).branch)

const xi = computed<DirectionTarget>(() => dayXiShen(props.date))
const fu = computed<DirectionTarget>(() => dayFuShen(props.date))
const cai = computed<DirectionTarget & { alt?: string }>(() => dayCaiShen(props.date))
const guiren = computed(() => dayGuiRenFang(props.date))

/** 阳贵/阴贵细点标记：内带半径 54（煞标签 44 / 喜财福标签 64 之间），
 *  小菱形 r=3.5 不叠字；同角度时（两支落同一八卦方位时）径向错开避免叠形。 */
const R_GUIREN = 54
const guirenMarks = computed(() => {
  const defs = [
    { key: 'yang', label: '阳贵', t: guiren.value.yang, branch: guiren.value.yangBranch },
    { key: 'yin', label: '阴贵', t: guiren.value.yin, branch: guiren.value.yinBranch },
  ]
  const counts = new Map<number, number>()
  defs.forEach((d) => counts.set(d.t.angle, (counts.get(d.t.angle) ?? 0) + 1))
  const seen = new Map<number, number>()
  return defs.map((d) => {
    const total = counts.get(d.t.angle) ?? 1
    const i = seen.get(d.t.angle) ?? 0
    seen.set(d.t.angle, i + 1)
    const r = total > 1 ? (i === 0 ? R_GUIREN - 6 : R_GUIREN + 6) : R_GUIREN
    return { ...d, p: polar(d.t.angle, r), note: guiren.value.note }
  })
})

/** 煞方角（cardinal → 八卦 → 角） */
const shaAngle = computed<number>(() => {
  const bagua = CARDINAL_TO_BAGUA[daySha(props.date)] ?? ''
  return BAGUA_ANGLE[bagua] ?? 0
})

/**
 * 煞方（cardinal，如 东/南/西/北）。
 * ⚠️ 必须包一层 computed：模板里直接写 `{{ daySha }}` 会插值出**函数源码字符串**
 *    （Vue 把 setup 绑定的函数引用 toString 了）——真机探针实测过这个坑。
 */
const shaDir = computed(() => daySha(props.date))

/** 冲方角（地支方位，子北=0°，每支 30°） */
const chongAngle = computed<number>(() => {
  const idx = EARTHLY_BRANCHES.indexOf(dayBranch.value as (typeof EARTHLY_BRANCHES)[number])
  return idx >= 0 ? idx * 30 : 0
})

const baguaMarks = computed(() =>
  BAGUA_DIRECTIONS.map((d) => ({
    ...d,
    p: polar(d.angle, R_BAGUA),
    sub: polar(d.angle, R_BAGUA_SUB),
  })),
)

const ticks = computed(() =>
  Array.from({ length: 12 }, (_, i) => {
    const a = i * 30
    return { a, from: polar(a, R_TICK_IN), to: polar(a, R_TICK_OUT), major: i % 3 === 0 }
  }),
)

const arrows = computed(() => {
  const defs: Array<{ key: string; glyph: string; t: DirectionTarget }> = [
    { key: 'xi', glyph: '喜', t: xi.value },
    { key: 'cai', glyph: '财', t: cai.value },
    { key: 'fu', glyph: '福', t: fu.value },
  ]
  // 同角度（财神/福神有时会落同一方位，约 20% 的日子）时，
  // 把标签按组横向错开，避免叠字；指针仍指向真实方位，准值由图例文字给出。
  // ⚠️ 错开幅度 18°：真机 DOM 探针实测 12° 时两标签在 64px 半径上仍重叠约 0.5px
  //    （18° → 弦长 ≈ 20px > 标签宽 12px，留出安全间隙）。
  const byAngle = new Map<number, number>()
  defs.forEach((d) => byAngle.set(d.t.angle, (byAngle.get(d.t.angle) ?? 0) + 1))
  const groupIdx = new Map<number, number>()
  return defs.map((d) => {
    const count = byAngle.get(d.t.angle) ?? 1
    const idx = groupIdx.get(d.t.angle) ?? 0
    groupIdx.set(d.t.angle, idx + 1)
    const spread = count > 1 ? (idx - (count - 1) / 2) * 18 : 0
    const labelAngle = d.t.angle + spread
    return {
      key: d.key,
      glyph: d.glyph,
      base: polar(d.t.angle, R_HUB),
      tip: polar(d.t.angle, R_ARROW),
      label: polar(labelAngle, R_LABEL),
    }
  })
})

const shaLine = computed(() => ({
  from: polar(shaAngle.value, R_HUB),
  to: polar(shaAngle.value, R_TICK_OUT),
  // 煞标签放内带（见 R_SHA_LABEL 注释），与方位小字（外带 119）彻底分离
  label: polar(shaAngle.value, R_SHA_LABEL),
}))

const chongMark = computed(() => ({
  p: polar(chongAngle.value, R_TICK_OUT),
  // 冲标签落到最外带（在年方标记之外，避免与煞标签/年方标记径向相压）
  label: polar(chongAngle.value, R_TICK_OUT + 26),
}))

/** 年方层配色（三煞 / 岁破 / 五黄 / 二黑） */
const YEAR_COLORS: Record<string, string> = {
  sansha: '#D85A30',
  suipo: '#e05c5c',
  wuhuang: '#EF9F27',
  erhei: '#85B7EB',
}

/**
 * 年方标记（三煞 / 岁破 / 五黄 / 二黑）。
 * 同一方位有两个标记时（如三煞与岁破同在正北）按内外两圈错开，避免叠形。
 */
const yearMarks = computed(() => {
  const list = yearDirectionMarks(props.date)
  const counts = new Map<number, number>()
  list.forEach((m) => counts.set(m.angle, (counts.get(m.angle) ?? 0) + 1))
  const seen = new Map<number, number>()
  return list.map((m) => {
    const total = counts.get(m.angle) ?? 1
    const i = seen.get(m.angle) ?? 0
    seen.set(m.angle, i + 1)
    const r = total > 1 ? (i === 0 ? R_YEAR_IN : R_YEAR_OUT) : R_YEAR_IN
    return { ...m, p: polar(m.angle, r) }
  })
})

/** 五黄 / 二黑 原始方位（可能为「中宫」——中宫无八卦方位，不入罗盘八方位） */
const wuhuangDir = computed(() => yearWuHuang(props.date))
const erheiDir = computed(() => yearErHei(props.date))

/** 三角形标记（朝外，三煞） */
function triPoints(p: { x: number; y: number }, angle: number): string {
  const rad = (angle * Math.PI) / 180
  const dx = Math.sin(rad)
  const dy = -Math.cos(rad)
  const tip = { x: p.x + dx * 6, y: p.y + dy * 6 }
  const l = { x: p.x - dx * 4 - dy * 4.5, y: p.y - dy * 4 + dx * 4.5 }
  const r = { x: p.x - dx * 4 + dy * 4.5, y: p.y - dy * 4 - dx * 4.5 }
  return `${tip.x},${tip.y} ${l.x},${l.y} ${r.x},${r.y}`
}

/** 菱形标记（岁破 / 五黄） */
function diamondPoints(p: { x: number; y: number }): string {
  return `${p.x},${p.y - 5} ${p.x + 5},${p.y} ${p.x},${p.y + 5} ${p.x - 5},${p.y}`
}
</script>

<template>
  <div class="dc" data-test="direction-compass">
    <svg viewBox="0 0 300 300" class="dc-svg" role="img" :aria-label="`${ganzhi} 方位罗盘`">
      <defs>
        <marker id="dc-arrow" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
          <path d="M0,0 L8,4 L0,8 Z" fill="context-stroke" />
        </marker>
      </defs>

      <!-- 外环 -->
      <circle :cx="CX" :cy="CY" :r="R_OUTER" class="dc-ring" />
      <circle :cx="CX" :cy="CY" :r="R_BAGUA - 14" class="dc-ring-inner" />

      <!-- 12 地支刻度（供冲方定位参照） -->
      <line
        v-for="(t, i) in ticks"
        :key="'tk' + i"
        :x1="t.from.x"
        :y1="t.from.y"
        :x2="t.to.x"
        :y2="t.to.y"
        :class="['dc-tick', { 'is-major': t.major }]"
      />

      <!-- 八卦 8 方位 -->
      <g v-for="b in baguaMarks" :key="b.bagua">
        <text :x="b.p.x" :y="b.p.y + 6" class="dc-bagua dc-text">{{ b.bagua }}</text>
        <text :x="b.sub.x" :y="b.sub.y + 4" class="dc-bagua-sub dc-text">{{ b.dir }}</text>
      </g>

      <!-- 喜 / 财 / 福 指针 -->
      <g v-for="a in arrows" :key="a.key">
        <line
          :x1="a.base.x"
          :y1="a.base.y"
          :x2="a.tip.x"
          :y2="a.tip.y"
          :class="['dc-arrow', 'dc-arrow--' + a.key]"
          stroke-width="2.5"
          marker-end="url(#dc-arrow)"
        />
        <text :x="a.label.x" :y="a.label.y + 4" :class="['dc-arrow-label', 'dc-arrow-label--' + a.key]">{{ a.glyph }}</text>
      </g>

      <!-- 阳贵 / 阴贵细点：内带 r54，与喜财福标签(r64)/煞标签(r44)径向分离，不叠字。
           正次异说随 title 标注，罗盘只呈现方位不评判吉凶（宪法）。 -->
      <g v-for="g in guirenMarks" :key="'gr' + g.key" class="dc-guiren">
        <title>{{ g.label }} · {{ g.t.dir }}（{{ g.branch }}）— {{ g.note }}</title>
        <polygon :points="diamondPoints(g.p)" :class="'dc-guiren--' + g.key" />
      </g>

      <!-- 年方层：三煞 / 岁破 / 五黄 / 二黑（按年支与年紫白）——形状在文字层之下，
           同角度时「煞 / 冲」文字（带光晕）永远盖在形状上方，不被小图形侵蚀 -->
      <g v-for="m in yearMarks" :key="m.key">
        <title>{{ m.label }} · {{ m.dir }}</title>
        <polygon
          v-if="m.key === 'sansha'"
          :points="triPoints(m.p, m.angle)"
          :fill="YEAR_COLORS[m.key]"
        />
        <polygon
          v-else-if="m.key === 'suipo' || m.key === 'wuhuang'"
          :points="diamondPoints(m.p)"
          :fill="YEAR_COLORS[m.key]"
        />
        <circle v-else :cx="m.p.x" :cy="m.p.y" r="4.5" :fill="YEAR_COLORS[m.key]" />
      </g>

      <!-- 煞方（朱砂虚线） -->
      <line
        :x1="shaLine.from.x"
        :y1="shaLine.from.y"
        :x2="shaLine.to.x"
        :y2="shaLine.to.y"
        class="dc-sha"
      />
      <text :x="shaLine.label.x" :y="shaLine.label.y + 4" class="dc-sha-label dc-text">煞</text>

      <!-- 冲方（日支对冲，朱砂环标） -->
      <circle :cx="chongMark.p.x" :cy="chongMark.p.y" r="9" class="dc-chong" />
      <text :x="chongMark.label.x" :y="chongMark.label.y + 4" class="dc-chong-label dc-text">冲{{ dayBranch }}</text>

      <!-- 中心：日干支。钤印方底 26×26（半对角 18.4 < R_HUB 20 ⇒ 不越界），
           默认隐藏，仅 .ac-traditional.ac-seal（中式+钤印双开）下显示；DOM 顺序在文字之前 ⇒ 不遮挡文字。 -->
      <rect :x="CX - 13" :y="CY - 13" width="26" height="26" rx="3" class="dc-seal" />
      <circle :cx="CX" :cy="CY" :r="R_HUB" class="dc-hub" />
      <text :x="CX" :y="CY - 1" class="dc-hub-gz dc-text">{{ ganzhi }}</text>
      <text :x="CX" :y="CY + 11" class="dc-hub-sub dc-text">日干支</text>
    </svg>

    <!-- 图例：精确映射（罗盘为方位概览，文字给准值） -->
    <ul class="dc-legend">
      <li><span class="dc-dot dc-dot--xi" />喜神 · {{ xi.dir }}（{{ xi.bagua }}）</li>
      <li><span class="dc-dot dc-dot--cai" />财神 · {{ cai.dir }}（{{ cai.bagua }}）<span v-if="cai.alt" class="dc-alt">异说 {{ cai.alt }}</span></li>
      <li><span class="dc-dot dc-dot--fu" />福神 · {{ fu.dir }}（{{ fu.bagua }}）</li>
      <li class="dc-legend-guiren" :title="guiren.note">
        <span class="dc-dot dc-dot--guiren-yang" />阳贵 · {{ guiren.yang.dir }}（{{ guiren.yangBranch }}）
        <span class="dc-dot dc-dot--guiren-yin" />阴贵 · {{ guiren.yin.dir }}（{{ guiren.yinBranch }}）
      </li>
      <li><span class="dc-line dc-line-sha" />煞方 · {{ shaDir }}</li>
      <li><span class="dc-ring-sm" />冲方 · 冲{{ dayBranch }}</li>
      <li v-for="m in yearMarks" :key="'y' + m.key" class="dc-legend-year">
        <span class="dc-dot" :class="'dc-dot--' + m.key" />{{ m.label }} · {{ m.dir }}
      </li>
      <li v-if="wuhuangDir === '中宫'" class="dc-legend-year">五黄 · 中宫（不入八方位）</li>
      <li v-if="erheiDir === '中宫'" class="dc-legend-year">二黑 · 中宫（不入八方位）</li>
    </ul>
  </div>
</template>

<style scoped>
.dc {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-sm);
  margin: var(--hf-s-sm) 0;
  /* 煞/冲（朱砂系）局部令牌；中式模式经 .ac-traditional 翻成 --hf-c-cinnabar */
  --dc-sha: #d9736b;
}
.dc-svg {
  width: 100%;
  max-width: 260px;
  height: auto;
}
.dc-ring { fill: none; stroke: rgba(var(--text-primary-rgb), 0.22); stroke-width: 1.5; }
.dc-ring-inner { fill: none; stroke: rgba(var(--text-primary-rgb), 0.1); stroke-width: 1; }
.dc-tick { stroke: rgba(var(--text-primary-rgb), 0.2); stroke-width: 1; }
.dc-tick.is-major { stroke: rgba(var(--text-primary-rgb), 0.38); stroke-width: 1.5; }
.dc-bagua {
  fill: rgba(var(--text-primary-rgb), 0.9);
  font-size: calc(var(--hf-f-base) + 1px);
  font-weight: var(--hf-fw-semibold);
  text-anchor: middle;
  font-family: inherit;
}
.dc-bagua-sub {
  fill: rgba(var(--text-primary-rgb), 0.42);
  font-size: var(--hf-f-micro);
  text-anchor: middle;
  font-family: inherit;
}
.dc-arrow-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-bold);
  text-anchor: middle;
  font-family: inherit;
}
.dc-sha { stroke: var(--dc-sha); stroke-width: 2; stroke-dasharray: 4 4; }
.dc-sha-label { fill: var(--dc-sha); font-size: 11px; font-weight: var(--hf-fw-bold); text-anchor: middle; font-family: inherit; }
.dc-chong { fill: none; stroke: var(--dc-sha); stroke-width: 2; }
.dc-chong-label { fill: var(--dc-sha); font-size: var(--hf-f-micro); text-anchor: middle; font-family: inherit; }
.dc-hub { fill: var(--hf-overlay-white-4); stroke: rgba(var(--accent-rgb), 0.5); stroke-width: 1; }
.dc-hub-gz { fill: var(--text-primary); font-size: var(--hf-f-sm); font-weight: var(--hf-fw-bold); text-anchor: middle; font-family: inherit; }
.dc-hub-sub { fill: rgba(var(--text-primary-rgb), 0.45); font-size: var(--hf-f-micro); text-anchor: middle; font-family: inherit; }

.dc-legend {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: var(--text-medium, rgba(var(--text-primary-rgb), 0.6));
  width: 100%;
  max-width: 260px;
}
.dc-legend li { display: flex; align-items: center; gap: calc(var(--hf-s-xs) + 2px); }
.dc-legend-year { color: rgba(var(--text-primary-rgb), 0.45); }
.dc-dot { width: 9px; height: 9px; border-radius: 50%; flex: none; }
.dc-ring-sm { width: 9px; height: 9px; border-radius: 50%; border: 2px solid #d9736b; flex: none; box-sizing: border-box; }
.dc-line { width: 14px; height: 0; flex: none; }
.dc-line-sha { border-top: 2px dashed #d9736b; }
.dc-alt { color: rgba(var(--text-primary-rgb), 0.42); margin-left: var(--hf-s-xs); font-size: var(--hf-f-micro); }

/* ---- 指针 / 图例 配色：class 驱动（裸 hex 收敛到令牌，浅底自适应） ---- */
.dc-arrow--xi { stroke: var(--accent); }
.dc-arrow--cai { stroke: #6fb6a6; }
.dc-arrow--fu { stroke: #a98bd0; }
.dc-arrow-label--xi { fill: var(--accent); }
.dc-arrow-label--cai { fill: #6fb6a6; }
.dc-arrow-label--fu { fill: #a98bd0; }
/* 阳贵/阴贵：细描菱形（阳实阴空），与喜财福实心圆点视觉分层 */
.dc-guiren--yang { fill: var(--accent); opacity: 0.9; }
.dc-guiren--yin { fill: none; stroke: var(--accent); stroke-width: 1.3; opacity: 0.9; }
.dc-dot--xi { background: var(--accent); }
.dc-dot--cai { background: #6fb6a6; }
.dc-dot--fu { background: #a98bd0; }
.dc-dot--guiren-yang { background: var(--accent); width: 7px; height: 7px; transform: rotate(45deg); }
.dc-dot--guiren-yin { background: transparent; border: 1.3px solid var(--accent); width: 7px; height: 7px; transform: rotate(45deg); }
.dc-legend-guiren { color: rgba(var(--text-primary-rgb), 0.62); }
.dc-dot--sansha { background: #d85a30; }
.dc-dot--suipo { background: #e05c5c; }
.dc-dot--wuhuang { background: #ef9f27; }
.dc-dot--erhei { background: #85b7eb; }

/* ---- 中式氛围（.ac-traditional 门控 · 超级自定义 · 默认开）----
   朱砂点睛 · 描金辅 · 靛青竹青赭石紫分职。仅改配色，不改几何，故不引入重叠。 */
.ac-traditional .dc { --dc-sha: var(--ac-trad-accent); }
.ac-traditional .dc-arrow--xi { stroke: var(--ac-trad-gold); }
.ac-traditional .dc-arrow-label--xi { fill: var(--ac-trad-gold); }
.ac-traditional .dc-dot--xi { background: var(--ac-trad-gold); }
.ac-traditional .dc-arrow--cai { stroke: var(--hf-c-jade); }
.ac-traditional .dc-arrow-label--cai { fill: var(--hf-c-jade); }
.ac-traditional .dc-dot--cai { background: var(--hf-c-jade); }
.ac-traditional .dc-arrow--fu { stroke: var(--hf-c-iris); }
.ac-traditional .dc-arrow-label--fu { fill: var(--hf-c-iris); }
.ac-traditional .dc-dot--fu { background: var(--hf-c-iris); }
.ac-traditional .dc-dot--sansha,
.ac-traditional .dc-dot--wuhuang { background: var(--hf-c-ochre); }
.ac-traditional .dc-hub { stroke: var(--ac-trad-accent); }

/* 包2 · 中心日干支钤印：默认不显示（中性态零变化），双门控开启后化为朱砂方印 + 描金边 */
.dc-seal { display: none; }
.ac-traditional.ac-seal .dc-seal {
  display: inline;
  fill: rgba(var(--ac-trad-accent-rgb), 0.9);
  stroke: rgba(var(--ac-trad-gold-rgb), 0.65);
  stroke-width: 0.8;
}
.ac-traditional.ac-seal .dc-hub-gz { fill: var(--hf-c-rice); }
.ac-traditional.ac-seal .dc-hub-sub { fill: rgba(var(--hf-c-rice-rgb), 0.72); }

/* 包3 · 中式字体：中心日干支（13px）套宋体栈；方位/八卦等小字不动（防 SVG 文字宽度变化重叠） */
.ac-traditional.ac-gold .dc-hub-gz { font-family: var(--ac-trad-font); letter-spacing: 0.04em; }

/* ---- 文字光晕（防叠字）----
   所有 SVG 文字统一加「背景色描边」光晕：即便两标签在同角度/同半径相压，
   彼此也会被背景色描边隔开、各自可辨（paint-order:stroke 保证填充盖在描边之上，字形不被侵蚀）。
   浅底主题下描边色翻成暖白米，与浅底面板一致。 */
.dc-text {
  paint-order: stroke;
  stroke: #14110d;
  stroke-width: 3px;
  stroke-linejoin: round;
}
[data-bg="light"] .dc-text { stroke: #f3ece0; }
</style>

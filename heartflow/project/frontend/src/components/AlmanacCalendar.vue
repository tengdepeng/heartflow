<script setup lang="ts">
import ShichenYiJiPanel from './ShichenYiJiPanel.vue'
import DirectionCompass from './DirectionCompass.vue'
import BaziPanel from './BaziPanel.vue'
/**
 * 黄历月历 · 视图层
 *
 * 内核宪法（仅第 1-2 条，不可关）：
 *  ① 本地私有：数据全部来自本地静态表，无任何网络请求。
 *  ② 超级自定义：农历 / 干支 / 黄道标记 / 宜忌四类显示各有开关，用户可自行关闭；
 *     周起始日（日/一）也可切换。
 *
 * 弹性条款（可开关，默认关闭 → 零行为变化）：
 *  ③ 心流第一 / ④ 数据驱动自我探索：不做弹窗、不做推送、不催促（切换月份就地渲染，
 *     点击日期只更新右侧详情）；「只呈现不评判」经开关 almanac:neutral 门控，详见下方说明。
 *
 * 设计取向：只呈现不评判。黄道吉日以一枚淡琥珀点表示，**不写「吉/凶」字样**，
 * 避免把民俗口径渲染成对用户的结论。
 *
 * ⚠️ 口径更正（弹性条款，非内核）：「只呈现不评判」出自第3条「心流第一」/ 第4条「数据驱动
 * 自我探索」——二者均为 `type:'system'` + `severity:'statutory'` 的**弹性条款**，可开关；
 * 内核只有第1条（数据本地私有）与第2条（超级自定义）。故本组件不再把它当硬约束写死，
 * 而是接宪法开关 `almanac:neutral`（黄历中性呈现）：
 *   默认关闭 → 保持现状（黄道吉日仍为一枚淡点、不写吉凶字样），**零行为变化**；
 *   用户在宪法面板开启 → 连淡点一并隐去，取「只呈现不评判」的更中性口径。
 * 与 emotion:neutral（情绪花房中性辉光）同一落地范式：门控 + 默认关闭 + 用户可开可关。
 */
import { computed, ref, watch } from 'vue'
import { useEffect } from '../modules/constitution/use-effect'
import {
  buildMonthGrid,
  detailOf,
  shiftMonth,
  weekHeaderMondayFirst,
  weekHeaderSundayFirst,
  type AlmanacDetail,
} from '../modules/almanac/calendar'
import { todayLunar } from '../modules/almanac/lunar'
import { festivalsOf, nextFestivals, daysUntil } from '../modules/almanac/festival'
import { seasonalThemeOf } from '../modules/almanac/seasonal-theme'
// 强调色轴单一真源：中式氛围开关与调色板不再由本组件自行读写 KV（此前读/写分离，
// 与岁时阁各持一份 ⇒ 切包要刷新）。改由 composable 统一持久化与跨标签页同步。
import { useSeasonalAccent, useCalendarAccent } from '../modules/almanac/use-seasonal-accent'
import type { TCalendarPalette } from '../modules/almanac/use-seasonal-accent'
import { useNow } from '../utils/clock'
import { getKV, setKV } from '../engine/storage/kv'

const props = withDefaults(
  defineProps<{
    /** 初始年月（默认今天） */
    initialYear?: number
    initialMonth?: number
  }>(),
  { initialYear: 0, initialMonth: 0 },
)

/** 全局共享时钟：跨午夜/跨节气自动刷新（此前组件内 new Date() 只在 setup 取一次） */
const now = useNow()
const year = ref(props.initialYear || now.value.getFullYear())
const month = ref(props.initialMonth || now.value.getMonth() + 1)

const selected = ref<string>('')
const weekStartsMonday = ref(true)

// ---- 超级自定义：显示开关 ----
const showLunar = ref(true)
const showGanZhi = ref(true)
const showAuspiciousMark = ref(true)
const showYiJi = ref(true)
const showMoon = ref(true)
const showTerm = ref(true)
/**
 * 是否展开「值宿异说」对照。
 * 默认收起 —— 一进详情就铺满两派方言反而干扰阅读；由用户主动展开。
 */
const showMansionDual = ref(false)

/**
 * 超级自定义：方位罗盘（喜神/财神/福神 + 煞方 + 日支对冲方位）。
 * 默认展开 —— 属新增的方位呈现，用户可按需关闭。
 */
const showCompass = ref(true)

/**
 * 超级自定义：神煞三层（日柱吉神 / 月令吉神 / 年方）。
 * 默认展开 —— 只呈现传统口径，不作吉凶判断，用户可按需关闭。
 */
const showShensha = ref(true)

/**
 * 超级自定义：四柱排盘（年/月/日/时柱 + 纳音 + 五行分布）。
 * 默认展开 —— 只呈现干支事实，不作强弱喜忌判断，用户可按需关闭。
 */
const showBazi = ref(true)

/**
 * 超级自定义：节日标注（传统农历节日 / 佛道俗节 / 公历节日）。
 * 默认展开 —— 按真实历法推算落日（农历节日经反查落公历），不作吉凶判断。
 */
const showFestival = ref(true)

/**
 * 超级自定义：二十八宿值日（月格逐日显示，复用详情同款的体系 A 宿值）。
 * 默认展开 —— 七曜/宿本就是黄历核心字段，与「干支」同列；可关、持久化、零强制。
 * 注：详情面板仍有完整「二十八宿 + 双体系对照」，此处只在月格铺一行速览，点击前即可见。
 */
const showMansion = ref(getKV<boolean>('hf:almanac:mansion', true))
watch(showMansion, (v) => setKV('hf:almanac:mansion', v))

/**
 * 排版精简：日详情里的「神煞 / 四柱 / 方位罗盘 / 时辰宜忌」四块合计约 1400px，
 * 默认收起只留摘要 + 七曜干支 + 宜忌 + 胎神；需要完整信息勾选「完整详情」即可，
 * 开关持久化，原有四个独立开关仍在（完整详情打开后各自生效）。
 */
const FULL_DETAIL_KEY = 'hf:almanac:detail-full'
const fullDetail = ref(getKV<boolean>(FULL_DETAIL_KEY, false))
watch(fullDetail, (v) => setKV(FULL_DETAIL_KEY, v))

/**
 * 超级自定义：中式氛围（暗底墨韵 · 朱砂点睛 · 描金辅）。
 * 默认开启 —— 用户已确认该视觉方向；关闭则回退到中性原样式（零强制）。
 * 仅经 .ac-traditional 门控消费 --hf-c-* 令牌，不写死任何外观。
 */
/** 中式氛围总开关仍是房间级（保持零行为变化）；调色板改为日历专属，互不串色 */
const { tradOn: showTraditional, setTraditional } = useSeasonalAccent()
const {
  palette: calendarPalette,
  effectivePalette: calendarEffectivePalette,
  hex: calendarHex,
  rgb: calendarRgb,
  setPalette: setCalendarPalette,
} = useCalendarAccent(now)
/** 中式氛围开关：受控写法，经 setter 落盘（v-model 直改 ref 会绕过持久化） */
const onTraditionalChange = (e: Event) => setTraditional((e.target as HTMLInputElement).checked)
/** 包4 · 随令变：当前节气主题（随共享时钟刷新，跨午夜/跨节气自动更新） */
const seasonal = computed(() => seasonalThemeOf(now.value))
const tradPalettes: Array<{ id: TCalendarPalette; name: string; swatch: string }> = [
  // 跟随大主题（默认）：色卡用全局强调色，切风格包即时联动
  { id: 'theme', name: '跟随大主题', swatch: 'var(--accent)' },
  { id: 'vermilion', name: '朱砂墨韵', swatch: '#c5402e' },
  { id: 'jade', name: '青绿山水', swatch: '#6e9c8e' },
  { id: 'gold', name: '金碧辉煌', swatch: '#b07a3c' },
  { id: 'moon', name: '月白清风', swatch: '#5c84a0' },
  // 随节气：色卡与名称随当前节气实时变化（如「霜降·秋」）
  { id: 'season', name: '', swatch: '' },
  // 跟随房间：清空日历专属键 ⇒ 回到与房间同色（可撤销前面的独立选择）
  { id: 'inherit', name: '跟随房间', swatch: '' },
]
/**
 * 主色只绑到日历根元素自己的 --ac-trad-*：内联样式优先级高于 .ac-pal-* 类，
 * 且作用域天然限于日历子树 —— 日历换色不再改房间根 accentVars。
 */
const tradStyle = computed(() =>
  showTraditional.value
    ? { '--ac-trad-accent': calendarHex.value, '--ac-trad-accent-rgb': calendarRgb.value }
    : {}
)
/** 「随节气」项的展示名与色卡（随节气实时变） */
const seasonChip = computed(() => ({
  name: seasonal.value.termName ? `${seasonal.value.termName}·${seasonal.value.seasonLabel}` : `随${seasonal.value.seasonLabel}`,
  swatch: seasonal.value.accent,
}))
/** 墨韵宣纸底（包1）：独立开关，默认开、可关、持久化；关掉只留配色不留纸纹。 */
const showPaperTexture = ref(getKV<boolean>('hf:almanac:trad-texture', true))
/** 朱砂钤印（包2）：独立开关，默认开、可关、持久化；关掉只留配色不留印章。 */
const showSeal = ref(getKV<boolean>('hf:almanac:trad-seal', true))
/** 描金楷宋（包3）：独立开关，默认开、可关、持久化；关掉回系统字体与静态描金。 */
const showGoldType = ref(getKV<boolean>('hf:almanac:trad-gold', true))
// 注：trad-on / trad-palette 的持久化已由 use-seasonal-accent 的 setter 承担，
//     此处不再重复 watch 写入（避免两处写同一键、互相覆盖）。
watch(showPaperTexture, (v) => setKV('hf:almanac:trad-texture', v))
watch(showSeal, (v) => setKV('hf:almanac:trad-seal', v))
watch(showGoldType, (v) => setKV('hf:almanac:trad-gold', v))

/**
 * 弹性宪法门控：`almanac:neutral` = 黄历中性呈现·只呈现不评判（第3条心流第一 /
 * 第4条数据驱动自我探索，二者均非内核）。
 * - 默认关闭（active=false）→ showAuspiciousDot 等价于旧的 showAuspiciousMark，
 *   渲染与改造前逐像素一致（淡点保留、不写吉凶字样），零行为变化；
 * - 用户在宪法面板开启（active=true）→ 隐去黄道吉日淡点，取更中性的「只呈现不评判」。
 */
const almanacNeutral = useEffect('almanac:neutral')
const showAuspiciousDot = computed(() => showAuspiciousMark.value && !almanacNeutral.active.value)

const headers = computed(() => (weekStartsMonday.value ? weekHeaderMondayFirst() : weekHeaderSundayFirst()))
const cells = computed(() => buildMonthGrid(year.value, month.value))

const selectedDate = computed(() => {
  const key = selected.value || todayKey()
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d, 12, 0, 0)
})

const selectedDetail = computed<AlmanacDetail | null>(() => detailOf(selectedDate.value))

/** 当日节日（传统农历节日 / 佛道俗节 / 公历节日）——随「节日」开关显隐 */
const selectedFestivals = computed(() => (showFestival.value ? festivalsOf(selectedDate.value) : []))

/** 近期节日（从今天起最近 3 个，含距今天数）——随「节日」开关显隐 */
const upcoming = computed(() => {
  if (!showFestival.value) return []
  const today = new Date(now.value.getFullYear(), now.value.getMonth(), now.value.getDate(), 12, 0, 0)
  return nextFestivals(today, 3).map((f) => {
    const d = daysUntil(f.dateKey, today)
    return { ...f, days: d, daysText: d === 0 ? '今天' : d === 1 ? '明天' : `${d} 天后` }
  })
})

/** 点击近期节日 → 切到该月并选中该日 */
function jumpToFestival(dateKey: string) {
  const [y, m, d] = dateKey.split('-').map(Number)
  if (!y || !m || !d) return
  year.value = y
  month.value = m
  selected.value = dateKey
}

const todayInfo = computed(() => {
  const l = todayLunar()
  return l ? `农历 ${l.year}年 ${l.monthName}${l.dayName}` : '农历超出 1900-2100'
})

/** 七曜在「日月火水木金土」中的序位（1 起，便于展示） */
function luminaryIndexOf(l: string): number {
  return ['日', '月', '火', '水', '木', '金', '土'].indexOf(l) + 1
}

/** 日支所属的三合组（用于展示口诀推演过程） */
function koujueGroupOf(branch: string): string {
  const map: Record<string, string> = {
    寅: '寅午戌', 午: '寅午戌', 戌: '寅午戌',
    巳: '巳酉丑', 酉: '巳酉丑', 丑: '巳酉丑',
    申: '申子辰', 子: '申子辰', 辰: '申子辰',
    亥: '亥卯未', 卯: '亥卯未', 未: '亥卯未',
  }
  return map[branch] ?? '—'
}

function todayKey(): string {
  const d = now.value
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function prev() {
  const t = shiftMonth(year.value, month.value, -1)
  year.value = t.year
  month.value = t.month
}
function next() {
  const t = shiftMonth(year.value, month.value, 1)
  year.value = t.year
  month.value = t.month
}
function backToToday() {
  const d = now.value
  year.value = d.getFullYear()
  month.value = d.getMonth() + 1
  selected.value = ''
}

/** 上一年（保持当前月，跨年由 shiftMonth 处理） */
function prevYear() {
  const t = shiftMonth(year.value, month.value, -12)
  year.value = t.year
  month.value = t.month
}
/** 下一年 */
function nextYear() {
  const t = shiftMonth(year.value, month.value, 12)
  year.value = t.year
  month.value = t.month
}

/** 年份跳转可选范围（万年历常规跨度） */
const YEAR_MIN = 1901
const YEAR_MAX = 2100
const yearOptions = computed<number[]>(() => {
  const out: number[] = []
  for (let y = YEAR_MIN; y <= YEAR_MAX; y++) out.push(y)
  return out
})

function pick(key: string) {
  selected.value = key
}

// 切月后，若原选中日不在新月份则回到该月一号，避免详情与网格错位
watch([year, month], () => {
  if (selected.value && !cells.value.some((c) => c.dateKey === selected.value && c.inMonth)) {
    const first = cells.value.find((c) => c.inMonth)
    if (first) selected.value = first.dateKey
  }
})
</script>

<template>
  <section
    class="almanac-cal"
    data-enter
    data-test="almanac-cal"
    :class="{ 'ac-traditional': showTraditional, 'ac-texture': showTraditional && showPaperTexture, 'ac-seal': showTraditional && showSeal, 'ac-gold': showTraditional && showGoldType, ['ac-pal-' + calendarEffectivePalette]: showTraditional && calendarEffectivePalette !== 'season' }"
    :style="tradStyle"
  >
    <!-- 顶部：年月切换 + 显示开关 -->
    <header class="ac-head">
      <div class="ac-nav">
        <button class="ac-nav-btn" type="button" aria-label="上一年" data-test="ac-prev-year" @click="prevYear">«</button>
        <button class="ac-nav-btn" type="button" aria-label="上一月" @click="prev">‹</button>
        <span class="ac-title" data-test="ac-title">{{ year }} 年 {{ month }} 月</span>
        <button class="ac-nav-btn" type="button" aria-label="下一月" @click="next">›</button>
        <button class="ac-nav-btn" type="button" aria-label="下一年" data-test="ac-next-year" @click="nextYear">»</button>
        <select
          class="ac-year-select"
          v-model.number="year"
          aria-label="跳转年份"
          data-test="ac-year-select"
        >
          <option v-for="y in yearOptions" :key="y" :value="y">{{ y }} 年</option>
        </select>
        <button class="ac-today-btn" type="button" @click="backToToday">回到今天</button>
      </div>
      <p class="ac-today-hint">{{ todayInfo }}</p>
    </header>

    <!-- 近期节日：点一下跳到该日（受「节日」开关控制） -->
    <div v-if="upcoming.length" class="ac-upcoming" data-test="ac-upcoming">
      <span class="ac-upcoming-label">近期</span>
      <button
        v-for="f in upcoming"
        :key="f.dateKey + f.name"
        type="button"
        class="ac-upcoming-item"
        :title="`${f.dateKey} ${f.desc}`"
        :data-test="'ac-upcoming-' + f.name"
        @click="jumpToFestival(f.dateKey)"
      >
        <span class="ac-upcoming-name">{{ f.name }}</span>
        <span class="ac-upcoming-date">{{ f.dateKey.slice(5) }}</span>
        <span class="ac-upcoming-dim">{{ f.daysText }}</span>
      </button>
    </div>

    <!-- 超级自定义：显示开关（纯本地偏好，不上传） -->
    <div class="ac-opts" role="group" aria-label="显示选项">
      <label class="ac-opt"><input v-model="showLunar" type="checkbox" />农历</label>
      <label class="ac-opt"><input v-model="showGanZhi" type="checkbox" />干支</label>
      <label class="ac-opt"><input v-model="showAuspiciousMark" type="checkbox" />黄道标记</label>
      <label class="ac-opt"><input v-model="showYiJi" type="checkbox" />宜忌</label>
      <label class="ac-opt"><input v-model="showMoon" type="checkbox" data-test="ac-opt-moon" />月相</label>
      <label class="ac-opt"><input v-model="showTerm" type="checkbox" data-test="ac-opt-term" />节气</label>
      <label class="ac-opt"><input v-model="showMansion" type="checkbox" data-test="ac-opt-mansion" />值宿</label>
      <label class="ac-opt"><input v-model="showMansionDual" type="checkbox" data-test="ac-opt-mansion-dual" />值宿异说</label>
      <label class="ac-opt"><input v-model="showCompass" type="checkbox" data-test="ac-opt-compass" />方位罗盘</label>
      <label class="ac-opt"><input v-model="showShensha" type="checkbox" data-test="ac-opt-shensha" />神煞</label>
      <label class="ac-opt"><input v-model="showBazi" type="checkbox" data-test="ac-opt-bazi" />四柱</label>
      <label class="ac-opt"><input v-model="showFestival" type="checkbox" data-test="ac-opt-festival" />节日</label>
      <label class="ac-opt"><input v-model="fullDetail" type="checkbox" data-test="ac-opt-detail-full" />完整详情</label>
      <label class="ac-opt"><input :checked="showTraditional" @change="onTraditionalChange" type="checkbox" data-test="ac-opt-traditional" />中式氛围</label>
      <div v-if="showTraditional" class="ac-palette" role="group" aria-label="中式配色" data-test="ac-palette-group">
        <button
          v-for="p in tradPalettes"
          :key="p.id"
          type="button"
          class="ac-palette-chip"
          :class="{ 'is-active': calendarPalette === p.id, 'ac-palette-inherit': p.id === 'inherit' }"
          :data-test="'ac-palette-' + p.id"
          :title="p.id === 'season' ? seasonChip.name : p.name"
          @click="setCalendarPalette(p.id)"
        >
          <span class="ac-palette-dot" :style="{ background: p.id === 'season' ? seasonChip.swatch : (p.id === 'inherit' ? calendarHex : p.swatch) }"></span>
          <span class="ac-palette-name">{{ p.id === 'season' ? seasonChip.name : p.name }}</span>
        </button>
      </div>
      <label v-if="showTraditional" class="ac-opt"><input v-model="showPaperTexture" type="checkbox" data-test="ac-opt-texture" />墨韵纸底</label>
      <label v-if="showTraditional" class="ac-opt"><input v-model="showSeal" type="checkbox" data-test="ac-opt-seal" />朱砂钤印</label>
      <label v-if="showTraditional" class="ac-opt"><input v-model="showGoldType" type="checkbox" data-test="ac-opt-gold" />描金楷宋</label>
      <label class="ac-opt"><input v-model="weekStartsMonday" type="checkbox" />周一起始</label>
    </div>

    <div class="ac-body">
      <!-- 月历网格 -->
      <div class="ac-grid-wrap">
        <div class="ac-week" role="row">
          <span
            v-for="(h, i) in headers"
            :key="h.luminary + i"
            class="ac-week-cell"
            :class="{ 'is-rest': h.isRest }"
            role="columnheader"
            :aria-label="`${h.luminary} ${h.weekday}`"
            :title="`${h.luminary} ${h.weekday}`"
          >
            <b class="ac-week-luminary">{{ h.luminary }}</b>
            <i class="ac-week-weekday">{{ h.weekday }}</i>
          </span>
        </div>

        <div class="ac-grid" role="grid">
          <button
            v-for="c in cells"
            :key="c.dateKey"
            type="button"
            class="ac-cell"
            :class="{
              'is-out': !c.inMonth,
              'is-today': c.isToday,
              'is-selected': c.dateKey === selectedDetail?.dateKey,
              'is-auspicious': showAuspiciousDot && c.auspicious,
            }"
            role="gridcell"
            :aria-label="`${c.dateKey} 干支${c.ganzhi} ${c.track} ${c.moon.phase}${c.isTermDay ? ' ' + c.term?.name : ''}`"
            :data-test="`ac-cell-${c.dateKey}`"
            @click="pick(c.dateKey)"
          >
            <span class="ac-cell-day">{{ c.day }}</span>
            <span v-if="c.inMonth && showLunar" class="ac-cell-lunar">{{ c.lunarDayLabel }}</span>
            <span v-if="c.inMonth && showGanZhi" class="ac-cell-gz">{{ c.ganzhi }}</span>
            <span v-if="c.inMonth && showMansion" class="ac-cell-mansion" :title="`值宿 ${c.mansionDual.formula}`">{{ c.mansionDual.formula }}</span>
            <span v-if="c.inMonth && showTerm && c.isTermDay" class="ac-cell-term" :title="`交节 · ${c.term?.rangeText}`">{{ c.term?.name }}</span>
            <span
              v-if="c.inMonth && showFestival && c.festivals.length"
              class="ac-cell-festival"
              :class="{ 'is-major': c.festivals[0].major }"
              :title="c.festivals.map((f) => `${f.name}（${f.kind === 'lunar' ? '农历' : '公历'}${f.lunarLabel ? ' · ' + f.lunarLabel : ''}）`).join('  ')"
              data-test="ac-cell-festival"
            >{{ c.festivals[0].name }}</span>
            <span v-if="showMoon" class="ac-cell-moon" :title="`${c.moon.phase} · 照亮 ${Math.round(c.moon.illumination * 100)}%`">{{ c.moon.icon }}</span>
            <span v-if="showAuspiciousDot" class="ac-cell-dot" aria-hidden="true"></span>
          </button>
        </div>
      </div>

      <!-- 日详情（就地呈现，不弹窗） -->
      <aside v-if="selectedDetail" class="ac-detail" data-test="ac-detail">
        <p class="ac-d-summary">{{ selectedDetail.summary }}</p>

        <dl class="ac-d-list">
          <div class="ac-d-row"><dt>七曜</dt><dd>{{ selectedDetail.luminary }}</dd></div>
          <div class="ac-d-row">
            <dt>七曜行星</dt>
            <dd>
              {{ selectedDetail.luminaryPlanet }}
              <span class="ac-d-sub">{{ selectedDetail.luminaryEn }}</span>
            </dd>
          </div>
          <div class="ac-d-row"><dt>月相</dt><dd>{{ selectedDetail.moon.icon }} {{ selectedDetail.moon.phase }} · 照亮 {{ Math.round(selectedDetail.moon.illumination * 100) }}% · 月龄 {{ selectedDetail.moon.age }} 天</dd></div>
          <div v-if="selectedDetail.term" class="ac-d-row">
            <dt>节气</dt>
            <dd>
              {{ selectedDetail.term.name }}
              <span class="ac-d-term-range">（{{ selectedDetail.term.rangeText }} 交节 · 黄经 {{ selectedDetail.term.solarLongitude }}°）</span>
            </dd>
          </div>
          <div class="ac-d-row"><dt>值神</dt><dd>{{ selectedDetail.god }} · {{ selectedDetail.track }}</dd></div>
          <div class="ac-d-row"><dt>建除</dt><dd>{{ selectedDetail.building }}</dd></div>
          <div class="ac-d-row"><dt>纳音</dt><dd>{{ selectedDetail.nayin }}</dd></div>
          <div class="ac-d-row"><dt>冲煞</dt><dd>{{ selectedDetail.chong }} · {{ selectedDetail.sha }}</dd></div>
          <div class="ac-d-row">
            <dt>喜神</dt><dd>{{ selectedDetail.shensha.xishen.dir }}（{{ selectedDetail.shensha.xishen.bagua }}）</dd>
          </div>
          <div class="ac-d-row">
            <dt>财神</dt><dd>
              {{ selectedDetail.shensha.caishen.dir }}（{{ selectedDetail.shensha.caishen.bagua }}）
              <span v-if="selectedDetail.shensha.caishen.alt" class="ac-d-alt">异说 {{ selectedDetail.shensha.caishen.alt }}</span>
            </dd>
          </div>
          <div class="ac-d-row">
            <dt>福神</dt><dd>{{ selectedDetail.shensha.fushen.dir }}（{{ selectedDetail.shensha.fushen.bagua }}）</dd>
          </div>
          <!-- 阳贵/阴贵：按天乙贵人两支的八卦方位呈现，异说随 tooltip 如实标注（宪法：只呈现不评判） -->
          <div class="ac-d-row" data-test="ac-guiren">
            <dt>阳贵 / 阴贵</dt>
            <dd :title="selectedDetail.shensha.guiren.note">
              {{ selectedDetail.shensha.guiren.yang.dir }}阳（{{ selectedDetail.shensha.guiren.yangBranch }}）
              · {{ selectedDetail.shensha.guiren.yin.dir }}阴（{{ selectedDetail.shensha.guiren.yinBranch }}）
            </dd>
          </div>
          <div class="ac-d-row"><dt>二十八宿</dt><dd>{{ selectedDetail.mansion }}</dd></div>

          <!-- 值宿双体系对照：如实呈现两派说法，不掩盖分歧（宪法第 3 条） -->
          <div v-if="showMansionDual" class="ac-d-dual" data-test="ac-mansion-dual">
            <p class="ac-d-dual-title">值宿 · 两派口径对照</p>
            <div class="ac-d-dual-row">
              <span class="ac-d-dual-tag">连缀轮值</span>
              <span class="ac-d-dual-val">{{ selectedDetail.mansionDual.formula }}</span>
            </div>
            <div class="ac-d-dual-row">
              <span class="ac-d-dual-tag">三合口诀</span>
              <span class="ac-d-dual-val">{{ selectedDetail.mansionDual.koujue || '—' }}</span>
            </div>
            <p class="ac-d-dual-basis">
              口诀推演：日支 {{ selectedDetail.mansionDual.basis.branch }} 属{{ koujueGroupOf(selectedDetail.mansionDual.basis.branch) }}组，
              七曜为{{ selectedDetail.mansionDual.basis.luminary }}曜（第 {{ luminaryIndexOf(selectedDetail.mansionDual.basis.luminary) }} 位）
            </p>
            <p class="ac-d-dual-note">
              两派排布规则不同，绝大多数日期结论不一致。此处仅作呈现，不作取舍判断。
            </p>
          </div>
          <div class="ac-d-row">
            <dt>三合</dt>
            <dd>{{ selectedDetail.shensha.sanhe.branches.join('') }}（{{ selectedDetail.shensha.sanhe.element }}）</dd>
          </div>
          <div class="ac-d-row">
            <dt>六合</dt><dd>{{ selectedDetail.shensha.liuhe }}</dd>
          </div>
          <div class="ac-d-row">
            <dt>月破</dt><dd>{{ selectedDetail.shensha.yuepo }}</dd>
          </div>
          <div class="ac-d-row">
            <dt>旬空</dt>
            <dd>{{ selectedDetail.shensha.xunkong.branches.join('') }}（{{ selectedDetail.shensha.xunkong.xun }}）</dd>
          </div>
          <div v-if="selectedDetail.pengzu.stem" class="ac-d-row">
            <dt>彭祖</dt><dd>{{ selectedDetail.pengzu.stem }}</dd>
          </div>
          <div v-if="selectedDetail.pengzu.branch" class="ac-d-row">
            <dt>彭祖</dt><dd>{{ selectedDetail.pengzu.branch }}</dd>
          </div>
        </dl>

        <!-- 节日（只呈现民俗，不作吉凶判断） -->
        <div v-if="selectedFestivals.length" class="ac-d-festival" data-test="ac-festival">
          <div v-for="f in selectedFestivals" :key="f.name" class="ac-d-fes-item">
            <span class="ac-d-fes-name" :class="{ 'is-major': f.major }">{{ f.name }}</span>
            <span class="ac-d-fes-meta">{{ f.kind === 'lunar' ? '农历' : '公历' }}{{ f.lunarLabel ? ` · ${f.lunarLabel}` : '' }}</span>
            <p class="ac-d-fes-desc">{{ f.desc }}</p>
          </div>
        </div>

        <!-- 神煞三层：日柱吉神 / 月令吉神 / 年方（只呈现，不评判） -->
        <div v-if="showShensha && fullDetail" class="ac-d-shensha" data-test="ac-shensha">
          <p class="ac-d-shensha-title">神煞</p>

          <div class="ac-d-ss-group">
            <p class="ac-d-ss-label">日柱吉神（按日干）</p>
            <div class="ac-d-ss-tags">
              <span class="ac-d-ss-tag">天乙贵人　{{ selectedDetail.shensha.tianyi.join('、') }}</span>
              <span class="ac-d-ss-tag">文昌贵人　{{ selectedDetail.shensha.wenchang }}</span>
              <span class="ac-d-ss-tag">福星贵人　{{ selectedDetail.shensha.fuxing.join('、') }}</span>
            </div>
          </div>

          <div class="ac-d-ss-group">
            <p class="ac-d-ss-label">月令吉神（按月支）</p>
            <div class="ac-d-ss-tags">
              <span class="ac-d-ss-tag">天德　{{ selectedDetail.shensha.tiande }}</span>
              <span class="ac-d-ss-tag">月德　{{ selectedDetail.shensha.yuede }}</span>
            </div>
          </div>

          <div class="ac-d-ss-group">
            <p class="ac-d-ss-label">年方（按年支 / 年紫白）</p>
            <div class="ac-d-ss-tags">
              <span class="ac-d-ss-tag">三煞　{{ selectedDetail.shensha.sanshaDir }}</span>
              <span class="ac-d-ss-tag">岁破　{{ selectedDetail.shensha.suipo.branch }}（{{ selectedDetail.shensha.suipo.dir }}）</span>
              <span class="ac-d-ss-tag">五黄　{{ selectedDetail.shensha.wuhuang }}</span>
              <span class="ac-d-ss-tag">二黑　{{ selectedDetail.shensha.erhei }}</span>
              <span class="ac-d-ss-tag">劫煞　{{ selectedDetail.shensha.jiesha }}</span>
            </div>
          </div>
        </div>

        <BaziPanel v-if="showBazi && fullDetail" :date="selectedDate" data-test="ac-bazi" />

        <DirectionCompass v-if="showCompass && fullDetail" :date="selectedDate" data-test="ac-compass" />

        <div v-if="showYiJi" class="ac-d-yiji" data-test="ac-yiji">
          <div class="ac-yiji-col">
            <span class="ac-yiji-tag is-yi">宜</span>
            <span class="ac-yiji-text">{{ selectedDetail.yi.join('、') }}</span>
          </div>
          <div class="ac-yiji-col">
            <span class="ac-yiji-tag is-ji">忌</span>
            <span class="ac-yiji-text">{{ selectedDetail.ji.join('、') }}</span>
          </div>
        </div>

        <p v-if="selectedDetail.taishen" class="ac-d-taishen" data-test="ac-taishen">
          <b>胎神</b>{{ selectedDetail.taishen }}
        </p>

        <ShichenYiJiPanel v-if="fullDetail" :date="selectedDate" />

        <details v-if="selectedDetail.explain.building || selectedDetail.explain.mansion" class="ac-d-more">
          <summary class="ac-d-more-sum">展开传统释义</summary>
          <p v-if="selectedDetail.explain.god" class="ac-d-exp">
            <b>值神</b>{{ selectedDetail.explain.god }}
          </p>
          <p v-if="selectedDetail.explain.building" class="ac-d-exp">
            <b>建除</b>{{ selectedDetail.explain.building }}
          </p>
          <p v-if="selectedDetail.explain.mansion" class="ac-d-exp">
            <b>星宿</b>{{ selectedDetail.explain.mansion }}
          </p>
          <p v-if="selectedDetail.term?.custom" class="ac-d-exp">
            <b>{{ selectedDetail.term.name }}</b>{{ selectedDetail.term.custom }}
          </p>
        </details>

        <p class="ac-d-note">以上为传统历法口径的呈现，各家说法不一，仅供参考，不构成任何判断或建议。</p>
      </aside>
    </div>
  </section>
</template>

<style scoped>
/* ---- 颜色通道（本组件私有）----
   把剩余纯字面量收进三条 RGB 通道，alpha 仍写在使用处 ⇒ 同一色相的全部 alpha 档
   共享一次翻转，不必逐元素写浅底覆写。
   值守恒：三条通道的深底取值都等于原字面量三元组（逐字节相等），
   故深底计算值 rgba(var(--x-rgb), α) 与原 rgba(R,G,B,α) 完全等价 ⇒ 深底零视觉变化。
   ⚠️ 不用 color-mix()：它在 getComputedStyle 链里不展开为 rgb，消费元素会解析成 undefined。 */
.almanac-cal {
  --ac-ink: var(--text-primary, #e8e0d8);
  --ac-dim: var(--text-medium, rgba(var(--ac-ink-rgb), 0.6));
  --ac-line: rgba(var(--ac-ink-rgb), 0.12);
  --ac-gold: var(--sr-gold, var(--accent, #d4a574));
  --ac-surface: rgba(var(--ac-paper-rgb), 0.04);
  /* 暖墨通道：深底 232,224,216；[data-bg='light'] 段自动翻 59,51,43（同色相压暗）
     ⇒ 描边/小字的「墨」语义在浅底反向保留，且浅底对比度由 1.02 → 达标。 */
  --ac-ink-rgb: var(--hf-ink-warm-232-224-216-rgb, 232, 224, 216);
  /* 白叠加通道：深底纯白（景深微叠加）；浅底翻暖墨 31,27,22，与 --hf-overlay-white-*
     刻度同构 —— 白叠加压在浅底上会「发灰」（实测对比度 1.00）而丢失景深。 */
  --ac-paper-rgb: var(--hf-white-rgb, 255, 255, 255);
  /* 赭金通道：跟随中式四包（.ac-pal-vermilion/jade/gold/moon）切换 --ac-trad-gold-rgb，
     深底默认朱砂包 = 212,165,116（逐字节守恒）⇒ 切四包时日历不再「不变色」。 */
  --ac-gold-rgb: var(--ac-trad-gold-rgb, 212, 165, 116);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--ac-surface);
  border: 1px solid var(--ac-line);
}

.ac-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--hf-s-md);
  flex-wrap: wrap;
  margin-bottom: var(--hf-s-md);
}
.ac-nav {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.ac-title {
  font-size: var(--hf-f-base);
  font-weight: 600;
  min-width: 96px;
  text-align: center;
}
.ac-nav-btn {
  width: 26px;
  height: 26px;
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--ac-line);
  background: transparent;
  color: inherit;
  font-size: var(--hf-f-base);
  line-height: 1;
  cursor: pointer;
}
.ac-nav-btn:hover { border-color: var(--ac-gold); color: var(--ac-gold); }
.ac-today-btn {
  margin-left: var(--hf-s-sm);
  padding: var(--hf-s-xs) 10px;
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--ac-line);
  background: transparent;
  color: var(--ac-dim);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.ac-year-select {
  margin-left: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-xs);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--ac-line);
  background: transparent;
  color: var(--ac-dim);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.ac-year-select:hover { border-color: var(--ac-gold); color: var(--ac-gold); }
.ac-today-hint {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--ac-dim);
}

/* 近期节日横条 */
.ac-upcoming {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: var(--hf-s-xs) 0 10px;
  border-bottom: 1px solid var(--ac-line);
  margin-bottom: var(--hf-s-xs);
}
.ac-upcoming-label {
  font-size: var(--hf-f-xs);
  color: var(--ac-dim);
}
.ac-upcoming-item {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
  padding: 2px 8px;
  border-radius: var(--hf-r-hair);
  border: 1px solid rgba(var(--ac-ink-rgb), 0.14);
  background: transparent;
  color: var(--ac-ink);
  font-family: inherit;
  font-size: 11px;
  line-height: 1.6;
  cursor: pointer;
}
.ac-upcoming-item:hover { border-color: var(--ac-gold); }
.ac-upcoming-name { color: var(--ac-ink); }
.ac-upcoming-date { color: var(--ac-dim); }
.ac-upcoming-dim { color: var(--ac-gold, #d4a574); }

/* 超级自定义：开关 */
.ac-opts {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-md);
  padding: var(--hf-s-sm) 0 12px;
  border-bottom: 1px solid var(--ac-line);
  margin-bottom: var(--hf-s-md);
}
.ac-opt {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: var(--ac-dim);
  cursor: pointer;
  user-select: none;
}
.ac-opt input { accent-color: var(--ac-gold); }

.ac-body {
  display: flex;
  gap: var(--hf-s-lg);
  align-items: flex-start;
  flex-wrap: wrap;
}

/* 网格 */
.ac-grid-wrap { flex: 1 1 420px; min-width: 320px; }
.ac-week {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-xs);
}
.ac-week-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  font-size: var(--hf-f-xs);
  color: var(--ac-dim);
  padding: var(--hf-s-xs) 0;
}
/* 七曜名（第一行，醒目） */
.ac-week-luminary {
  font-weight: 600;
  font-size: var(--hf-f-xs);
  letter-spacing: 0.02em;
  line-height: 1.25;
}
/* 括号内星期几（第二行，小字次要）
   ⚠️ 9px 而非 10px：容器压到项目声明的最小宽 320px 时列宽仅 45px，
   「（星期三）」在 10px 下正好 50px（零余量），9px 为 45px 留 5px 余量。 */
.ac-week-weekday {
  font-style: normal;
  font-size: 9px;
  line-height: 1.2;
  opacity: 0.72;
  white-space: nowrap;
}
.ac-week-cell.is-rest { color: rgba(var(--ac-ink-rgb), 0.4); }

.ac-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: var(--hf-s-xs);
}
.ac-cell {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  /* ⚠️ 底部 12px 是「节日角标通道」，不可压缩：.ac-cell-festival 是 absolute bottom:1px
     的 9px 小字，而干支（.ac-cell-gz）是流内最后一行——格子内容撑满时两者会压字
     （真机实测「国庆/万圣夜/药师诞」3 格各相交 4.8px）。
     内容区 = 64 - 4(top) - 12(bottom) = 48px，与改造前的 56 - 4 - 4 = 48px 完全相等，
     故正文排版零变化，只是格子外框增高 8px 把角标让出来。
     ⚠️ 新增「值宿」速览行后，宽屏流内变为 日/农历/干支/值宿 共 4 行（约 57.6px），
     故 min-height 由 64 抬到 78（内容区 62px ≥ 57.6px，留 ~4px 余量），确保值宿行不侵入
     底部 12px 节日角标预留位 ⇒ 零重叠；窄屏干支隐去，流内仍为 3 行，min-height 维持 48。 */
  min-height: 78px;
  padding: var(--hf-s-xs) var(--hf-s-xs) 12px;
  border-radius: var(--hf-r-md);
  border: 1px solid transparent;
  background: rgba(var(--ac-paper-rgb), 0.02);
  color: inherit;
  font-family: inherit;
  cursor: pointer;
  transition: background-color 0.18s var(--hf-ease-base), border-color 0.18s var(--hf-ease-base);
}
.ac-cell:hover { background: rgba(var(--ac-paper-rgb), 0.06); border-color: var(--ac-line); }
.ac-cell.is-out { opacity: 0.7; } /* W2: date-only cells stay legible; original 0.32 diluted text to 2.57:1 */
.ac-cell.is-today { border-color: rgba(var(--ac-gold-rgb), 0.5); }
.ac-cell.is-selected { background: rgba(var(--ac-gold-rgb), 0.14); border-color: var(--ac-gold); }
/* 日期格内文本：格宽仅约 40px，令牌化把 10px 压到 8px 后「初一/廿九」会折行，
   故保留 10px 语义值并显式 nowrap（--hf-f-micro 8px 只用于更宽松的场景）。 */
/* 交节角标：贴在左上，不占正文空间 */
.ac-cell-term {
  position: absolute;
  top: 2px;
  left: 3px;
  font-size: 9px;
  line-height: 1;
  color: var(--sr-gold, var(--accent, #d4a574));
  white-space: nowrap;
  pointer-events: none;
}

/* 月相图标：右上，避开黄道点（左上角下方） */
.ac-cell-moon {
  position: absolute;
  top: 1px;
  right: 2px;
  font-size: 10px;
  line-height: 1;
  opacity: 0.7;
  pointer-events: none;
}

.ac-d-sub {
  font-size: 11px;
  color: var(--ac-dim);
  margin-left: 4px;
}
.ac-d-alt {
  font-size: 10px;
  color: var(--ac-dim);
  margin-left: 6px;
  opacity: 0.8;
}

.ac-d-dual {
  margin: 8px 0 0;
  padding: 8px 10px;
  border-radius: var(--hf-r-sm);
  background: rgba(var(--ac-paper-rgb), 0.03);
  border: 1px solid rgba(var(--ac-gold-rgb), 0.14);
}
.ac-d-dual-title {
  margin: 0 0 6px;
  font-size: 11px;
  color: var(--ac-gold);
}
.ac-d-dual-row {
  display: flex;
  gap: 8px;
  align-items: baseline;
  margin-bottom: 4px;
  font-size: 12px;
}
.ac-d-dual-tag {
  font-size: 10px;
  color: var(--ac-dim);
  border: 1px solid rgba(var(--ac-ink-rgb), 0.16);
  border-radius: var(--hf-r-hair);
  padding: 0 4px;
  white-space: nowrap;
}
.ac-d-dual-val { color: var(--ac-ink); }
.ac-d-dual-basis {
  margin: 6px 0 0;
  font-size: 11px;
  line-height: 1.7;
  color: var(--ac-dim);
}
.ac-d-dual-note {
  margin: 4px 0 0;
  font-size: 10px;
  line-height: 1.6;
  color: var(--ac-dim);
  opacity: 0.85;
}

.ac-d-term-range {
  font-size: var(--hf-f-xs);
  color: var(--ac-dim);
}

/* 节日角标：右上偏下，避开节气角标（左上）与月相（右上最外） */
.ac-cell-festival {
  position: absolute;
  bottom: 1px;
  left: 3px;
  font-size: 9px;
  line-height: 1;
  color: rgba(var(--ac-ink-rgb), 0.55);
  white-space: nowrap;
  pointer-events: none;
}
.ac-cell-festival.is-major { color: var(--sr-gold, var(--accent, #d4a574)); }

/* 详情面板节日块 */
.ac-d-festival {
  margin: 0 0 var(--hf-s-md);
  padding: var(--hf-s-sm) 10px;
  border-radius: var(--hf-r-sm);
  background: rgba(var(--ac-paper-rgb), 0.03);
  border: 1px solid rgba(var(--ac-gold-rgb), 0.14);
}
.ac-d-fes-item + .ac-d-fes-item {
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px solid rgba(var(--ac-ink-rgb), 0.08);
}
.ac-d-fes-name {
  font-size: 12px;
  color: var(--ac-ink, #e8e0d8);
  margin-right: 6px;
}
.ac-d-fes-name.is-major { color: var(--ac-gold, #d4a574); }
.ac-d-fes-meta {
  font-size: 10px;
  color: var(--ac-dim, rgba(var(--ac-ink-rgb), 0.6));
}
.ac-d-fes-desc {
  margin: 3px 0 0;
  font-size: 11px;
  line-height: 1.65;
  color: var(--ac-dim, rgba(var(--ac-ink-rgb), 0.6));
}

/* 神煞三层区块 */
.ac-d-shensha {
  margin: 0 0 var(--hf-s-md);
  padding: var(--hf-s-sm) 10px;
  border-radius: var(--hf-r-sm);
  background: rgba(var(--ac-paper-rgb), 0.03);
  border: 1px solid rgba(var(--ac-gold-rgb), 0.14);
}
.ac-d-shensha-title {
  margin: 0 0 var(--hf-s-sm);
  font-size: 11px;
  color: var(--ac-gold);
}
.ac-d-ss-group { margin-bottom: 8px; }
.ac-d-ss-group:last-child { margin-bottom: 0; }
.ac-d-ss-label {
  margin: 0 0 4px;
  font-size: 10px;
  color: var(--ac-dim);
}
.ac-d-ss-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.ac-d-ss-tag {
  font-size: 11px;
  line-height: 1.5;
  padding: 2px 8px;
  border-radius: var(--hf-r-hair);
  border: 1px solid rgba(var(--ac-ink-rgb), 0.14);
  color: var(--ac-ink);
  white-space: nowrap;
}

.ac-cell-day { font-size: var(--hf-f-base); font-weight: 500; line-height: 1.2; white-space: nowrap; }
.ac-cell-lunar { font-size: 10px; color: var(--ac-dim); line-height: 1.2; white-space: nowrap; }
.ac-cell-gz { font-size: 10px; color: rgba(var(--ac-ink-rgb), 0.65); line-height: 1.2; white-space: nowrap; }
/* 值宿（二十八宿值日）：月格速览行，9px 小字与干支同列；点击前即可见，完整双体系在详情。
   窄屏（<719px）干支已隐，此处随同为第 3 行，不影响底部节日角标预留位（12px）⇒ 零重叠。 */
.ac-cell-mansion { font-size: 9px; color: rgba(var(--ac-ink-rgb), 0.65); line-height: 1.2; white-space: nowrap; }
/* 黄道标记：仅一枚淡点，不写吉凶字样。
   淡点显隐另受弹性条款 almanac:neutral 门控（默认关闭→保留淡点，与改造前一致零变化；
   用户在宪法面板开启→隐去淡点，只呈现不评判）。 */
.ac-cell-dot {
  position: absolute;
  top: 5px;
  right: 5px;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: transparent;
}
.ac-cell.is-auspicious .ac-cell-dot { background: rgba(var(--ac-gold-rgb), 0.75); }

/* 详情 */
.ac-detail {
  flex: 1 1 240px;
  min-width: 220px;
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--ac-paper-rgb), 0.03);
  border: 1px solid var(--ac-line);
}
.ac-d-summary {
  margin: 0 0 var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  line-height: 1.7;
  color: var(--ac-dim);
}
.ac-d-list { margin: 0 0 var(--hf-s-sm); display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.ac-d-row { display: flex; gap: var(--hf-s-md); font-size: var(--hf-f-xs); }
.ac-d-row dt { width: 40px; flex: none; color: var(--ac-dim); margin: 0; }
.ac-d-row dd { margin: 0; }

.ac-d-yiji { display: flex; flex-direction: column; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-md); }
.ac-yiji-col { display: flex; gap: var(--hf-s-sm); align-items: baseline; }
.ac-yiji-tag {
  flex: none;
  width: 20px;
  height: 20px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--hf-r-sm);
  font-size: var(--hf-f-xs);
  font-weight: 600;
}
.ac-yiji-tag.is-yi { background: rgba(var(--ac-gold-rgb), 0.16); color: var(--ac-gold); }
.ac-yiji-tag.is-ji { background: rgba(var(--ac-paper-rgb), 0.06); color: var(--ac-dim); }
.ac-yiji-text { font-size: var(--hf-f-xs); line-height: 1.7; color: var(--ac-dim); }

.ac-d-taishen {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  line-height: 1.7;
  color: var(--ac-dim);
}
.ac-d-taishen b { color: var(--ac-ink); margin-right: var(--hf-s-xs); font-weight: 600; }

.ac-d-more { margin-bottom: var(--hf-s-md); }
.ac-d-more-sum {
  font-size: var(--hf-f-xs);
  color: var(--ac-gold);
  cursor: pointer;
  user-select: none;
}
.ac-d-exp {
  margin: var(--hf-s-xs) 0 0;
  font-size: var(--hf-f-xs);
  line-height: 1.75;
  color: var(--ac-dim);
}
.ac-d-exp b { color: var(--ac-ink); margin-right: var(--hf-s-xs); font-weight: 600; }

.ac-d-note {
  margin: 0;
  font-size: 10px;
  line-height: 1.7;
  color: rgba(var(--ac-ink-rgb), 0.6); /* W2: 0.4 deep 3.13 -> 0.6; light override below unchanged */
}

@media (max-width: 719px) {
  .ac-cell { min-height: 48px; }
  .ac-cell-gz { display: none; }
}

/* ---- 中式氛围（.ac-traditional 门控 · 超级自定义 · 默认开 · 多调色板可切换）----
   配色消费 --ac-trad-accent（主色：今日/大节/标题/罗盘煞冲中心）与 --ac-trad-gold
   （描金：节气/日柱/喜），由 .ac-pal-* 预设类覆写，用户可切换并持久化；关闭即回中性。 */
.ac-traditional .ac-cell.is-today {
  border-color: var(--ac-trad-accent);
  box-shadow: 0 0 0 1px rgba(var(--ac-trad-accent-rgb), 0.45), 0 0 14px rgba(var(--ac-trad-accent-rgb), 0.2);
}
.ac-traditional .ac-cell.is-today .ac-cell-day { color: var(--ac-trad-accent); }
.ac-traditional .ac-cell-term { color: var(--ac-trad-gold); }
.ac-traditional .ac-cell-festival { color: rgba(var(--hf-c-rice-rgb), 0.6); }
.ac-traditional .ac-cell-festival.is-major { color: var(--ac-trad-accent); }
.ac-traditional .ac-cell-gz { color: rgb(130, 180, 210); } /* W2 deep: 2.77/3.30 -> 7.22/5.85; month-white indigo kept */
.ac-traditional .ac-d-shensha-title,
.ac-traditional .ac-d-fes-name.is-major,
.ac-traditional .ac-d-dual-title { color: var(--ac-trad-accent); }
.ac-traditional .ac-d-more-sum { color: var(--ac-trad-gold); }
.ac-traditional .ac-nav-btn:hover,
.ac-traditional .ac-year-select:hover,
.ac-traditional .ac-upcoming-item:hover {
  border-color: var(--ac-trad-accent);
  color: var(--ac-trad-accent);
}
.ac-traditional .ac-opt input { accent-color: var(--ac-trad-accent); }
.ac-traditional .ac-today-hint { color: rgba(var(--hf-c-rice-rgb), 0.5); }

/* ---- 包1 · 墨韵宣纸底（.ac-traditional + .ac-texture 双门控；独立开关，关掉只留配色）----
   宣纸颗粒走内联 SVG 噪声（--ac-trad-noise），墨晕走 radial-gradient 随主色染；
   两者都用 z-index:-1 的伪元素 ⇒ 位于容器背景之上、内容之下，**不遮挡任何文字与交互**，
   且不新增 DOM、不参与布局 ⇒ 零布局位移、零重叠风险。强度按容器层级递减：
   主卡（满）> 八字子卡（0.8×）> 罗盘（0.6×，图形区保持清爽）。 */
.almanac-cal.ac-traditional.ac-texture { position: relative; }
.almanac-cal.ac-traditional.ac-texture::before,
.almanac-cal.ac-traditional.ac-texture::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  border-radius: inherit;
}
.almanac-cal.ac-traditional.ac-texture::before {
  background-image: var(--ac-trad-noise);
  background-size: 160px 160px;
  opacity: var(--ac-trad-texture);
}
.almanac-cal.ac-traditional.ac-texture::after {
  background: radial-gradient(
    ellipse 92% 62% at 50% -8%,
    rgba(var(--ac-trad-accent-rgb), var(--ac-trad-ink)) 0%,
    rgba(var(--ac-trad-accent-rgb), 0) 72%
  );
}
/* 子卡（八字）与罗盘：继承主卡设定，各自降强度 */
.ac-traditional.ac-texture .bz,
.ac-traditional.ac-texture .dc { position: relative; }
.ac-traditional.ac-texture .bz::before,
.ac-traditional.ac-texture .dc::before,
.ac-traditional.ac-texture .bz::after,
.ac-traditional.ac-texture .dc::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  border-radius: inherit;
}
.ac-traditional.ac-texture .bz::before,
.ac-traditional.ac-texture .dc::before {
  background-image: var(--ac-trad-noise);
  background-size: 160px 160px;
}
.ac-traditional.ac-texture .bz::before { opacity: calc(var(--ac-trad-texture) * 0.8); }
.ac-traditional.ac-texture .dc::before { opacity: calc(var(--ac-trad-texture) * 0.6); }
.ac-traditional.ac-texture .bz::after {
  background: radial-gradient(
    ellipse 80% 70% at 50% 0%,
    rgba(var(--ac-trad-accent-rgb), calc(var(--ac-trad-ink) * 0.75)) 0%,
    rgba(var(--ac-trad-accent-rgb), 0) 70%
  );
}
.ac-traditional.ac-texture .dc::after {
  background: radial-gradient(
    circle at 50% 50%,
    rgba(var(--ac-trad-accent-rgb), calc(var(--ac-trad-ink) * 0.5)) 0%,
    rgba(var(--ac-trad-accent-rgb), 0) 62%
  );
}

/* ---- 包2 · 朱砂钤印（.ac-traditional + .ac-seal 双门控；独立开关，关掉只留配色）----
   印章语义分三级：今日=朱砂实底方印（点睛）/ 大节=朱砂描边方印 / 节气=描金描边方印。
   ⚠️ 防重叠红线：今日印**纵向 padding 为 0**（只横向 0 4px）⇒ 不增高、不撑格、零布局位移；
   节气/大节是绝对定位角标，padding 仅 1px 2px 且不改 nowrap ⇒ 不引入新的重叠来源。
   罗盘中心日干支的方印为 SVG rect（26×26，半对角 18.4 < R_HUB 20 ⇒ 不越界）。 */
.ac-traditional.ac-seal .ac-cell.is-today .ac-cell-day {
  display: inline-block;
  padding: 0 3px;
  border-radius: var(--hf-r-hair); /* 原字面 2px → 等值令牌 --hf-r-hair(2px)，零视觉变化 */
  background: linear-gradient(
    180deg,
    rgba(var(--ac-trad-accent-rgb), 0.95) 0%,
    rgba(var(--ac-trad-accent-rgb), 0.74) 100%
  );
  color: var(--hf-c-rice);
  letter-spacing: 0.02em;
  box-shadow: 0 0 0 1px rgba(var(--ac-trad-accent-rgb), 0.55), 0 0 8px rgba(var(--ac-trad-accent-rgb), 0.3);
}
/* 角标印（节气/大节）：描边用 inset box-shadow 而非 border，纵向 padding 为 0
   ⇒ 印面视觉完整但**盒子纵向零增长、横向仅 +2px**，不侵入相邻角标与日期数字。 */
.ac-traditional.ac-seal .ac-cell-term {
  padding: 0 1px;
  border-radius: var(--hf-r-hair); /* 原字面 2px → 等值令牌 --hf-r-hair(2px)，零视觉变化 */
  background: rgba(var(--ac-trad-gold-rgb), 0.12);
  box-shadow: inset 0 0 0 1px rgba(var(--ac-trad-gold-rgb), 0.7);
}
.ac-traditional.ac-seal .ac-cell-festival.is-major {
  padding: 0 1px;
  border-radius: var(--hf-r-hair); /* 原字面 2px → 等值令牌 --hf-r-hair(2px)，零视觉变化 */
  background: rgba(var(--ac-trad-accent-rgb), 0.14);
  box-shadow: inset 0 0 0 1px rgba(var(--ac-trad-accent-rgb), 0.8);
}

/* ---- 包3 · 描金流光（.ac-traditional + .ac-gold 双门控；独立开关，默认开）----
   用 text-shadow 辉光呼吸而非 background-clip:text：后者一旦渐变失效（WebView / 浅底）
   会让文字整体不可见，属线上高风险；辉光呼吸只在既有文字上加光晕，**不改字号、不改字宽、
   不改布局** ⇒ 零重叠风险。周期走 --ac-trad-shine（默认 5s，带单位 s，避免 0s 频闪事故），
   缓动走 --hf-ease-* 令牌；并尊重 prefers-reduced-motion（无障碍）。 */
/* 关键帧定义在 design-tokens.css（全局单一事实源）：scoped 会改写 @keyframes 名，
   且父组件 scoped 选择器无法穿透子组件元素（日柱属 BaziPanel）。 */
.ac-traditional.ac-gold .ac-cell-term {
  animation: ac-gold-breathe var(--ac-trad-shine, 5s) var(--hf-ease-base, ease) infinite;
}

/* ---- 中式配色选择器（超级自定义 · 多调色板可切换 · 持久化）---- */
.ac-palette {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-left: 6px;
}
.ac-palette-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 9px 2px 6px;
  border: 1px solid var(--border-color, rgba(var(--ac-paper-rgb), 0.12));
  border-radius: var(--hf-r-pill); /* 原字面 999px → 等值令牌 --hf-r-pill(999px)，零视觉变化 */
  background: transparent;
  color: var(--text-secondary, rgba(232, 232, 237, 0.6));
  font-size: 11px;
  line-height: 1.5;
  cursor: pointer;
  transition: border-color 0.2s var(--hf-ease-base), color 0.2s var(--hf-ease-base);
}
.ac-palette-chip:hover {
  border-color: var(--ac-trad-accent);
  color: var(--ac-trad-accent);
}
.ac-palette-chip.is-active {
  border-color: var(--ac-trad-accent);
  color: var(--ac-trad-accent);
  box-shadow: 0 0 0 1px var(--ac-trad-accent);
}
/* W2: inherit-room chip uses global accent 124,108,240 = 4.25 on deep -> 150,138,250 = 5.94 */
.ac-palette-chip.ac-palette-inherit.is-active { color: rgb(150, 138, 250); }
[data-bg='light'] .ac-palette-chip.ac-palette-inherit.is-active { color: var(--ac-trad-accent); }

.ac-palette-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1px rgba(var(--ac-paper-rgb), 0.25);
}


/* ==== 浅底可读性覆写（只动浅底；深底逐字节不变）====
 * 依据 audit/_hf_ac_cluster.mjs 与 audit/_hf_ac_cells.mjs 实测：
 *   .ac-cell-mansion  暖白 α0.4 压白格 = 1.11:1
 *   .ac-cell-gz(传统)  靛青 α0.85    = 4.16:1
 *   .ac-cell-term 等   金 #d4a574    = 1.23:1
 */

/* 通道层翻转：白叠加通道深底是纯白，压在浅底上实测对比度 1.00（audit/_ac_token_before.json
   中「白叠加·*」4 项全为 1.00~1.01）⇒ 景深分层在浅底整体消失、观感发灰。
   翻为暖墨 31,27,22 —— 与全局 --hf-overlay-white-* 刻度在浅底的取值同构，
   α 档不变 ⇒ 只换「墨/白」方向，景深语义保留。 */
[data-bg='light'] .almanac-cal {
  --ac-paper-rgb: 31, 27, 22;
}

[data-bg='light'] .ac-cell-mansion,
[data-bg='light'] .ac-cell-gz,
[data-bg='light'] .ac-week-cell.is-rest,
[data-bg='light'] .ac-cell-festival,
[data-bg='light'] .ac-d-note {
  color: rgba(var(--hf-ink-warm-232-224-216-rgb), 0.74);
}

/* 干支：传统口径用靛青数据编码色，α0.85 在浅底仅 4.16:1 ⇒ 实色化（实测 ~5.5:1） */
[data-bg='light'] .ac-traditional .ac-cell-gz {
  color: rgba(var(--hf-c-indigo-rgb), 1);
}

/* 节气/更多：金在浅底需压深，改显式取 --sr-gold（浅底 #886a4a） */
[data-bg='light'] .ac-cell-term { color: rgb(110, 84, 54); } /* W2: 3.78-4.10 -> 5.33+ */
[data-bg='light'] .ac-d-more-sum {
  color: var(--sr-gold, var(--accent, #d4a574));
}
/* W2 design: ac-today-hint 走双主题文字通道；0,2,0 后定义压过 .ac-traditional 覆写，--ac-dim 令牌不动 */
.almanac-cal .ac-today-hint { color: rgba(var(--text-primary-rgb), 0.72); }
</style>
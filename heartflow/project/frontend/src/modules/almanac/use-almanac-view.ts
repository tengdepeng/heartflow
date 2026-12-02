import { computed, ref, watch } from 'vue'
import { useEffect } from '../constitution/use-effect'
import {
  buildMonthGrid,
  detailOf,
  shiftMonth,
  weekHeaderMondayFirst,
  weekHeaderSundayFirst,
  type AlmanacDetail,
} from './calendar'
import { todayLunar } from './lunar'
import { festivalsOf, nextFestivals, daysUntil } from './festival'
import { seasonalThemeOf } from './seasonal-theme'
import { useSeasonalAccent, useCalendarAccent } from './use-seasonal-accent'
import { useNow } from '../../utils/clock'
import { getKV, setKV } from '../../engine/storage/kv'

export interface AlmanacViewDeps {
  initialYear: number
  initialMonth: number
}

/** 黄历月历视图状态：共享时钟 / 显示开关 / 中式氛围 / 节日 / 导航（从 AlmanacCalendar.vue 抽出） */
export function useAlmanacView(deps: AlmanacViewDeps) {
  /** 全局共享时钟：跨午夜/跨节气自动刷新 */
  const now = useNow()
  const year = ref(deps.initialYear || now.value.getFullYear())
  const month = ref(deps.initialMonth || now.value.getMonth() + 1)

  const selected = ref<string>('')
  const weekStartsMonday = ref(true)

  // ---- 超级自定义：显示开关 ----
  const showLunar = ref(true)
  const showGanZhi = ref(true)
  const showAuspiciousMark = ref(true)
  const showYiJi = ref(true)
  const showMoon = ref(true)
  const showTerm = ref(true)
  const showMansionDual = ref(false)
  const showCompass = ref(true)
  const showShensha = ref(true)
  const showBazi = ref(true)
  const showFestival = ref(true)

  const showMansion = ref(getKV<boolean>('hf:almanac:mansion', true))
  watch(showMansion, (v) => setKV('hf:almanac:mansion', v))

  const FULL_DETAIL_KEY = 'hf:almanac:detail-full'
  const fullDetail = ref(getKV<boolean>(FULL_DETAIL_KEY, false))
  watch(fullDetail, (v) => setKV(FULL_DETAIL_KEY, v))

  // 中式氛围总开关仍是房间级（保持零行为变化）；调色板改为日历专属，互不串色
  const { tradOn, setTraditional } = useSeasonalAccent()
  const {
    palette, effectivePalette, hex, rgb, setPalette,
  } = useCalendarAccent(now)
  /** 中式氛围开关：受控写法，经 setter 落盘（v-model 直改 ref 会绕过持久化） */
  const onTraditionalChange = (e: Event) => setTraditional((e.target as HTMLInputElement).checked)

  /** 包4 · 随令变：当前节气主题（随共享时钟刷新，跨午夜/跨节气自动更新） */
  const seasonal = computed(() => seasonalThemeOf(now.value))
  /** 「随节气」项的展示名与色卡（随节气实时变） */
  const seasonChip = computed(() => ({
    name: seasonal.value.termName ? `${seasonal.value.termName}·${seasonal.value.seasonLabel}` : `随${seasonal.value.seasonLabel}`,
    swatch: seasonal.value.accent,
  }))

  /** 墨韵宣纸底 / 朱砂钤印 / 描金楷宋：独立开关，默认开、可关、持久化 */
  const showPaperTexture = ref(getKV<boolean>('hf:almanac:trad-texture', true))
  const showSeal = ref(getKV<boolean>('hf:almanac:trad-seal', true))
  const showGoldType = ref(getKV<boolean>('hf:almanac:trad-gold', true))
  watch(showPaperTexture, (v) => setKV('hf:almanac:trad-texture', v))
  watch(showSeal, (v) => setKV('hf:almanac:trad-seal', v))
  watch(showGoldType, (v) => setKV('hf:almanac:trad-gold', v))

  /** 弹性宪法门控：黄历中性呈现，默认关闭 → 零行为变化 */
  const almanacNeutral = useEffect('almanac:neutral')
  const showAuspiciousDot = computed(() => showAuspiciousMark.value && !almanacNeutral.active.value)

  const headers = computed(() => (weekStartsMonday.value ? weekHeaderMondayFirst() : weekHeaderSundayFirst()))
  const cells = computed(() => buildMonthGrid(year.value, month.value))

  function todayKey(): string {
    const d = now.value
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }

  const selectedDate = computed(() => {
    const key = selected.value || todayKey()
    const [y, m, d] = key.split('-').map(Number)
    return new Date(y, m - 1, d, 12, 0, 0)
  })
  const selectedDetail = computed<AlmanacDetail | null>(() => detailOf(selectedDate.value))
  const selectedFestivals = computed(() => (showFestival.value ? festivalsOf(selectedDate.value) : []))
  const upcoming = computed(() => {
    if (!showFestival.value) return []
    const today = new Date(now.value.getFullYear(), now.value.getMonth(), now.value.getDate(), 12, 0, 0)
    return nextFestivals(today, 3).map((f) => {
      const d = daysUntil(f.dateKey, today)
      return { ...f, days: d, daysText: d === 0 ? '今天' : d === 1 ? '明天' : `${d} 天后` }
    })
  })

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
  function prevYear() {
    const t = shiftMonth(year.value, month.value, -12)
    year.value = t.year
    month.value = t.month
  }
  function nextYear() {
    const t = shiftMonth(year.value, month.value, 12)
    year.value = t.year
    month.value = t.month
  }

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

  return {
    now, year, month, selected, weekStartsMonday,
    showLunar, showGanZhi, showAuspiciousMark, showYiJi, showMoon, showTerm, showMansionDual,
    showCompass, showShensha, showBazi, showFestival,
    showMansion, fullDetail, FULL_DETAIL_KEY,
    tradOn, setTraditional, palette, effectivePalette, hex, rgb, setPalette,
    onTraditionalChange, seasonal, seasonChip,
    showPaperTexture, showSeal, showGoldType,
    almanacNeutral, showAuspiciousDot,
    headers, cells, todayKey, selectedDate, selectedDetail, selectedFestivals, upcoming, jumpToFestival,
    todayInfo, prev, next, backToToday, prevYear, nextYear,
    YEAR_MIN, YEAR_MAX, yearOptions, pick,
  }
}

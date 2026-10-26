// ============================================================
// 时间线 · 日历显示偏好（Calendar Display Prefs，INCR-503）
// ------------------------------------------------------------
// 借鉴 96 APK「万年日历」bool/integer 显示开关矩阵
// （N_showLunar / N_allMonthSixLine / N_stretchCalendarEnable /
//  N_textBold / N_showNumberBackground …）与「知源中医」列表
// 显示偏好（排序/视图/记住上次位置）。
// 纯本地、零网络；状态存 hf:calendar_prefs。
// 落点：时间线「日历」子页（CalendarDisplayPrefsPanel.vue + CalendarView.vue）。
// ============================================================

import { ref, computed } from 'vue'
import { storage } from '../../engine/storage'

const STORAGE_KEY = 'hf:calendar_prefs'

export interface CalendarPrefs {
  /** 每周首日：0=周日，1=周一 */
  weekStart: 0 | 1
  /** 固定六行（全月 42 格，避免月份切换时高度跳动） */
  sixRow: boolean
  /** 显示每日专注时长条 */
  showFocusBar: boolean
  /** 日期数字加粗 */
  boldNumber: boolean
  /** 日期数字背景 */
  numberBackground: boolean
  /** 显示「今天」徽章 */
  showTodayBadge: boolean
  /** 紧凑密度（压缩行高） */
  compact: boolean
}

export const DEFAULT_CALENDAR_PREFS: CalendarPrefs = {
  weekStart: 0,
  sixRow: false,
  showFocusBar: true,
  boldNumber: false,
  numberBackground: false,
  showTodayBadge: true,
  compact: false,
}

export const WEEKDAY_LABELS = ['日', '一', '二', '三', '四', '五', '六']

/** 纯函数：按每周首日返回星期表头（周日或周一开头） */
export function weekdaysFor(weekStart: 0 | 1): string[] {
  return weekStart === 1
    ? [...WEEKDAY_LABELS.slice(1), WEEKDAY_LABELS[0]]
    : [...WEEKDAY_LABELS]
}

// ------------------------------------------------------------
// 七曜表头（与黄历月历同口径）
// ------------------------------------------------------------

/** 七曜全名（日曜…土曜），与星期一一对应：日曜=周日 … 土曜=周六 */
const LUMINARY_FULL_NAMES = [
  '日曜日',
  '月曜日',
  '火曜日',
  '水曜日',
  '木曜日',
  '金曜日',
  '土曜日',
] as const

/** 星期几（带中文括号），与 dow 同序（0=周日） */
const WEEKDAY_PARENTHESIZED = [
  '（星期日）',
  '（星期一）',
  '（星期二）',
  '（星期三）',
  '（星期四）',
  '（星期五）',
  '（星期六）',
] as const

/** 日历表头项：七曜全名 + 括号内星期几 */
export interface CalendarWeekHeader {
  /** 七曜全名，如 月曜日 */
  luminary: string
  /** 括号内的星期几，如 （星期一） */
  weekday: string
  /** 七曜简称（单字，日月火水木金土）—— 窄容器（如缩略预览）用 */
  short: string
  /** 星期几序号（0=周日 … 6=周六） */
  dow: number
  /** 是否周末（周六/周日） */
  isRest: boolean
}

function weekHeaderItem(dow: number): CalendarWeekHeader {
  return {
    luminary: LUMINARY_FULL_NAMES[dow] ?? '',
    weekday: WEEKDAY_PARENTHESIZED[dow] ?? '',
    // 七曜简称 = 全名首字（日月火水木金土），供窄容器（缩略预览）使用
    short: (LUMINARY_FULL_NAMES[dow] ?? '').charAt(0),
    dow,
    isRest: dow === 0 || dow === 6,
  }
}

/**
 * 纯函数：按每周首日返回七曜表头（周日起始或周一起始）。
 * 与 almanac/calendar.ts 的 weekHeaderSundayFirst / MondayFirst 同口径。
 */
export function weekHeadersFor(weekStart: 0 | 1): CalendarWeekHeader[] {
  return weekStart === 1
    ? [1, 2, 3, 4, 5, 6, 0].map(weekHeaderItem)
    : [0, 1, 2, 3, 4, 5, 6].map(weekHeaderItem)
}

export interface GridCell {
  date: Date
  isCurrentMonth: boolean
}

/**
 * 纯函数：生成月历网格。
 * weekStart=0 且 sixRow=false 时与 utils/time 的 getMonthDays 完全一致。
 */
export function buildMonthGrid(
  year: number,
  month: number,
  weekStart: 0 | 1 = 0,
  sixRow = false,
): GridCell[] {
  const first = new Date(year, month, 1)
  const lastDate = new Date(year, month + 1, 0).getDate()
  const lead = (first.getDay() - weekStart + 7) % 7
  const cells: GridCell[] = []
  for (let i = lead; i > 0; i--) {
    cells.push({ date: new Date(year, month, 1 - i), isCurrentMonth: false })
  }
  for (let d = 1; d <= lastDate; d++) {
    cells.push({ date: new Date(year, month, d), isCurrentMonth: true })
  }
  const target = sixRow ? 42 : Math.ceil(cells.length / 7) * 7
  while (cells.length < target) {
    const prev = cells[cells.length - 1].date
    const next = new Date(prev)
    next.setDate(next.getDate() + 1)
    cells.push({ date: next, isCurrentMonth: false })
  }
  return cells
}

const state = ref<CalendarPrefs>({ ...DEFAULT_CALENDAR_PREFS })

function normalize(raw: Partial<CalendarPrefs> | null | undefined): CalendarPrefs {
  const d = DEFAULT_CALENDAR_PREFS
  if (!raw) return { ...d }
  const bool = (v: unknown, fb: boolean): boolean => (typeof v === 'boolean' ? v : fb)
  return {
    weekStart: raw.weekStart === 1 ? 1 : raw.weekStart === 0 ? 0 : d.weekStart,
    sixRow: bool(raw.sixRow, d.sixRow),
    showFocusBar: bool(raw.showFocusBar, d.showFocusBar),
    boldNumber: bool(raw.boldNumber, d.boldNumber),
    numberBackground: bool(raw.numberBackground, d.numberBackground),
    showTodayBadge: bool(raw.showTodayBadge, d.showTodayBadge),
    compact: bool(raw.compact, d.compact),
  }
}

function load(): void {
  try {
    state.value = normalize(storage.getKV<Partial<CalendarPrefs> | null>(STORAGE_KEY, null))
  } catch {
    state.value = { ...DEFAULT_CALENDAR_PREFS }
  }
}

function persist(): void {
  storage.setKV(STORAGE_KEY, state.value)
}

load()

export function reloadCalendarPrefs(): void {
  load()
}

export function useCalendarPrefs() {
  const prefs = computed(() => state.value)

  function setPref<K extends keyof CalendarPrefs>(key: K, value: CalendarPrefs[K]): void {
    state.value = { ...state.value, [key]: value }
    persist()
  }

  function reset(): void {
    state.value = { ...DEFAULT_CALENDAR_PREFS }
    persist()
  }

  return { prefs, setPref, reset }
}

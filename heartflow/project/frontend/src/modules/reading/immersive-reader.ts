// ============================================================
// 阅览殿 · 沉浸阅读器（Immersive Reader）
// ------------------------------------------------------------
// 借鉴微信读书 10.x / 鸿蒙 1.0 沉浸阅读：
//   - 翻页 / 上下滚动 双模式（仿真翻页 + 点击翻页）
//   - 主题 / 字号 / 背景四色盘（纸白 · 米黄 · 护眼绿 · 暗夜）
//   - 常驻时间电量（时间由组件时钟提供，电量走 navigator.getBattery）
//   - 进度 + 剩余时间（按分页与阅读速度估算）
// 分页、进度、剩余时间均为纯函数，便于单测与复用；
// 偏好纯本地存 hf:reading:reader_prefs，零网络。
// ============================================================

import { ref, computed } from 'vue'
import { storage } from '../../engine/storage'
import { normalizeZhVariant, type ZhVariant } from './zh-convert'
import {
  clampBlueLight, normalizeRulerStyle, normalizeEyeRest,
  type RulerStyle, type EyeRestMinutes,
} from './reader-eye-care'
import {
  normalizeTurnEffect, normalizeTurnSpeed, normalizeHardwareKeys,
  type TTurnEffect, type TTurnSpeed, type IHardwareKeyMap,
} from './reader-page-turn'

export type { TTurnEffect, TTurnSpeed, IHardwareKeyMap }

export type { ZhVariant }

export const READER_PREFS_KEY = 'hf:reading:reader_prefs'

// ---- 模式 ----

/** 翻页（一屏一页，可点击翻页）/ 滚动（连续滚动） */
export type ReaderMode = 'paged' | 'scroll'

// ---- 排版方向（静读天下式：横板 / 竖板） ----

/** 排版方向：横板（文字从左往右、逐行向下）/ 竖板（文字自上而下、逐栏排列） */
export type ReaderLayout = 'horizontal' | 'vertical'

/** 竖板栏方向：自左向右（现代）/ 自右向左（传统线装） */
export type ReaderVerticalDir = 'lr' | 'rl'

export const READER_LAYOUTS: { id: ReaderLayout; label: string; hint: string }[] = [
  { id: 'horizontal', label: '横板', hint: '文字从左往右，逐行向下' },
  { id: 'vertical', label: '竖板', hint: '文字自上而下，逐栏排列' },
]

export const READER_VERTICAL_DIRS: Record<ReaderVerticalDir, { label: string; hint: string }> = {
  lr: { label: '自左向右', hint: '栏从左往右排列（现代竖排）' },
  rl: { label: '自右向左', hint: '栏从右往左排列（传统线装）' },
}

// ---- 自动滚动（静读天下招牌：hands-free 阅读） ----

export const AUTO_SCROLL_SPEED_MIN = 10
export const AUTO_SCROLL_SPEED_MAX = 120
export const DEFAULT_AUTO_SCROLL_SPEED = 30

export function clampAutoScrollSpeed(v: number): number {
  if (!Number.isFinite(v)) return DEFAULT_AUTO_SCROLL_SPEED
  return Math.max(AUTO_SCROLL_SPEED_MIN, Math.min(AUTO_SCROLL_SPEED_MAX, Math.round(v)))
}

// ---- 自动翻页（番茄式：paged 模式 hands-free 定时翻页） ----

export const AUTO_FLIP_INTERVAL_MIN = 3
export const AUTO_FLIP_INTERVAL_MAX = 120
export const DEFAULT_AUTO_FLIP_INTERVAL = 15

export function clampAutoFlipInterval(v: number): number {
  if (!Number.isFinite(v)) return DEFAULT_AUTO_FLIP_INTERVAL
  return Math.max(AUTO_FLIP_INTERVAL_MIN, Math.min(AUTO_FLIP_INTERVAL_MAX, Math.round(v)))
}

// ---- 断词语言（用于 hyphens 连字符规则） ----

export const READER_TEXT_LANGS: { id: string; label: string }[] = [
  { id: 'zh-CN', label: '中文' },
  { id: 'en', label: '英文' },
  { id: 'ja', label: '日文' },
  { id: 'ko', label: '韩文' },
]

// ---- 底部工具条可勾选显示项（欧路①） ----

export type ReaderToolbarItemId = 'progress' | 'prevNext' | 'pageIndicator' | 'hint' | 'dictionary'

export interface ReaderToolbarItem {
  id: ReaderToolbarItemId
  label: string
  hint: string
}

/** 底部工具条可勾选项清单（设置面板据此渲染开关） */
export const READER_TOOLBAR_ITEMS: ReaderToolbarItem[] = [
  { id: 'progress', label: '进度条', hint: '底部阅读进度' },
  { id: 'prevNext', label: '翻页导航', hint: '上一页 / 下一页' },
  { id: 'pageIndicator', label: '页码指示', hint: '当前页码 / 百分比' },
  { id: 'hint', label: '操作提示', hint: '翻页 / 快捷键提示' },
  { id: 'dictionary', label: '查词按钮', hint: '底部工具条手动查词入口（欧路②）' },
]

export interface ReaderToolbarItems {
  progress: boolean
  prevNext: boolean
  pageIndicator: boolean
  hint: boolean
  dictionary: boolean
}

export const DEFAULT_TOOLBAR_ITEMS: ReaderToolbarItems = {
  progress: true,
  prevNext: true,
  pageIndicator: true,
  hint: true,
  dictionary: true,
}

// ---- 手势自定义（点按 / 滑动动作可配） ----

/** 手势槽位：左右点击热区 + 上下滑动（触屏） */
export type ReaderGestureSlot = 'tapLeft' | 'tapRight' | 'swipeUp' | 'swipeDown'

/** 手势可绑定动作 */
export type ReaderGestureAction = 'prev' | 'next' | 'fullscreen' | 'autoscroll' | 'none'

export const READER_GESTURE_SLOTS: { id: ReaderGestureSlot; label: string }[] = [
  { id: 'tapLeft', label: '左侧点按' },
  { id: 'tapRight', label: '右侧点按' },
  { id: 'swipeUp', label: '上滑' },
  { id: 'swipeDown', label: '下滑' },
]

export const READER_GESTURE_ACTIONS: { id: ReaderGestureAction; label: string }[] = [
  { id: 'prev', label: '上一页/上滚' },
  { id: 'next', label: '下一页/下滚' },
  { id: 'fullscreen', label: '切换沉浸' },
  { id: 'autoscroll', label: '切换自动滚动' },
  { id: 'none', label: '无' },
]

export interface ReaderGestureMap {
  tapLeft: ReaderGestureAction
  tapRight: ReaderGestureAction
  swipeUp: ReaderGestureAction
  swipeDown: ReaderGestureAction
}

export const DEFAULT_GESTURE_MAP: ReaderGestureMap = {
  tapLeft: 'prev',
  tapRight: 'next',
  swipeUp: 'none',
  swipeDown: 'none',
}

/** 归一化手势映射：剔除未知槽位/动作，缺位补默认 */
export function normalizeGestures(raw: unknown): ReaderGestureMap {
  const o = raw && typeof raw === 'object' ? (raw as Partial<ReaderGestureMap>) : {}
  const validActions: ReaderGestureAction[] = ['prev', 'next', 'fullscreen', 'autoscroll', 'none']
  const slotIds: ReaderGestureSlot[] = ['tapLeft', 'tapRight', 'swipeUp', 'swipeDown']
  const out = { ...DEFAULT_GESTURE_MAP }
  for (const slot of slotIds) {
    const v = (o as Record<string, unknown>)[slot]
    if (validActions.includes(v as ReaderGestureAction)) {
      out[slot] = v as ReaderGestureAction
    }
  }
  return out
}

// ---- 主题（背景四色盘） ----

export interface ReaderTheme {
  id: string
  label: string
  /** 页面底色 */
  bg: string
  /** 正文色 */
  text: string
  /** 次要文字色（页码 / 进度 / 元信息） */
  muted: string
  /** 强调色（进度条 / 当前页 / 选中） */
  accent: string
}

/** 四色盘：纸白 · 米黄 · 护眼绿 · 暗夜 */
export const READER_THEMES: ReaderTheme[] = [
  { id: 'paper', label: '纸白', bg: '#f7f5ef', text: '#2f2a24', muted: '#8a8375', accent: '#c46a5a' },
  { id: 'sepia', label: '米黄', bg: '#f2e7d3', text: '#4a3d2c', muted: '#9a8a6d', accent: '#b07d3a' },
  { id: 'green', label: '护眼绿', bg: '#dfe8dc', text: '#2b3a2b', muted: '#6d7d68', accent: '#5a7d55' },
  { id: 'night', label: '暗夜', bg: '#1b1e23', text: '#c7cdd7', muted: '#79818f', accent: '#c9a24a' },
]

export const DEFAULT_READER_THEME_ID = 'paper'

export function themeById(id: string): ReaderTheme {
  return READER_THEMES.find(t => t.id === id) ?? READER_THEMES[0]
}

// ---- 偏好 ----

export interface ReaderPrefs {
  /** 阅读模式 */
  mode: ReaderMode
  /** 正文字号（px） */
  fontSize: number
  /** 行高倍数 */
  lineHeight: number
  /** 背景主题 id */
  themeId: string
  /** 阅读速度（字/分），用于剩余时间估算 */
  charsPerMinute: number
  /** 排版方向：横板 / 竖板 */
  layout: ReaderLayout
  /** 竖板栏方向（仅 layout=vertical 生效）：自左向右 / 自右向左 */
  verticalDir: ReaderVerticalDir
  /** 自动滚动速度（px/秒，仅滚动模式生效） */
  autoScrollSpeed: number
  /** 手势自定义映射 */
  gestures: ReaderGestureMap
  /** 自动翻页间隔（秒，仅翻页模式生效） */
  autoFlipIntervalSec: number
  /** 断词：启用连字符换行 + 长词折行（窄栏 / 西文混排更美观） */
  hyphenate: boolean
  /** 正文语言（用于断词连字符规则，如 zh-CN / en / ja） */
  textLang: string
  /** 简繁显示：auto 原文 / simplified 强制简体 / traditional 强制繁体（只作用于显示层） */
  zhVariant: ZhVariant
  /** 底部工具条可勾选显示项（欧路①：用户自定工具条内容） */
  toolbarItems: ReaderToolbarItems
  /** 蓝光过滤强度 0~95，0 = 关（静读天下护眼借鉴，默认关） */
  blueLight: number
  /** 阅读尺样式 0~6，0 = 关（默认关） */
  rulerStyle: RulerStyle
  /** 视力保护提醒间隔分钟 0/20/30/45，0 = 关（默认关） */
  eyeRestMinutes: EyeRestMinutes
  /** 纸张翻页仿真，默认关 */
  paperTurn: boolean
  /** 翻页效果档位：仿真/滑动/淡入/无（默认 slide = 现状） */
  turnEffect: TTurnEffect
  /** 翻页动画时长档位 ms，0 = 系统默认（默认 220 = 现状） */
  turnSpeed: TTurnSpeed
  /** 硬件键位（音量上/下）映射，仅 hardwareKeys 开启时生效 */
  hardwareKeys: IHardwareKeyMap
  /** 音量键翻页开关，默认关（需 Tauri global-shortcut，无插件环境 fail-soft） */
  hardwareKeysOn: boolean
}

export const FONT_SIZE_MIN = 14
export const FONT_SIZE_MAX = 26
export const LINE_HEIGHT_MIN = 1.4
export const LINE_HEIGHT_MAX = 2.4
export const DEFAULT_CHARS_PER_MINUTE = 400

export const DEFAULT_READER_PREFS: ReaderPrefs = {
  mode: 'scroll',
  fontSize: 17,
  lineHeight: 1.8,
  themeId: DEFAULT_READER_THEME_ID,
  charsPerMinute: DEFAULT_CHARS_PER_MINUTE,
  layout: 'horizontal',
  verticalDir: 'lr',
  autoScrollSpeed: DEFAULT_AUTO_SCROLL_SPEED,
  gestures: { ...DEFAULT_GESTURE_MAP },
  autoFlipIntervalSec: DEFAULT_AUTO_FLIP_INTERVAL,
  hyphenate: false,
  textLang: 'zh-CN',
  zhVariant: 'auto',
  toolbarItems: { ...DEFAULT_TOOLBAR_ITEMS },
  blueLight: 0,
  rulerStyle: 0,
  eyeRestMinutes: 0,
  paperTurn: false,
  turnEffect: 'slide',
  turnSpeed: 220,
  hardwareKeys: { volumeUp: 'prev', volumeDown: 'next' },
  hardwareKeysOn: false,
}

export function clampFontSize(v: number): number {
  if (!Number.isFinite(v)) return DEFAULT_READER_PREFS.fontSize
  return Math.max(FONT_SIZE_MIN, Math.min(FONT_SIZE_MAX, Math.round(v)))
}

export function clampLineHeight(v: number): number {
  if (!Number.isFinite(v)) return DEFAULT_READER_PREFS.lineHeight
  return Math.max(LINE_HEIGHT_MIN, Math.min(LINE_HEIGHT_MAX, Math.round(v * 10) / 10))
}

/** 归一化工具条可勾选项：缺项按默认（true）补齐，剔除未知键 */
export function normalizeToolbarItems(raw: unknown): ReaderToolbarItems {
  const o = raw && typeof raw === 'object' ? (raw as Partial<ReaderToolbarItems>) : {}
  return {
    progress: o.progress !== false,
    prevNext: o.prevNext !== false,
    pageIndicator: o.pageIndicator !== false,
    hint: o.hint !== false,
    dictionary: o.dictionary !== false,
  }
}

// ---- 分页 ----

export interface ReaderPage {
  index: number
  /** 该页包含的段落下标区间 [paraStart, paraEnd) */
  paraStart: number
  paraEnd: number
  /** 该页字符数（不含空白） */
  charCount: number
}

/** 每屏字数下限 / 上限（防止字号极端导致分页失真） */
export const CHARS_PER_PAGE_MIN = 120
export const CHARS_PER_PAGE_MAX = 1200

/** 每屏基准字数（字号 17px 时） */
export const BASE_CHARS_PER_PAGE = 420

export function clampCharsPerPage(v: number): number {
  if (!Number.isFinite(v)) return BASE_CHARS_PER_PAGE
  return Math.max(CHARS_PER_PAGE_MIN, Math.min(CHARS_PER_PAGE_MAX, Math.round(v)))
}

/**
 * 由字号推导每屏字数：屏幕面积固定时，可容字数 ≈ 基准 × (基准字号 / 实际字号)²。
 * 字号越大 → 每屏字数越少（页数越多）。
 */
export function charsPerPageFor(fontSize: number): number {
  const size = clampFontSize(fontSize)
  return clampCharsPerPage(BASE_CHARS_PER_PAGE * Math.pow(DEFAULT_READER_PREFS.fontSize / size, 2))
}

/** 去除空白后的字符数 */
export function countChars(text: string): number {
  return text.replace(/\s/g, '').length
}

/**
 * 按每屏字数把段落切分为页。
 * 以段落为最小单位（长段落独占一页，不跨页拆字），保证翻页后段落完整。
 */
export function paginateParagraphs(paragraphs: string[], charsPerPage: number): ReaderPage[] {
  const cap = clampCharsPerPage(charsPerPage)
  const pages: ReaderPage[] = []
  if (!paragraphs.length) return pages

  let start = 0
  let count = 0
  for (let i = 0; i < paragraphs.length; i++) {
    const len = countChars(paragraphs[i])
    if (count > 0 && count + len > cap) {
      pages.push({ index: pages.length, paraStart: start, paraEnd: i, charCount: count })
      start = i
      count = 0
    }
    count += len
  }
  pages.push({ index: pages.length, paraStart: start, paraEnd: paragraphs.length, charCount: count })
  return pages
}

/** 段落下标 → 所在页下标（越界回落到末页） */
export function pageForParagraph(pages: ReaderPage[], paraIndex: number): number {
  if (!pages.length) return 0
  const target = Math.max(0, Math.floor(paraIndex))
  for (const p of pages) {
    if (target < p.paraEnd) return p.index
  }
  return pages.length - 1
}

/** 阅读进度 0~1（按页：读完第 n 页 = n / total） */
export function pageProgress(pageIndex: number, totalPages: number): number {
  if (totalPages <= 0) return 0
  const done = Math.max(0, Math.min(totalPages, pageIndex + 1))
  return done / totalPages
}

/** 剩余阅读时间（分钟，向上取整；剩余 0 字返回 0） */
export function estimateRemainingMinutes(remainingChars: number, charsPerMinute: number): number {
  const speed = charsPerMinute > 0 ? charsPerMinute : DEFAULT_CHARS_PER_MINUTE
  if (remainingChars <= 0) return 0
  return Math.ceil(remainingChars / speed)
}

/** 剩余时间文案 */
export function formatRemaining(minutes: number): string {
  if (minutes <= 0) return '即将读完'
  if (minutes < 60) return `剩余约 ${minutes} 分钟`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m > 0 ? `剩余约 ${h} 小时 ${m} 分` : `剩余约 ${h} 小时`
}

// ---- 存储层 ----

const state = ref<ReaderPrefs>({ ...DEFAULT_READER_PREFS })

function normalize(raw: Partial<ReaderPrefs> | null | undefined): ReaderPrefs {
  const d = DEFAULT_READER_PREFS
  if (!raw) return { ...d }
  return {
    mode: raw.mode === 'paged' || raw.mode === 'scroll' ? raw.mode : d.mode,
    fontSize: clampFontSize(typeof raw.fontSize === 'number' ? raw.fontSize : d.fontSize),
    lineHeight: clampLineHeight(typeof raw.lineHeight === 'number' ? raw.lineHeight : d.lineHeight),
    themeId: READER_THEMES.some(t => t.id === raw.themeId) ? (raw.themeId as string) : d.themeId,
    charsPerMinute:
      typeof raw.charsPerMinute === 'number' && raw.charsPerMinute > 0
        ? raw.charsPerMinute
        : d.charsPerMinute,
    layout: raw.layout === 'horizontal' || raw.layout === 'vertical' ? raw.layout : d.layout,
    verticalDir: raw.verticalDir === 'lr' || raw.verticalDir === 'rl' ? raw.verticalDir : d.verticalDir,
    autoScrollSpeed: clampAutoScrollSpeed(
      typeof raw.autoScrollSpeed === 'number' ? raw.autoScrollSpeed : d.autoScrollSpeed,
    ),
    gestures: normalizeGestures(raw.gestures),
    autoFlipIntervalSec: clampAutoFlipInterval(
      typeof raw.autoFlipIntervalSec === 'number' ? raw.autoFlipIntervalSec : d.autoFlipIntervalSec,
    ),
    hyphenate: raw.hyphenate === true,
    textLang:
      typeof raw.textLang === 'string' && raw.textLang.trim() ? raw.textLang.trim() : d.textLang,
    zhVariant: normalizeZhVariant(raw.zhVariant),
    toolbarItems: normalizeToolbarItems(raw.toolbarItems),
    blueLight: clampBlueLight(typeof raw.blueLight === 'number' ? raw.blueLight : d.blueLight),
    rulerStyle: normalizeRulerStyle(raw.rulerStyle),
    eyeRestMinutes: normalizeEyeRest(raw.eyeRestMinutes),
    paperTurn: raw.paperTurn === true,
    turnEffect: normalizeTurnEffect(raw.turnEffect),
    turnSpeed: normalizeTurnSpeed(raw.turnSpeed),
    hardwareKeys: normalizeHardwareKeys(raw.hardwareKeys),
    hardwareKeysOn: raw.hardwareKeysOn === true,
  }
}

function load(): void {
  try {
    state.value = normalize(storage.getKV<Partial<ReaderPrefs> | null>(READER_PREFS_KEY, null))
  } catch {
    state.value = { ...DEFAULT_READER_PREFS }
  }
}

function persist(): void {
  storage.setKV(READER_PREFS_KEY, state.value)
}

load()

export function reloadReaderPrefs(): void {
  load()
}

/** 沉浸阅读器：偏好读写 + 派生主题 */
export function useImmersiveReader() {
  const prefs = computed(() => state.value)
  const theme = computed(() => themeById(state.value.themeId))

  function setPref<K extends keyof ReaderPrefs>(key: K, value: ReaderPrefs[K]): void {
    state.value = { ...state.value, [key]: value }
    persist()
  }

  function reset(): void {
    state.value = { ...DEFAULT_READER_PREFS }
    persist()
  }

  return { prefs, theme, setPref, reset }
}

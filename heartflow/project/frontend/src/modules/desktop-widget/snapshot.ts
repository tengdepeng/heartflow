// ============================================================
// 小组件快照组合：每日一言取词 + 系统小组件快照构建
// 供 DesktopWidgetView（桌面小组件窗）与 WidgetBox（主窗内嵌）共用，
// 输出结构与 HeartflowWidgetProvider（Android）读取字段一一对应。
// ============================================================

import type { SystemWidgetAnchor, SystemWidgetSnapshot, SystemWidgetTheme } from './index'

/** 每日一言库（按日期轮换，离线可用） */
export const WIDGET_QUOTES = [
  { text: '心之所向，素履以往。', author: '《易传》' },
  { text: '不积跬步，无以至千里。', author: '荀子' },
  { text: '凡是过往，皆为序章。', author: '《暴风雨》' },
  { text: '知止而后有定，定而后能静。', author: '《大学》' },
  { text: '往者不可谏，来者犹可追。', author: '《论语》' },
  { text: 'tranquility is not absence of storm, but calm within.', author: 'Rumi' },
  { text: '慢慢来，比较快。', author: '心流旅人' },
  { text: '你的任务不是寻找爱，而是寻找并破除内心的一切阻碍。', author: 'Rumi' },
  { text: '种一棵树最好的时间是十年前，其次是现在。', author: '谚语' },
  { text: '万物皆有裂痕，那是光进来的地方。', author: 'Leonard Cohen' },
] as const

/** 按日期取当日一言 */
function quoteOfDay(now = Date.now()): { text: string; author: string } {
  const day = Math.floor(now / 86400000)
  return WIDGET_QUOTES[day % WIDGET_QUOTES.length]
}

/**
 * 时段智能轮换（对标 Widgetsmith 时段规则 / iOS 智能叠放）：
 * 开启后晨间/日间/夜间各自取不同文案，让同一张一言卡随一天节奏变化。
 * 纯函数、只依赖本地时钟，不联网。
 */
export const PERIOD_QUOTES = {
  morning: { label: '🌅 晨间', text: '一日之计在于晨，先做最重要的那一件。', author: '心流 · 晨间' },
  afternoon: { label: '☀️ 日间', text: '专注当下，心流自来。', author: '心流 · 日间' },
  evening: { label: '🌇 傍晚', text: '收束今日，留一点时间给自己。', author: '心流 · 傍晚' },
  night: { label: '🌙 夜间', text: '万物静观皆自得，好好休息。', author: '心流 · 夜间' },
} as const

export type DayPeriod = keyof typeof PERIOD_QUOTES

/** 按本地小时判定时段（与 greeting-engine.detectPeriod 同口径） */
export function periodOf(hour: number): DayPeriod {
  if (hour >= 5 && hour < 12) return 'morning'
  if (hour >= 12 && hour < 17) return 'afternoon'
  if (hour >= 17 && hour < 21) return 'evening'
  return 'night'
}

/**
 * 解析一言卡最终文案：开关关闭 → 原按日期一言（零行为变化）；
 * 开启 → 按时段文案 + periodLabel。
 */
export function resolveQuote(opts: {
  periodSwap: boolean
  now?: Date
}): { text: string; author: string; periodLabel: string } {
  if (!opts.periodSwap) {
    const q = quoteOfDay((opts.now ?? new Date()).getTime())
    return { text: q.text, author: q.author, periodLabel: '' }
  }
  const p = PERIOD_QUOTES[periodOf((opts.now ?? new Date()).getHours())]
  return { text: p.text, author: p.author, periodLabel: p.label }
}

/** 气象心情（季节推断，按公历二分二至近似划分）
 *  注意：春季起点必须限定 m === 3（不能写 m >= 3 && today >= 21），
 *  否则 10~12 月 21 日之后会被误判为春。 */
function seasonOf(now = new Date()): { label: string; icon: string; tip: string; range: string } {
  const m = now.getMonth() + 1
  const today = now.getDate()
  if ((m === 3 && today >= 21) || m === 4 || m === 5 || (m === 6 && today < 21)) {
    return { label: '春 · 生发', icon: '🌸', tip: '万物舒展，适合播种新的心锚', range: '3月春分 → 6月夏至' }
  }
  if (m === 6 || m === 7 || m === 8 || (m === 9 && today < 23)) {
    return { label: '夏 · 繁盛', icon: '☀️', tip: '精力旺盛，宜专注深耕', range: '6月夏至 → 9月秋分' }
  }
  if (m === 9 || m === 10 || m === 11 || (m === 12 && today < 22)) {
    return { label: '秋 · 收敛', icon: '🍂', tip: '万物归藏，适合回顾与整理', range: '9月秋分 → 12月冬至' }
  }
  return { label: '冬 · 贮藏', icon: '❄️', tip: '静以养藏，宜休憩与沉淀', range: '12月冬至 → 3月春分' }
}

/**
 * 常驻状态条三行文案（桌面 widget 窗 / Android 悬浮球共用同一份）。
 * 纯函数、只依赖传入数据、不联网、不读写存储：
 *  - 专注：进行中显示倒计时，否则沿用 timer.status；
 *  - 心锚：第一条未完成心锚标题，无则静态兜底；
 *  - 情绪：有最近心情则带上，否则只报今日条数。
 */
export function composeHud(input: {
  timer: { status: string; clock: string; running: boolean }
  anchors: SystemWidgetAnchor[]
  emotion: { todayCount: number; lastMood: string }
  /** 今日决策结论；缺省时不下发 verdict 字段，原生维持三行旧行为 */
  verdict?: string
}): { focus: string; anchor: string; emotion: string; verdict?: string } {
  const focus = input.timer.running
    ? `⏳ 专注 ${input.timer.clock}`
    : (input.timer.status || '🔒 等待开始')
  const anchor = input.anchors[0]?.title?.trim()
    ? `✦ ${input.anchors[0].title.trim()}`
    : '✦ 今日暂无心锚'
  const count = Math.max(0, Math.floor(input.emotion.todayCount || 0))
  const mood = input.emotion.lastMood?.trim()
  const emotion = mood ? `😊 ${mood} · 今日 ${count} 条` : `😊 今日 ${count} 条心情`
  const verdict = input.verdict?.trim()
  return { focus, anchor, emotion, ...(verdict ? { verdict } : {}) }
}

/** 组合系统小组件快照（quote/season 内部取，心锚与专注状态由调用侧注入） */
function build(input: {
  anchors: SystemWidgetAnchor[]
  timer: { status: string; clock: string; progress: number; running?: boolean }
  emotion?: { todayCount: number; lastMood: string }
  note?: string
  /** 四象限概览（调用侧由 modules/tasks 的 quadrant-board 引擎提供） */
  quadrant?: { label: string; active: number }[]
  /** 日历热力图活跃度（调用侧由 touchpoints/widget-calendar 计算，42 日计数） */
  activityHeatmap?: number[]
  /** 原生小组件配色（调用侧走三级级联解析；缺省时 Kotlin 回落硬编码，兼容旧包体） */
  theme?: SystemWidgetTheme
  /** 时段智能轮换开关（默认 false；开启后一言卡按时段切换文案） */
  periodSwap?: boolean
  /** 桌面幕僚悬浮球形象（调用侧由 useCompanionCarrier 同一份 carrier 投射） */
  companion?: SystemWidgetSnapshot['companion']
  /** 常驻状态条三行（调用侧由 composeHud 生成，缺省时原生维持旧行为） */
  hud?: SystemWidgetSnapshot['hud']
  /** 书架卡数据（默认关时调用侧不下发；缺省时原生不注册该卡） */
  shelf?: SystemWidgetSnapshot['shelf']
}): SystemWidgetSnapshot {
  const quote = resolveQuote({ periodSwap: input.periodSwap ?? false })
  const season = seasonOf()
  const anchors = input.anchors.slice(0, 6)
  return {
    quoteText: quote.text,
    quoteAuthor: quote.author,
    periodLabel: quote.periodLabel,
    seasonLabel: season.label,
    seasonIcon: season.icon,
    anchorTop: anchors.map(a => a.title).slice(0, 3),
    anchors,
    timerStatus: input.timer.status,
    timer: {
      status: input.timer.status,
      clock: input.timer.clock,
      progress: Math.max(0, Math.min(100, Math.round(input.timer.progress))),
      running: input.timer.running ?? false,
    },
    emotion: input.emotion ?? { todayCount: 0, lastMood: '' },
    note: { text: (input.note ?? '').trim() },
    quadrant: {
      // 四个象限「待推进」合计（total 语义：未完成数之和）
      total: (input.quadrant ?? []).reduce((s, c) => s + c.active, 0),
      cols: input.quadrant ?? [],
    },
    activityHeatmap: input.activityHeatmap ?? [],
    theme: input.theme,
    companion: input.companion,
    hud: input.hud,
    shelf: input.shelf,
    updatedAt: Date.now(),
  }
}

export const composeWidgetSnapshot = { quoteOfDay, seasonOf, build, resolveQuote, periodOf, composeHud, PERIOD_QUOTES }

// ============================================================
// 逐日心锚 · 图片日记 · 日历 / 连续 / 热力分析（纯函数）
// ------------------------------------------------------------
// 借鉴 Day One「日历视图 + 连续记录 streak + On This Day 那年今日」、
// 一本日记 / 墨记「日历热力」、flomo「记录热力图」。
//
// 设计约束：
//  - 全部纯函数，只吃 PhotoEntry[]，不触存储、不触网络，便于单测与复用
//  - 日期一律走本地日历键（getLocalDateKey），禁止 UTC ISO 切日
//    （否则本地午夜附近会跨日，连续天数会莫名断）
//
// P2（W1 · T02 纯函数层）新增：
//  - IPhotoSlide：按图展开的扁平视图模型（搜索 / 幻灯片 / 标签 / 收藏册共用）
//  - 筛选（matchesPhotoFilter / filterPhotoSlides / filterPhotoEntries）
//  - 标签聚合（collectPhotoTags / buildTagGroups）
//  - 每日一瞬（buildDailyMoments）与仪式感（dailyRitualCue）
//  - 幻灯片播放列表（buildSlideshowPlaylist）
//  - 按月分组（groupEntriesByMonth，从 PhotoDiaryPanel.vue 上移，T05 统一替换）
// ============================================================

import type { PhotoEntry, PhotoAlbum } from './photo-diary'
import { getLocalDateKey, getLocalMonthKey, getMonthDays } from '../../utils/time'

/** 连续记录统计 */
export interface PhotoStreakStats {
  /** 当前连续天数（截至今日；今日未记则从昨日起算，均无则为 0） */
  current: number
  /** 历史最长连续天数 */
  best: number
  /** 最长连续区间的结束日（YYYY-MM-DD） */
  bestEndDate: string | null
  /** 有记录的总天数 */
  totalDays: number
  /** 最近一次记录日（YYYY-MM-DD） */
  lastDate: string | null
}

/** 月历中的一天 */
export interface PhotoDayCell {
  /** YYYY-MM-DD */
  date: string
  /** 日号 1-31 */
  day: number
  /** 该日照片张数 */
  count: number
  /** 该日首图缩略图（无则 null） */
  thumb: string | null
  /** 是否属于目标月份（月历首尾补白为 false） */
  isCurrentMonth: boolean
  isToday: boolean
}

/** 月历网格 */
export interface PhotoMonthGrid {
  /** 0-11 */
  month: number
  year: number
  label: string
  /** 补齐到整周的日期格（周日开头） */
  cells: PhotoDayCell[]
}

/** 热力图中的一格 */
export interface PhotoHeatmapCell {
  date: string
  count: number
  /** 0 无记录；1-4 由当日张数相对峰值分档 */
  level: 0 | 1 | 2 | 3 | 4
  /** 是否晚于今日（用于末列未来格弱化） */
  future: boolean
}

/** 热力图的一列（一周 7 天，周日开头） */
export interface PhotoHeatmapWeek {
  cells: PhotoHeatmapCell[]
}

/** 热力图的月份刻度 */
export interface PhotoHeatmapMonthLabel {
  /** 落在第几列（周） */
  week: number
  label: string
}

/** 那年今日的一条 */
export interface PhotoOnThisDayItem {
  date: string
  /** 距今日年数（≥1） */
  yearsAgo: number
  entry: PhotoEntry
}

/** 解析本地日期键为 Date（当天 00:00） */
function parseKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y || 1970, (m || 1) - 1, d || 1)
}

/** 日期键加减天数，返回新的本地日期键 */
function addDays(key: string, delta: number): string {
  const d = parseKey(key)
  d.setDate(d.getDate() + delta)
  return getLocalDateKey(d)
}

/** 归约为「日期 → 张数 / 首图缩略图」，只保留有图的日期 */
function indexByDate(entries: PhotoEntry[]): Map<string, { count: number; thumb: string }> {
  const map = new Map<string, { count: number; thumb: string }>()
  for (const e of entries) {
    if (!e.images || e.images.length === 0) continue
    map.set(e.date, { count: e.images.length, thumb: e.thumbs?.[0] || e.images[0] || '' })
  }
  return map
}

/** 按当日张数相对峰值分档到 0-4 */
function heatLevel(count: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0
  const ratio = count / max
  if (ratio <= 0.25) return 1
  if (ratio <= 0.5) return 2
  if (ratio <= 0.75) return 3
  return 4
}

/**
 * 连续记录统计。
 * 今日有记录则从今日回溯；今日未记但昨日有，则从昨日回溯（今日尚可补记，不断连）。
 */
export function computePhotoStreak(entries: PhotoEntry[], today: string = getLocalDateKey()): PhotoStreakStats {
  const days = [...indexByDate(entries).keys()].sort()
  const totalDays = days.length
  const lastDate = totalDays ? days[totalDays - 1] : null

  let best = 0
  let bestEndDate: string | null = null
  let run = 0
  let prev: string | null = null
  for (const d of days) {
    run = prev !== null && addDays(prev, 1) === d ? run + 1 : 1
    if (run > best) {
      best = run
      bestEndDate = d
    }
    prev = d
  }

  const daySet = new Set(days)
  let current = 0
  let cursor = daySet.has(today) ? today : addDays(today, -1)
  while (daySet.has(cursor)) {
    current++
    cursor = addDays(cursor, -1)
  }

  return { current, best, bestEndDate, totalDays, lastDate }
}

/** 构建某月的日历网格（含首尾补白，周日开头） */
export function buildPhotoMonthGrid(
  entries: PhotoEntry[],
  year: number,
  month: number,
  today: string = getLocalDateKey(),
): PhotoMonthGrid {
  const idx = indexByDate(entries)
  const cells = getMonthDays(year, month).map(({ date, isCurrentMonth }) => {
    const key = getLocalDateKey(date)
    const hit = idx.get(key)
    return {
      date: key,
      day: date.getDate(),
      count: hit?.count ?? 0,
      thumb: hit?.thumb || null,
      isCurrentMonth,
      isToday: key === today,
    }
  })
  return { year, month, label: `${year} 年 ${month + 1} 月`, cells }
}

/**
 * 构建近一年的记录热力图（GitHub 式，周日开头，列=周）。
 * @param weeks 列数，默认 53（约一年）
 */
export function buildPhotoHeatmap(
  entries: PhotoEntry[],
  today: string = getLocalDateKey(),
  weeks = 53,
): PhotoHeatmapWeek[] {
  const idx = indexByDate(entries)
  const max = Math.max(1, ...[...idx.values()].map(v => v.count))
  const todayDate = parseKey(today)

  // 末列对齐到本周周六，向前铺满 weeks 列
  const gridEnd = new Date(todayDate)
  gridEnd.setDate(gridEnd.getDate() + (6 - gridEnd.getDay()))
  const gridStart = new Date(gridEnd)
  gridStart.setDate(gridStart.getDate() - (weeks * 7 - 1))

  const out: PhotoHeatmapWeek[] = []
  const cursor = new Date(gridStart)
  for (let w = 0; w < weeks; w++) {
    const cells: PhotoHeatmapCell[] = []
    for (let i = 0; i < 7; i++) {
      const key = getLocalDateKey(cursor)
      const count = idx.get(key)?.count ?? 0
      cells.push({ date: key, count, level: heatLevel(count, max), future: cursor.getTime() > todayDate.getTime() })
      cursor.setDate(cursor.getDate() + 1)
    }
    out.push({ cells })
  }
  return out
}

/** 由热力图列计算月份刻度（每月首现列打点，避免重复） */
export function heatmapMonthLabels(weeks: PhotoHeatmapWeek[]): PhotoHeatmapMonthLabel[] {
  const out: PhotoHeatmapMonthLabel[] = []
  let last = -1
  weeks.forEach((w, i) => {
    const first = w.cells[0]
    if (!first) return
    const m = Number(first.date.slice(5, 7))
    if (m !== last) {
      out.push({ week: i, label: `${m}月` })
      last = m
    }
  })
  return out
}

/**
 * T5-4 收藏册排序（非破坏性，返回新数组）。
 * - enabled=false：原顺序逐字节不变（直接浅拷贝，不排序不过滤）——呈现类开关默认关的零行为变化承诺。
 * - enabled=true：先过滤 hidden，再「置顶优先 → order 升序 → createdAt 兜底」排序。
 *   order 非法/缺省按 MAX_SAFE_INTEGER 处理（排末尾）。
 */
export function sortAlbums(albums: readonly PhotoAlbum[], enabled: boolean): PhotoAlbum[] {
  const list = [...albums]
  if (!enabled) return list
  const orderOf = (a: PhotoAlbum): number =>
    typeof a.order === 'number' && Number.isFinite(a.order) ? a.order : Number.MAX_SAFE_INTEGER
  return list
    .filter(a => a.hidden !== true)
    .sort((a, b) => {
      if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1
      const byOrder = orderOf(a) - orderOf(b)
      if (byOrder !== 0) return byOrder
      return (a.createdAt || '').localeCompare(b.createdAt || '')
    })
}

/** 那年今日：往年同月同日、且至少有 1 张照片的条目（按年数升序） */
export function findPhotosOnThisDay(entries: PhotoEntry[], today: string = getLocalDateKey()): PhotoOnThisDayItem[] {
  const md = today.slice(5)
  const year = Number(today.slice(0, 4))
  return entries
    .filter(e => e.images.length > 0 && e.date.slice(5) === md && Number(e.date.slice(0, 4)) < year)
    .map(e => ({ date: e.date, yearsAgo: year - Number(e.date.slice(0, 4)), entry: e }))
    .sort((a, b) => a.yearsAgo - b.yearsAgo)
}

// ============================================================
// P2 · 按图扁平模型 / 搜索筛选 / 标签聚合 / 每日一瞬 / 仪式感
// ------------------------------------------------------------
// 设计要点（§0.4 C4）：
//  搜索是「按图」的（说明写在图上），但长廊/按月是「按天」分组的。
//  ⇒ 引入扁平模型 IPhotoSlide：先「按图展开成 slide」再筛，最后按需折叠回天。
//  幻灯片 / 标签视图 / 收藏册 / 导出全部复用同一模型，避免四套筛选逻辑各写一遍。
// ============================================================

/**
 * 按图展开的扁平照片视图 —— 搜索 / 幻灯片 / 标签 / 收藏册 的统一模型。
 *
 * key 用 `${date}::${image}`（dataURL 身份，非下标）：与面板批量选择键同格式，
 * 删图 / 重排序后仍能稳定定位同一张照片（§8.2 稳定身份键）。
 */
export interface IPhotoSlide {
  /** 稳定身份键 `${date}::${image}` */
  key: string
  /** 归属日期 YYYY-MM-DD */
  date: string
  /** 该图在当日内的下标 */
  index: number
  /** 展示图 dataURL */
  image: string
  /** 缩略图 dataURL（缺失时回退到展示图） */
  thumb: string
  /** 该图独立说明 */
  caption: string
  /** 归属相册 id（未分类为 undefined） */
  albumId?: string
  /** 该图标签 */
  tags: string[]
  /** 该图是否被收藏（按图粒度，A1 升级 2026-10-23；旧按天数据已在 load 时迁移） */
  favorite: boolean
  /** 当天整条日记说明 */
  entryCaption: string
}

/** 筛选条件（纯数据，可直接进 computed） */
export interface IPhotoFilter {
  /** 说明 / 整条说明 / 标签 的模糊关键词，空格分隔取 AND */
  keyword?: string
  /** 起始日期 YYYY-MM-DD（含） */
  dateFrom?: string
  /** 结束日期 YYYY-MM-DD（含） */
  dateTo?: string
  /** 相册 id；null = 仅未分类；undefined = 不限 */
  albumId?: string | null
  /** 标签 AND（须全部命中） */
  tags?: string[]
  /** 仅看最爱 */
  favoriteOnly?: boolean
}

/** 每日一瞬 */
export interface IPhotoDailyMoment {
  /** 归属日期 YYYY-MM-DD */
  date: string
  /** 命中的图序；无图为 -1 */
  index: number
  /** 展示图 dataURL */
  image: string
  /** 缩略图 dataURL */
  thumb: string
  /** 该图独立说明 */
  caption: string
  /** true = 用户显式选定；false = 派生首图 */
  picked: boolean
}

/** 仪式感四态 */
export type TPhotoRitualKind = 'record-now' | 'keep-streak' | 'milestone' | 'silence'

/** 仪式感提示文案 */
export interface IPhotoRitualCue {
  /** 四态之一 */
  kind: TPhotoRitualKind
  /** 表情图标 */
  icon: string
  /** 短标题 */
  title: string
  /** 一句话正文 */
  body: string
}

/** 幻灯片来源：长廊 / 最爱 / 指定相册 / 每日一瞬 / 当前筛选结果 */
export type TPhotoSlideSource = 'corridor' | 'favorites' | 'daily' | 'filter' | `album:${string}`

/** 连续记录里程碑（天） */
export const PHOTO_STREAK_MILESTONES: readonly number[] = [3, 7, 14, 30, 50, 100, 365]

/** 「长期未记」阈值：距上次记录超过该天数即视为留白 */
export const PHOTO_SILENCE_DAYS = 7

/** 两位补零 */
function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

/** 把日期键解析为本地零点 Date（避免 new Date('YYYY-MM-DD') 的 UTC 偏移） */
function localDateOf(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y || 1970, (m || 1) - 1, d || 1)
}

/** 两个日期键之间相差的自然天数（跨夏令时也不会偏 1） */
function daysBetween(from: string, to: string): number {
  return Math.round((localDateOf(to).getTime() - localDateOf(from).getTime()) / 86_400_000)
}

/** 该条当天的图序 → 展示图 / 缩略图 / 说明 */
function slideOf(entry: PhotoEntry, index: number): IPhotoSlide {
  return {
    key: `${entry.date}::${entry.images[index]}`,
    date: entry.date,
    index,
    image: entry.images[index] ?? '',
    thumb: entry.thumbs?.[index] || entry.images[index] || '',
    caption: entry.captions?.[index] || '',
    albumId: entry.albumId,
    tags: entry.tags?.[index] ?? [],
    favorite: entry.favorites?.[index] === true,
    entryCaption: entry.caption || '',
  }
}

/**
 * 把条目按图展开为扁平 slide 列表。
 * 排序语义与面板的 sortedEntries 一致：**日期倒序**，日内**图序升序**。
 */
export function buildPhotoSlides(entries: PhotoEntry[]): IPhotoSlide[] {
  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date))
  const out: IPhotoSlide[] = []
  for (const e of sorted) {
    for (let i = 0; i < e.images.length; i++) out.push(slideOf(e, i))
  }
  return out
}

/** buildPhotoSlides 的别名（团队任务书命名） */
export const buildSlides = buildPhotoSlides

/** 筛选条件是否为空（空条件 → 筛选结果等同原数组） */
export function isPhotoFilterEmpty(filter: IPhotoFilter): boolean {
  return (
    !filter.keyword?.trim() &&
    !filter.dateFrom &&
    !filter.dateTo &&
    filter.albumId === undefined &&
    !(filter.tags && filter.tags.length) &&
    !filter.favoriteOnly
  )
}

/**
 * 单条 slide 是否命中筛选条件。
 * - keyword：空格分隔取 AND，匹配 该图说明 / 整条说明 / 标签，大小写不敏感
 * - dateFrom / dateTo：闭区间，按本地日期键比较
 * - albumId：undefined = 不限；null = 仅未分类；字符串 = 精确匹配
 * - tags：AND（须全部命中）
 */
export function matchesPhotoFilter(slide: IPhotoSlide, filter: IPhotoFilter): boolean {
  const keyword = filter.keyword?.trim()
  if (keyword) {
    const haystack = [slide.caption, slide.entryCaption, ...slide.tags].join('\n').toLowerCase()
    const words = keyword.toLowerCase().split(/\s+/).filter(Boolean)
    if (!words.every(w => haystack.includes(w))) return false
  }
  if (filter.dateFrom && slide.date < filter.dateFrom) return false
  if (filter.dateTo && slide.date > filter.dateTo) return false
  if (filter.albumId !== undefined) {
    if (filter.albumId === null) {
      if (slide.albumId) return false
    } else if (slide.albumId !== filter.albumId) {
      return false
    }
  }
  if (filter.tags && filter.tags.length) {
    const owned = new Set(slide.tags)
    if (!filter.tags.every(t => owned.has(t))) return false
  }
  if (filter.favoriteOnly && !slide.favorite) return false
  return true
}

/**
 * 筛选 slide 列表。
 * filter 为空 → **原样返回同一引用**（避免 computed 抖动 / 无谓重渲染）。
 */
export function filterPhotoSlides(slides: IPhotoSlide[], filter: IPhotoFilter): IPhotoSlide[] {
  if (isPhotoFilterEmpty(filter)) return slides
  return slides.filter(s => matchesPhotoFilter(s, filter))
}

/**
 * 条目级筛选：**任一图命中即保留该天**（天级视图只看得到「这天有东西可看」）。
 */
export function filterPhotoEntries(entries: PhotoEntry[], filter: IPhotoFilter): PhotoEntry[] {
  if (isPhotoFilterEmpty(filter)) return entries
  return entries.filter(e => {
    for (let i = 0; i < e.images.length; i++) {
      if (matchesPhotoFilter(slideOf(e, i), filter)) return true
    }
    return false
  })
}

/**
 * 全库标签计数。
 * 排序：count 降序；同数按标签字典序升序。
 */
export function collectPhotoTags(entries: PhotoEntry[]): Array<{ tag: string; count: number }> {
  const counter = new Map<string, number>()
  for (const e of entries) {
    for (const group of e.tags ?? []) {
      // ⚠️ 每图内去重：importJson 绕过了写入入口的去重，脏数据可能带重复标签。
      //    不去重会让同一张图被计多次（count 虚高）。
      for (const t of new Set(group)) {
        if (!t) continue
        counter.set(t, (counter.get(t) ?? 0) + 1)
      }
    }
  }
  return [...counter.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => (b.count - a.count) || a.tag.localeCompare(b.tag))
}

/** collectPhotoTags 的别名（团队任务书命名） */
export const allTags = collectPhotoTags

/**
 * 按标签聚合为组。
 * 组序：命中张数降序，同数按标签字典序；组内 slide 按日期倒序（沿用 buildPhotoSlides 顺序）。
 */
export function buildTagGroups(entries: PhotoEntry[]): Array<{ tag: string; slides: IPhotoSlide[] }> {
  const slides = buildPhotoSlides(entries)
  const groups = new Map<string, IPhotoSlide[]>()
  for (const s of slides) {
    // ⚠️ 每图内去重：同一张图带重复标签时不能在同一组里渲染两次
    for (const t of new Set(s.tags)) {
      if (!t) continue
      const bucket = groups.get(t)
      if (bucket) bucket.push(s)
      else groups.set(t, [s])
    }
  }
  return [...groups.entries()]
    .map(([tag, list]) => ({ tag, slides: list }))
    .sort((a, b) => (b.slides.length - a.slides.length) || a.tag.localeCompare(b.tag))
}

/**
 * 每日一瞬：正序（回望视角，从最早的日子看起），今日排尾。
 * dailyPick 越界 / 未设 → 自动降级到 index 0（派生首图，picked = false）。
 */
export function buildDailyMoments(entries: PhotoEntry[], today: string = getLocalDateKey()): IPhotoDailyMoment[] {
  const withPhotos = entries.filter(e => e.images.length > 0)
  const moments: IPhotoDailyMoment[] = []
  for (const e of withPhotos) {
    const pick = e.dailyPick
    const valid = typeof pick === 'number' && Number.isInteger(pick) && pick >= 0 && pick < e.images.length
    const index = valid ? pick : 0
    moments.push({
      date: e.date,
      index,
      image: e.images[index] ?? '',
      thumb: e.thumbs?.[index] || e.images[index] || '',
      caption: e.captions?.[index] || '',
      picked: valid,
    })
  }
  moments.sort((a, b) => a.date.localeCompare(b.date))
  // 今日排尾（回望到今天为止）
  const ti = moments.findIndex(m => m.date === today)
  if (ti >= 0 && ti !== moments.length - 1) {
    const [todayMoment] = moments.splice(ti, 1)
    moments.push(todayMoment)
  }
  return moments
}

/**
 * 仪式感四态文案（纯函数，可单测）：
 *  - record-now：今日未记（也含「从未记过」→ 温柔引导开始）
 *  - keep-streak：今日已记 + 连续天数
 *  - milestone：连续天数命中里程碑（3/7/14/30/50/100/365）
 *  - silence：长期未记（距上次记录 ≥ PHOTO_SILENCE_DAYS 天）
 */
export function dailyRitualCue(entries: PhotoEntry[], today: string = getLocalDateKey()): IPhotoRitualCue {
  const streak = computePhotoStreak(entries, today)
  const hasToday = entries.some(e => e.date === today && e.images.length > 0)

  if (!hasToday) {
    if (!streak.lastDate) {
      // 从未记录过 → 温柔引导开始（不是「好久没记」）
      return {
        kind: 'record-now',
        icon: '📷',
        title: '今天还没有照片',
        body: '留一张吧，哪怕只是窗外的光。',
      }
    }
    const gap = daysBetween(streak.lastDate, today)
    if (gap >= PHOTO_SILENCE_DAYS) {
      return {
        kind: 'silence',
        icon: '🌙',
        title: '好久没记了',
        body: `已经 ${gap} 天没有照片了，回来看看旧时光？`,
      }
    }
    return {
      kind: 'record-now',
      icon: '📷',
      title: '今天还没有照片',
      body: '留一张吧，哪怕只是窗外的光。',
    }
  }

  const days = streak.current
  if (PHOTO_STREAK_MILESTONES.includes(days)) {
    return {
      kind: 'milestone',
      icon: '🏆',
      title: `连续 ${days} 天`,
      body: `达成 ${days} 天里程碑，这一份坚持值得记一笔。`,
    }
  }
  return {
    kind: 'keep-streak',
    icon: '🔥',
    title: `连续 ${days} 天`,
    body: '保持住，节奏比完美更重要。',
  }
}

/**
 * 幻灯片播放列表。source 决定取哪一路；filter 仅在 source === 'filter' 时生效。
 * 播放顺序严格沿用当前视图顺序（不跨视图拼接，A5）。
 */
export function buildSlideshowPlaylist(
  entries: PhotoEntry[],
  source: TPhotoSlideSource,
  filter?: IPhotoFilter,
): IPhotoSlide[] {
  if (source === 'favorites') {
    return buildPhotoSlides(entries).filter(s => s.favorite)
  }
  if (source === 'daily') {
    const byKey = new Map(buildPhotoSlides(entries).map(s => [s.key, s]))
    const out: IPhotoSlide[] = []
    for (const m of buildDailyMoments(entries)) {
      const s = byKey.get(`${m.date}::${m.image}`)
      if (s) out.push(s)
    }
    return out
  }
  if (source === 'filter') {
    return filterPhotoSlides(buildPhotoSlides(entries), filter ?? {})
  }
  if (source.startsWith('album:')) {
    const albumId = source.slice('album:'.length)
    return buildPhotoSlides(entries).filter(s => s.albumId === albumId)
  }
  return buildPhotoSlides(entries)
}

/** 月分组结果 */
export interface IPhotoMonthGroup {
  /** 月键 YYYY-MM */
  key: string
  /** 展示标签，如「2026 年 9 月」 */
  label: string
  /** 该月的条目（保持传入顺序） */
  entries: PhotoEntry[]
}

/** 月键 → 展示标签 */
function monthLabel(ym: string): string {
  const [y, m] = ym.split('-')
  return `${y} 年 ${Number(m)} 月`
}

/**
 * 按月分组（日期倒序）。
 *
 * 口径说明：月键由**本地**解析日期键得出（不用 new Date('YYYY-MM-DD')，
 * 那会按 UTC 零点解析，在 UTC-5 等负偏移时把 1 号算进上个月）。
 */
export function groupEntriesByMonth(list: PhotoEntry[]): IPhotoMonthGroup[] {
  const byMonth = new Map<string, PhotoEntry[]>()
  for (const e of list) {
    const ym = getLocalMonthKey(localDateOf(e.date))
    if (!ym) continue
    const bucket = byMonth.get(ym)
    if (bucket) bucket.push(e)
    else byMonth.set(ym, [e])
  }
  return [...byMonth.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([key, entries]) => ({ key, label: monthLabel(key), entries }))
}

/** 保留给外部复用的日期键补零工具（避免各处各写一份） */
export function photoMonthKey(dateKey: string): string {
  const [y, m] = dateKey.split('-').map(Number)
  if (!y || !m) return ''
  return `${y}-${pad2(m)}`
}

// ============================================================
// P3 · 多维统计（市面拓展波 · 用户 2026-10-23 拍板）
// ------------------------------------------------------------
// 对标 Day One「年度回顾 / Insights」、Google Photos「搜索维度」：
//  按张（总览）· 按天 · 按月 · 按年 · 自定义时间段（这个礼拜 / 这一年 / 近 3 个月…）。
// 设计约束同本文件其它纯函数：只吃 PhotoEntry[]、本地日历键切分、禁 UTC ISO 切日。
// ============================================================

/** 总览统计（对应统计视图顶部的指标卡） */
export interface IPhotoStatsTotals {
  /** 总张数 */
  totalPhotos: number
  /** 有照片的天数 */
  totalDays: number
  /** 最早 / 最晚有照日期（无照片则 null） */
  firstDate: string | null
  lastDate: string | null
  /** 最忙那一天（张数最多；并列取日期最新） */
  busiest: { date: string; count: number } | null
  /** 日均张数（有照日平均，保留 1 位小数） */
  avgPerDay: number
}

/** 时间桶（日 / 月 / 年通用） */
export interface IPhotoStatsBucket {
  /** 桶键：日 YYYY-MM-DD / 月 YYYY-MM / 年 YYYY */
  key: string
  /** 展示标签，如「10 月 22 日」「2026 年 9 月」「2026 年」 */
  label: string
  /** 该桶张数 */
  count: number
  /** 该桶内有照天数（月 / 年桶；日桶恒等于 count>0 ? 1 : 0，省略） */
  days?: number
}

/** 自定义时间段聚合结果 */
export interface IPhotoRangeStats {
  from: string
  to: string
  /** 区间张数 */
  count: number
  /** 区间自然天数（含起止两端） */
  spanDays: number
  /** 区间内有照天数 */
  activeDays: number
  /** 有照日均（保留 1 位小数；无照日为 0） */
  avgPerActiveDay: number
}

/** 统计区间预设 */
export type TPhotoRangePreset = 'this-week' | 'this-month' | 'this-year' | 'last-3-months' | 'all'

/** 预设区间 → 起止日期键 + 展示名（today 可注入便于单测） */
export function resolvePhotoRangePreset(
  preset: TPhotoRangePreset,
  entries: PhotoEntry[],
  today: string = getLocalDateKey(),
): { from: string; to: string; label: string } {
  const to = today
  const t = localDateOf(today)
  if (preset === 'this-week') {
    // 与热力图同一口径：周日为一周起点
    const start = new Date(t)
    start.setDate(start.getDate() - start.getDay())
    return { from: getLocalDateKey(start), to, label: '这个礼拜' }
  }
  if (preset === 'this-month') {
    const start = new Date(t.getFullYear(), t.getMonth(), 1)
    return { from: getLocalDateKey(start), to, label: '这个月' }
  }
  if (preset === 'this-year') {
    const start = new Date(t.getFullYear(), 0, 1)
    return { from: getLocalDateKey(start), to, label: '这一年' }
  }
  if (preset === 'last-3-months') {
    const start = new Date(t.getFullYear(), t.getMonth() - 2, 1)
    return { from: getLocalDateKey(start), to, label: '近 3 个月' }
  }
  // all：取库内首末有照日；空库退化为今天
  const idx = indexByDate(entries)
  const days = [...idx.keys()].sort()
  return { from: days[0] ?? today, to: days[days.length - 1] ?? today, label: '全部' }
}

/** 总览统计：总张数 / 有照天数 / 首末日期 / 最忙一天 / 有照日均 */
export function photoStatsTotals(
  entries: PhotoEntry[],
  _today: string = getLocalDateKey(),
): IPhotoStatsTotals {
  const idx = indexByDate(entries)
  const days = [...idx.keys()].sort()
  const totalPhotos = [...idx.values()].reduce((s, v) => s + v.count, 0)
  let busiest: { date: string; count: number } | null = null
  for (const d of days) {
    const count = idx.get(d)!.count
    if (!busiest || count > busiest.count) busiest = { date: d, count }
  }
  return {
    totalPhotos,
    totalDays: days.length,
    firstDate: days[0] ?? null,
    lastDate: days[days.length - 1] ?? null,
    busiest,
    avgPerDay: days.length ? Math.round((totalPhotos / days.length) * 10) / 10 : 0,
  }
}

/**
 * 按天统计（闭区间 [from, to]，逐日连续填充，无照日 count = 0）。
 * from/to **显式传入时尊重边界**（哪怕区间内全无照也如实铺空柱，不夹取到旧数据）；
 * 省略时取库内首末有照日；空库返回空数组。
 */
export function countPhotosByDay(
  entries: PhotoEntry[],
  from?: string,
  to?: string,
): IPhotoStatsBucket[] {
  const idx = indexByDate(entries)
  const days = [...idx.keys()].sort()
  if (!days.length) return []
  const start = from ?? days[0]
  const end = to ?? days[days.length - 1]
  if (start > end) return []
  const out: IPhotoStatsBucket[] = []
  let cursor = start
  // 上限保护：区间异常巨大时最多铺 3660 天（约 10 年），防呆
  for (let guard = 0; guard < 3660; guard++) {
    const count = idx.get(cursor)?.count ?? 0
    const [, m, d] = cursor.split('-')
    out.push({ key: cursor, label: `${Number(m)} 月 ${Number(d)} 日`, count })
    if (cursor >= end) break
    cursor = addDays(cursor, 1)
  }
  return out
}

/** 按月统计：最近 months 个月（默认 12），逐月连续填充，无照月 count = 0 */
export function countPhotosByMonth(
  entries: PhotoEntry[],
  months = 12,
  today: string = getLocalDateKey(),
): IPhotoStatsBucket[] {
  const idx = indexByDate(entries)
  const t = localDateOf(today)
  const out: IPhotoStatsBucket[] = []
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(t.getFullYear(), t.getMonth() - i, 1)
    const ym = getLocalMonthKey(d) || ''
    if (!ym) continue
    let count = 0
    let activeDays = 0
    for (const [key, v] of idx) {
      if (key.slice(0, 7) === ym) {
        count += v.count
        activeDays += 1
      }
    }
    const [y, m] = ym.split('-')
    out.push({ key: ym, label: `${y} 年 ${Number(m)} 月`, count, days: activeDays })
  }
  return out
}

/** 按年统计：从最早有照年到今天所在年，逐年连续填充 */
export function countPhotosByYear(
  entries: PhotoEntry[],
  today: string = getLocalDateKey(),
): IPhotoStatsBucket[] {
  const idx = indexByDate(entries)
  const days = [...idx.keys()].sort()
  if (!days.length) return []
  const firstYear = Number(days[0].slice(0, 4))
  const lastYear = Number(today.slice(0, 4))
  const out: IPhotoStatsBucket[] = []
  for (let y = firstYear; y <= lastYear; y++) {
    const ys = String(y)
    let count = 0
    let activeDays = 0
    for (const [key, v] of idx) {
      if (key.slice(0, 4) === ys) {
        count += v.count
        activeDays += 1
      }
    }
    out.push({ key: ys, label: `${ys} 年`, count, days: activeDays })
  }
  return out
}

/** 自定义时间段聚合（闭区间 [from, to]） */
export function countPhotosInRange(
  entries: PhotoEntry[],
  from: string,
  to: string,
): IPhotoRangeStats {
  const idx = indexByDate(entries)
  let count = 0
  let activeDays = 0
  for (const [key, v] of idx) {
    if (key >= from && key <= to) {
      count += v.count
      activeDays += 1
    }
  }
  const spanDays = daysBetween(from, to) + 1
  return {
    from,
    to,
    count,
    spanDays: Math.max(0, spanDays),
    activeDays,
    avgPerActiveDay: activeDays ? Math.round((count / activeDays) * 10) / 10 : 0,
  }
}

// ============================================================
// T06-2 · 重复照片清理（纯函数层）
// ------------------------------------------------------------
// 内容指纹 = images[i] 原样字符串严格相等（同一 dataURL ⇒ 同一张图）。
// 扫描顺序 = entries 传入顺序 × 日内 index 顺序；每组保留**第一个命中**为 keep，
// 其余进 dupes。只输出 count >= 2 的组；组间顺序 = keep 首次出现的扫描顺序。
// dupes 按 (date 升序, index 升序) 排 —— purgeDuplicates 依赖此顺序做同日**降序**删除
// （删大下标不影响小下标位置；升序会因索引左移错位删错图）。
// ============================================================

/** 重复组内的一张照片（当前库内快照索引） */
export interface IPhotoDuplicateHit {
  /** 归属日期 YYYY-MM-DD */
  date: string
  /** 当前库内快照索引（该图在当日 images 中的下标） */
  index: number
  /** 缩略图 dataURL（缺失时回退到展示图） */
  thumb: string
  /** 该图独立说明（无则为空串） */
  caption: string
  /** 是否被收藏（favorites?.[index] === true） */
  favorite: boolean
  /** 是否带编辑态（edits?.[index] != null） */
  edited: boolean
}

/** 一组内容相同的照片（同 dataURL） */
export interface IPhotoDuplicateGroup {
  /** 组代表 dataURL（内容指纹，= keep 的 image） */
  image: string
  /** 组内总张数（>= 2） */
  count: number
  /** 建议保留：扫描序首张（库内最靠前） */
  keep: IPhotoDuplicateHit
  /** 其余副本，按 (date 升序, index 升序) 排列 */
  dupes: IPhotoDuplicateHit[]
}

/** dupes 统一排序口径：(date 字典序升序, index 升序) */
function sortHits(hits: IPhotoDuplicateHit[]): IPhotoDuplicateHit[] {
  return [...hits].sort((a, b) => a.date.localeCompare(b.date) || a.index - b.index)
}

/**
 * 找出库内内容重复的照片组（T06-2）。
 *
 * - 内容指纹 = `entry.images[i]` 原样字符串严格相等；空字符串跳过（非真实照片）
 * - 扫描顺序 = entries 传入顺序 × entry 内 index 顺序；每组第一个命中为 keep
 * - 只输出 count >= 2 的组；组间顺序 = keep 首次出现的扫描顺序
 * - dupes 按 (date 升序, index 升序) 排（purgeDuplicates 同日降序删除的前提）
 */
export function findDuplicatePhotos(entries: PhotoEntry[]): IPhotoDuplicateGroup[] {
  const byImage = new Map<string, IPhotoDuplicateGroup>()
  const scanOrder: IPhotoDuplicateGroup[] = []
  for (const entry of entries) {
    for (let i = 0; i < entry.images.length; i++) {
      const image = entry.images[i]
      if (!image) continue
      const hit: IPhotoDuplicateHit = {
        date: entry.date,
        index: i,
        thumb: entry.thumbs?.[i] || image,
        caption: entry.captions?.[i] || '',
        favorite: entry.favorites?.[i] === true,
        edited: entry.edits?.[i] != null,
      }
      const group = byImage.get(image)
      if (!group) {
        const fresh: IPhotoDuplicateGroup = { image, count: 1, keep: hit, dupes: [] }
        byImage.set(image, fresh)
        scanOrder.push(fresh)
      } else {
        group.dupes.push(hit)
        group.count += 1
      }
    }
  }
  // 只保留 count >= 2 的组（scanOrder 即 keep 首次出现的扫描顺序，filter 不破坏它）
  return scanOrder
    .filter(g => g.count >= 2)
    .map(g => ({ ...g, dupes: sortHits(g.dupes) }))
}

// ============================================================
// T06-3 · 存储用量管理（纯函数层）
// ------------------------------------------------------------
// 口径与 canWrite / PHOTO_SOFT_LIMIT_CHARS 完全一致：**字符数**。
//   - localStorage 后端：heartflow:storage 单键全量序列化落盘，
//     dataURL 全 ASCII ⇒ 字符数 = 字节数，字符数即存储占用
//   - 文件后端（Tauri 桌面）：无 5MB 上限，本模块仅展示实测值、不拦截写入
// 分档阈值（预算默认 = PHOTO_SOFT_LIMIT_CHARS / 1e6 MB，用户可调）：
//   >=100% 已超预算 / >=85% 即将写满 / >=60% 接近上限 / 其余安全
// ============================================================

/** UTF-8 字节长度。AES-GCM 加密按字节计密文，而 JS 字符串 .length 是 UTF-16 码元数；
 *  中文等码点 >1 字节 ⇒ 字符数 ≠ 字节数。容量投影必须对齐字节（P3-1）。 */
export function utf8Len(s: string): number {
  return new TextEncoder().encode(s).length
}

/** 照片日记存储占用分项。Chars = JS 字符数（展示/守恒断言用）；Bytes = UTF-8 字节数（加密态密文投影用）。 */
export interface IPhotoUsageBreakdown {
  /** 所有 entry.images 非空串 length 之和 */
  imagesChars: number
  /** 所有 entry.thumbs 非空串 length 之和 */
  thumbsChars: number
  /** totalChars - imagesChars - thumbsChars（JSON 结构/captions/tags/edits/date/id 等） */
  metaChars: number
  /** JSON.stringify(entries).length（与 canWrite 的字符口径一致） */
  totalChars: number
  /** 各项的 UTF-8 字节镜像：imagesBytes/thumbsBytes/metaBytes/totalBytes */
  imagesBytes: number
  thumbsBytes: number
  metaBytes: number
  totalBytes: number
}

/**
 * 实测照片日记的存储占用分项（T06-3）。
 *
 * - imagesChars / thumbsChars：逐 entry 累加**非空串** length（空串是占位符，不是照片）
 * - totalChars：直接 JSON.stringify 全量 entries，与写入预检 canWrite 同一把尺子；
 *   空库特化为 0（否则 '[]' 的 2 字符会让「还没有照片数据」空态永远不触发）
 * - metaChars：差额（JSON 结构字段 + 说明/标签/编辑态等），Math.max 防负值
 */
export function photoDiaryUsage(entries: PhotoEntry[]): IPhotoUsageBreakdown {
  let imagesChars = 0
  let thumbsChars = 0
  let imagesBytes = 0
  let thumbsBytes = 0
  for (const e of entries) {
    for (const img of e.images ?? []) if (img) { imagesChars += img.length; imagesBytes += utf8Len(img) }
    for (const th of e.thumbs ?? []) if (th) { thumbsChars += th.length; thumbsBytes += utf8Len(th) }
  }
  const totalChars = entries.length ? JSON.stringify(entries).length : 0
  const totalBytes = entries.length ? utf8Len(JSON.stringify(entries)) : 0
  return {
    imagesChars,
    thumbsChars,
    metaChars: Math.max(0, totalChars - imagesChars - thumbsChars),
    totalChars,
    imagesBytes,
    thumbsBytes,
    metaBytes: Math.max(0, totalBytes - imagesBytes - thumbsBytes),
    totalBytes,
  }
}

/** 用量分档 */
export type TPhotoUsageLevel = 'safe' | 'notice' | 'warning' | 'critical'

/**
 * 用量分档（T06-3）。
 * budgetChars <= 0（预算被清 0 / 未设）⇒ 'critical'：宁可误报，不可静默写满。
 */
export function photoUsageLevel(usedChars: number, budgetChars: number): TPhotoUsageLevel {
  if (budgetChars <= 0) return 'critical'
  const pct = usedChars / budgetChars
  if (pct >= 1) return 'critical'
  if (pct >= 0.85) return 'warning'
  if (pct >= 0.6) return 'notice'
  return 'safe'
}

/** 人类可读容量（1024 进制）：>=1MB ⇒ 'X.X MB'；>=1KB ⇒ 'X KB'；否则 'X B' */
export function formatPhotoBytes(chars: number): string {
  if (chars >= 1_048_576) return `${(chars / 1_048_576).toFixed(1)} MB`
  if (chars >= 1024) return `${Math.round(chars / 1024)} KB`
  return `${Math.max(0, Math.round(chars))} B`
}

// ============================================================
// T06-4 · 照片详情页（图片元数据：格式 / 体积）
// ------------------------------------------------------------
// 尺寸（宽×高）需运行时解码 DOM，不放纯函数；此处只解析 dataURL 可静态提取的字段。
// ============================================================

/** 由 dataURL 静态解析出的图片元数据 */
export interface IPhotoImageMeta {
  /** 格式：PNG / JPEG / WEBP / GIF / BMP / UNKNOWN */
  format: string
  /** 解码后字节数（base64 还原并扣除 padding） */
  bytes: number
}

/**
 * 从 dataURL 解析格式与体积（T06-4）。
 * - 格式：取 `data:image/<fmt>;base64` 的 fmt 转大写
 * - 体积：base64 段长度 × 3/4 − 末尾 '=' 个数（标准 base64 还原）
 * - 非 dataURL / 解析失败 ⇒ format 'UNKNOWN'、bytes 退回原始串长度
 */
export function parseDataUrlMeta(dataUrl: string): IPhotoImageMeta {
  const m = /^data:image\/(\w+);base64,(.*)$/s.exec(dataUrl)
  if (!m) return { format: 'UNKNOWN', bytes: dataUrl.length }
  const b64 = m[2]
  const pad = (b64.match(/=+$/) || [''])[0].length
  const bytes = Math.max(0, Math.floor((b64.length * 3) / 4) - pad)
  return { format: m[1].toUpperCase(), bytes }
}

// ============================================================
// 照片智能叙事合集 · 只读聚合（纯函数）
// ------------------------------------------------------------
// 把照片房里散落的四套已有派生能力——那年今日 / 年度精选 /
// 事件分组 / 旅行相册——收成一屏可浏览的叙事卡片。
// 铁律：
//   1. 不写新算法：四类分组全部调用既有纯函数，本文件只做归一；
//   2. 不读 storage、不写 KV：开关由调用方读取后显式传入；
//   3. 不复制图片：卡片只持有原 PhotoEntry 引用与封面 dataURL；
//   4. 空数据不臆造卡片，每类独立判空。
// ============================================================

import { getLocalDateKey } from '../../utils/time'
import type { PhotoEntry } from './photo-diary'
import type { PhotoPlaceLike } from './photo-location'
import { findPhotosOnThisDay } from './photo-diary-analytics'
import { buildYearReview, type YearReviewEntry, DEFAULT_YEAR_REVIEW_WEIGHTS } from './photo-year-review'
import { groupPhotoEvents } from './photo-events'
import { groupTravelAlbums } from './photo-travel'

export type PhotoStoryKind = 'on-this-day' | 'year' | 'event' | 'travel'

/** 一屏叙事卡片的统一形状；entries 供宿主直接放映，不再二次查库 */
export interface PhotoStoryCard {
  /** 稳定 key：`${kind}:${来源 key}`，与来源分组同源 */
  key: string
  kind: PhotoStoryKind
  /** 角标短文案，如「那年今日」「年度精选」 */
  label: string
  title: string
  subtitle: string
  /** 照片张数（按图计，非按天计） */
  count: number
  /** 时间跨度文案，如「2024-03-12 ~ 03-15」 */
  span: string
  /** 封面缩略图 dataURL；无图为 ''（UI 走占位） */
  cover: string
  /** 点击可放映的原条目引用（不复制本体） */
  entries: PhotoEntry[]
}

export interface PhotoStoryCollectionOptions {
  /** 今天，默认取本地日历日；用于「那年今日」与年度守卫 */
  today?: string
  /** 地点表，供事件 / 旅行分组读数；缺省为空，分组退化为纯日期/标签 */
  places?: readonly PhotoPlaceLike[]
  /** 回顾年份，默认取 today 的年份 */
  year?: number
  /** 每类最多出几张卡，默认 4；年度卡内部精选天数也用它 */
  maxPerKind?: number
  /** 四类开关，由调用方读各自 KV 后传入；未传视作开启 */
  enabled?: Partial<Record<PhotoStoryKind, boolean>>
}

function countPhotos(entries: readonly PhotoEntry[]): number {
  return entries.reduce((n, e) => n + (Array.isArray(e.images) ? e.images.length : 0), 0)
}

function coverOf(entry: PhotoEntry | undefined): string {
  if (!entry) return ''
  return entry.thumbs?.find(Boolean) || entry.images?.find(Boolean) || ''
}

function spanOf(from: string, to: string): string {
  if (!from) return ''
  if (!to || from === to) return from
  const sameYear = from.slice(0, 4) === to.slice(0, 4)
  return sameYear ? `${from} ~ ${to.slice(5)}` : `${from} ~ ${to}`
}

/** 年度回顾只依赖最小结构，此处从 PhotoEntry 投影，不改原条目 */
function toYearEntry(entry: PhotoEntry): YearReviewEntry {
  return {
    date: entry.date,
    images: entry.images ?? [],
    favorites: Array.isArray(entry.favorites) ? entry.favorites : undefined,
    event: typeof entry.caption === 'string' && entry.caption.trim() ? entry.caption : undefined,
    locationName: typeof entry.locationName === 'string' ? entry.locationName : undefined,
    locationId: typeof entry.locationId === 'string' ? entry.locationId : undefined,
  }
}

/**
 * 聚合四类叙事卡片。
 * 顺序固定：那年今日 → 年度精选 → 事件 → 旅行（各内部沿用来源排序）。
 */
export function buildPhotoStoryCollection(
  entries: readonly PhotoEntry[],
  options: PhotoStoryCollectionOptions = {},
): PhotoStoryCard[] {
  const source = Array.isArray(entries) ? [...entries] : []
  if (!source.length) return []

  const today = options.today || getLocalDateKey()
  const places = options.places ? [...options.places] : []
  const max = Number.isInteger(options.maxPerKind) && (options.maxPerKind as number) > 0
    ? options.maxPerKind as number
    : 4
  const enabled = options.enabled ?? {}
  const cards: PhotoStoryCard[] = []

  // 1) 那年今日：按 yearsAgo 升序（最近的年份在前），不依赖任何开关
  if (enabled['on-this-day'] !== false) {
    const onDay = findPhotosOnThisDay(source, today)
    if (onDay.length) {
      const picked = onDay.slice(0, max).map(x => x.entry)
      const latest = onDay[0]
      cards.push({
        key: `on-this-day:${today}`,
        kind: 'on-this-day',
        label: '那年今日',
        title: `${latest.yearsAgo} 年前的今天`,
        subtitle: picked.length > 1 ? `翻到 ${picked.length} 段同一天` : '同一天，不同年',
        count: countPhotos(picked),
        span: picked.map(e => e.date).sort()[0],
        cover: coverOf(picked[0]),
        entries: picked,
      })
    }
  }

  // 2) 年度精选：复用 buildYearReview 的评分与 topN 截断
  if (enabled.year !== false) {
    const year = Number.isInteger(options.year) ? options.year as number : Number(today.slice(0, 4))
    const yearEntries = source.filter(e => typeof e.date === 'string' && e.date.startsWith(`${year}-`))
    if (yearEntries.length) {
      const review = buildYearReview(yearEntries.map(toYearEntry), {
        year,
        topN: max,
        weights: DEFAULT_YEAR_REVIEW_WEIGHTS,
        today,
      })
      const dates = new Set(review.scores.map(s => s.date))
      const picked = yearEntries.filter(e => dates.has(e.date))
      if (picked.length) {
        cards.push({
          key: `year:${year}`,
          kind: 'year',
          label: '年度精选',
          title: `${year} · 这一年的高光`,
          subtitle: `${review.scores.length} 天值得回看 · 共 ${review.totalPhotos} 张`,
          count: countPhotos(picked),
          span: `${year}`,
          cover: coverOf(picked[0]),
          entries: picked,
        })
      }
    }
  }

  // 3) 事件：来源按日期升序，取最近 max 个再倒序（新的在前）
  if (enabled.event !== false) {
    const events = groupPhotoEvents(source, places).slice(-max).reverse()
    for (const ev of events) {
      const picked = ev.entries.slice()
      cards.push({
        key: `event:${ev.key}`,
        kind: 'event',
        label: '事件',
        title: ev.name,
        subtitle: ev.reason,
        count: ev.photoCount,
        span: spanOf(ev.startDate, ev.endDate),
        cover: ev.cover?.thumb || coverOf(picked[0]),
        entries: picked,
      })
    }
  }

  // 4) 旅行：来源已按最近到访倒序
  if (enabled.travel !== false) {
    const albums = groupTravelAlbums(source, places).slice(0, max)
    for (const al of albums) {
      const picked = al.entries.slice()
      cards.push({
        key: `travel:${al.key}`,
        kind: 'travel',
        label: '旅行',
        title: al.name,
        subtitle: al.city || '本地足迹',
        count: al.photoCount,
        span: al.latestDate,
        cover: al.cover?.thumb || coverOf(picked[0]),
        entries: picked,
      })
    }
  }

  return cards
}

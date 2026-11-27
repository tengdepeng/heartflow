// ============================================================
// 今日回顾卡 · 纯函数层（T5-6）
// ------------------------------------------------------------
// 零新存储、零网络：只读聚合「那年今日照片 + 常用片段 + 手札」，
// 用本地日期键做确定性哈希抽样（同日恒定、跨天轮换，禁 Math.random）。
// ============================================================

import type { PhotoOnThisDayItem } from './photo-diary-analytics'
import type { Snippet } from '../output/clipboard'
import type { AnchorJournal } from './anchor-journal'

/** 今日回顾卡（字段全缺省 = 优雅降级，不造假内容） */
export interface IDailyReviewCard {
  /** 本地日期键 YYYY-MM-DD */
  dateKey: string
  photo?: { date: string; thumb: string; caption: string }
  snippet?: string
  journal?: string
}

/**
 * 确定性哈希：字符码累加（稳定简单，R8 一次性定稿）。
 * ⚠️ 不得后续改动算法，否则跨版本同日回顾会变，破坏「确定性」承诺。
 */
export function reviewHash(key: string): number {
  let h = 0
  for (let i = 0; i < key.length; i++) h += key.charCodeAt(i)
  return h
}

/**
 * 构造今日回顾卡。
 * - 照片：findPhotosOnThisDay 已按年升序，用 hash(today) % len 抽一条
 * - 片段：hash(today + '#s') % len；手札：hash(today + '#j') % len
 * - 任一类无数据 ⇒ 对应字段缺省，卡片只展示实际存在的内容
 */
export function buildDailyReview(args: {
  photos: PhotoOnThisDayItem[]
  snippets: Snippet[]
  journals: AnchorJournal[]
  today: string
}): IDailyReviewCard {
  const pick = <T>(list: readonly T[], salt: string): T | undefined => {
    if (!list.length) return undefined
    return list[reviewHash(args.today + salt) % list.length]
  }

  const card: IDailyReviewCard = { dateKey: args.today }

  const photo = pick(args.photos, '')
  if (photo) {
    const idx = photo.entry.thumbs.findIndex((t, i) => !!t && i < photo.entry.images.length)
    const thumb = idx >= 0
      ? photo.entry.thumbs[idx]
      : (photo.entry.images[0] || '')
    const caption = photo.entry.captions?.[idx >= 0 ? idx : 0] || ''
    card.photo = { date: photo.date, thumb, caption }
  }

  const snippet = pick(args.snippets, '#s')
  if (snippet) card.snippet = snippet.content

  const journal = pick(args.journals, '#j')
  if (journal) card.journal = journal.content

  return card
}

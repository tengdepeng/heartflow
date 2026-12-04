// ============================================================
// E3 · 年度精选 / 年度一页（纯函数层，零 DOM / 零 KV / 零 IO）
// ------------------------------------------------------------
// 三维加权 + 可解释：收藏数、连续记录段长度、事件/地点密度。
// 理由与分数来自同一批输入，不另造数据；同输入同输出，同分按日期字典序。
// 连续段判定在本模块内以最小确定算法实现（Date.UTC 日序号，跨夏令时不偏 1），
// 与 analytics.ts 的 computePhotoStreak 语义一致，但不引入其运行时依赖，
// 避免「年度聚合 → 通用 analytics → 数据层」形成反向边。
// ============================================================

/** 三维权重（收藏 / 连续 / 密度），默认 3/2/1 */
export interface YearReviewWeights {
  favorite: number
  streak: number
  density: number
}

export const DEFAULT_YEAR_REVIEW_WEIGHTS: YearReviewWeights = { favorite: 3, streak: 2, density: 1 } as const
export const YEAR_REVIEW_LIMITS = {
  minWeight: 0,
  maxWeight: 10,
  defaultTopN: 10,
  minTopN: 1,
  maxTopN: 50,
  /** 连续段计分上限，避免长连击淹没其它维度（量纲微调，默认 2×7=14） */
  streakScoreCap: 7,
} as const

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const MS_PER_DAY = 86_400_000

/** E3 只依赖最小结构，不 import photo-diary.ts（运行时零依赖） */
export interface YearReviewEntry {
  date: string
  images: readonly unknown[]
  favorites?: readonly boolean[]
  event?: string
  events?: readonly string[]
  locationName?: string
  locationId?: string
}

export interface BuildYearReviewOptions {
  year: number
  weights?: Partial<YearReviewWeights>
  topN?: number
  /** 可选：检索索引里的事件名按日期注入（只读） */
  eventsByDate?: Readonly<Record<string, readonly string[]>>
  /** 可选：未来年份守卫（传 todayKey） */
  today?: string
}

/** 单日得分与可解释理由（字段与 reasons 同源） */
export interface YearReviewScore {
  date: string
  score: number
  reasons: string[]
  favoriteCount: number
  streakLen: number
  eventCount: number
  locationCount: number
  photoCount: number
}

export interface YearReviewResult {
  year: number
  scores: YearReviewScore[]
  weights: YearReviewWeights
  topN: number
  totalPhotos: number
  totalDays: number
  totalFavorites: number
}

function clamp(raw: unknown, lo: number, hi: number, fallback: number): number {
  const v = typeof raw === 'number' ? raw : Number(raw)
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback
}
const r2 = (n: number): number => Math.round(n * 100) / 100

/** 权重只认 number；null/字符串/NaN 一律回落默认值（不让 Number(null)=0 误伤） */
function weightOf(raw: unknown, fallback: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback
  return Math.min(YEAR_REVIEW_LIMITS.maxWeight, Math.max(YEAR_REVIEW_LIMITS.minWeight, raw))
}

/** fail-soft：逐维限幅 0~10、非法回落默认值；不修改入参 */
export function normalizeYearReviewWeights(raw: unknown): YearReviewWeights {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_YEAR_REVIEW_WEIGHTS }
  const w = raw as Partial<YearReviewWeights>
  return {
    favorite: weightOf(w.favorite, DEFAULT_YEAR_REVIEW_WEIGHTS.favorite),
    streak: weightOf(w.streak, DEFAULT_YEAR_REVIEW_WEIGHTS.streak),
    density: weightOf(w.density, DEFAULT_YEAR_REVIEW_WEIGHTS.density),
  }
}

function dayNumber(date: string): number {
  if (!DATE_RE.test(date)) return NaN
  const y = Number(date.slice(0, 4))
  const m = Number(date.slice(5, 7))
  const d = Number(date.slice(8, 10))
  if (m < 1 || m > 12 || d < 1 || d > 31) return NaN
  const ms = Date.UTC(y, m - 1, d)
  const utc = new Date(ms)
  if (utc.getUTCFullYear() !== y || utc.getUTCMonth() !== m - 1 || utc.getUTCDate() !== d) return NaN
  return ms / MS_PER_DAY
}

/** 有图的日期按连续日聚段，返回 date → 该段长度（含自身） */
function streakLengths(dates: readonly string[]): Map<string, number> {
  const nums = dates.map(d => ({ date: d, n: dayNumber(d) })).filter(x => Number.isFinite(x.n))
    .sort((a, b) => a.n - b.n || a.date.localeCompare(b.date))
  const segments: string[][] = []
  let current: string[] = []
  let prev = NaN
  for (const x of nums) {
    if (Number.isFinite(prev) && x.n === prev + 1) current.push(x.date)
    else {
      if (current.length) segments.push(current)
      current = [x.date]
    }
    prev = x.n
  }
  if (current.length) segments.push(current)
  // 段内每个日期都拿到「整段长度」，而不是自身的排列序号（1,2,3…）
  const out = new Map<string, number>()
  for (const segment of segments) {
    for (const date of segment) out.set(date, segment.length)
  }
  return out
}

function uniqueWords(words: readonly (string | undefined)[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const w of words) {
    if (typeof w !== 'string') continue
    const t = w.trim()
    if (!t || seen.has(t.toLowerCase())) continue
    seen.add(t.toLowerCase())
    out.push(t)
  }
  return out
}

/**
 * 年度精选：按日期聚合 → 三维打分 → 降序取 Top-N。
 * - 空年份 / 未来年份（today 提供时）→ scores=[]，统计全 0；
 * - 同分按日期字典序升序，稳定且与输入顺序无关；
 * - 收藏数 = 当日 true 的 favorites 数；连续段长度 = 含该日的最大连续有图日数；
 * - 密度 = 当日去重事件数 + 去重地点标记数（地点名或地点 id 任一存在即计 1）。
 */
export function buildYearReview(
  entries: readonly YearReviewEntry[],
  opts: BuildYearReviewOptions,
): YearReviewResult {
  const year = Number.isInteger(opts?.year) ? opts.year : 0
  const weights = normalizeYearReviewWeights(opts?.weights)
  const topN = clamp(opts?.topN, YEAR_REVIEW_LIMITS.minTopN, YEAR_REVIEW_LIMITS.maxTopN, YEAR_REVIEW_LIMITS.defaultTopN)
  const empty = (): YearReviewResult => ({
    year, scores: [], weights, topN, totalPhotos: 0, totalDays: 0, totalFavorites: 0,
  })
  if (!year) return empty()
  if (typeof opts?.today === 'string' && DATE_RE.test(opts.today) && year > Number(opts.today.slice(0, 4))) return empty()
  if (!Array.isArray(entries)) return empty()

  const prefix = String(year) + '-'
  interface DayAggregate {
    photos: number
    favorites: number
    events: string[]
    locations: string[]
  }
  const byDate = new Map<string, DayAggregate>()
  for (const entry of entries) {
    if (!entry || typeof entry.date !== 'string' || !entry.date.startsWith(prefix)) continue
    let agg = byDate.get(entry.date)
    if (!agg) {
      agg = { photos: 0, favorites: 0, events: [], locations: [] }
      byDate.set(entry.date, agg)
    }
    agg.photos += Array.isArray(entry.images) ? entry.images.length : 0
    const favs = Array.isArray(entry.favorites) ? entry.favorites : []
    for (let i = 0; i < favs.length; i++) if (favs[i] === true) agg.favorites += 1
    agg.events.push(entry.event ?? '', ...(Array.isArray(entry.events) ? entry.events : []))
    // 地点是一个「信号」而非两个字段：同一条优先用可读地点名，否则用地点 id。
    // 否则「东京」+「p_tokyo」会被算成 2 个地点，量纲失真。
    agg.locations.push(entry.locationName || entry.locationId || '')
  }
  const externalEvents = opts?.eventsByDate ?? {}
  const withPhotos = [...byDate.entries()].filter(([, a]) => a.photos > 0).map(([date]) => date)
  const streaks = streakLengths(withPhotos)

  const scores: YearReviewScore[] = []
  let totalPhotos = 0
  let totalFavorites = 0
  for (const [date, a] of byDate) {
    if (a.photos <= 0) continue
    const events = uniqueWords([...a.events, ...(externalEvents[date] ?? [])])
    const locations = uniqueWords(a.locations)
    const streakLen = streaks.get(date) ?? 1
    const favoriteScore = a.favorites * weights.favorite
    const streakScore = Math.min(streakLen, YEAR_REVIEW_LIMITS.streakScoreCap) * weights.streak
    const densityScore = (events.length + locations.length) * weights.density
    const reasons: string[] = []
    if (a.favorites > 0) reasons.push(`${a.favorites} 张收藏`)
    if (streakLen > 1) reasons.push(`连续 ${streakLen} 天`)
    if (events.length) reasons.push(`${events.length} 个事件`)
    if (locations.length) reasons.push(`${locations.length} 个地点`)
    scores.push({
      date,
      score: r2(favoriteScore + streakScore + densityScore),
      reasons,
      favoriteCount: a.favorites,
      streakLen,
      eventCount: events.length,
      locationCount: locations.length,
      photoCount: a.photos,
    })
    totalPhotos += a.photos
    totalFavorites += a.favorites
  }
  scores.sort((a, b) => b.score - a.score || a.date.localeCompare(b.date))
  return {
    year,
    scores: scores.slice(0, topN),
    weights,
    topN,
    totalPhotos,
    totalDays: scores.length,
    totalFavorites,
  }
}

/** 年度结果 → E2 StorySlide[]（封面 + 每条目一页；理由直接作字幕） */
export function buildYearStorySlides(
  result: YearReviewResult,
  entries: readonly YearReviewEntry[],
): Array<{ image: string; caption: string; date: string; duration: number }> {
  if (!result.scores.length) return []
  const imageByDate = new Map<string, string>()
  for (const e of entries ?? []) {
    if (!e || typeof e.date !== 'string' || imageByDate.has(e.date)) continue
    const first = Array.isArray(e.images) ? e.images[0] : undefined
    if (typeof first === 'string' && first.startsWith('data:image/')) imageByDate.set(e.date, first)
  }
  const out: Array<{ image: string; caption: string; date: string; duration: number }> = []
  const coverDate = result.scores[0].date
  const cover = imageByDate.get(coverDate)
  if (cover) {
    out.push({
      image: cover,
      caption: `${result.year} 年度回顾 · ${result.scores.length} 个精选日 · ${result.totalPhotos} 张照片 · ${result.totalFavorites} 张收藏`,
      date: String(result.year),
      duration: 4,
    })
  }
  for (const s of result.scores) {
    const image = imageByDate.get(s.date)
    if (!image) continue
    out.push({
      image,
      caption: `${s.date} · ${s.score} 分 · ${s.reasons.join(' · ') || '记录的一天'}`,
      date: s.date,
      duration: 4,
    })
  }
  return out
}

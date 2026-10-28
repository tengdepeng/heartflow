// ============================================================
// 逐日心锚 · 图片日记 · 日历/连续/热力分析 单元测试（纯函数）
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  computePhotoStreak,
  buildPhotoMonthGrid,
  buildPhotoHeatmap,
  heatmapMonthLabels,
  findPhotosOnThisDay,
  findDuplicatePhotos,
  buildPhotoSlides,
  buildSlides,
  isPhotoFilterEmpty,
  matchesPhotoFilter,
  filterPhotoSlides,
  filterPhotoEntries,
  collectPhotoTags,
  allTags,
  buildTagGroups,
  buildDailyMoments,
  dailyRitualCue,
  buildSlideshowPlaylist,
  groupEntriesByMonth,
  PHOTO_STREAK_MILESTONES,
  photoStatsTotals,
  countPhotosByDay,
  countPhotosByMonth,
  countPhotosByYear,
  countPhotosInRange,
  resolvePhotoRangePreset,
  photoDiaryUsage,
  photoUsageLevel,
  formatPhotoBytes,
  parseDataUrlMeta,
} from '../photo-diary-analytics'
import type { PhotoEntry } from '../photo-diary'

function e(date: string, images: string[] = ['img']): PhotoEntry {
  return {
    id: `pd_${date}_${images.length}`,
    date,
    images,
    thumbs: images.map(() => ''),
    captions: images.map(() => ''),
    tags: images.map(() => []),
    edits: images.map(() => null),
    createdAt: `${date}T08:00:00.000Z`,
  }
}

const TODAY = '2026-10-04' // 2026-10-04 为周日

describe('computePhotoStreak 连续记录', () => {
  it('空数据全为 0', () => {
    const s = computePhotoStreak([], TODAY)
    expect(s).toEqual({ current: 0, best: 0, bestEndDate: null, totalDays: 0, lastDate: null })
  })

  it('今日起连续 3 天', () => {
    const s = computePhotoStreak([e('2026-10-02'), e('2026-10-03'), e('2026-10-04')], TODAY)
    expect(s.current).toBe(3)
    expect(s.best).toBe(3)
    expect(s.bestEndDate).toBe('2026-10-04')
    expect(s.totalDays).toBe(3)
    expect(s.lastDate).toBe('2026-10-04')
  })

  it('今日未记但昨日有记录 → 从昨日起算，不断连', () => {
    const s = computePhotoStreak([e('2026-10-02'), e('2026-10-03')], TODAY)
    expect(s.current).toBe(2)
    expect(s.best).toBe(2)
  })

  it('中间断档 → 当前为 0，最长取历史最长', () => {
    const s = computePhotoStreak([e('2026-09-29'), e('2026-10-01'), e('2026-10-02')], TODAY)
    expect(s.current).toBe(0)
    expect(s.best).toBe(2)
    expect(s.bestEndDate).toBe('2026-10-02')
  })

  it('末次记录为昨日 → 今日未记仍计入当前连续', () => {
    const s = computePhotoStreak(
      [e('2026-09-29'), e('2026-10-01'), e('2026-10-02'), e('2026-10-03')],
      TODAY,
    )
    expect(s.current).toBe(3)
    expect(s.best).toBe(3)
  })

  it('忽略无图片的日期', () => {
    const s = computePhotoStreak([e('2026-10-04', []), e('2026-10-03')], TODAY)
    expect(s.totalDays).toBe(1)
    expect(s.current).toBe(1)
  })
})

describe('buildPhotoMonthGrid 月历网格', () => {
  it('按目标月构建、补齐整周、标注今日与张数', () => {
    const grid = buildPhotoMonthGrid([e('2026-10-04', ['a', 'b'])], 2026, 9, TODAY)
    expect(grid.label).toBe('2026 年 10 月')
    expect(grid.cells.length % 7).toBe(0)
    const cell = grid.cells.find(c => c.date === TODAY)!
    expect(cell.day).toBe(4)
    expect(cell.count).toBe(2)
    expect(cell.thumb).toBe('a')
    expect(cell.isCurrentMonth).toBe(true)
    expect(cell.isToday).toBe(true)
    // 首尾补白为相邻月
    expect(grid.cells[0].isCurrentMonth).toBe(false)
  })

  it('无照片的日期 count 为 0 且 thumb 为 null', () => {
    const grid = buildPhotoMonthGrid([], 2026, 9, TODAY)
    const cell = grid.cells.find(c => c.date === '2026-10-15')!
    expect(cell.count).toBe(0)
    expect(cell.thumb).toBeNull()
  })
})

describe('buildPhotoHeatmap 近一年热力', () => {
  it('列=周、每列 7 格，末列含今日，未来格标记 future', () => {
    const weeks = buildPhotoHeatmap([e('2026-10-04', ['a', 'b'])], TODAY, 4)
    expect(weeks.length).toBe(4)
    expect(weeks.every(w => w.cells.length === 7)).toBe(true)

    const flat = weeks.flatMap(w => w.cells)
    expect(flat.length).toBe(28)
    expect(flat[0].date).toBe('2026-09-13')
    expect(flat[flat.length - 1].date).toBe('2026-10-10')

    const todayCell = flat.find(c => c.date === TODAY)!
    expect(todayCell.count).toBe(2)
    expect(todayCell.level).toBe(4)
    expect(todayCell.future).toBe(false)
    expect(flat.find(c => c.date === '2026-10-05')!.future).toBe(true)
  })

  it('默认 53 列', () => {
    expect(buildPhotoHeatmap([], TODAY).length).toBe(53)
  })

  it('月份刻度每月首现列打点且不重复', () => {
    const labels = heatmapMonthLabels(buildPhotoHeatmap([], TODAY, 4))
    expect(labels).toEqual([
      { week: 0, label: '9月' },
      { week: 3, label: '10月' },
    ])
  })
})

describe('findPhotosOnThisDay 那年今日', () => {
  it('仅取往年同月同日、有图条目，按年数升序', () => {
    const list = findPhotosOnThisDay(
      [
        e('2024-10-04', ['a']),
        e('2025-10-04', ['b']),
        e('2026-10-04', ['c']), // 今年，排除
        e('2024-10-05', ['d']), // 异日，排除
        e('2024-09-04', ['f']), // 异月，排除
        e('2023-10-04', []), // 无图，排除
      ],
      TODAY,
    )
    expect(list.map(i => i.date)).toEqual(['2025-10-04', '2024-10-04'])
    expect(list.map(i => i.yearsAgo)).toEqual([1, 2])
  })

  it('无往年记录返回空数组', () => {
    expect(findPhotosOnThisDay([e('2026-10-04')], TODAY)).toEqual([])
  })
})

// ============================================================
// P2 · T02 纯函数层：按图扁平模型 / 搜索筛选 / 标签 / 每日一瞬 / 仪式感
// ============================================================

/** 构造带 tags / edits / dailyPick 的条目 */
function pe(date: string, over: Partial<PhotoEntry> = {}): PhotoEntry {
  const images = over.images ?? ['A', 'B']
  return {
    id: `pd_${date}`,
    date,
    images,
    thumbs: images.map((_, i) => `T${i}`),
    captions: images.map((_, i) => `说明${i}`),
    tags: images.map(() => []),
    edits: images.map(() => null),
    createdAt: `${date}T08:00:00.000Z`,
    ...over,
  }
}

describe('buildPhotoSlides 按图扁平模型', () => {
  it('日期倒序、日内图序升序展开', () => {
    const slides = buildPhotoSlides([pe('2026-10-01'), pe('2026-10-03', { images: ['C', 'D'] })])
    expect(slides.map(s => `${s.date}#${s.index}`)).toEqual([
      '2026-10-03#0', '2026-10-03#1', '2026-10-01#0', '2026-10-01#1',
    ])
  })

  it('key 用 date::image（dataURL 身份，非下标）', () => {
    const slides = buildPhotoSlides([pe('2026-10-01')])
    expect(slides[0].key).toBe('2026-10-01::A')
  })

  it('带出标签 / 相册 / 最爱 / 整条说明', () => {
    const slides = buildPhotoSlides([
      pe('2026-10-01', { tags: [['海'], ['山']], albumId: 'al_1', favorites: [true, false], caption: '整条' }),
    ])
    expect(slides[0].tags).toEqual(['海'])
    expect(slides[1].tags).toEqual(['山'])
    expect(slides[0].albumId).toBe('al_1')
    // A1 按图收藏：同一天两张图收藏态相互独立
    expect(slides[0].favorite).toBe(true)
    expect(slides[1].favorite).toBe(false)
    expect(slides[0].entryCaption).toBe('整条')
  })

  it('buildSlides 是 buildPhotoSlides 的别名', () => {
    expect(buildSlides).toBe(buildPhotoSlides)
  })

  it('空输入 → 空数组', () => {
    expect(buildPhotoSlides([])).toEqual([])
  })
})

describe('matchesPhotoFilter 搜索筛选', () => {
  // slides 按日期倒序：2026-10-05 的两张在前，2026-10-01 的两张在后
  const slides = buildPhotoSlides([
    pe('2026-10-01', { captions: ['海边日落', '山间清晨'], tags: [['旅行'], ['人像']], albumId: 'al_1' }),
    pe('2026-10-05', { captions: ['室内静物', '城市夜景'], tags: [['静物'], ['城市']], caption: '周末' }),
  ])
  const s1005a = slides[0] // 2026-10-05 室内静物
  const s1001a = slides[2] // 2026-10-01 海边日落

  it('空条件视为不过滤', () => {
    expect(isPhotoFilterEmpty({})).toBe(true)
    expect(isPhotoFilterEmpty({ keyword: '  ' })).toBe(true)
    expect(isPhotoFilterEmpty({ keyword: 'x' })).toBe(false)
    expect(isPhotoFilterEmpty({ albumId: null })).toBe(false)
  })

  it('keyword 模糊匹配说明文字（大小写不敏感）', () => {
    expect(matchesPhotoFilter(s1001a, { keyword: '海边' })).toBe(true)
    expect(matchesPhotoFilter(s1001a, { keyword: '海边日落' })).toBe(true)
    expect(matchesPhotoFilter(s1001a, { keyword: '室内' })).toBe(false)
  })

  it('keyword 空格分隔取 AND', () => {
    expect(matchesPhotoFilter(s1001a, { keyword: '海边 日落' })).toBe(true)
    expect(matchesPhotoFilter(s1001a, { keyword: '海边 城市' })).toBe(false)
  })

  it('keyword 也匹配标签与整条说明', () => {
    expect(matchesPhotoFilter(s1001a, { keyword: '旅行' })).toBe(true)
    expect(matchesPhotoFilter(s1005a, { keyword: '周末' })).toBe(true)
  })

  it('日期范围闭区间', () => {
    expect(matchesPhotoFilter(s1001a, { dateFrom: '2026-10-01' })).toBe(true)
    expect(matchesPhotoFilter(s1001a, { dateTo: '2026-10-01' })).toBe(true)
    expect(matchesPhotoFilter(s1001a, { dateFrom: '2026-10-02' })).toBe(false)
    expect(matchesPhotoFilter(s1001a, { dateTo: '2026-09-30' })).toBe(false)
  })

  it('albumId：undefined 不限 / null 仅未分类 / 字符串精确匹配', () => {
    expect(matchesPhotoFilter(s1001a, {})).toBe(true)
    expect(matchesPhotoFilter(s1001a, { albumId: 'al_1' })).toBe(true)
    expect(matchesPhotoFilter(s1001a, { albumId: 'al_2' })).toBe(false)
    expect(matchesPhotoFilter(s1001a, { albumId: null })).toBe(false)
    expect(matchesPhotoFilter(s1005a, { albumId: null })).toBe(true)
  })

  it('tags 取 AND', () => {
    expect(matchesPhotoFilter(s1001a, { tags: ['旅行'] })).toBe(true)
    expect(matchesPhotoFilter(s1001a, { tags: ['旅行', '城市'] })).toBe(false)
  })

  it('favoriteOnly 只留最爱', () => {
    const fav = buildPhotoSlides([pe('2026-10-01', { favorites: [true] })])
    expect(matchesPhotoFilter(fav[0], { favoriteOnly: true })).toBe(true)
    expect(matchesPhotoFilter(s1001a, { favoriteOnly: true })).toBe(false)
  })
})

describe('filterPhotoSlides / filterPhotoEntries 筛选', () => {
  const list = [
    pe('2026-10-01', { captions: ['海边'], tags: [['旅行']] }),
    pe('2026-10-05', { captions: ['城市'], tags: [['城市']] }),
  ]

  it('空条件 → 原样返回同一引用（避免 computed 抖动）', () => {
    const slides = buildPhotoSlides(list)
    expect(filterPhotoSlides(slides, {})).toBe(slides)
    expect(filterPhotoEntries(list, {})).toBe(list)
  })

  it('按关键词筛 slide', () => {
    const hit = filterPhotoSlides(buildPhotoSlides(list), { keyword: '海边' })
    expect(hit.length).toBe(1)
    expect(hit[0].caption).toBe('海边')
  })

  it('按关键词筛 entry：任一图命中即保留该天', () => {
    const hit = filterPhotoEntries(list, { keyword: '城市' })
    expect(hit.length).toBe(1)
    expect(hit[0].date).toBe('2026-10-05')
  })

  it('空结果 → 空数组', () => {
    expect(filterPhotoSlides(buildPhotoSlides(list), { keyword: '不存在' })).toEqual([])
    expect(filterPhotoEntries(list, { keyword: '不存在' })).toEqual([])
  })
})

describe('collectPhotoTags / allTags 标签计数', () => {
  it('按 count 降序，同数按字典序', () => {
    const tags = collectPhotoTags([
      pe('2026-10-01', { tags: [['海'], ['山']] }),
      pe('2026-10-02', { tags: [['海']] }),
      pe('2026-10-03', { tags: [['海'], ['云']] }),
    ])
    // 同数时按 localeCompare 排序（中文按拼音序：山 shan < 云 yun）
    expect(tags).toEqual([
      { tag: '海', count: 3 },
      { tag: '山', count: 1 },
      { tag: '云', count: 1 },
    ])
  })

  it('allTags 是 collectPhotoTags 的别名', () => {
    expect(allTags).toBe(collectPhotoTags)
  })

  it('无标签 → 空数组', () => {
    expect(collectPhotoTags([pe('2026-10-01')])).toEqual([])
  })

  // ---- QA BUG-6：重复标签 ⇒ 计数虚高 ----
  it('QA BUG-6：同一张图内重复标签只计一次（importJson 可绕过写入入口去重）', () => {
    const tags = collectPhotoTags([pe('2026-10-01', { images: ['A'], tags: [['dup', 'dup']] })])
    expect(tags).toEqual([{ tag: 'dup', count: 1 }])
  })
})

describe('buildTagGroups 标签聚合', () => {
  it('按标签分组，组内日期倒序', () => {
    const groups = buildTagGroups([
      pe('2026-10-01', { tags: [['旅行']] }),
      pe('2026-10-05', { tags: [['旅行']] }),
      pe('2026-10-03', { tags: [['静物']] }),
    ])
    expect(groups.map(g => g.tag)).toEqual(['旅行', '静物'])
    expect(groups[0].slides.map(s => s.date)).toEqual(['2026-10-05', '2026-10-01'])
  })

  it('无标签 → 空数组', () => {
    expect(buildTagGroups([pe('2026-10-01')])).toEqual([])
  })

  // ---- QA BUG-6：重复标签 ⇒ 组内同图重复渲染 ----
  it('QA BUG-6：同一张图带重复标签时，组内只出现一次（不重复渲染）', () => {
    const groups = buildTagGroups([pe('2026-10-01', { images: ['A'], tags: [['dup', 'dup']] })])
    expect(groups.length).toBe(1)
    expect(groups[0].tag).toBe('dup')
    expect(groups[0].slides.length).toBe(1)
  })
})

describe('buildDailyMoments 每日一瞬', () => {
  it('正序（回望视角）', () => {
    const moments = buildDailyMoments([
      pe('2026-10-05', { images: ['C'] }),
      pe('2026-10-01', { images: ['A'] }),
    ], '2026-10-06')
    expect(moments.map(m => m.date)).toEqual(['2026-10-01', '2026-10-05'])
  })

  it('今日排尾', () => {
    const moments = buildDailyMoments([
      pe('2026-10-05', { images: ['C'] }),
      pe('2026-10-01', { images: ['A'] }),
    ], '2026-10-01')
    expect(moments.map(m => m.date)).toEqual(['2026-10-05', '2026-10-01'])
  })

  it('dailyPick 越界 → 降级 index 0 且 picked=false', () => {
    const moments = buildDailyMoments([pe('2026-10-01', { images: ['A', 'B'], dailyPick: 9 })], '2026-10-02')
    expect(moments[0].index).toBe(0)
    expect(moments[0].picked).toBe(false)
  })

  it('dailyPick 合法 → picked=true', () => {
    const moments = buildDailyMoments([pe('2026-10-01', { images: ['A', 'B'], dailyPick: 1 })], '2026-10-02')
    expect(moments[0].index).toBe(1)
    expect(moments[0].picked).toBe(true)
    expect(moments[0].image).toBe('B')
  })

  it('无 dailyPick → 派生首图，picked=false', () => {
    const moments = buildDailyMoments([pe('2026-10-01')], '2026-10-02')
    expect(moments[0].index).toBe(0)
    expect(moments[0].picked).toBe(false)
  })

  it('无图的条目不产生 moment', () => {
    const moments = buildDailyMoments([pe('2026-10-01', { images: [] })], '2026-10-02')
    expect(moments).toEqual([])
  })
})

describe('dailyRitualCue 仪式感四态', () => {
  it('今日未记 → record-now', () => {
    const cue = dailyRitualCue([pe('2026-10-01')], '2026-10-02')
    expect(cue.kind).toBe('record-now')
    expect(cue.icon).toBeTruthy()
    expect(cue.title).toBeTruthy()
    expect(cue.body).toBeTruthy()
  })

  it('今日已记 + 连续未达里程碑 → keep-streak', () => {
    const cue = dailyRitualCue([pe('2026-10-01'), pe('2026-10-02')], '2026-10-02')
    expect(cue.kind).toBe('keep-streak')
    expect(cue.title).toContain('2')
  })

  it('连续命中里程碑 → milestone', () => {
    const entries = ['2026-10-01', '2026-10-02', '2026-10-03'].map(d => pe(d))
    const cue = dailyRitualCue(entries, '2026-10-03')
    expect(PHOTO_STREAK_MILESTONES).toContain(3)
    expect(cue.kind).toBe('milestone')
  })

  it('长期未记（≥7 天）→ silence', () => {
    const cue = dailyRitualCue([pe('2026-09-01')], '2026-10-02')
    expect(cue.kind).toBe('silence')
  })

  it('从未记录过 → record-now（不是 silence）', () => {
    const cue = dailyRitualCue([], '2026-10-02')
    expect(cue.kind).toBe('record-now')
  })
})

describe('buildSlideshowPlaylist 播放列表', () => {
  const list = [
    pe('2026-10-05', { images: ['C'], albumId: 'al_1', tags: [['城市']] }),
    pe('2026-10-01', { images: ['A'], favorites: [true], tags: [['旅行']] }),
  ]

  it('corridor → 全部（日期倒序）', () => {
    const p = buildSlideshowPlaylist(list, 'corridor')
    expect(p.map(s => s.date)).toEqual(['2026-10-05', '2026-10-01'])
  })

  it('favorites → 只留最爱', () => {
    const p = buildSlideshowPlaylist(list, 'favorites')
    expect(p.map(s => s.date)).toEqual(['2026-10-01'])
  })

  it('album:<id> → 该相册的图', () => {
    const p = buildSlideshowPlaylist(list, 'album:al_1')
    expect(p.map(s => s.image)).toEqual(['C'])
  })

  it('filter → 应用筛选条件', () => {
    const p = buildSlideshowPlaylist(list, 'filter', { keyword: '旅行' })
    expect(p.map(s => s.image)).toEqual(['A'])
  })

  it('daily → 每日一瞬的图（正序回望视角，与 buildDailyMoments 一致）', () => {
    const p = buildSlideshowPlaylist(list, 'daily')
    expect(p.map(s => s.image)).toEqual(['A', 'C'])
  })
})

describe('groupEntriesByMonth 按月分组', () => {
  it('月份倒序，标签为「YYYY 年 M 月」', () => {
    const groups = groupEntriesByMonth([pe('2026-08-20'), pe('2026-09-05'), pe('2026-09-20')])
    expect(groups.map(g => g.key)).toEqual(['2026-09', '2026-08'])
    expect(groups[0].label).toBe('2026 年 9 月')
    expect(groups[0].entries.length).toBe(2)
  })

  it('同月多条聚在一起', () => {
    const groups = groupEntriesByMonth([pe('2026-08-20'), pe('2026-08-21')])
    expect(groups.length).toBe(1)
    expect(groups[0].entries.length).toBe(2)
  })

  it('空输入 → 空数组', () => {
    expect(groupEntriesByMonth([])).toEqual([])
  })
})


// ============================================================
// P3 · 多维统计（按张 / 按天 / 按月 / 按年 / 自定义时间段）
// ============================================================
describe('P3 多维统计', () => {
  const statsEntries = [
    pe('2026-09-10', { images: ['A', 'B'] }),          // 2 张
    pe('2026-09-11', { images: ['C'] }),               // 1 张
    pe('2026-10-01', { images: ['D', 'E', 'F'] }),     // 3 张（最忙）
    pe('2026-10-05', { images: ['G'] }),               // 1 张
    pe('2025-12-31', { images: ['H'] }),               // 跨年 1 张
  ]

  it('photoStatsTotals：总张数 / 天数 / 首末 / 最忙 / 日均', () => {
    const t = photoStatsTotals(statsEntries)
    expect(t.totalPhotos).toBe(8)
    expect(t.totalDays).toBe(5)
    expect(t.firstDate).toBe('2025-12-31')
    expect(t.lastDate).toBe('2026-10-05')
    expect(t.busiest).toEqual({ date: '2026-10-01', count: 3 })
    expect(t.avgPerDay).toBe(1.6) // 8/5 = 1.6
  })

  it('photoStatsTotals：空库 → 全零基线', () => {
    const t = photoStatsTotals([])
    expect(t.totalPhotos).toBe(0)
    expect(t.totalDays).toBe(0)
    expect(t.firstDate).toBeNull()
    expect(t.lastDate).toBeNull()
    expect(t.busiest).toBeNull()
    expect(t.avgPerDay).toBe(0)
  })

  it('countPhotosByDay：闭区间逐日连续填充，无照日 count=0', () => {
    const out = countPhotosByDay(statsEntries, '2026-09-10', '2026-09-12')
    expect(out.map(b => b.key)).toEqual(['2026-09-10', '2026-09-11', '2026-09-12'])
    expect(out.map(b => b.count)).toEqual([2, 1, 0])
    expect(out[0].label).toBe('9 月 10 日')
  })

  it('countPhotosByDay：显式边界被尊重（不夹取到旧数据）+ 十年上限保护', () => {
    const out = countPhotosByDay(statsEntries, '2020-01-01', '2099-01-01')
    // 尊重传入起点（不因库内数据更晚而夹取），总数仍守恒
    expect(out[0].key).toBe('2020-01-01')
    expect(out.reduce((s, b) => s + b.count, 0)).toBe(8)
    // 区间异常巨大 ⇒ 最多铺 3660 天（约 10 年）防呆
    expect(out.length).toBe(3660)
  })

  it('countPhotosByDay：省略起止 ⇒ 取库内首末有照日', () => {
    const out = countPhotosByDay(statsEntries)
    expect(out[0].key).toBe('2025-12-31')
    expect(out[out.length - 1].key).toBe('2026-10-05')
    expect(out.reduce((s, b) => s + b.count, 0)).toBe(8)
  })

  it('countPhotosByDay：空库 → 空数组', () => {
    expect(countPhotosByDay([])).toEqual([])
  })

  it('countPhotosByMonth：近 N 月连续填充，count 与 days 都对', () => {
    const out = countPhotosByMonth(statsEntries, 3, '2026-10-15')
    expect(out.map(b => b.key)).toEqual(['2026-08', '2026-09', '2026-10'])
    expect(out[1].count).toBe(3)
    expect(out[1].days).toBe(2)
    expect(out[2].count).toBe(4)
    expect(out[2].days).toBe(2)
    expect(out[0].count).toBe(0) // 2026-08 无照
    expect(out[2].label).toBe('2026 年 10 月')
  })

  it('countPhotosByYear：从最早年到今年连续填充', () => {
    const out = countPhotosByYear(statsEntries, '2026-10-15')
    expect(out.map(b => b.key)).toEqual(['2025', '2026'])
    expect(out[0].count).toBe(1)
    expect(out[1].count).toBe(7)
    expect(out[1].label).toBe('2026 年')
  })

  it('countPhotosInRange：自定义时间段聚合（本地切日，禁 UTC）', () => {
    const r = countPhotosInRange(statsEntries, '2026-09-01', '2026-09-30')
    expect(r.count).toBe(3)
    expect(r.activeDays).toBe(2)
    expect(r.spanDays).toBe(30)
    expect(r.avgPerActiveDay).toBe(1.5)
  })

  it('countPhotosInRange：区间无照 → 0 且日均 0（不除零）', () => {
    const r = countPhotosInRange(statsEntries, '2027-01-01', '2027-01-31')
    expect(r.count).toBe(0)
    expect(r.activeDays).toBe(0)
    expect(r.avgPerActiveDay).toBe(0)
  })

  it('resolvePhotoRangePreset：这个礼拜 = 本周日起至今（与热力图口径一致）', () => {
    // 2026-10-15 是周四 ⇒ 本周日 2026-10-11
    const r = resolvePhotoRangePreset('this-week', statsEntries, '2026-10-15')
    expect(r.from).toBe('2026-10-11')
    expect(r.to).toBe('2026-10-15')
    expect(r.label).toBe('这个礼拜')
  })

  it('resolvePhotoRangePreset：这个月 / 这一年 / 近 3 个月', () => {
    expect(resolvePhotoRangePreset('this-month', statsEntries, '2026-10-15').from).toBe('2026-10-01')
    expect(resolvePhotoRangePreset('this-year', statsEntries, '2026-10-15').from).toBe('2026-01-01')
    expect(resolvePhotoRangePreset('last-3-months', statsEntries, '2026-10-15').from).toBe('2026-08-01')
  })

  it('resolvePhotoRangePreset：all 取库内首末有照日', () => {
    const r = resolvePhotoRangePreset('all', statsEntries, '2026-10-15')
    expect(r.from).toBe('2025-12-31')
    expect(r.to).toBe('2026-10-05')
    expect(r.label).toBe('全部')
  })
})

// ============================================================
// T06-2 · 重复照片清理（内容指纹 = images[i] 原样字符串严格相等）
// ============================================================
describe('findDuplicatePhotos 重复照片清理', () => {
  it('同日两张相同 dataURL ⇒ 1 组 count 2，keep 是 index 较小的', () => {
    const groups = findDuplicatePhotos([pe('2026-10-01', { images: ['X', 'Y', 'X'] })])
    expect(groups.length).toBe(1)
    expect(groups[0].image).toBe('X')
    expect(groups[0].count).toBe(2)
    expect(groups[0].keep.index).toBe(0)
    expect(groups[0].dupes.map(d => d.index)).toEqual([2])
  })

  it('跨天相同 ⇒ keep 为扫描首张（按 entries 传入顺序），dupes 按 date 升序', () => {
    // 传入顺序把 10-05 放前面 ⇒ 扫描首张是 10-05（而非日期更早的 10-01）
    const groups = findDuplicatePhotos([
      pe('2026-10-05', { images: ['X'] }),
      pe('2026-10-01', { images: ['X'] }),
    ])
    expect(groups.length).toBe(1)
    expect(groups[0].keep.date).toBe('2026-10-05')
    expect(groups[0].dupes.map(d => d.date)).toEqual(['2026-10-01'])
  })

  it('3 张相同 ⇒ dupes 长度 2，且按 (date 升序, index 升序) 排', () => {
    const groups = findDuplicatePhotos([
      pe('2026-10-03', { images: ['X'] }),
      pe('2026-10-01', { images: ['X', 'X'] }),
    ])
    expect(groups[0].count).toBe(3)
    // keep = 扫描首张（entries 传入序里的 10-03，而非日期更早的 10-01）
    expect(groups[0].keep.date).toBe('2026-10-03')
    expect(groups[0].keep.index).toBe(0)
    expect(groups[0].dupes.length).toBe(2)
    expect(groups[0].dupes.map(d => `${d.date}#${d.index}`)).toEqual(['2026-10-01#0', '2026-10-01#1'])
  })

  it('组间顺序 = keep 首次出现的扫描顺序', () => {
    const groups = findDuplicatePhotos([
      pe('2026-10-01', { images: ['A', 'B'] }),
      pe('2026-10-02', { images: ['B', 'A'] }),
    ])
    // A 组 keep 在扫描序 0 位先出现，B 组 keep 在 1 位后出现
    expect(groups.map(g => g.image)).toEqual(['A', 'B'])
    expect(groups[0].dupes.map(d => `${d.date}#${d.index}`)).toEqual(['2026-10-02#1'])
    expect(groups[1].dupes.map(d => `${d.date}#${d.index}`)).toEqual(['2026-10-02#0'])
  })

  it('全不同 / 无数据 ⇒ []', () => {
    expect(findDuplicatePhotos([pe('2026-10-01', { images: ['A', 'B'] })])).toEqual([])
    expect(findDuplicatePhotos([])).toEqual([])
  })

  it('keep 的 thumb/caption/favorite/edited 字段逐项正确', () => {
    const groups = findDuplicatePhotos([
      pe('2026-10-01', {
        images: ['A', 'A'],
        thumbs: ['TA0', 'TA1'],
        captions: ['海边', '海边副本'],
        favorites: [true, false],
        edits: [{ rotateTurns: 1, flipped: false, filter: 'none' }, null],
      }),
    ])
    expect(groups[0].keep).toEqual({
      date: '2026-10-01',
      index: 0,
      thumb: 'TA0',
      caption: '海边',
      favorite: true,
      edited: true,
    })
    expect(groups[0].dupes[0]).toEqual({
      date: '2026-10-01',
      index: 1,
      thumb: 'TA1',
      caption: '海边副本',
      favorite: false,
      edited: false,
    })
  })

  it('空字符串 images 跳过（不构成重复组）', () => {
    expect(findDuplicatePhotos([pe('2026-10-01', { images: ['', ''] })])).toEqual([])
    const mixed = findDuplicatePhotos([pe('2026-10-01', { images: ['A', '', 'A'] })])
    expect(mixed.length).toBe(1)
    expect(mixed[0].keep.index).toBe(0)
    expect(mixed[0].dupes.map(d => d.index)).toEqual([2])
  })
})

// ============================================================
// T06-3 · 存储用量管理（字符口径分项 / 分档 / 人类可读容量）
// ============================================================
describe('photoDiaryUsage 存储占用分项', () => {
  it('images/thumbs 逐 entry 累加非空串；totalChars = JSON.stringify(entries).length', () => {
    const entries = [
      pe('2026-10-01', { images: ['AAAA', 'BB'], thumbs: ['t0', 't1'] }),
      pe('2026-10-02', { images: ['CC'], thumbs: ['t2'] }),
    ]
    const u = photoDiaryUsage(entries)
    expect(u.imagesChars).toBe(4 + 2 + 2) // 6
    expect(u.thumbsChars).toBe(2 + 2 + 2) // 6
    expect(u.totalChars).toBe(JSON.stringify(entries).length)
    // meta = total - images - thumbs（JSON 结构/captions/tags/edits/date/id 等）
    expect(u.metaChars).toBe(u.totalChars - u.imagesChars - u.thumbsChars)
    expect(u.metaChars).toBeGreaterThan(0)
  })

  it('空串 images/thumbs 不计入分项', () => {
    const u = photoDiaryUsage([pe('2026-10-01', { images: ['', 'AA'], thumbs: ['', ''] })])
    expect(u.imagesChars).toBe(2)
    expect(u.thumbsChars).toBe(0)
  })

  it('空 entries ⇒ 全 0（空库特化：否则 "[]" 的 2 字符会让空态永不触发）', () => {
    expect(photoDiaryUsage([])).toEqual({
      imagesChars: 0,
      thumbsChars: 0,
      metaChars: 0,
      totalChars: 0,
      imagesBytes: 0,
      thumbsBytes: 0,
      metaBytes: 0,
      totalBytes: 0,
    })
  })
})

describe('photoUsageLevel 用量分档', () => {
  const budget = 1_000_000

  it('边界逐档（0 / 59.9 / 60 / 84.9 / 85 / 99.9 / 100 / 120 %）', () => {
    expect(photoUsageLevel(0, budget)).toBe('safe')
    expect(photoUsageLevel(599_000, budget)).toBe('safe')
    expect(photoUsageLevel(600_000, budget)).toBe('notice')
    expect(photoUsageLevel(849_000, budget)).toBe('notice')
    expect(photoUsageLevel(850_000, budget)).toBe('warning')
    expect(photoUsageLevel(999_000, budget)).toBe('warning')
    expect(photoUsageLevel(1_000_000, budget)).toBe('critical')
    expect(photoUsageLevel(1_200_000, budget)).toBe('critical')
  })

  it('budget <= 0 ⇒ critical（宁可误报，不可静默写满）', () => {
    expect(photoUsageLevel(0, 0)).toBe('critical')
    expect(photoUsageLevel(100, -5)).toBe('critical')
  })
})

describe('formatPhotoBytes 人类可读容量', () => {
  it('1024 进制三档：B / KB / MB', () => {
    expect(formatPhotoBytes(500)).toBe('500 B')
    expect(formatPhotoBytes(2048)).toBe('2 KB')
    expect(formatPhotoBytes(1_572_864)).toBe('1.5 MB')
  })
})

// ============================================================
// T06-4 · 照片详情页（dataURL 元数据解析）
// ============================================================
describe('parseDataUrlMeta 图片格式与体积', () => {
  it('解析 PNG 的格式与解码字节数（base64 还原并扣 padding）', () => {
    // 'QUJDRA==' → 4 字节（'ABCD'）
    expect(parseDataUrlMeta('data:image/png;base64,QUJDRA==')).toEqual({ format: 'PNG', bytes: 4 })
    // 'AAAA' → 3 字节，无 padding
    expect(parseDataUrlMeta('data:image/png;base64,AAAA')).toEqual({ format: 'PNG', bytes: 3 })
    // 'AA==' → 1 字节
    expect(parseDataUrlMeta('data:image/jpeg;base64,AA==')).toEqual({ format: 'JPEG', bytes: 1 })
  })

  it('格式转大写；webp/gif/bmp 同样可解析', () => {
    expect(parseDataUrlMeta('data:image/webp;base64,AAAA').format).toBe('WEBP')
    expect(parseDataUrlMeta('data:image/gif;base64,AAAA').format).toBe('GIF')
    expect(parseDataUrlMeta('data:image/bmp;base64,AAAA').format).toBe('BMP')
  })

  it('非 dataURL / 非法输入 ⇒ UNKNOWN + 退回原始串长度（不抛错）', () => {
    const url = 'https://example.com/a.png'
    expect(parseDataUrlMeta(url)).toEqual({ format: 'UNKNOWN', bytes: url.length })
    expect(parseDataUrlMeta('')).toEqual({ format: 'UNKNOWN', bytes: 0 })
    // 缺 ;base64 ⇒ 不匹配 dataURL 正则 ⇒ UNKNOWN
    const noBase64 = 'data:image/png,notbase64'
    expect(parseDataUrlMeta(noBase64)).toEqual({ format: 'UNKNOWN', bytes: noBase64.length })
  })

  it('体积不为负（空串 / 纯 padding）', () => {
    expect(parseDataUrlMeta('data:image/png;base64,').bytes).toBe(0)
    expect(parseDataUrlMeta('data:image/png;base64,====').bytes).toBeGreaterThanOrEqual(0)
  })
})

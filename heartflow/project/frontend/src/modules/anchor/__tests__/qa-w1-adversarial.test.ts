// ============================================================
// QA 严过关 · W1 数据层 + 纯函数层 对抗性验证（ROUND 2 定稿）
// ------------------------------------------------------------
// ⚠️ 本文件是 QA 独立对抗用例，**不复用工程师的断言**，与工程师的
//    photo-diary.test.ts / photo-diary-analytics.test.ts 并存、互不污染。
//
// 攻击面：
//  A. favorites（按图收藏）软删守恒（trashEntry / trashImage / restore 三路径 + 对抗顺序）
//  B. trashImage 显式切片（带走的是「那一张」的 tags/edits/favorites）
//  C. 六数组同步硬不变量（images/thumbs/captions/tags/edits/favorites 同序等长 + 逐项对应）
//  D. dailyPick 语义（越界 / 偏移 / 跟随 / 软删往返）
//  E. 纯函数畸形输入边界（空 / null / 越界 / 重复标签 / 原型链 / 跨月跨年）
//  F. 零运行时依赖（photo-edit / photo-diary-ref 只 import type）
//
// 判定依据：docs/system_design.md §8.1「数据不变量（铁律）」
//   1. 所有按图数组与 images 严格同序等长
//   4. 软删必带全字段 …favorites… 还原必须对称搬移
// ============================================================
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createMockStorage } from '../../../engine/storage/__tests__/test-utils'
import type { PhotoEntry, PhotoTrashItem } from '../photo-diary'
import {
  buildPhotoSlides,
  buildSlides,
  buildTagGroups,
  collectPhotoTags,
  allTags,
  isPhotoFilterEmpty,
  matchesPhotoFilter,
  filterPhotoSlides,
  filterPhotoEntries,
  buildDailyMoments,
  dailyRitualCue,
  buildSlideshowPlaylist,
  groupEntriesByMonth,
  computePhotoStreak,
  findPhotosOnThisDay,
  buildPhotoMonthGrid,
  buildPhotoHeatmap,
  heatmapMonthLabels,
  photoMonthKey,
  PHOTO_STREAK_MILESTONES,
  PHOTO_SILENCE_DAYS,
  photoDiaryUsage,
} from '../photo-diary-analytics'
import { resolvePhotoRef, buildPhotoImageKey } from '../photo-diary-ref'
import {
  FILTER_PRESETS,
  FILTER_LABELS,
  normalizeEdit,
  isEditEmpty,
  rotateEdit,
  flipEdit,
  setFilter,
  planDraw,
  filterToCssFilter,
} from '../photo-edit'

/** After vi.resetModules() a static import points at the old core instance. */
let flushW1: () => Promise<void> = async () => {}
// ------------------------------------------------------------
// 测试脚手架
// ------------------------------------------------------------
async function setup(kvStore: Record<string, any> = {}) {
  await flushW1()
  vi.resetModules()
  const mock = createMockStorage()
  mock.setItem('heartflow:storage', JSON.stringify({ version: 10, kvStore, sessions: [], crystals: [] }))
  ;(globalThis as any).localStorage = mock
  const core = await import('../../../engine/storage/core')
  core.invalidateCache()
  flushW1 = core.flushStorage
  return mock
}

async function loadModule() {
  return await import('../photo-diary')
}

const PD_KEY = 'hf:anchor:photo_diary'

/** 造一张带「身份标记」的图：图本体与元数据都编码同一个序号 */
function marked(i: number) {
  return {
    image: `data:image/jpeg;base64,IMG#${i}`,
    thumb: `data:image/jpeg;base64,TH#${i}`,
    caption: `C#${i}`,
    tag: `T#${i}`,
    edit: { rotateTurns: (i % 4) as 0 | 1 | 2 | 3, flipped: i % 2 === 0, filter: 'none' },
  }
}

const D = '2026-03-15'

/**
 * 五数组硬不变量断言（设计文档 §8.1 铁律 1）：
 *  (1) 等长：images/thumbs/captions/tags/edits 长度一致
 *  (2) 同序：第 i 位五者描述的是**同一张图**（用 IMG#k / TH#k / C#k / T#k 标记）
 */
function assertFiveArrays(entry: PhotoEntry, label: string) {
  const n = entry.images.length
  expect(entry.thumbs.length, `${label}: thumbs 长度`).toBe(n)
  expect(entry.captions.length, `${label}: captions 长度`).toBe(n)
  expect(entry.tags.length, `${label}: tags 长度`).toBe(n)
  expect(entry.edits.length, `${label}: edits 长度`).toBe(n)
  for (let i = 0; i < n; i++) {
    const k = /IMG#(\d+)/.exec(entry.images[i])?.[1]
    expect(k, `${label}: images[${i}] 应带身份标记`).toBeDefined()
    expect(entry.thumbs[i], `${label}: thumbs[${i}] 归属错位`).toBe(`data:image/jpeg;base64,TH#${k}`)
    expect(entry.captions[i], `${label}: captions[${i}] 归属错位`).toBe(`C#${k}`)
    expect(entry.tags[i], `${label}: tags[${i}] 归属错位`).toContain(`T#${k}`)
    if (entry.edits[i]) {
      const want = (Number(k) % 4) as 0 | 1 | 2 | 3
      expect(entry.edits[i]!.rotateTurns, `${label}: edits[${i}] 归属错位`).toBe(want)
    }
  }
}

/** 造一条带标记的条目（绕过 addImages，直接走 load 归一化） */
function markedEntry(date: string, count: number, extra: Partial<PhotoEntry> = {}): any {
  const ms = Array.from({ length: count }, (_, i) => marked(i))
  return {
    id: `e_${date}_${count}`,
    date,
    images: ms.map((m) => m.image),
    thumbs: ms.map((m) => m.thumb),
    captions: ms.map((m) => m.caption),
    tags: ms.map((m) => [m.tag]),
    edits: ms.map((m) => m.edit),
    createdAt: '2026-03-15T00:00:00.000Z',
    ...extra,
  }
}

beforeEach(() => {
  vi.restoreAllMocks()
})

// ============================================================
// A. favorites（按图收藏）软删守恒（三路径 + 对抗顺序）
//    依据：§8.1 铁律 4「软删必带全字段 … favorites … 还原必须对称搬移」
//    A1 升级（2026-10-23）：断言口径由「按天布尔」改为「按图数组同序」。
// ============================================================
describe('QA-A · favorites 软删守恒', () => {
  it('A1 trashEntry → restore：favorites 回来', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages(D, ['data:image/jpeg;base64,X'], 'cap', ['data:image/jpeg;base64,T'])
    d.toggleFavorite(D, 0)
    expect(d.getByDate(D)!.favorites).toEqual([true])

    d.trashEntry(d.getByDate(D)!.id)
    expect(d.getByDate(D)).toBeUndefined()
    d.restoreTrashItem(d.trash.value[0].id)
    expect(d.getByDate(D)!.favorites, '整天还原后 favorites 必须回来').toEqual([true])
  })

  it('A2 trashImage 删最后一张（整条回收）→ restore：favorites 回来', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages(D, ['data:image/jpeg;base64,X'], 'cap', ['data:image/jpeg;base64,T'])
    d.toggleFavorite(D, 0)
    d.trashImage(D, 0)
    expect(d.getByDate(D)).toBeUndefined()
    expect(d.trash.value[0].favorites, '回收站条目必须携带 favorites').toEqual([true])
    d.restoreTrashItem(d.trash.value[0].id)
    expect(d.getByDate(D)!.favorites, '整条回收还原后 favorites 必须回来').toEqual([true])
  })

  it('A3 trashImage 删中间一张（非整条）→ restore：该张收藏态不丢', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages(D, ['data:image/jpeg;base64,A', 'data:image/jpeg;base64,B'])
    d.toggleFavorite(D, 0)
    d.trashImage(D, 0)
    // 删掉的正是收藏那张 ⇒ 当天剩余 B 无收藏（全 false ⇒ 省略）
    expect(d.getByDate(D)!.favorites).toBeUndefined()
    d.restoreTrashItem(d.trash.value[0].id)
    expect(d.getByDate(D)!.favorites, '单图还原后该张收藏态不应丢').toEqual([true, false])
  })

  it('A4 对抗顺序：先删一张（非整条）→ 再删掉当天最后一张（整条回收）→ 还原「第一张」', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages(D, ['data:image/jpeg;base64,A', 'data:image/jpeg;base64,B'])
    d.toggleFavorite(D, 0)

    d.trashImage(D, 0) // 非整条删除 → 回收站条目 #1 携带 favorites=[true]
    const firstTrash = d.trash.value[0]
    expect(firstTrash.favorites, '回收站条目 #1 应携带 favorites').toEqual([true])

    d.trashImage(D, 0) // 删掉当天最后一张 → 整条回收 → 当天条目消失
    expect(d.getByDate(D)).toBeUndefined()

    d.restoreTrashItem(firstTrash.id) // 先还原「第一张」（此时当天无条目）
    const e = d.getByDate(D)
    expect(e, '还原后当天条目应重建').toBeTruthy()
    expect(e!.favorites, '单图还原路径必须对称搬移回收站条目携带的 favorites').toEqual([true])
  })

  it('A4b 对抗顺序：先删一张（非整条）→ 再 trashEntry 整天 → 还原「那一张」', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages(D, ['data:image/jpeg;base64,A', 'data:image/jpeg;base64,B'])
    d.toggleFavorite(D, 0)

    d.trashImage(D, 0)
    const firstTrash = d.trash.value[0]
    expect(firstTrash.favorites).toEqual([true])

    d.trashEntry(d.getByDate(D)!.id) // 整天也回收 → 当天条目消失
    expect(d.getByDate(D)).toBeUndefined()

    d.restoreTrashItem(firstTrash.id)
    expect(d.getByDate(D)!.favorites, '单图还原路径必须对称搬移回收站条目携带的 favorites').toEqual([true])
  })

  it('A5 trashEntry → 当天新增图 → restore：favorites 合并不丢', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages(D, ['data:image/jpeg;base64,A'])
    d.toggleFavorite(D, 0)
    d.trashEntry(d.getByDate(D)!.id)
    d.addImages(D, ['data:image/jpeg;base64,NEW'])
    d.restoreTrashItem(d.trash.value[0].id)
    // 回收站的 A（收藏）追加在新图之后 ⇒ favorites 同步追加对齐
    expect(d.getByDate(D)!.favorites, '当天已有新图时还原，favorites 不应丢').toEqual([false, true])
  })

  it('A6 回收站条目本身必须携带 favorites（数据层守恒，不依赖 restore 正确性）', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages(D, ['data:image/jpeg;base64,A', 'data:image/jpeg;base64,B'])
    d.toggleFavorite(D, 0)
    d.trashImage(D, 0)
    const t: PhotoTrashItem = d.trash.value[0]
    expect(t.favorites, 'trashImage 产出的回收站条目必须携带 favorites').toEqual([true])
    expect(t.images.length).toBe(1)
  })

  it('A7 trashEntry → 当天新增图 → restore：dailyPick 也必须对称搬移', async () => {
    await setup({ [PD_KEY]: [markedEntry(D, 3, { dailyPick: 1 })] })
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    const picked = d.getByDate(D)!.images[1]
    d.trashEntry(d.getByDate(D)!.id)
    d.addImages(D, ['data:image/jpeg;base64,NEW'], undefined, ['data:image/jpeg;base64,NEWTH'])
    d.restoreTrashItem(d.trash.value[0].id)
    const e = d.getByDate(D)!
    expect(e.dailyPick, '还原后 dailyPick 应偏移到 2（1 + 已有 1 张）').toBe(2)
    expect(e.images[e.dailyPick!], 'dailyPick 必须仍指向原来那张图').toBe(picked)
  })
})

// ============================================================
// B. trashImage 显式切片
// ============================================================
describe('QA-B · trashImage 显式切片', () => {
  it('B1 删中间那张：回收站带走的是「那一张」的 tags/edits，不是 index-0 的', async () => {
    await setup({ [PD_KEY]: [markedEntry(D, 3)] })
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    const e0 = d.getByDate(D)!
    expect(e0.tags[0]).toEqual(['T#0'])
    expect(e0.tags[1]).toEqual(['T#1'])
    expect(e0.tags[2]).toEqual(['T#2'])

    d.trashImage(D, 1)
    const t = d.trash.value[0]
    expect(t.images, '回收站只带走被删的那一张').toEqual(['data:image/jpeg;base64,IMG#1'])
    expect(t.tags, '回收站 tags 必须是 index-1 的标签（不是 index-0）').toEqual([['T#1']])
    expect(t.edits, '回收站 edits 必须是 index-1 的编辑态（不是 index-0）').toEqual([
      { rotateTurns: 1, flipped: false, filter: 'none' },
    ])
    expect(t.captions).toEqual(['C#1'])
    expect(t.thumbs).toEqual(['data:image/jpeg;base64,TH#1'])
  })

  it('B2 删最后一张：回收站带走 index-2 的元数据', async () => {
    await setup({ [PD_KEY]: [markedEntry(D, 3)] })
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.trashImage(D, 2)
    const t = d.trash.value[0]
    expect(t.images).toEqual(['data:image/jpeg;base64,IMG#2'])
    expect(t.tags).toEqual([['T#2']])
    expect(t.captions).toEqual(['C#2'])
  })

  it('B3 删第一张：回收站带走 index-0 的元数据（回归：显式切片没把 0 号搞混）', async () => {
    await setup({ [PD_KEY]: [markedEntry(D, 3)] })
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.trashImage(D, 0)
    const t = d.trash.value[0]
    expect(t.images).toEqual(['data:image/jpeg;base64,IMG#0'])
    expect(t.tags).toEqual([['T#0']])
    expect(t.captions).toEqual(['C#0'])
  })

  it('B4 软删↔还原往返：tags / edits 完全回来且逐项对应', async () => {
    await setup({ [PD_KEY]: [markedEntry(D, 4)] })
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.trashImage(D, 2)
    d.restoreTrashItem(d.trash.value[0].id)
    const e = d.getByDate(D)!
    assertFiveArrays(e, '往返后')
    expect(e.images).toEqual([
      'data:image/jpeg;base64,IMG#0',
      'data:image/jpeg;base64,IMG#1',
      'data:image/jpeg;base64,IMG#2',
      'data:image/jpeg;base64,IMG#3',
    ])
  })
})

// ============================================================
// C. 五数组同步硬不变量（对抗序列）
// ============================================================
describe('QA-C · 五数组同步硬不变量', () => {
  async function withEntry() {
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    return { d }
  }

  it('C1 moveImage 重排：五数组同步搬移且逐项对应', async () => {
    await setup({ [PD_KEY]: [markedEntry(D, 5)] })
    const { d } = await withEntry()
    d.moveImage(D, 0, 3)
    const e = d.getByDate(D)!
    assertFiveArrays(e, 'moveImage 后')
    expect(e.images[3]).toBe('data:image/jpeg;base64,IMG#0')
    expect(e.captions[3]).toBe('C#0')
    expect(e.tags[3]).toEqual(['T#0'])
  })

  it('C2 addImages 追加：新图补位 tags=[] / edits=null 且等长', async () => {
    await setup({ [PD_KEY]: [markedEntry(D, 2)] })
    const { d } = await withEntry()
    d.addImages(D, ['data:image/jpeg;base64,NEW'], undefined, ['data:image/jpeg;base64,NEWTH'])
    const e = d.getByDate(D)!
    expect(e.images.length).toBe(3)
    expect(e.thumbs.length).toBe(3)
    expect(e.captions.length).toBe(3)
    expect(e.tags.length).toBe(3)
    expect(e.edits.length).toBe(3)
    expect(e.tags[2]).toEqual([])
    expect(e.edits[2]).toBeNull()
  })

  it('C3 trashImage 中间那张：剩余条目五数组等长且逐项对应', async () => {
    await setup({ [PD_KEY]: [markedEntry(D, 4)] })
    const { d } = await withEntry()
    d.trashImage(D, 1)
    const e = d.getByDate(D)!
    assertFiveArrays(e, 'trashImage 后剩余条目')
    expect(e.images.length).toBe(3)
  })

  it('C4 trashEntry：回收站条目五数组等长且逐项对应', async () => {
    await setup({ [PD_KEY]: [markedEntry(D, 4)] })
    const { d } = await withEntry()
    d.trashEntry(d.getByDate(D)!.id)
    const t = d.trash.value[0]
    expect(t.thumbs.length).toBe(t.images.length)
    expect(t.captions.length).toBe(t.images.length)
    expect((t.tags ?? []).length).toBe(t.images.length)
    expect((t.edits ?? []).length).toBe(t.images.length)
  })

  it('C5 restoreTrashItem 单图：五数组等长且逐项对应', async () => {
    await setup({ [PD_KEY]: [markedEntry(D, 4)] })
    const { d } = await withEntry()
    d.trashImage(D, 1)
    d.restoreTrashItem(d.trash.value[0].id)
    assertFiveArrays(d.getByDate(D)!, '单图还原后')
  })

  it('C6 restoreTrashItem 整天（当天无其它条目）：五数组等长', async () => {
    await setup({ [PD_KEY]: [markedEntry(D, 4)] })
    const { d } = await withEntry()
    d.trashEntry(d.getByDate(D)!.id)
    d.restoreTrashItem(d.trash.value[0].id)
    assertFiveArrays(d.getByDate(D)!, '整天还原后')
  })

  it('C7 importJson 字段不齐：五数组仍等长', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    const json = JSON.stringify({
      entries: [
        { id: 'x1', date: D, images: ['A', 'B', 'C'], thumbs: ['tA'], captions: ['cA'] },
        { id: 'x2', date: '2026-03-16', images: ['A', 'B'], thumbs: ['tA', 'tB', 'tC'] },
        { id: 'x3', date: '2026-03-17', images: ['A'], tags: [['t']], edits: [{ rotateTurns: 9 }] },
      ],
    })
    expect(d.importJson(json).added).toBe(3)
    for (const date of [D, '2026-03-16', '2026-03-17']) {
      const e = d.getByDate(date)!
      expect(e.images.length, `${date} images`).toBe(e.thumbs.length)
      expect(e.images.length, `${date} images vs captions`).toBe(e.captions.length)
      expect(e.images.length, `${date} images vs tags`).toBe(e.tags.length)
      expect(e.images.length, `${date} images vs edits`).toBe(e.edits.length)
    }
  })

  it('C8 importJson 畸形 images（含空串 / 非字符串）：五数组仍须「逐项对应」', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    // 故意让 images[1] 为空串、images[2] 为数字 → 归一化会丢弃它们
    const json = JSON.stringify({
      entries: [
        {
          id: 'bad1',
          date: D,
          images: ['data:image/jpeg;base64,IMG#0', '', 123, 'data:image/jpeg;base64,IMG#3'],
          thumbs: [
            'data:image/jpeg;base64,TH#0',
            'data:image/jpeg;base64,TH#1',
            'data:image/jpeg;base64,TH#2',
            'data:image/jpeg;base64,TH#3',
          ],
          captions: ['C#0', 'C#1', 'C#2', 'C#3'],
          tags: [['T#0'], ['T#1'], ['T#2'], ['T#3']],
          edits: [null, null, null, null],
        },
      ],
    })
    d.importJson(json)
    const e = d.getByDate(D)!
    expect(e, '畸形 images 不应导致整条被丢').toBeTruthy()
    expect(e.images.length).toBe(2)
    expect(e.thumbs.length).toBe(2)
    expect(e.captions.length).toBe(2)
    expect(e.tags.length).toBe(2)
    expect(e.edits.length).toBe(2)
    // 逐项对应：IMG#3 的缩略图 / 说明 / 标签必须是 #3 的
    expect(e.thumbs[1], 'thumbs[1] 必须属于 images[1]').toBe('data:image/jpeg;base64,TH#3')
    expect(e.captions[1], 'captions[1] 必须属于 images[1]').toBe('C#3')
    expect(e.tags[1], 'tags[1] 必须属于 images[1]').toEqual(['T#3'])
  })

  it('C8b load 老数据里的畸形 images：五数组仍须「逐项对应」', async () => {
    await setup({
      [PD_KEY]: [
        {
          id: 'bad',
          date: D,
          images: ['data:image/jpeg;base64,IMG#0', '', 'data:image/jpeg;base64,IMG#2'],
          thumbs: ['data:image/jpeg;base64,TH#0', 'data:image/jpeg;base64,TH#1', 'data:image/jpeg;base64,TH#2'],
          captions: ['C#0', 'C#1', 'C#2'],
          tags: [['T#0'], ['T#1'], ['T#2']],
          edits: [null, null, null],
        },
      ],
    })
    const { d } = await withEntry()
    const e = d.getByDate(D)!
    expect(e.images.length).toBe(2)
    expect(e.thumbs[1], 'thumbs[1] 必须属于 images[1]').toBe('data:image/jpeg;base64,TH#2')
    expect(e.captions[1], 'captions[1] 必须属于 images[1]').toBe('C#2')
    expect(e.tags[1], 'tags[1] 必须属于 images[1]').toEqual(['T#2'])
  })

  it('C9 importJson 超 9 张：截断到 9 且五数组等长', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    const many = Array.from({ length: 14 }, (_, i) => `data:image/jpeg;base64,IMG#${i}`)
    const json = JSON.stringify({
      entries: [
        {
          id: 'big',
          date: D,
          images: many,
          thumbs: many.map((_, i) => `data:image/jpeg;base64,TH#${i}`),
          captions: many.map((_, i) => `C#${i}`),
          tags: many.map((_, i) => [`T#${i}`]),
          edits: many.map(() => null),
        },
      ],
    })
    d.importJson(json)
    const e = d.getByDate(D)!
    expect(e.images.length).toBe(9)
    expect(e.thumbs.length).toBe(9)
    expect(e.captions.length).toBe(9)
    expect(e.tags.length).toBe(9)
    expect(e.edits.length).toBe(9)
    // 截断后仍须逐项对应（前 9 张）
    for (let i = 0; i < 9; i++) {
      expect(e.thumbs[i]).toBe(`data:image/jpeg;base64,TH#${i}`)
      expect(e.captions[i]).toBe(`C#${i}`)
      expect(e.tags[i]).toEqual([`T#${i}`])
    }
  })

  it('C10 对抗序列：连删 3 张 → 逐个还原，每步不变量成立', async () => {
    await setup({ [PD_KEY]: [markedEntry(D, 6)] })
    const { d } = await withEntry()
    d.trashImage(D, 0)
    assertFiveArrays(d.getByDate(D)!, '连删第 1 张后')
    d.trashImage(D, 0)
    assertFiveArrays(d.getByDate(D)!, '连删第 2 张后')
    d.trashImage(D, 0)
    assertFiveArrays(d.getByDate(D)!, '连删第 3 张后')
    expect(d.getByDate(D)!.images.length).toBe(3)

    const ids = d.trash.value.map((t) => t.id)
    for (const id of ids) {
      d.restoreTrashItem(id)
      const e = d.getByDate(D)!
      assertFiveArrays(e, `还原 ${id} 后`)
    }
    expect(d.getByDate(D)!.images.length).toBe(6)
  })

  it('C11 还原两次同一回收站条目：第二次必须失败且状态不变（不得重复插图）', async () => {
    await setup({ [PD_KEY]: [markedEntry(D, 3)] })
    const { d } = await withEntry()
    d.trashImage(D, 1)
    const id = d.trash.value[0].id
    expect(d.restoreTrashItem(id)).toBe(true)
    const after1 = d.getByDate(D)!.images.length
    expect(d.restoreTrashItem(id), '同一回收站条目不得二次还原').toBe(false)
    expect(d.getByDate(D)!.images.length).toBe(after1)
    assertFiveArrays(d.getByDate(D)!, '二次还原尝试后')
  })

  it('C12 还原到「当天已有新图」的条目：五数组等长 + 新图元数据不被污染', async () => {
    await setup({ [PD_KEY]: [markedEntry(D, 3)] })
    const { d } = await withEntry()
    d.trashEntry(d.getByDate(D)!.id)
    d.addImages(D, ['data:image/jpeg;base64,NEW'], undefined, ['data:image/jpeg;base64,NEWTH'])
    d.restoreTrashItem(d.trash.value[0].id)
    const e = d.getByDate(D)!
    expect(e.images.length).toBe(4)
    assertFiveArrays(
      { ...e, images: e.images.slice(1), thumbs: e.thumbs.slice(1), captions: e.captions.slice(1), tags: e.tags.slice(1), edits: e.edits.slice(1) } as PhotoEntry,
      '还原后的旧图部分',
    )
    expect(e.tags[3], '还原的旧图元数据必须归位').toEqual(['T#2'])
    expect(e.captions[3]).toBe('C#2')
  })

  it('C13 load 老数据（无 tags/edits 字段）：五数组等长', async () => {
    await setup({ [PD_KEY]: [{ id: 'old', date: D, images: ['A', 'B'], thumbs: ['tA'], captions: ['cA'] }] })
    const { d } = await withEntry()
    const e = d.getByDate(D)!
    expect(e.images.length).toBe(2)
    expect(e.tags.length).toBe(2)
    expect(e.edits.length).toBe(2)
    expect(e.tags).toEqual([[], []])
    expect(e.edits).toEqual([null, null])
  })

  it('C14 importJson 含两条「同一天」的条目：不得让同一 date 出现两条 entry', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    const json = JSON.stringify({
      entries: [
        { id: 'd1', date: D, images: ['A'], thumbs: ['tA'], captions: ['cA'] },
        { id: 'd2', date: D, images: ['B'], thumbs: ['tB'], captions: ['cB'] },
      ],
    })
    d.importJson(json)
    const sameDate = d.entries.value.filter((e) => e.date === D)
    expect(sameDate.length, `同日条目数必须 ≤1（实际 ${sameDate.length}）`).toBeLessThanOrEqual(1)
    expect(new Set(d.allDates()).size, 'allDates 必须去重').toBe(d.allDates().length)
  })

  it('C15 还原整天条目到「当天已接近 9 张上限」的条目：不得静默丢图', async () => {
    // 判定口径（比"必须给 notice"更强）：**任何一张被还原的照片都不许凭空消失**。
    // 允许两种合法实现：
    //   (a) 部分还原 + 剩余留在回收站  ⇒ 库中张数 + 回收站剩余张数 == 原始张数
    //   (b) 完全拒绝还原（return false）⇒ 库中张数不变，回收站条目原样保留
    // 禁止：静默截断后把回收站条目也删掉（既不在库、也不在回收站 = 永久丢失）
    await setup({ [PD_KEY]: [markedEntry(D, 3)] })
    const { d } = await withEntry()
    d.trashEntry(d.getByDate(D)!.id)
    const existing = markedEntry(D, 8)
    // ⚠️ addImages 只接受 images / thumbs / captions，**不接受 tags / edits**（store API 限制）：
    // 故当日既有 8 张图的 tags / edits 必为空数组，不能用 assertFiveArrays 做「全条目」校验。
    // C15 的对抗目标是「还原路径」本身——只校验还原路径实际掌控的「还原部分」
    // （追加在末尾，正是还原 bug 的高危区），守恒律另立红线防静默丢图。
    d.addImages(D, existing.images, undefined, existing.thumbs, existing.captions)
    expect(d.getByDate(D)!.images.length).toBe(8)

    const { photoDiaryNotice, photoDiaryError } = await loadModule()
    const total = 8 + 3 // 8 张已有 + 3 张待还原 = 11 > 上限 9
    const inTrashBefore = d.trash.value[0].images.length
    const ok = d.restoreTrashItem(d.trash.value[0].id)
    const e = d.getByDate(D)!
    const inTrashAfter = d.trash.value.find((t) => t.id === d.trash.value[0]?.id)?.images.length ?? 0

    // 守恒律：库中 + 回收站 == 原始总数，一张都不能少（BUG-5 静默丢图的硬红线）
    const accounted = e.images.length + inTrashAfter
    expect(
      accounted,
      `照片守恒律被破：库中 ${e.images.length} + 回收站 ${inTrashAfter} = ${accounted}，原始 ${total}（原回收站 ${inTrashBefore}）`,
    ).toBe(total)

    if (!ok) {
      // 完全拒绝还原 ⇒ 必须有明确错误提示，且库中原有 8 张一张不少
      expect(e.images.length, '拒绝还原时不得改动库中内容').toBe(8)
      expect(photoDiaryError.value ?? photoDiaryNotice.value, '拒绝还原必须给出明确提示').toBeTruthy()
    } else {
      // 部分还原 ⇒ 必须提示剩余多少张留在回收站
      expect(photoDiaryNotice.value, '部分还原必须提示（剩余仍在回收站）').toBeTruthy()
      // 还原部分对齐校验：part = 待还原的前 canRestore 张（此处 1 张 IMG#0），追加在末尾。
      // 这是还原路径唯一掌控的数据，五数组必须严格同序归位。
      const at = e.images.length - 1
      expect(e.images[at], '还原图身份').toBe('data:image/jpeg;base64,IMG#0')
      expect(e.thumbs[at], '还原图缩略图同序').toBe('data:image/jpeg;base64,TH#0')
      expect(e.captions[at], '还原图说明同序').toBe('C#0')
      expect(e.tags[at], '还原图标签同序').toContain('T#0')
      expect(e.edits[at]?.rotateTurns, '还原图编辑态同序').toBe(0)
    }
  })

  it('C16 还原单图到「当天已有 9 张（满额）」的条目：不得破不变量', async () => {
    await setup({ [PD_KEY]: [markedEntry(D, 3)] })
    const { d } = await withEntry()
    d.trashImage(D, 1)
    const full = markedEntry('2026-03-20', 9)
    d.addImages('2026-03-20', full.images, undefined, full.thumbs)
    expect(d.getByDate('2026-03-20')!.images.length).toBe(9)
    d.restoreTrashItem(d.trash.value[0].id)
    const e = d.getByDate(D)!
    assertFiveArrays(e, '满额日还原后')
    expect(e.images.length).toBe(3)
  })

  it('C17 回收站条目本身被截断/超长：还原后五数组仍须等长', async () => {
    await setup({ [PD_KEY]: [markedEntry(D, 3)] })
    const { d } = await withEntry()
    d.trashEntry(d.getByDate(D)!.id)
    const t = d.trash.value[0]
    t.thumbs = ['data:image/jpeg;base64,TH#0']
    t.captions = []
    t.tags = [['T#0']]
    t.edits = [null]
    d.restoreTrashItem(t.id)
    const e = d.getByDate(D)!
    expect(e.images.length, 'images 长度').toBe(3)
    expect(e.thumbs.length, 'thumbs 必须被对齐到 images 长度').toBe(3)
    expect(e.captions.length, 'captions 必须被对齐到 images 长度').toBe(3)
    expect(e.tags.length, 'tags 必须被对齐到 images 长度').toBe(3)
    expect(e.edits.length, 'edits 必须被对齐到 images 长度').toBe(3)
  })

  it('C18 畸形回收站条目（thumbs 短于 images）走「单图还原」：不得破不变量', async () => {
    await setup({ [PD_KEY]: [markedEntry(D, 3)] })
    const { d } = await withEntry()
    d.trashImage(D, 1)
    const t = d.trash.value[0]
    t.thumbs = [] // 畸形：thumbs 为空但 images 有 1 张
    d.restoreTrashItem(t.id)
    const e = d.getByDate(D)!
    expect(e.thumbs.length, 'thumbs 必须被对齐到 images 长度').toBe(e.images.length)
    expect(e.captions.length).toBe(e.images.length)
    expect(e.tags.length).toBe(e.images.length)
    expect(e.edits.length).toBe(e.images.length)
  })
})

// ============================================================
// D. dailyPick 语义
// ============================================================
describe('QA-D · dailyPick 语义', () => {
  it('D1 越界 dailyPick（load 老数据）→ 归一为未选', async () => {
    await setup({ [PD_KEY]: [{ id: 'o', date: D, images: ['A', 'B'], dailyPick: 99 }] })
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    expect(d.getByDate(D)!.dailyPick == null, '越界 dailyPick 必须降级为未选').toBe(true)
  })

  it('D2 非法 dailyPick（字符串 / 小数）→ 未选', async () => {
    await setup({
      [PD_KEY]: [
        { id: 'o', date: D, images: ['A', 'B'], dailyPick: '1' },
        { id: 'o2', date: '2026-03-16', images: ['A', 'B'], dailyPick: 1.5 },
      ],
    })
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    expect(d.getByDate(D)!.dailyPick == null).toBe(true)
    expect(d.getByDate('2026-03-16')!.dailyPick == null).toBe(true)
  })

  it('D3 setDailyPick 越界 / 非法返回 false', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages(D, ['A', 'B'])
    expect(d.setDailyPick(D, 5)).toBe(false)
    expect(d.setDailyPick(D, -1)).toBe(false)
    expect(d.setDailyPick(D, 1.5)).toBe(false)
    expect(d.setDailyPick(D, 1)).toBe(true)
    expect(d.getByDate(D)!.dailyPick).toBe(1)
    expect(d.setDailyPick(D, null)).toBe(true)
    expect(d.getByDate(D)!.dailyPick).toBeNull()
  })

  it('D4 删掉 dailyPick 指向的那张 → 降级为未选（不再指向别的图）', async () => {
    await setup({ [PD_KEY]: [markedEntry(D, 3, { dailyPick: 1 })] })
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.trashImage(D, 1)
    expect(d.getByDate(D)!.dailyPick == null, '被删图是选中图 → dailyPick 必须置空').toBe(true)
  })

  it('D5 删掉 dailyPick 之前的图 → dailyPick 序号前移', async () => {
    await setup({ [PD_KEY]: [markedEntry(D, 3, { dailyPick: 2 })] })
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.trashImage(D, 0)
    expect(d.getByDate(D)!.dailyPick).toBe(1)
  })

  it('D6 moveImage 后 dailyPick 跟随被移动的那张图', async () => {
    await setup({ [PD_KEY]: [markedEntry(D, 4, { dailyPick: 0 })] })
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.moveImage(D, 0, 2)
    expect(d.getByDate(D)!.dailyPick, 'dailyPick 必须跟随被移动的图').toBe(2)
    expect(d.getByDate(D)!.images[2]).toBe('data:image/jpeg;base64,IMG#0')
  })

  it('D7 整天还原到「当天已有新图」的条目：dailyPick 索引按追加量偏移（restoredPick）', async () => {
    await setup({ [PD_KEY]: [markedEntry(D, 3, { dailyPick: 1 })] })
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    const oldPickImage = d.getByDate(D)!.images[1]
    d.trashEntry(d.getByDate(D)!.id)
    d.addImages(D, ['data:image/jpeg;base64,NEW'], undefined, ['data:image/jpeg;base64,NEWTH'])
    d.restoreTrashItem(d.trash.value[0].id)

    const e = d.getByDate(D)!
    expect(e.images.length).toBe(4)
    expect(e.dailyPick, '还原后 dailyPick 应偏移到 2（1 + 已有 1 张）').toBe(2)
    expect(e.images[e.dailyPick!], 'dailyPick 必须仍指向原来那张图').toBe(oldPickImage)
  })

  it('D8 buildDailyMoments：越界 dailyPick 降级 index 0 且 picked=false', () => {
    const mk = (date: string, n: number, pick?: number | null): PhotoEntry => ({
      id: date,
      date,
      images: Array.from({ length: n }, (_, i) => `I${i}`),
      thumbs: [],
      captions: [],
      tags: [],
      edits: [],
      dailyPick: pick,
      createdAt: '2026-01-01T00:00:00.000Z',
    })
    const ms = buildDailyMoments([mk(D, 3, 99)], D)
    expect(ms.length).toBe(1)
    expect(ms[0].index).toBe(0)
    expect(ms[0].picked).toBe(false)
    expect(ms[0].image).toBe('I0')

    const ms2 = buildDailyMoments([mk(D, 3, 2)], D)
    expect(ms2[0].index).toBe(2)
    expect(ms2[0].picked).toBe(true)

    const ms3 = buildDailyMoments([mk(D, 3, null)], D)
    expect(ms3[0].index).toBe(0)
    expect(ms3[0].picked).toBe(false)
  })

  it('D9 null vs undefined 语义：两者在消费侧必须等价（都降级 index 0）', () => {
    // 工程师提问点：alignDailyPick 对「显式清空(null)」「类型非法(undefined)」
    // 「越界降级(null)」三态是否自洽。判定依据：唯一消费点 buildDailyMoments
    // 用 typeof pick === 'number' 判定 ⇒ null 与 undefined 必须同义。
    const mk = (pick: number | null | undefined): PhotoEntry => ({
      id: 'x', date: D, images: ['I0', 'I1'], thumbs: [], captions: [], tags: [], edits: [],
      dailyPick: pick, createdAt: '2026-01-01T00:00:00.000Z',
    })
    const a = buildDailyMoments([mk(null)], D)[0]
    const b = buildDailyMoments([mk(undefined)], D)[0]
    expect(a.index, 'null 与 undefined 必须同样降级 index 0').toBe(0)
    expect(a.picked).toBe(false)
    expect(b.index).toBe(a.index)
    expect(b.picked).toBe(a.picked)
  })

  it('D10 单图软删↔还原：dailyPick 必须仍指向同一张图（往返守恒）', async () => {
    await setup({ [PD_KEY]: [markedEntry(D, 3, { dailyPick: 1 })] })
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    const pickedImage = d.getByDate(D)!.images[1] // IMG#1

    d.trashImage(D, 0) // 删掉 picked 之前那张 → dailyPick 前移
    expect(d.getByDate(D)!.dailyPick).toBe(0)

    d.restoreTrashItem(d.trash.value[0].id) // 还原回原位 → dailyPick 后移复原
    const e = d.getByDate(D)!
    expect(e.dailyPick, '往返后 dailyPick 必须重新指向原来那张图').toBe(1)
    expect(e.images[e.dailyPick!]).toBe(pickedImage)
  })

  it('D11 删掉「被选中的那张」再还原：dailyPick 的信息是否还能回来？', async () => {
    // 对抗序列：选中 IMG#1 → 软删 IMG#1（设计允许此时置 null）
    // → 还原 ⇒ 回收站条目是否携带了足够信息把 dailyPick 恢复回来？
    await setup({ [PD_KEY]: [markedEntry(D, 3, { dailyPick: 1 })] })
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.trashImage(D, 1) // 删掉被选中的那张
    expect(d.getByDate(D)!.dailyPick == null, '删掉选中图后 dailyPick 置 null（符合设计）').toBe(true)
    // 回收站条目必须记住「这张曾被选中」，否则还原后无法复原
    const t = d.trash.value[0]
    console.log('回收站条目 dailyPick =', JSON.stringify(t.dailyPick))
    d.restoreTrashItem(t.id)
    const e = d.getByDate(D)!
    console.log('还原后 dailyPick =', JSON.stringify(e.dailyPick))
    expect(e.dailyPick, '还原后 dailyPick 应复原为 1（被删的那张曾被选中）').toBe(1)
  })
})

// ============================================================
// E. 纯函数畸形输入边界
// ============================================================
describe('QA-E · 纯函数边界', () => {
  const mkEntry = (date: string, n: number, extra: Partial<PhotoEntry> = {}): PhotoEntry => ({
    id: `id_${date}`,
    date,
    images: Array.from({ length: n }, (_, i) => `I${date}#${i}`),
    thumbs: Array.from({ length: n }, (_, i) => `T${date}#${i}`),
    captions: Array.from({ length: n }, (_, i) => `C${date}#${i}`),
    tags: Array.from({ length: n }, (_, i) => [`tag${i}`]),
    edits: Array.from({ length: n }, () => null),
    createdAt: '2026-01-01T00:00:00.000Z',
    ...extra,
  })

  it('E1 buildPhotoSlides：空数组 / 零图条目 / 跨年日期倒序', () => {
    expect(buildPhotoSlides([])).toEqual([])
    expect(buildSlides([])).toEqual([])
    const slides = buildPhotoSlides([
      mkEntry('2025-12-31', 2),
      mkEntry('2026-01-01', 1),
      { ...mkEntry('2026-01-02', 0), images: [] },
    ])
    expect(slides.length).toBe(3)
    expect(slides[0].date).toBe('2026-01-01')
    expect(slides[1].date).toBe('2025-12-31')
    expect(slides.map((s) => s.index)).toEqual([0, 0, 1])
  })

  it('E2 buildPhotoSlides：同一天多图 → key 唯一且按图序升序', () => {
    const slides = buildPhotoSlides([mkEntry(D, 3)])
    expect(slides.map((s) => s.key)).toEqual([`${D}::I${D}#0`, `${D}::I${D}#1`, `${D}::I${D}#2`])
  })

  it('E3 isPhotoFilterEmpty：各种组合', () => {
    expect(isPhotoFilterEmpty({})).toBe(true)
    expect(isPhotoFilterEmpty({ keyword: '   ' })).toBe(true)
    expect(isPhotoFilterEmpty({ tags: [] })).toBe(true)
    expect(isPhotoFilterEmpty({ albumId: undefined })).toBe(true)
    expect(isPhotoFilterEmpty({ favoriteOnly: false })).toBe(true)
    expect(isPhotoFilterEmpty({ keyword: 'a' })).toBe(false)
    expect(isPhotoFilterEmpty({ dateFrom: '2026-01-01' })).toBe(false)
    expect(isPhotoFilterEmpty({ dateTo: '2026-01-01' })).toBe(false)
    expect(isPhotoFilterEmpty({ albumId: null })).toBe(false)
    expect(isPhotoFilterEmpty({ albumId: 'a1' })).toBe(false)
    expect(isPhotoFilterEmpty({ tags: ['x'] })).toBe(false)
    expect(isPhotoFilterEmpty({ favoriteOnly: true })).toBe(false)
  })

  it('E4 filterPhotoSlides 空条件 → 返回同一引用', () => {
    const slides = buildPhotoSlides([mkEntry(D, 2)])
    expect(filterPhotoSlides(slides, {})).toBe(slides)
    expect(filterPhotoSlides(slides, { keyword: '  ' })).toBe(slides)
    expect(filterPhotoSlides(slides, { tags: [] })).toBe(slides)
  })

  it('E5 matchesPhotoFilter：tags AND / albumId null / 关键词大小写', () => {
    const slide = buildPhotoSlides([mkEntry(D, 1, { tags: [['a', 'b']], caption: 'Hello' })])[0]
    expect(matchesPhotoFilter(slide, { tags: ['a'] })).toBe(true)
    expect(matchesPhotoFilter(slide, { tags: ['a', 'b'] })).toBe(true)
    expect(matchesPhotoFilter(slide, { tags: ['a', 'z'] })).toBe(false)
    expect(matchesPhotoFilter(slide, { albumId: null })).toBe(true)
    expect(matchesPhotoFilter(slide, { albumId: 'x' })).toBe(false)
    expect(matchesPhotoFilter(slide, { keyword: 'hello' })).toBe(true)
    expect(matchesPhotoFilter(slide, { keyword: 'HELLO' })).toBe(true)
    expect(matchesPhotoFilter(slide, { keyword: 'hello world' })).toBe(false)
  })

  it('E6 filterPhotoEntries：任一图命中即保留该天', () => {
    const entries = [mkEntry(D, 3, { captions: ['a', 'b', 'target'] })]
    expect(filterPhotoEntries(entries, { keyword: 'target' }).length).toBe(1)
    expect(filterPhotoEntries(entries, { keyword: 'nope' }).length).toBe(0)
  })

  it('E7 collectPhotoTags：空输入 / 计数 / 同数按字典序', () => {
    expect(collectPhotoTags([])).toEqual([])
    expect(allTags([])).toEqual([])
    const entries = [
      mkEntry('2026-01-01', 2, { tags: [['b', 'a'], ['a']] }),
      mkEntry('2026-01-02', 1, { tags: [['a']] }),
    ]
    const r = collectPhotoTags(entries)
    expect(r.find((x) => x.tag === 'a')!.count).toBe(3)
    expect(r.find((x) => x.tag === 'b')!.count).toBe(1)
    const sameCount = r.filter((x) => x.count === r[0].count).map((x) => x.tag)
    expect(sameCount).toEqual([...sameCount].sort())
  })

  it('E8 collectPhotoTags：重复标签（同一张图内）不得让计数虚高', async () => {
    // 真实可达路径：importJson 导入带重复标签的备份（alignTags 按设计不做去重）
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.importJson(
      JSON.stringify({
        entries: [{ id: 'dup', date: D, images: ['A'], thumbs: ['tA'], captions: ['cA'], tags: [['dup', 'dup']] }],
      }),
    )
    const e = d.getByDate(D)!
    expect(e.tags[0], '归一化层按设计保留重复（去重只在写入入口做）').toEqual(['dup', 'dup'])
    // 读路径必须稳健：同一张图上的重复标签只算 1 张
    const r = collectPhotoTags(d.entries.value)
    expect(r.length, '重复标签应合并为一个标签项').toBe(1)
    expect(r[0].count, '计数应按「图数」而非「出现次数」').toBe(1)
  })

  it('E9 buildTagGroups：同一张图在同一标签组内只出现一次', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.importJson(
      JSON.stringify({
        entries: [{ id: 'dup', date: D, images: ['A'], thumbs: ['tA'], captions: ['cA'], tags: [['dup', 'dup']] }],
      }),
    )
    const groups = buildTagGroups(d.entries.value)
    expect(groups.length).toBe(1)
    expect(groups[0].slides.length, '重复标签不得让同一张图在组内出现两次').toBe(1)
  })

  it('E10 buildTagGroups：空输入 → 空数组', () => {
    expect(buildTagGroups([])).toEqual([])
  })

  it('E11 buildDailyMoments：空输入 / 跨月跨年正序 / 今日排尾', () => {
    expect(buildDailyMoments([])).toEqual([])
    const entries = [mkEntry('2025-12-31', 1), mkEntry('2026-01-01', 1), mkEntry('2026-03-01', 1)]
    const ms = buildDailyMoments(entries, '2026-03-01')
    expect(ms.map((m) => m.date)).toEqual(['2025-12-31', '2026-01-01', '2026-03-01'])
  })

  it('E12 dailyRitualCue：四态边界', () => {
    const today = '2026-03-15'
    expect(dailyRitualCue([], today).kind).toBe('record-now')
    const todayEntry = mkEntry(today, 1)
    expect(dailyRitualCue([todayEntry], today).kind).toBe('keep-streak')
    const three = ['2026-03-13', '2026-03-14', '2026-03-15'].map((d) => mkEntry(d, 1))
    expect(dailyRitualCue(three, today).kind).toBe('milestone')
    expect(PHOTO_STREAK_MILESTONES).toContain(3)
    const old = mkEntry('2026-03-01', 1)
    expect(dailyRitualCue([old], today).kind).toBe('silence')
    expect(PHOTO_SILENCE_DAYS).toBe(7)
    const six = mkEntry('2026-03-09', 1)
    expect(dailyRitualCue([six], today).kind).not.toBe('silence')
  })

  it('E13 buildSlideshowPlaylist：各 source 行为', () => {
    const entries = [
      mkEntry('2026-03-15', 2, { favorites: [true, false], albumId: 'al1' }),
      mkEntry('2026-03-14', 1, { albumId: 'al2' }),
    ]
    expect(buildSlideshowPlaylist(entries, 'corridor').length).toBe(3)
    // A1 按图：favorites=[true,false] ⇒ favorites 源只出收藏的那 1 张（旧按天语义为 2）
    expect(buildSlideshowPlaylist(entries, 'favorites').length).toBe(1)
    expect(buildSlideshowPlaylist(entries, 'album:al1').length).toBe(2)
    expect(buildSlideshowPlaylist(entries, 'daily').length).toBe(2)
    expect(buildSlideshowPlaylist(entries, 'filter', { keyword: 'nope' }).length).toBe(0)
    expect(buildSlideshowPlaylist([], 'corridor')).toEqual([])
  })

  it('E14 buildSlideshowPlaylist daily：每日一瞬正序（回望视角）', () => {
    const entries = [mkEntry('2026-03-15', 1), mkEntry('2026-03-13', 1), mkEntry('2026-03-14', 1)]
    const pl = buildSlideshowPlaylist(entries, 'daily')
    expect(pl.map((s) => s.date)).toEqual(['2026-03-13', '2026-03-14', '2026-03-15'])
  })

  it('E15 groupEntriesByMonth：跨年跨月倒序 + 空输入', () => {
    expect(groupEntriesByMonth([])).toEqual([])
    const g = groupEntriesByMonth([mkEntry('2025-12-31', 1), mkEntry('2026-01-01', 1), mkEntry('2026-01-15', 1)])
    expect(g.map((x) => x.key)).toEqual(['2026-01', '2025-12'])
    expect(g[0].label).toBe('2026 年 1 月')
    expect(g[0].entries.length).toBe(2)
  })

  it('E16 photoMonthKey：非法输入 → 空串', () => {
    expect(photoMonthKey('2026-03-15')).toBe('2026-03')
    expect(photoMonthKey('bad')).toBe('')
    expect(photoMonthKey('')).toBe('')
  })

  it('E17 computePhotoStreak：空输入 / 跨月连续', () => {
    expect(computePhotoStreak([]).current).toBe(0)
    const cross = ['2026-01-30', '2026-01-31', '2026-02-01'].map((d) => mkEntry(d, 1))
    const s = computePhotoStreak(cross, '2026-02-01')
    expect(s.current).toBe(3)
    expect(s.best).toBe(3)
  })

  it('E18 findPhotosOnThisDay：跨年只看往年', () => {
    const entries = [mkEntry('2025-03-15', 1), mkEntry('2026-03-03-15' as any, 1), mkEntry('2024-03-15', 1)]
    const r = findPhotosOnThisDay(entries, '2026-03-15')
    expect(r.map((x) => x.yearsAgo)).toEqual([1, 2])
  })

  it('E19 buildPhotoMonthGrid：跨年 12 月 / 1 月网格不串月', () => {
    const g = buildPhotoMonthGrid([mkEntry('2025-12-15', 1)], 2025, 11, '2025-12-15')
    expect(g.label).toBe('2025 年 12 月')
    expect(g.cells.filter((c) => c.isCurrentMonth).length).toBe(31)
    expect(g.cells.find((c) => c.date === '2025-12-15')?.count).toBe(1)
  })

  it('E20 buildPhotoHeatmap / heatmapMonthLabels：53 列 × 7 格，跨年刻度', () => {
    const w = buildPhotoHeatmap([mkEntry('2026-03-15', 1)], '2026-03-15')
    expect(w.length).toBe(53)
    expect(w.every((x) => x.cells.length === 7)).toBe(true)
    const labels = heatmapMonthLabels(w)
    expect(labels.length).toBeGreaterThan(0)
    expect(labels[0].label).toMatch(/^\d+月$/)
  })

  it('E21 resolvePhotoRef：空 / 越界 / 负数 / 非整数 / imageKey 命中', () => {
    const entries = [mkEntry(D, 3)]
    expect(resolvePhotoRef([], { date: D, index: 0 })).toBeNull()
    expect(resolvePhotoRef(entries, { date: '', index: 0 })).toBeNull()
    expect(resolvePhotoRef(entries, { date: '1999-01-01', index: 0 })).toBeNull()
    expect(resolvePhotoRef([{ ...mkEntry(D, 0), images: [] }], { date: D, index: 0 })).toBeNull()
    expect(resolvePhotoRef(entries, { date: D, index: 99 })!.index).toBe(2)
    expect(resolvePhotoRef(entries, { date: D, index: -5 })!.index).toBe(0)
    expect(resolvePhotoRef(entries, { date: D, index: 1.5 })!.index).toBe(0)
    const key = buildPhotoImageKey(entries[0].images[2])
    expect(resolvePhotoRef(entries, { date: D, index: 0, imageKey: key })!.index).toBe(2)
    expect(resolvePhotoRef(entries, { date: D, index: 1, imageKey: 'NOPE' })!.index).toBe(1)
  })

  it('E22 normalizeEdit：null / undefined / NaN / 小数 / 负数 / >3', () => {
    expect(normalizeEdit(null)).toEqual({ rotateTurns: 0, flipped: false, filter: 'none' })
    expect(normalizeEdit(undefined)).toEqual({ rotateTurns: 0, flipped: false, filter: 'none' })
    expect(normalizeEdit({ rotateTurns: NaN }).rotateTurns).toBe(0)
    expect(normalizeEdit({ rotateTurns: 1.5 }).rotateTurns).toBe(0)
    expect(normalizeEdit({ rotateTurns: -1 }).rotateTurns).toBe(3)
    expect(normalizeEdit({ rotateTurns: 5 }).rotateTurns).toBe(1)
    expect(normalizeEdit({ rotateTurns: 4 }).rotateTurns).toBe(0)
    expect(normalizeEdit({ flipped: 'yes' as any }).flipped).toBe(false)
    expect(normalizeEdit({ filter: 'nope' }).filter).toBe('none')
    expect(normalizeEdit({ filter: 'mono' }).filter).toBe('mono')
  })

  it('E23 normalizeEdit：未知 filter 必须是「白名单命中」而非「原型链命中」', () => {
    // 'toString' / 'constructor' / 'valueOf' 都在 Object.prototype 上，
    // 用 `in` 判定会被误判为合法滤镜 ⇒ 脏 filter 被写进数据层
    expect(normalizeEdit({ filter: 'toString' }).filter, 'toString 不是合法滤镜').toBe('none')
    expect(normalizeEdit({ filter: 'constructor' }).filter, 'constructor 不是合法滤镜').toBe('none')
    expect(normalizeEdit({ filter: 'valueOf' }).filter, 'valueOf 不是合法滤镜').toBe('none')
    expect(normalizeEdit({ filter: 'hasOwnProperty' }).filter, 'hasOwnProperty 不是合法滤镜').toBe('none')
  })

  it('E24 filterToCssFilter：未知 id → none（含原型链 id）', () => {
    expect(filterToCssFilter('nope')).toBe('none')
    expect(filterToCssFilter('')).toBe('none')
    expect(filterToCssFilter('toString'), '原型链 id 必须返回 none 而不是函数').toBe('none')
    expect(filterToCssFilter('constructor'), '原型链 id 必须返回 none 而不是函数').toBe('none')
    expect(typeof filterToCssFilter('mono')).toBe('string')
    for (const k of Object.keys(FILTER_PRESETS)) {
      expect(typeof filterToCssFilter(k)).toBe('string')
      expect(FILTER_LABELS[k], `FILTER_LABELS 缺 ${k}`).toBeTruthy()
    }
  })

  it('E25 setFilter：非法 id → none（含原型链 id）', () => {
    const base = { rotateTurns: 0, flipped: false, filter: 'none' }
    expect(setFilter(base, 'mono').filter).toBe('mono')
    expect(setFilter(base, 'toString').filter, '原型链 id 不得被接受').toBe('none')
    expect(setFilter(base, 'constructor').filter, '原型链 id 不得被接受').toBe('none')
  })

  it('E26 rotateEdit / flipEdit / isEditEmpty：纯函数 + 不改入参', () => {
    const e = { rotateTurns: 0, flipped: false, filter: 'none' }
    const snapshot = { ...e }
    let cur = e
    for (let i = 0; i < 4; i++) cur = rotateEdit(cur)
    expect(cur.rotateTurns).toBe(0)
    expect(rotateEdit(e).rotateTurns).toBe(1)
    expect(flipEdit(e).flipped).toBe(true)
    expect(flipEdit(flipEdit(e)).flipped).toBe(false)
    expect(isEditEmpty(e)).toBe(true)
    expect(isEditEmpty(rotateEdit(e))).toBe(false)
    expect(e).toEqual(snapshot)
  })

  it('E27 planDraw：90/270 互换宽高；0/180 不换；非法尺寸 → 0', () => {
    const p90 = planDraw({ rotateTurns: 1, flipped: false, filter: 'none' }, 100, 50)
    expect(p90.dstW).toBe(50)
    expect(p90.dstH).toBe(100)
    expect(p90.swapped).toBe(true)
    const p270 = planDraw({ rotateTurns: 3, flipped: false, filter: 'none' }, 100, 50)
    expect(p270.swapped).toBe(true)
    const p180 = planDraw({ rotateTurns: 2, flipped: false, filter: 'none' }, 100, 50)
    expect(p180.dstW).toBe(100)
    expect(p180.dstH).toBe(50)
    expect(p180.swapped).toBe(false)
    const bad = planDraw({ rotateTurns: 0, flipped: false, filter: 'none' }, NaN, -3)
    expect(bad.srcW).toBe(0)
    expect(bad.srcH).toBe(0)
    expect(bad.dstW).toBe(0)
    expect(planDraw({ rotateTurns: 0, flipped: false, filter: 'none' }, Infinity, 10).srcW).toBe(0)
  })

  it('E28 filter 的「可选参数」路径不得抛异常（buildSlideshowPlaylist 不传 filter）', () => {
    // 契约：isPhotoFilterEmpty(filter: IPhotoFilter) / filterPhotoSlides(slides, filter)
    // 的 filter 是**必填非空**（设计文档 §3.6 签名如此）⇒ 传 null 不属契约内。
    // 但 source='filter' 时 filter 是**可选**（buildSlideshowPlaylist 第三参），
    // 该路径必须自洽（源码用 filter ?? {} 兜底）。
    expect(() => buildSlideshowPlaylist([mkEntry(D, 2)], 'filter')).not.toThrow()
    expect(buildSlideshowPlaylist([mkEntry(D, 2)], 'filter').length).toBe(2)
    expect(() => buildSlideshowPlaylist([mkEntry(D, 2)], 'filter', undefined)).not.toThrow()
  })

  it('E29 buildDailyMoments / buildSlideshowPlaylist 空输入不得抛异常', () => {
    expect(() => buildDailyMoments([])).not.toThrow()
    expect(() => buildSlideshowPlaylist([], 'corridor')).not.toThrow()
    expect(() => buildSlideshowPlaylist([], 'daily')).not.toThrow()
    expect(() => buildSlideshowPlaylist([], 'filter')).not.toThrow()
    expect(() => buildSlideshowPlaylist([], 'album:')).not.toThrow()
    expect(() => buildTagGroups([])).not.toThrow()
    expect(() => collectPhotoTags([])).not.toThrow()
  })

  it('E30 groupEntriesByMonth：畸形日期不得崩、不得产出垃圾月键', () => {
    const g = groupEntriesByMonth([mkEntry('not-a-date', 1), mkEntry('2026-03-15', 1)])
    expect(g.every((x) => /^\d{4}-\d{2}$/.test(x.key)), '月键必须是合法 YYYY-MM').toBe(true)
  })
})

// ============================================================
// F. 零运行时依赖（无循环依赖）
// ============================================================
describe('QA-F · 零运行时依赖（photo-edit / photo-diary-ref 只 import type）', () => {
  const read = (f: string) => readFileSync(resolve(process.cwd(), 'src/modules/anchor', f), 'utf-8')

  it('F1 photo-edit.ts 不得有指向 photo-diary 的运行时 import', () => {
    const src = read('photo-edit.ts')
    const runtimeImports = src.match(/^import\s+(?!type\b)[^;]*from\s+['"][^'"]+['"]/gm) ?? []
    for (const imp of runtimeImports) {
      expect(imp, `photo-edit.ts 出现运行时依赖：${imp}`).not.toMatch(/photo-diary/)
    }
    expect(src, 'photo-edit.ts 必须对 photo-diary 只 import type').toMatch(/import type \{[^}]*\} from '\.\/photo-diary'/)
  })

  it('F2 photo-diary-ref.ts 不得有指向 photo-diary 的运行时 import', () => {
    const src = read('photo-diary-ref.ts')
    const runtimeImports = src.match(/^import\s+(?!type\b)[^;]*from\s+['"][^'"]+['"]/gm) ?? []
    for (const imp of runtimeImports) {
      expect(imp, `photo-diary-ref.ts 出现运行时依赖：${imp}`).not.toMatch(/photo-diary/)
    }
    expect(src, 'photo-diary-ref.ts 必须对 photo-diary 只 import type').toMatch(/import type \{[^}]*\} from '\.\/photo-diary'/)
  })

  it('F3 photo-edit.ts / photo-diary-ref.ts 零 DOM 依赖（不出现 document / window / canvas）', () => {
    // ⚠️ 必须先剥掉注释再扫：文件头注释里合法地提到 toDataURL（说明 happy-dom 的 canvas 是空壳）
    const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    for (const f of ['photo-edit.ts', 'photo-diary-ref.ts']) {
      const src = stripComments(read(f))
      expect(src, `${f} 不得触碰 DOM`).not.toMatch(/\bdocument\b/)
      expect(src, `${f} 不得触碰 DOM`).not.toMatch(/\bwindow\b/)
      expect(src, `${f} 不得触碰 DOM`).not.toMatch(/getContext|toDataURL|createElement|canvas/)
    }
  })

  it('F4 反向：photo-diary.ts 可运行时 import photo-edit（单向依赖，非环）', () => {
    const src = read('photo-diary.ts')
    expect(src).toMatch(/from '\.\/photo-edit'/)
    expect(src).toMatch(/from '\.\/photo-diary-analytics'/)
  })
})

// ============================================================
// G. T06-2 重复照片清理守恒（purgeDuplicates(findDuplicatePhotos(entries))）
//    依据：§8.1 铁律 1（六数组同序等长）+ 铁律 4（软删全字段、张数守恒）
//    攻击点：同日降序删除不移位；跨天多组混合；某天全删走整条回收。
// ============================================================
describe('QA-G · T06-2 重复照片清理守恒', () => {
  /** 造一条允许「同图多副本」的条目：indices 决定每位的身份标记（可重复） */
  function dupEntry(date: string, indices: number[]): PhotoEntry {
    const ms = indices.map((i) => marked(i))
    return {
      id: `e_${date}_${indices.join('-')}`,
      date,
      images: ms.map((m) => m.image),
      thumbs: ms.map((m) => m.thumb),
      captions: ms.map((m) => m.caption),
      tags: ms.map((m) => [m.tag]),
      edits: ms.map((m) => m.edit),
      // 第六数组 favorites 也带上（0/3/6… 号位收藏），全 false 时 alignEntry 会省略
      favorites: indices.map((i) => i % 3 === 0),
      createdAt: '2026-03-15T00:00:00.000Z',
    }
  }

  it('G1 多天多张（跨天/同日重复）⇒ purgeDuplicates(findDuplicatePhotos(entries)) 张数守恒 + 六数组等长', async () => {
    await setup({
      [PD_KEY]: [
        dupEntry('2026-03-10', [0, 1, 0]), // 同日重复：IMG#0 ×2
        dupEntry('2026-03-11', [1, 2]),    // 跨天重复：IMG#1（与 03-10）
        dupEntry('2026-03-12', [0, 1, 2]), // 跨天重复：IMG#0 / IMG#1 / IMG#2（与 03-11）
      ],
    })
    const { usePhotoDiary } = await loadModule()
    const { findDuplicatePhotos } = await import('../photo-diary-analytics')
    const d = usePhotoDiary()
    d.load()

    const before = d.entries.value.reduce((s, e) => s + e.images.length, 0)
    expect(before).toBe(8)

    // 三个指纹组；组间顺序 = keep 首次出现的扫描顺序
    const groups = findDuplicatePhotos(d.entries.value)
    expect(groups.map((g) => g.image)).toEqual([
      'data:image/jpeg;base64,IMG#0',
      'data:image/jpeg;base64,IMG#1',
      'data:image/jpeg;base64,IMG#2',
    ])
    expect(groups.map((g) => `${g.keep.date}#${g.keep.index}`)).toEqual([
      '2026-03-10#0', '2026-03-10#1', '2026-03-11#1',
    ])
    // dupes 按 (date 升序, index 升序)：purge 同日降序删除的前提
    expect(groups[0].dupes.map((h) => `${h.date}#${h.index}`)).toEqual(['2026-03-10#2', '2026-03-12#0'])
    expect(groups[1].dupes.map((h) => `${h.date}#${h.index}`)).toEqual(['2026-03-11#0', '2026-03-12#1'])
    expect(groups[2].dupes.map((h) => `${h.date}#${h.index}`)).toEqual(['2026-03-12#2'])

    const removed = d.purgeDuplicates(groups)
    expect(removed, '删除张数 = 各组 dupes 数之和').toBe(5)

    // 守恒：库中张数 + 回收站总张数 == 初始库张数
    const lib = d.entries.value.reduce((s, e) => s + e.images.length, 0)
    const trash = d.trash.value.reduce((s, t) => s + t.images.length, 0)
    expect(lib + trash, '库 + 回收站必须守恒').toBe(before)
    expect(lib).toBe(3)
    expect(d.trash.value.length).toBe(5)

    // 库内留下的正是各组的 keep（顺序保持、身份不错位）
    expect(d.getByDate('2026-03-10')!.images).toEqual([
      'data:image/jpeg;base64,IMG#0',
      'data:image/jpeg;base64,IMG#1',
    ])
    expect(d.getByDate('2026-03-11')!.images).toEqual(['data:image/jpeg;base64,IMG#2'])
    // 03-12 三张全是副本 ⇒ 整条消失
    expect(d.getByDate('2026-03-12')).toBeUndefined()

    // 每条 entry 六数组等长（复用既有五数组 helper + favorites 第六数组）
    for (const e of d.entries.value) {
      assertFiveArrays(e, `purge 后 ${e.date}`)
      if (e.favorites) {
        expect(e.favorites.length, `purge 后 ${e.date}: favorites 长度`).toBe(e.images.length)
      }
    }

    // 回收站每条只带 1 张（单图回收语义）；favorites 全 false 时按存储约定省略，给了就必须等长
    for (const t of d.trash.value) {
      expect(t.images.length).toBe(1)
      if (t.favorites) expect(t.favorites.length).toBe(1)
    }

    // 清理后不得再有重复（幂等收敛）
    expect(findDuplicatePhotos(d.entries.value)).toEqual([])
  })

  it('G2 同日三副本降序删除对抗：purge 后原顺序一张不错杀', async () => {
    await setup({ [PD_KEY]: [dupEntry(D, [5, 5, 5, 6])] }) // IMG#5 ×3 + IMG#6
    const { usePhotoDiary } = await loadModule()
    const { findDuplicatePhotos } = await import('../photo-diary-analytics')
    const d = usePhotoDiary()
    d.load()
    const before = d.getByDate(D)!.images.length

    const groups = findDuplicatePhotos(d.entries.value)
    expect(groups.length).toBe(1)
    expect(groups[0].dupes.map((h) => h.index)).toEqual([1, 2]) // 降序删 2 → 1

    expect(d.purgeDuplicates(groups)).toBe(2)
    const e = d.getByDate(D)!
    // 留下 keep（IMG#5, index 0）与独一张（IMG#6, 原 index 3）
    expect(e.images).toEqual(['data:image/jpeg;base64,IMG#5', 'data:image/jpeg;base64,IMG#6'])
    assertFiveArrays(e, 'G2 purge 后')
    const lib = d.entries.value.reduce((s, x) => s + x.images.length, 0)
    const trash = d.trash.value.reduce((s, t) => s + t.images.length, 0)
    expect(lib + trash).toBe(before)
  })

  it('G3 防御：dupes 里混入 keep 坐标时不删保留张（防误操作保留错张）', async () => {
    await setup({ [PD_KEY]: [dupEntry(D, [7, 7])] })
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    // 手工构造：keep 是 index 0，dupes 里又塞了一个 index 0（脏输入）
    const hit = (index: number) => ({
      date: D,
      index,
      thumb: d.getByDate(D)!.thumbs[index],
      caption: d.getByDate(D)!.captions[index],
      favorite: false,
      edited: false,
    })
    const group = {
      image: 'data:image/jpeg;base64,IMG#7',
      count: 2,
      keep: hit(0),
      dupes: [hit(0), hit(1)],
    }
    expect(d.purgeDuplicates([group])).toBe(1)
    // 只删了 index 1；keep（index 0）仍在
    expect(d.getByDate(D)!.images).toEqual(['data:image/jpeg;base64,IMG#7'])
    expect(d.getByDate(D)!.images.length).toBe(1)
  })
})

// ============================================================
// H. T06-3 存储用量守恒（photoDiaryUsage / photoStorageDetail 口径一致）
//    依据：§8.1 铁律（数据不变量）+ canWrite 字符口径单一事实源
//    攻击点：分项算错总量；实测值（KV 落盘）与纯函数口径分裂；meta 负值。
// ============================================================
describe('QA-H · T06-3 存储用量守恒', () => {
  it('H1 守恒强断言：photoDiaryUsage(entries).totalChars === JSON.stringify(entries).length', () => {
    const entries = [markedEntry(D, 3), markedEntry('2026-03-16', 2)]
    // 同一对象两次 stringify 必须稳定相等（防实现里分项算错总量）
    expect(JSON.stringify(entries)).toBe(JSON.stringify(entries))
    expect(photoDiaryUsage(entries).totalChars).toBe(JSON.stringify(entries).length)
  })

  it('H2 实测一致：save 后 photoStorageDetail().diaryChars === photoDiaryUsage(entries).totalChars', async () => {
    await setup({ [PD_KEY]: [markedEntry(D, 3), markedEntry('2026-03-16', 2)] })
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    // 走正常写入入口（save ⇒ setKV 全量序列化落盘）
    d.addImages(D, ['data:image/jpeg;base64,EXTRA'], undefined, ['data:image/jpeg;base64,EXT'])
    // Must flush before snapshotting disk-backed detail; otherwise diaryChars
    // reflects the pre-write schema while totalChars reads the new in-memory entries.
    await flushW1()

    const u = photoDiaryUsage(d.entries.value)
    const detail = d.photoStorageDetail()
    expect(detail.backend).toBe('localStorage')
    // KV 实测（落盘值重新 stringify）与纯函数口径（内存 entries stringify）必须相等
    expect(detail.diaryChars).toBe(u.totalChars)
    expect(detail.totalChars).toBe((globalThis as any).localStorage.getItem('heartflow:storage').length)
  })

  it('H3 分项和 ≤ 总量（metaChars 非负 ⇒ images + thumbs ≤ total）', () => {
    const entries = [markedEntry(D, 4)]
    const u = photoDiaryUsage(entries)
    expect(u.imagesChars + u.thumbsChars).toBeLessThanOrEqual(u.totalChars)
    expect(u.metaChars).toBe(u.totalChars - u.imagesChars - u.thumbsChars)
    expect(u.metaChars).toBeGreaterThanOrEqual(0)
  })
})

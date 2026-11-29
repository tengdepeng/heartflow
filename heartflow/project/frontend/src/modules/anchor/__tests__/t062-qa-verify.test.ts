// ============================================================
// T06-2 QA 独立对抗性验证（Edward · fresh eyes，ROUND 1）
// ------------------------------------------------------------
// ⚠️ 本文件是 QA 独立对抗用例，**不复用工程师的断言与数据**：
//    自有「副本身份标记」工厂 —— 同一指纹图的各副本共享 image 字符串，
//    但 thumb/caption/tag/edit/favorite 逐副本唯一 ⇒ 可精确判定
//    「哪一张被删 / 哪一张被留 / 回收站带走的是哪一张的元数据」。
//
// 攻击面（对应验证靶心）：
//  V1  同日降序删除不移位（三副本 / 两副本两种形态）
//  V2  守恒对抗：3 天 × 4 张（跨天重复 + 同日重复 + 收藏/标签/编辑/每日一瞬）
//      + purge 后库+回收站张数守恒 + 六数组等长 + 回收站元数据与被删张一致
//      + 还原闭环（dailyPick 指回被还原张）
//  V3  keep 可传：手工换 keep ⇒ 删的是原 keep，库内留新 keep
//  V4  keep 坐标防御：dupes 混入 keep 坐标 ⇒ 不删保留张
//  V5  空转：purgeDuplicates([]) ⇒ 0 且 entries/trash 深拷贝不变
//  V6  dailyPick 语义 + 还原闭环（单图路径 & 整条回收路径）
//  V7  dailyPick 位移：删 pick 之前的图 ⇒ 左移后仍指同一张
//  V8  UI 层：面板挂载 → pd-mode-dupes → 切 keep → 清理此组 → 库留新 keep
//  V9  多组同日混合降序 + 组间序 = keep 首现序 + dupes (date,index) 升序
//  V10 脏输入文档行为：dupes 含越界 index ⇒ trashImage 失败即 break（防错删）
//  V11 纯函数边界：空串 images 跳过 + thumb 回退 + favorites?.[i]===true 读取
//  V12 持久化落地 + 软删唯一入口行为证据（originalIndex = 被删下标 ⇒ trashImage 路径）
// ============================================================
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../../engine/storage/__tests__/test-utils'

/** After vi.resetModules() a static import points at the old core instance. */
let flushT062: () => Promise<void> = async () => {}

const PD_KEY = 'hf:anchor:photo_diary'
const TRASH_KEY = 'hf:anchor:photo_trash'

async function setup(kvStore: Record<string, any> = {}) {
  await flushT062()
  vi.resetModules()
  const mock = createMockStorage()
  mock.setItem('heartflow:storage', JSON.stringify({ version: 10, kvStore, sessions: [], crystals: [] }))
  ;(globalThis as any).localStorage = mock
  const core = await import('../../../engine/storage/core')
  core.invalidateCache()
  flushT062 = core.flushStorage
  return mock
}

async function loadDiary() {
  return await import('../photo-diary')
}
async function loadAnalytics() {
  return await import('../photo-diary-analytics')
}

const FP = (fp: string) => `data:image/jpeg;base64,FP#${fp}`

// ------------------------------------------------------------
// 副本身份标记工厂
// ------------------------------------------------------------
interface CopyMeta {
  fp: string
  thumb: string
  caption: string
  tags: string[]
  edit: { rotateTurns: number; flipped: boolean; filter: string }
  fav: boolean
}

let copySeq = 0
beforeEach(() => {
  vi.restoreAllMocks()
})

/**
 * 造一天：specs 每位 { fp, fav }；同 fp 多份即「同日重复」。
 * 返回 entry（可直接进 kvStore，走 load 归一化）+ 注册表（date#index → 元数据）。
 */
function buildDay(
  date: string,
  specs: { fp: string; fav?: boolean }[],
  pick?: number,
): { entry: any; reg: Map<string, CopyMeta> } {
  const reg = new Map<string, CopyMeta>()
  const metas: CopyMeta[] = specs.map((s, i) => {
    const no = copySeq++
    const meta: CopyMeta = {
      fp: s.fp,
      thumb: `data:image/jpeg;base64,TH#${s.fp}#${no}`,
      caption: `CAP#${s.fp}#${no}`,
      tags: [`TAG#${s.fp}#${no}`],
      // rotateTurns 取 1..3（0 翻转 false 会被 alignEdits 归为空态 null，不能作身份标记）
      edit: { rotateTurns: (no % 3) + 1, flipped: no % 2 === 0, filter: 'none' },
      fav: !!s.fav,
    }
    reg.set(`${date}#${i}`, meta)
    return meta
  })
  const entry: any = {
    id: `e_${date}_${copySeq}`,
    date,
    images: metas.map((m) => FP(m.fp)),
    thumbs: metas.map((m) => m.thumb),
    captions: metas.map((m) => m.caption),
    tags: metas.map((m) => m.tags),
    edits: metas.map((m) => m.edit),
    favorites: metas.map((m) => m.fav),
    createdAt: '2026-05-01T00:00:00.000Z',
  }
  if (typeof pick === 'number') entry.dailyPick = pick
  return { entry, reg }
}

const libCount = (d: any) => d.entries.value.reduce((s: number, e: any) => s + e.images.length, 0)
const trashCount = (d: any) => d.trash.value.reduce((s: number, t: any) => s + t.images.length, 0)

/** 六数组硬不变量：images/thumbs/captions/tags/edits/favorites 同序等长 */
function assertSixArrays(e: any, label: string) {
  const n = e.images.length
  expect(e.thumbs.length, `${label}: thumbs 等长`).toBe(n)
  expect(e.captions.length, `${label}: captions 等长`).toBe(n)
  expect(e.tags.length, `${label}: tags 等长`).toBe(n)
  expect(e.edits.length, `${label}: edits 等长`).toBe(n)
  if (e.favorites !== undefined) {
    expect(e.favorites.length, `${label}: favorites 等长`).toBe(n)
  }
}

/** 第 i 位六数组逐项归属正确（按注册表元数据） */
function assertCopyAt(e: any, i: number, meta: CopyMeta, label: string) {
  expect(e.images[i], `${label}: images[${i}] 指纹`).toBe(FP(meta.fp))
  expect(e.thumbs[i], `${label}: thumbs[${i}] 归属`).toBe(meta.thumb)
  expect(e.captions[i], `${label}: captions[${i}] 归属`).toBe(meta.caption)
  expect(e.tags[i], `${label}: tags[${i}] 归属`).toEqual(meta.tags)
  expect(e.edits[i], `${label}: edits[${i}] 归属`).toEqual(meta.edit)
  // 读取收藏态一律 favorites?.[i] === true（省略数组时即 false）
  expect(e.favorites?.[i] === true, `${label}: favorites[${i}] 归属`).toBe(meta.fav)
}

/** 回收站单图条目必须恰好带走「被删那一张」的全字段元数据 */
function assertTrashCarries(t: any, reg: Map<string, CopyMeta>, label: string) {
  expect(t.images.length, `${label}: 回收站条目只带 1 张`).toBe(1)
  expect(t.images[0].startsWith('data:image/jpeg;base64,FP#'), `${label}: 图像是库内 dataURL`).toBe(true)
  const key = `${t.date}#${t.originalIndex}`
  const meta = reg.get(key)
  expect(meta, `${label}: 回收站条目应能定位到原副本 ${key}`).toBeTruthy()
  expect(t.thumbs[0], `${label}: thumbs 归属`).toBe(meta!.thumb)
  expect(t.captions[0], `${label}: captions 归属`).toBe(meta!.caption)
  expect(t.tags?.[0], `${label}: tags 归属`).toEqual(meta!.tags)
  expect(t.edits?.[0], `${label}: edits 归属`).toEqual(meta!.edit)
  // 收藏态：true ⇒ [true]；false ⇒ 按存储约定省略（alignEntry 全 false 不落盘）
  if (meta!.fav) {
    expect(t.favorites, `${label}: 被删张是收藏张 ⇒ favorites 必须携带`).toEqual([true])
  } else {
    expect(t.favorites == null || t.favorites[0] === false, `${label}: 非收藏张不得误标收藏`).toBe(true)
  }
}

// ============================================================
// V1 · 同日降序删除不移位
// ============================================================
describe('QA-V1 · 同日降序删除不移位', () => {
  it('V1a 同日 [A,B,A,A,C]（A 重复于 2,3）purge ⇒ 库剩 [A,B,C] 且逐项归属不变', async () => {
    const day = buildDay('2026-05-01', [
      { fp: 'A' }, // #0 keep
      { fp: 'B' }, // #1 独一张
      { fp: 'A' }, // #2 dupe
      { fp: 'A' }, // #3 dupe
      { fp: 'C' }, // #4 独一张
    ])
    await setup({ [PD_KEY]: [day.entry] })
    const { usePhotoDiary } = await loadDiary()
    const { findDuplicatePhotos } = await loadAnalytics()
    const d = usePhotoDiary()
    d.load()

    const groups = findDuplicatePhotos(d.entries.value)
    expect(groups.length).toBe(1)
    expect(groups[0].keep.index).toBe(0)
    // dupes 必须 (date,index) 升序 —— purge 同日降序删除的前提
    expect(groups[0].dupes.map((h: any) => h.index)).toEqual([2, 3])

    expect(d.purgeDuplicates(groups)).toBe(2)
    const e = d.getByDate('2026-05-01')!
    // 若误用升序：先删 2 ⇒ [A,B,A,C]，再删「3」实际删掉 C ⇒ [A,B,A]（错）
    expect(e.images).toEqual([FP('A'), FP('B'), FP('C')])
    assertSixArrays(e, 'V1a purge 后')
    // 留下的是 keep（#0）与两张独一张（#1/#4），归属逐一核对
    assertCopyAt(e, 0, day.reg.get('2026-05-01#0')!, 'V1a')
    assertCopyAt(e, 1, day.reg.get('2026-05-01#1')!, 'V1a')
    assertCopyAt(e, 2, day.reg.get('2026-05-01#4')!, 'V1a')
    // 回收站两张正是 #2/#3，元数据逐项一致
    expect(d.trash.value.length).toBe(2)
    for (const t of d.trash.value) assertTrashCarries(t, day.reg, 'V1a trash')
  })

  it('V1b 同日 [A,B,A,C]（A 只重复于 2）purge ⇒ 库剩 [A,B,C]', async () => {
    const day = buildDay('2026-05-01', [{ fp: 'A' }, { fp: 'B' }, { fp: 'A' }, { fp: 'C' }])
    await setup({ [PD_KEY]: [day.entry] })
    const { usePhotoDiary } = await loadDiary()
    const { findDuplicatePhotos } = await loadAnalytics()
    const d = usePhotoDiary()
    d.load()

    const groups = findDuplicatePhotos(d.entries.value)
    expect(groups[0].dupes.map((h: any) => h.index)).toEqual([2])
    expect(d.purgeDuplicates(groups)).toBe(1)
    const e = d.getByDate('2026-05-01')!
    expect(e.images).toEqual([FP('A'), FP('B'), FP('C')])
    assertSixArrays(e, 'V1b purge 后')
    assertCopyAt(e, 0, day.reg.get('2026-05-01#0')!, 'V1b')
    assertCopyAt(e, 1, day.reg.get('2026-05-01#1')!, 'V1b')
    assertCopyAt(e, 2, day.reg.get('2026-05-01#3')!, 'V1b')
    expect(d.trash.value.length).toBe(1)
    assertTrashCarries(d.trash.value[0], day.reg, 'V1b trash')
  })
})

// ============================================================
// V2 · 守恒对抗（3 天 × 4 张，跨天 + 同日 + 全元数据 + dailyPick）
// ============================================================
describe('QA-V2 · 守恒对抗（3 天混合全元数据）', () => {
  it('V2 purgeDuplicates(findDuplicatePhotos(entries)) ⇒ 张数守恒 + 六数组等长 + 回收站元数据一致 + 还原闭环', async () => {
    // 05-01：A#0(keep,收藏) B#0(keep) A#1(dupe,收藏) C#0(keep) ｜ pick=2（A 的副本，将被删）
    const d1 = buildDay('2026-05-01', [
      { fp: 'A', fav: true },
      { fp: 'B' },
      { fp: 'A', fav: true },
      { fp: 'C' },
    ], 2)
    // 05-02：B#1(dupe,收藏) D#0(keep) B#2(dupe) D#1(dupe,收藏) ｜ pick=1（D 的 keep，幸存）
    const d2 = buildDay('2026-05-02', [
      { fp: 'B', fav: true },
      { fp: 'D' },
      { fp: 'B' },
      { fp: 'D', fav: true },
    ], 1)
    // 05-03：A#2(dupe) C#1(dupe,收藏) D#2(dupe) E#0(独一张,收藏) ｜ pick=0（A 的副本，将被删）
    const d3 = buildDay('2026-05-03', [
      { fp: 'A' },
      { fp: 'C', fav: true },
      { fp: 'D' },
      { fp: 'E', fav: true },
    ], 0)

    const reg = new Map<string, CopyMeta>([...d1.reg, ...d2.reg, ...d3.reg])
    await setup({ [PD_KEY]: [d1.entry, d2.entry, d3.entry] })
    const { usePhotoDiary } = await loadDiary()
    const { findDuplicatePhotos } = await loadAnalytics()
    const d = usePhotoDiary()
    d.load()

    // ---- 前置快照 ----
    const before = libCount(d)
    expect(before).toBe(12)
    const beforeTrash = JSON.stringify(d.trash.value)
    expect(beforeTrash).toBe('[]')

    // ---- 组结构独立复算 ----
    const groups = findDuplicatePhotos(d.entries.value)
    expect(groups.map((g: any) => g.image)).toEqual([FP('A'), FP('B'), FP('C'), FP('D')])
    expect(groups.map((g: any) => `${g.keep.date}#${g.keep.index}`)).toEqual([
      '2026-05-01#0', '2026-05-01#1', '2026-05-01#3', '2026-05-02#1',
    ])
    expect(groups.map((g: any) => g.count)).toEqual([3, 3, 2, 3])
    expect(groups[0].dupes.map((h: any) => `${h.date}#${h.index}`)).toEqual(['2026-05-01#2', '2026-05-03#0'])
    expect(groups[1].dupes.map((h: any) => `${h.date}#${h.index}`)).toEqual(['2026-05-02#0', '2026-05-02#2'])
    expect(groups[2].dupes.map((h: any) => `${h.date}#${h.index}`)).toEqual(['2026-05-03#1'])
    expect(groups[3].dupes.map((h: any) => `${h.date}#${h.index}`)).toEqual(['2026-05-02#3', '2026-05-03#2'])
    // keep 的收藏态读取口径 favorites?.[i] === true
    expect(groups[0].keep.favorite).toBe(true)
    expect(groups[1].keep.favorite).toBe(false)
    expect(groups[0].dupes[0].favorite).toBe(true)
    expect(groups[0].dupes[0].edited).toBe(true)

    // ---- purge ----
    const removed = d.purgeDuplicates(groups)
    expect(removed, '删除张数 = 各组 dupes 数之和（3+3+1+... 去重后 7）').toBe(7)

    // ---- 守恒：库 + 回收站 == purge 前库总张数 ----
    expect(libCount(d) + trashCount(d), '库 + 回收站必须守恒').toBe(before)
    expect(libCount(d)).toBe(5)
    expect(trashCount(d)).toBe(7)
    expect(d.trash.value.length).toBe(7)

    // ---- 库内剩余：正是各 keep + 独一张，六数组等长且逐项归属 ----
    const e1 = d.getByDate('2026-05-01')!
    expect(e1.images).toEqual([FP('A'), FP('B'), FP('C')])
    assertSixArrays(e1, 'V2 05-01')
    assertCopyAt(e1, 0, reg.get('2026-05-01#0')!, 'V2 05-01')
    assertCopyAt(e1, 1, reg.get('2026-05-01#1')!, 'V2 05-01')
    assertCopyAt(e1, 2, reg.get('2026-05-01#3')!, 'V2 05-01')
    expect(e1.favorites, '05-01 收藏态对称').toEqual([true, false, false])
    expect(e1.dailyPick == null, '05-01 的 pick 张（A 副本 #2）被删 ⇒ 置空').toBe(true)

    const e2 = d.getByDate('2026-05-02')!
    expect(e2.images).toEqual([FP('D')])
    assertSixArrays(e2, 'V2 05-02')
    assertCopyAt(e2, 0, reg.get('2026-05-02#1')!, 'V2 05-02')
    expect(e2.favorites == null, '05-02 仅剩非收藏张 ⇒ favorites 省略').toBe(true)
    expect(e2.dailyPick, '05-02 的 pick 张（D keep 原 #1）幸存 ⇒ 左移后仍指它').toBe(0)
    expect(e2.images[0]).toBe(FP('D'))

    const e3 = d.getByDate('2026-05-03')!
    expect(e3.images).toEqual([FP('E')])
    assertSixArrays(e3, 'V2 05-03')
    assertCopyAt(e3, 0, reg.get('2026-05-03#3')!, 'V2 05-03')
    expect(e3.favorites).toEqual([true])
    expect(e3.dailyPick == null, '05-03 的 pick 张（A 副本 #0）被删 ⇒ 置空').toBe(true)

    // ---- 回收站 7 项：每项恰好带走被删那一张的全字段元数据 ----
    const deletedKeys = ['2026-05-01#2', '2026-05-02#0', '2026-05-02#2', '2026-05-02#3', '2026-05-03#0', '2026-05-03#1', '2026-05-03#2']
    const trashKeys = d.trash.value.map((t: any) => `${t.date}#${t.originalIndex}`).sort()
    expect(trashKeys, '回收站条目集合 = 被删副本集合').toEqual([...deletedKeys].sort())
    for (const t of d.trash.value) assertTrashCarries(t, reg, 'V2 trash')

    // ---- dailyPick 语义：被删张正是当天 pick ⇒ 回收站 item dailyPick=0；否则 null ----
    const pickFlags = new Map(d.trash.value.map((t: any) => [`${t.date}#${t.originalIndex}`, t.dailyPick]))
    expect(pickFlags.get('2026-05-01#2'), '05-01#2 正是当天 pick ⇒ dailyPick=0').toBe(0)
    expect(pickFlags.get('2026-05-03#0'), '05-03#0 正是当天 pick ⇒ dailyPick=0').toBe(0)
    expect(pickFlags.get('2026-05-02#0')).toBeNull()
    expect(pickFlags.get('2026-05-02#3')).toBeNull()

    // ---- 软删唯一入口行为证据：单图回收 ⇒ originalIndex 为数字（trashEntry 则为 undefined）----
    for (const t of d.trash.value) {
      expect(typeof t.originalIndex, 'purge 走的必须是 trashImage 单图路径').toBe('number')
    }

    // ---- 清理后不得再有重复（幂等收敛）----
    expect(findDuplicatePhotos(d.entries.value)).toEqual([])

    // ---- 还原闭环：还原 05-01#2（当天 pick 张）⇒ dailyPick 指回被还原张 ----
    const tPick = d.trash.value.find((t: any) => t.date === '2026-05-01' && t.originalIndex === 2)!
    expect(tPick.dailyPick).toBe(0)
    expect(d.restoreTrashItem(tPick.id)).toBe(true)
    const r1 = d.getByDate('2026-05-01')!
    expect(r1.images).toEqual([FP('A'), FP('B'), FP('A'), FP('C')])
    assertSixArrays(r1, 'V2 还原后 05-01')
    assertCopyAt(r1, 2, reg.get('2026-05-01#2')!, 'V2 还原后 05-01')
    expect(r1.dailyPick, '还原后 dailyPick 指回被还原的那张').toBe(2)
    expect(r1.favorites, '还原后收藏态对称搬移').toEqual([true, false, true, false])
    // 守恒仍成立（库 +1，回收站 -1）
    expect(libCount(d) + trashCount(d)).toBe(before)

    // ---- 持久化落地 ----
    await flushT062()
    const saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    expect(saved.kvStore[PD_KEY].length).toBe(3)
    expect(saved.kvStore[TRASH_KEY].length).toBe(6)
  })
})

// ============================================================
// V3 · keep 可传（手工构造 group 换 keep）
// ============================================================
describe('QA-V3 · keep 可传', () => {
  it('V3 把 keep 设为 dupes 中的另一张 ⇒ 库内留新 keep，原 keep 进回收站', async () => {
    const day = buildDay('2026-05-01', [{ fp: 'A' }, { fp: 'A' }]) // copy0 / copy1，thumb 可区分
    await setup({ [PD_KEY]: [day.entry] })
    const { usePhotoDiary } = await loadDiary()
    const d = usePhotoDiary()
    d.load()
    const e0 = d.getByDate('2026-05-01')!
    const hit = (index: number) => ({
      date: '2026-05-01',
      index,
      thumb: e0.thumbs[index],
      caption: e0.captions[index],
      favorite: e0.favorites?.[index] === true,
      edited: e0.edits[index] != null,
    })
    // 用户手动把 keep 换成 index 1 ⇒ dupes 是原 keep（index 0）
    const group = { image: FP('A'), count: 2, keep: hit(1), dupes: [hit(0)] }

    expect(d.purgeDuplicates([group])).toBe(1)
    const e = d.getByDate('2026-05-01')!
    expect(e.images).toEqual([FP('A')])
    // 库内留下的是新 keep（copy1 的 thumb）
    expect(e.thumbs).toEqual([day.reg.get('2026-05-01#1')!.thumb])
    // 回收站带走的是原 keep（copy0 的 thumb）
    expect(d.trash.value[0].thumbs).toEqual([day.reg.get('2026-05-01#0')!.thumb])
    assertTrashCarries(d.trash.value[0], day.reg, 'V3 trash')
  })
})

// ============================================================
// V4 · keep 坐标防御（dupes 混入 keep 坐标）
// ============================================================
describe('QA-V4 · keep 坐标防御', () => {
  it('V4 dupes 里混入与 keep 同 (date,index) 的 hit ⇒ 不得删 keep', async () => {
    const day = buildDay('2026-05-01', [{ fp: 'A' }, { fp: 'A' }])
    await setup({ [PD_KEY]: [day.entry] })
    const { usePhotoDiary } = await loadDiary()
    const d = usePhotoDiary()
    d.load()
    const e0 = d.getByDate('2026-05-01')!
    const hit = (index: number) => ({
      date: '2026-05-01',
      index,
      thumb: e0.thumbs[index],
      caption: e0.captions[index],
      favorite: e0.favorites?.[index] === true,
      edited: e0.edits[index] != null,
    })
    // 脏输入：keep 是 index 0，dupes 里又塞了一个 index 0
    const group = { image: FP('A'), count: 2, keep: hit(0), dupes: [hit(0), hit(1)] }

    expect(d.purgeDuplicates([group]), '只应删 index 1').toBe(1)
    const e = d.getByDate('2026-05-01')!
    expect(e.images).toEqual([FP('A')])
    expect(e.thumbs, '留下的必须是 keep（copy0）').toEqual([day.reg.get('2026-05-01#0')!.thumb])
    assertTrashCarries(d.trash.value[0], day.reg, 'V4 trash')
  })
})

// ============================================================
// V5 · 空转
// ============================================================
describe('QA-V5 · 空转', () => {
  it('V5 purgeDuplicates([]) ⇒ 返回 0 且 entries/trash 无任何变化', async () => {
    const day = buildDay('2026-05-01', [{ fp: 'A' }, { fp: 'B' }])
    await setup({ [PD_KEY]: [day.entry] })
    const { usePhotoDiary } = await loadDiary()
    const d = usePhotoDiary()
    d.load()
    const beforeEntries = JSON.stringify(d.entries.value)
    const beforeTrash = JSON.stringify(d.trash.value)

    expect(d.purgeDuplicates([])).toBe(0)
    expect(JSON.stringify(d.entries.value)).toBe(beforeEntries)
    expect(JSON.stringify(d.trash.value)).toBe(beforeTrash)
    expect(d.trash.value.length).toBe(0)
  })
})

// ============================================================
// V6 · dailyPick 语义 + 还原闭环（单图 / 整条两路径）
// ============================================================
describe('QA-V6 · dailyPick 语义与还原闭环', () => {
  it('V6a 单图路径：被删张正是当天 pick ⇒ 回收站 item dailyPick=0，还原后 pick 指回被还原张', async () => {
    const day = buildDay('2026-05-01', [{ fp: 'A' }, { fp: 'B' }, { fp: 'A' }, { fp: 'C' }], 2)
    await setup({ [PD_KEY]: [day.entry] })
    const { usePhotoDiary } = await loadDiary()
    const { findDuplicatePhotos } = await loadAnalytics()
    const d = usePhotoDiary()
    d.load()

    const groups = findDuplicatePhotos(d.entries.value)
    expect(d.purgeDuplicates(groups)).toBe(1)
    const e = d.getByDate('2026-05-01')!
    expect(e.images).toEqual([FP('A'), FP('B'), FP('C')])
    expect(e.dailyPick == null, '被删张正是 pick ⇒ 当天置空').toBe(true)
    const t = d.trash.value[0]
    expect(t.originalIndex).toBe(2)
    expect(t.dailyPick, '单图回收语义：这张正是当天 pick ⇒ 记 0').toBe(0)

    // 还原闭环
    expect(d.restoreTrashItem(t.id)).toBe(true)
    const r = d.getByDate('2026-05-01')!
    expect(r.images).toEqual([FP('A'), FP('B'), FP('A'), FP('C')])
    assertSixArrays(r, 'V6a 还原后')
    assertCopyAt(r, 2, day.reg.get('2026-05-01#2')!, 'V6a 还原后')
    expect(r.dailyPick, '还原后 pick 指回被还原的那张').toBe(2)
  })

  it('V6b 整条回收路径：当天全是重复图全删 ⇒ 两个回收站条目分工携带 pick 信息，逐个还原后 pick 归位', async () => {
    // 05-01 是 keep 天；05-02 两张全是 A 的副本 ⇒ 清完后天条消失（整条回收）
    const keepDay = buildDay('2026-05-01', [{ fp: 'A', fav: true }])
    const wipeDay = buildDay('2026-05-02', [{ fp: 'A' }, { fp: 'A', fav: true }], 1) // pick = copy1
    // ⚠️ keep = 扫描首张 ⇒ 把 05-01 放前面
    await setup({ [PD_KEY]: [keepDay.entry, wipeDay.entry] })
    const { usePhotoDiary } = await loadDiary()
    const { findDuplicatePhotos } = await loadAnalytics()
    const d = usePhotoDiary()
    d.load()

    const groups = findDuplicatePhotos(d.entries.value)
    expect(groups.length).toBe(1)
    expect(groups[0].keep.date).toBe('2026-05-01')
    expect(groups[0].dupes.map((h: any) => `${h.date}#${h.index}`)).toEqual(['2026-05-02#0', '2026-05-02#1'])

    expect(d.purgeDuplicates(groups), '两张副本全删').toBe(2)
    expect(d.getByDate('2026-05-02'), '删空当天 ⇒ entry 消失').toBeUndefined()
    expect(d.getByDate('2026-05-01')!.images).toEqual([FP('A')])
    expect(d.trash.value.length).toBe(2)

    // 逐个还原（按回收站列表顺序：整条回收项在前，单图项在后 —— 用户自然点击序）
    // 先还原整条回收项 ⇒ 当天以原序重建 [copy0]；再还原单图项 ⇒ 插回原 index 1 ⇒ 原序复原
    const tPick = d.trash.value.find((t: any) => t.originalIndex === 1)!
    const tRest = d.trash.value.find((t: any) => t.originalIndex === undefined)!
    expect(d.trash.value.indexOf(tRest), '回收站列表里整条回收项排在单图项之前（后删先列）').toBeLessThan(d.trash.value.indexOf(tPick))
    expect(tPick.dailyPick, '被删的 pick 张必须记住「我曾是当天 pick」').toBe(0)
    expect(tRest.dailyPick == null, '非 pick 张的整条回收项 dailyPick 为 null').toBe(true)
    expect(tRest.images.length).toBe(1)
    assertTrashCarries(tPick, wipeDay.reg, 'V6b tPick')
    // 整条回收项此时只携带 1 张（前一张已单独进回收站），元数据仍须归属正确
    expect(tRest.thumbs[0]).toBe(wipeDay.reg.get('2026-05-02#0')!.thumb)
    expect(tRest.favorites == null || tRest.favorites[0] === false, 'copy0 非收藏').toBe(true)

    // 还原整条回收项 ⇒ 当天以原序重建（copy0 独一张，非 pick ⇒ 未选）
    expect(d.restoreTrashItem(tRest.id)).toBe(true)
    let e = d.getByDate('2026-05-02')!
    expect(e.images).toEqual([FP('A')])
    assertSixArrays(e, 'V6b 还原整条项后')
    assertCopyAt(e, 0, wipeDay.reg.get('2026-05-02#0')!, 'V6b 还原整条项后')
    expect(e.dailyPick == null, '该张不是 pick ⇒ 未选').toBe(true)

    // 还原单图项（原 index 1）⇒ 插回末尾 ⇒ 原序 [copy0, copy1] 复原，pick 归位到 copy1
    expect(d.restoreTrashItem(tPick.id)).toBe(true)
    e = d.getByDate('2026-05-02')!
    expect(e.images).toEqual([FP('A'), FP('A')])
    assertSixArrays(e, 'V6b 全还原后')
    assertCopyAt(e, 0, wipeDay.reg.get('2026-05-02#0')!, 'V6b 全还原后')
    assertCopyAt(e, 1, wipeDay.reg.get('2026-05-02#1')!, 'V6b 全还原后')
    expect(e.dailyPick, 'pick 归位到曾被选中的那张（index 1）').toBe(1)
    expect(e.favorites).toEqual([false, true])
    // 守恒
    expect(libCount(d) + trashCount(d)).toBe(3)
  })
})

// ============================================================
// V7 · dailyPick 位移（删 pick 之前的图）
// ============================================================
describe('QA-V7 · dailyPick 位移', () => {
  it('V7 删 pick 之前的副本 ⇒ 剩余 entry 的 dailyPick 左移且仍指同一张', async () => {
    const day = buildDay('2026-05-01', [{ fp: 'A' }, { fp: 'B' }, { fp: 'A' }, { fp: 'C' }], 3) // pick = C
    await setup({ [PD_KEY]: [day.entry] })
    const { usePhotoDiary } = await loadDiary()
    const { findDuplicatePhotos } = await loadAnalytics()
    const d = usePhotoDiary()
    d.load()

    const groups = findDuplicatePhotos(d.entries.value)
    expect(d.purgeDuplicates(groups)).toBe(1)
    const e = d.getByDate('2026-05-01')!
    expect(e.images).toEqual([FP('A'), FP('B'), FP('C')])
    expect(e.dailyPick, 'pick 在被删张之后 ⇒ 左移 1').toBe(2)
    // 左移后仍指向原来那张（C 的 thumb 身份）
    expect(e.thumbs[e.dailyPick!]).toBe(day.reg.get('2026-05-01#3')!.thumb)
    assertSixArrays(e, 'V7 purge 后')
  })
})

// ============================================================
// V8 · UI 层（面板 → 查重视图 → 切 keep → 清理此组）
// ============================================================
describe('QA-V8 · UI 层 PhotoDiaryPanel 查重视图', () => {
  const IMG_A = 'data:image/png;base64,AAAA'
  const IMG_B = 'data:image/png;base64,BBBB'
  const IMG_C = 'data:image/png;base64,CCCC'
  const IMG_D = 'data:image/png;base64,DDDD'

  const uiEntry = (date: string, images: string[], id: string) => ({
    id,
    date,
    images,
    caption: '',
    createdAt: '2026-07-10T00:00:00.000Z',
  })

  // 07-10: [A, B, A, C]（A 重复于 0/2）；07-11: [C, D]（C 跨天重复，keep 在 07-10#3）
  const dupesSeed = () => ({
    [PD_KEY]: [
      uiEntry('2026-07-10', [IMG_A, IMG_B, IMG_A, IMG_C], 'p1'),
      uiEntry('2026-07-11', [IMG_C, IMG_D], 'p2'),
    ],
  })

  async function mountPanel(kvStore: Record<string, any> = {}) {
    vi.resetModules()
    const storageMock = createMockStorage()
    storageMock.setItem('heartflow:storage', JSON.stringify({ version: 10, kvStore, sessions: [], crystals: [] }))
    ;(globalThis as any).localStorage = storageMock
    const core = await import('../../../engine/storage/core')
    core.invalidateCache()
    flushT062 = core.flushStorage
    const mod = await import('../../../components/PhotoDiaryPanel.vue')
    const wrapper = mount(mod.default, { global: { stubs: { Teleport: true } } })
    await wrapper.vm.$nextTick()
    return wrapper
  }

  const savedEntries = async () => {
    await flushT062()
    return JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage')).kvStore[PD_KEY]
  }
  const savedTrash = async () => {
    await flushT062()
    return JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage')).kvStore[TRASH_KEY] ?? []
  }

  it('V8a 切 pd-mode-dupes ⇒ 组卡片/汇总徽章/保留与待清理标记渲染', async () => {
    const wrapper = await mountPanel(dupesSeed())
    await wrapper.find('[data-test="pd-mode-dupes"]').trigger('click')
    expect(wrapper.find('[data-test="pd-dupes"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="pd-dupes-group-0"]').exists()).toBe(true)
    const badge = wrapper.find('[data-test="pd-dupes-summary"]')
    expect(badge.text()).toContain('2 组')
    expect(badge.text()).toContain('可清理 2 张')
    // 组 0 = A：渲染序 [keep(07-10#0), dupe(07-10#2)]
    const flags = wrapper.findAll('[data-test="pd-dupes-group-0"] .pd-dupes-flag').map((n) => n.text())
    expect(flags).toEqual(['保留', '待清理'])
    expect(wrapper.find('[data-test="pd-dupes-empty"]').exists()).toBe(false)
  })

  it('V8b 点缩略图切 keep ⇒ 清理此组后库中留新 keep、回收站 +1', async () => {
    const wrapper = await mountPanel(dupesSeed())
    await wrapper.find('[data-test="pd-mode-dupes"]').trigger('click')

    // 点第二张（原 index 2）把 keep 换过去。
    // ⚠️ renderHits = [keep, ...dupes] ⇒ keep 恒渲染在首位，位置性 flag 永远是 ['保留','待清理']；
    //    验证「切换是否生效」必须看 title（编码 date#index）而非 flag 文本。
    await wrapper.find('[data-test="pd-dupes-thumb-0-1"]').trigger('click')
    await wrapper.vm.$nextTick()
    const titlesAfterSwitch = wrapper
      .findAll('[data-test="pd-dupes-group-0"] .pd-dupes-thumb')
      .map((n) => n.attributes('title'))
    expect(titlesAfterSwitch, '切 keep 后：新 keep（07-10 #3）渲染在首位').toEqual([
      '保留：2026-07-10 #3',
      '待清理：2026-07-10 #1',
    ])

    // 清理此组 ⇒ 删的是旧 keep（原 index 0）⇒ 剩 [B, A, C]
    await wrapper.find('[data-test="pd-dupes-clean-0"]').trigger('click')
    await wrapper.vm.$nextTick()

    const d710 = (await savedEntries()).find((e: any) => e.date === '2026-07-10')
    expect(d710.images, '删旧 keep（index 0）⇒ [B, A, C]（若删错成 index 2 则剩 [A, B, C]）').toEqual([IMG_B, IMG_A, IMG_C])
    expect((await savedTrash()).length, '回收站 +1').toBe(1)
    expect((await savedTrash())[0].images).toEqual([IMG_A])
    expect((await savedTrash())[0].originalIndex, '单图回收路径').toBe(0)
    // 面板回收站徽章计数同步
    expect(wrapper.text()).toContain('(1)')
    // 剩余 C 组（跨天）仍在 ⇒ 汇总变为 1 组 1 张（watch 重算生效）
    const badge = wrapper.find('[data-test="pd-dupes-summary"]')
    expect(badge.text()).toContain('1 组')
    expect(badge.text()).toContain('可清理 1 张')
  })

  it('V8c 一键清理全部 ⇒ 两天各留一张、回收站 +2', async () => {
    const wrapper = await mountPanel({
      [PD_KEY]: [
        uiEntry('2026-07-10', [IMG_A, IMG_B, IMG_A, IMG_C], 'p1'),
        uiEntry('2026-07-11', [IMG_C, IMG_C, IMG_D], 'p2'),
      ],
    })
    await wrapper.find('[data-test="pd-mode-dupes"]').trigger('click')
    const badge = wrapper.find('[data-test="pd-dupes-summary"]')
    expect(badge.text()).toContain('2 组')
    expect(badge.text()).toContain('可清理 3 张')

    await wrapper.find('[data-test="pd-dupes-purge-all"]').trigger('click')
    await wrapper.vm.$nextTick()

    const entries = await savedEntries()
    expect(entries.find((e: any) => e.date === '2026-07-10').images).toEqual([IMG_A, IMG_B, IMG_C])
    // 07-11 = [C, C, D]：两个 C 都是副本（C 的 keep 在 07-10#3）⇒ 全删，只剩 D
    expect(entries.find((e: any) => e.date === '2026-07-11').images).toEqual([IMG_D])
    expect((await savedTrash()).length).toBe(3)
    expect(wrapper.text()).toContain('(3)')
  })

  it('V8d 无重复 ⇒ pd-dupes-empty 且一键清理禁用', async () => {
    const wrapper = await mountPanel({
      [PD_KEY]: [uiEntry('2026-07-10', [IMG_A, IMG_B], 'p1')],
    })
    await wrapper.find('[data-test="pd-mode-dupes"]').trigger('click')
    expect(wrapper.find('[data-test="pd-dupes-empty"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="pd-dupes-empty"]').text()).toContain('每张都是独一张')
    expect(wrapper.find('[data-test="pd-dupes-purge-all"]').attributes('disabled')).toBeDefined()
  })
})

// ============================================================
// V8e · PhotoDuplicatesView 独立挂载（watch 重算 + setKeep 纯 UI 行为）
// ============================================================
describe('QA-V8e · PhotoDuplicatesView 独立挂载', () => {
  // 六数组齐备（组件 props 类型是 PhotoEntry[]，不能缺字段）
  const mkEntry = (date: string, images: string[]) => ({
    id: `x_${date}`,
    date,
    images,
    thumbs: images.map(() => ''),
    captions: images.map(() => ''),
    tags: images.map(() => [] as string[]),
    edits: images.map(() => null),
    caption: '',
    createdAt: '2026-07-10T00:00:00.000Z',
  })

  it('V8e setKeep 后 dupes 重排 + entries 变更后 watch 重算', async () => {
    vi.resetModules()
    const storageMock = createMockStorage()
    storageMock.setItem('heartflow:storage', JSON.stringify({ version: 10, kvStore: {}, sessions: [], crystals: [] }))
    ;(globalThis as any).localStorage = storageMock
    await import('../../../engine/storage/core').then(c => c.invalidateCache())
    const mod = await import('../../../components/PhotoDuplicatesView.vue')
    const A = 'data:image/png;base64,AAAA'
    const B = 'data:image/png;base64,BBBB'
    const wrapper = mount(mod.default, {
      props: {
        entries: [
          mkEntry('2026-07-10', [A, B, A]),
          mkEntry('2026-07-09', [A, B]),
        ],
      },
    })
    await wrapper.vm.$nextTick()

    // 组 0 = A：keep 07-10#0，dupes [07-09#0, 07-10#2]（date 升序）⇒ 渲染序 keep 恒首位
    expect(wrapper.findAll('[data-test="pd-dupes-group-0"] .pd-dupes-flag').map((n) => n.text())).toEqual(['保留', '待清理', '待清理'])
    const badge = wrapper.find('[data-test="pd-dupes-summary"]')
    expect(badge.text()).toContain('2 组')
    expect(badge.text()).toContain('可清理 3 张')

    // 点第 3 张（07-10#2）切 keep ⇒ 新 keep 上首位，dupes 按 (date,index) 重排
    await wrapper.find('[data-test="pd-dupes-thumb-0-2"]').trigger('click')
    await wrapper.vm.$nextTick()
    const titles = wrapper.findAll('[data-test="pd-dupes-group-0"] .pd-dupes-thumb').map((n) => n.attributes('title'))
    expect(titles, 'setKeep 后：新 keep（07-10 #3）首位，dupes 按 (date,index) 升序').toEqual([
      '保留：2026-07-10 #3',
      '待清理：2026-07-09 #1',
      '待清理：2026-07-10 #1',
    ])

    // 数据变窄（重复消失：只剩 07-10 一天且无同图）⇒ watch 重算 ⇒ 空态
    await wrapper.setProps({ entries: [mkEntry('2026-07-10', [A, B])] })
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-test="pd-dupes-empty"]').exists()).toBe(true)
  })
})

// ============================================================
// V9 · 多组同日混合 + 组间序 + dupes 排序
// ============================================================
describe('QA-V9 · 多组同日混合降序', () => {
  it('V9a 同日两组混合 [A,B,B,A,A] ⇒ 降序合删 4,3,2 ⇒ 留 [A,B]，两 keep 均幸存', async () => {
    const day = buildDay('2026-05-01', [
      { fp: 'A' }, // #0 keep of A
      { fp: 'B' }, // #1 keep of B
      { fp: 'B' }, // #2 dupe of B
      { fp: 'A' }, // #3 dupe of A
      { fp: 'A' }, // #4 dupe of A
    ])
    await setup({ [PD_KEY]: [day.entry] })
    const { usePhotoDiary } = await loadDiary()
    const { findDuplicatePhotos } = await loadAnalytics()
    const d = usePhotoDiary()
    d.load()

    const groups = findDuplicatePhotos(d.entries.value)
    expect(groups.map((g: any) => g.image)).toEqual([FP('A'), FP('B')])
    expect(groups[0].dupes.map((h: any) => h.index)).toEqual([3, 4])
    expect(groups[1].dupes.map((h: any) => h.index)).toEqual([2])

    expect(d.purgeDuplicates(groups)).toBe(3)
    const e = d.getByDate('2026-05-01')!
    expect(e.images).toEqual([FP('A'), FP('B')])
    assertSixArrays(e, 'V9a purge 后')
    assertCopyAt(e, 0, day.reg.get('2026-05-01#0')!, 'V9a')
    assertCopyAt(e, 1, day.reg.get('2026-05-01#1')!, 'V9a')
    for (const t of d.trash.value) assertTrashCarries(t, day.reg, 'V9a trash')
  })

  it('V9b 组间序 = keep 首现扫描序；dupes 跨天 (date 升序, index 升序)', async () => {
    const d1 = buildDay('2026-05-01', [{ fp: 'A' }, { fp: 'B' }])
    const d2 = buildDay('2026-05-02', [{ fp: 'B' }, { fp: 'A' }])
    await setup({ [PD_KEY]: [d1.entry, d2.entry] })
    const { usePhotoDiary } = await loadDiary()
    const { findDuplicatePhotos } = await loadAnalytics()
    const d = usePhotoDiary()
    d.load()

    const groups = findDuplicatePhotos(d.entries.value)
    // A 的 keep 在扫描序 0 位先出现，B 的 keep 在 1 位后出现
    expect(groups.map((g: any) => g.image)).toEqual([FP('A'), FP('B')])
    expect(groups[0].keep.index).toBe(0)
    expect(groups[0].dupes.map((h: any) => `${h.date}#${h.index}`)).toEqual(['2026-05-02#1'])
    expect(groups[1].keep.index).toBe(1)
    expect(groups[1].dupes.map((h: any) => `${h.date}#${h.index}`)).toEqual(['2026-05-02#0'])

    // purge 后：05-01 两天各留一张；05-02 两张全是副本（keep 都在 05-01）⇒ 整天被清
    expect(d.purgeDuplicates(groups)).toBe(2)
    expect(d.getByDate('2026-05-01')!.images).toEqual([FP('A'), FP('B')])
    expect(d.getByDate('2026-05-02'), '05-02 全是副本 ⇒ 删空整天，entry 消失').toBeUndefined()
    expect(libCount(d) + trashCount(d)).toBe(4)
    expect(d.trash.value.length).toBe(2)
    // 回收站构成：先删 05-02#1（单图，originalIndex=1）⇒ 再删 05-02#0（剩余独一张，整条回收）
    const single = d.trash.value.find((t: any) => t.originalIndex === 1)!
    const whole = d.trash.value.find((t: any) => t.originalIndex === undefined)!
    expect(single.images).toEqual([FP('A')])
    expect(single.thumbs[0]).toBe(d2.reg.get('2026-05-02#1')!.thumb)
    expect(whole.images).toEqual([FP('B')])
    expect(whole.thumbs[0]).toBe(d2.reg.get('2026-05-02#0')!.thumb)
  })
})

// ============================================================
// V10 · 脏输入文档行为（trashImage 失败 ⇒ break，防错删）
// ============================================================
describe('QA-V10 · 脏输入下的保守行为', () => {
  it('V10 dupes 含越界 index ⇒ 该 date 降序首项即失败 ⇒ break 不删后续（不移位错删）', async () => {
    const day = buildDay('2026-05-01', [{ fp: 'A' }, { fp: 'B' }, { fp: 'A' }]) // 3 张，index 0..2
    await setup({ [PD_KEY]: [day.entry] })
    const { usePhotoDiary } = await loadDiary()
    const d = usePhotoDiary()
    d.load()
    const e0 = d.getByDate('2026-05-01')!
    const hit = (index: number) => ({
      date: '2026-05-01',
      index,
      thumb: e0.thumbs[index] ?? '',
      caption: e0.captions[index] ?? '',
      favorite: e0.favorites?.[index] === true,
      edited: e0.edits[index] != null,
    })
    // 脏输入：dupes 含越界 index 7（正常流程 findDuplicatePhotos 不会产出）
    const group = { image: FP('A'), count: 3, keep: hit(0), dupes: [hit(2), hit(7)] }

    const before = JSON.stringify(d.entries.value)
    // 降序 [7, 2]：trashImage(7) 失败 ⇒ break ⇒ index 2 也不删（保守，防错删）
    expect(d.purgeDuplicates([group])).toBe(0)
    expect(JSON.stringify(d.entries.value)).toBe(before)
    expect(d.trash.value.length).toBe(0)
  })
})

// ============================================================
// V11 · 纯函数边界（空串跳过 / thumb 回退 / 收藏读取口径）
// ============================================================
describe('QA-V11 · findDuplicatePhotos 纯函数边界', () => {
  it('V11a 空串 images 跳过；空输入 ⇒ []', async () => {
    const { findDuplicatePhotos } = await loadAnalytics()
    expect(findDuplicatePhotos([])).toEqual([])
    expect(findDuplicatePhotos([
      { id: 'x', date: '2026-05-01', images: ['', ''], thumbs: [], captions: [], tags: [], edits: [], createdAt: '' },
    ])).toEqual([])
  })

  it('V11b 空串夹在相同图之间 ⇒ 只认真实张；thumb 缺失回退 image', async () => {
    const { findDuplicatePhotos } = await loadAnalytics()
    const groups = findDuplicatePhotos([
      {
        id: 'x',
        date: '2026-05-01',
        images: ['', 'A', '', 'A'],
        // thumbs 故意缺省 ⇒ hit.thumb 必须回退到 image
        captions: ['', 'cap0', '', 'cap1'],
        tags: [[], ['t0'], [], ['t1']],
        edits: [null, { rotateTurns: 1, flipped: false, filter: 'none' }, null, null],
        favorites: [false, true, false, false],
        createdAt: '',
      } as any,
    ])
    expect(groups.length).toBe(1)
    expect(groups[0].image).toBe('A')
    expect(groups[0].count).toBe(2)
    expect(groups[0].keep.index).toBe(1)
    expect(groups[0].keep.thumb, 'thumbs 缺省 ⇒ 回退 image').toBe('A')
    expect(groups[0].keep.caption).toBe('cap0')
    expect(groups[0].keep.favorite, 'favorites?.[i] === true 读取口径').toBe(true)
    expect(groups[0].keep.edited).toBe(true)
    expect(groups[0].dupes.map((h: any) => h.index)).toEqual([3])
    expect(groups[0].dupes[0].favorite).toBe(false)
    expect(groups[0].dupes[0].edited).toBe(false)
  })
})

// ============================================================
// V12 · 持久化落地 + 软删唯一入口行为证据
// ============================================================
describe('QA-V12 · 持久化与软删入口证据', () => {
  it('V12 purge 后 KV 双键落地；回收站条目带 originalIndex（trashImage 单图路径）', async () => {
    // 05-01: [A, A, B]；05-02: [B, B] ⇒ A 组删 1 张（05-01#1），B 组删 2 张（05-02#0/#1）⇒ 共 3 张
    const d1 = buildDay('2026-05-01', [{ fp: 'A' }, { fp: 'A' }, { fp: 'B' }])
    const d2 = buildDay('2026-05-02', [{ fp: 'B' }, { fp: 'B' }])
    await setup({ [PD_KEY]: [d1.entry, d2.entry] })
    const { usePhotoDiary } = await loadDiary()
    const { findDuplicatePhotos } = await loadAnalytics()
    const d = usePhotoDiary()
    d.load()

    const groups = findDuplicatePhotos(d.entries.value)
    expect(groups.map((g: any) => g.image)).toEqual([FP('A'), FP('B')])
    expect(d.purgeDuplicates(groups), 'A 副本 1 张 + B 副本 2 张').toBe(3)

    await flushT062()
    const saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    expect(saved.kvStore[PD_KEY].length, '05-02 删空整天 ⇒ 只剩 05-01').toBe(1)
    expect(saved.kvStore[TRASH_KEY].length).toBe(3)
    // 单图回收项：originalIndex 数字 + images 长度 1（trashEntry 整条路径则 originalIndex undefined）
    const singles = saved.kvStore[TRASH_KEY].filter((t: any) => typeof t.originalIndex === 'number')
    const wholes = saved.kvStore[TRASH_KEY].filter((t: any) => t.originalIndex === undefined)
    expect(singles.length, '两张单图回收（05-01#1 / 05-02#1）').toBe(2)
    expect(wholes.length, '一张整条回收（05-02 删空）').toBe(1)
    for (const t of singles) {
      expect(t.images.length).toBe(1)
      expect(Array.isArray(t.tags)).toBe(true)
      expect(Array.isArray(t.edits)).toBe(true)
    }
    expect(wholes[0].images).toEqual([FP('B')])
    // 库内落地与内存一致
    expect(saved.kvStore[PD_KEY][0].images).toEqual([FP('A'), FP('B')])
    expect(d.getByDate('2026-05-01')!.images).toEqual([FP('A'), FP('B')])
    expect(d.getByDate('2026-05-02')).toBeUndefined()
  })
})

// ============================================================
// T06-3 / T06-4 QA 独立对抗性验证（严过关 · fresh eyes，ROUND 1）
// ------------------------------------------------------------
// ⚠️ 本文件是 QA 独立对抗用例，**不复用实现方的断言与数据**：
//    自有「副本身份标记」工厂 —— 同指纹图的各副本共享 image 指纹，
//    但 thumb / caption / tag / edit / favorite 逐副本唯一 ⇒
//    可精确判定「哪个字节属于谁 / 哪张图的元数据被展示」。
//
// 攻击面（对应验证靶心）：
//  A   photoDiaryUsage：分项精确值 / total=JSON.stringify 长度 /
//      空 entries ⇒ 全 0 / 空串 images·thumbs 不计 / 分项和非负
//  B   photoStorageDetail：LS 后端三字段精确值 / JSON 损坏不抛 /
//      kvStore 缺键回退内存 / 非 LS 后端 ⇒ file + totalChars=0
//  C   实测一致：save 后 diaryChars === photoDiaryUsage(entries).totalChars
//  D   photoUsageLevel 全档边界 + budget<=0
//  E   formatPhotoBytes 三档与边界（1023 / 1024 / 1048575 / 1048576）
//  F   parseDataUrlMeta：五格式 + padding 扣除 + 非 dataURL + 空串
//  G   UI · PhotoStorageView 独立挂载（含空库 0% 安全档）
//  H   UI · PhotoDiaryPanel 存储视图（进度条 / 分项 / 预算 / 备份 / 清回收站）
//  I   UI · T06-4 详情抽屉（渲染齐全 / 只关抽屉 / 关查看器连带收起 / 相册名）
//  J   UI · PhotoDetailPanel 独立挂载（解码中… / 未编辑 / 编辑文案拼接）
//  K   缺陷证据（断言 = 规格，当前实现不满足 ⇒ 交工程师返工）
// ============================================================
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../../engine/storage/__tests__/test-utils'

/** After vi.resetModules() a static import points at the old core instance. */
let flushQA: () => Promise<void> = async () => {}
const PD_KEY = 'hf:anchor:photo_diary'
const TRASH_KEY = 'hf:anchor:photo_trash'
const ALBUMS_KEY = 'hf:anchor:photo_albums'
const BUDGET_KEY = 'hf:anchor:photo_budget'

async function seedLS(kvStore: Record<string, any> = {}) {
  await flushQA()
  vi.resetModules()
  const mock = createMockStorage()
  mock.setItem('heartflow:storage', JSON.stringify({ version: 10, kvStore, sessions: [], crystals: [] }))
  ;(globalThis as any).localStorage = mock
  const core = await import('../../../engine/storage/core')
  core.invalidateCache()
  flushQA = core.flushStorage
  return mock
}

async function setup(kvStore: Record<string, any> = {}) {
  return await seedLS(kvStore)
}

async function loadDiary() {
  return await import('../photo-diary')
}
async function loadAnalytics() {
  return await import('../photo-diary-analytics')
}

beforeEach(() => {
  vi.restoreAllMocks()
})
afterEach(() => {
  vi.useRealTimers()
})

// ------------------------------------------------------------
// 副本身份标记工厂（QA 自有，与实现方工厂不共享数据）
// ------------------------------------------------------------
interface QaCopy {
  fp: string
  image: string
  thumb: string
  caption: string
  tags: string[]
  edit: { rotateTurns: number; flipped: boolean; filter: string }
  fav: boolean
}

let qaSeq = 0

/** 造一个「副本」：同 fp 可造多份，每份的 thumb/caption/tag/edit/fav 全局唯一 */
function qaCopy(fp: string): QaCopy {
  const no = qaSeq++
  return {
    fp,
    image: `data:image/png;base64,QAIMG${fp}${no}`,
    thumb: `data:image/png;base64,QATHM${fp}${no}`,
    caption: `QA说明-${fp}-${no}`,
    tags: [`QA标签${fp}${no}`],
    // rotateTurns 取 1..3、flipped 交替 ⇒ 归一化后不会被压成 null（可作身份标记）
    edit: { rotateTurns: (no % 3) + 1, flipped: no % 2 === 0, filter: 'none' },
    fav: no % 2 === 1,
  }
}

/** 造一条 entry（可直接进 kvStore 走 load 归一化） */
function qaEntry(date: string, copies: QaCopy[], extra: Record<string, any> = {}): any {
  return {
    id: `qa_e_${date}_${qaSeq}`,
    date,
    images: copies.map(c => c.image),
    thumbs: copies.map(c => c.thumb),
    captions: copies.map(c => c.caption),
    tags: copies.map(c => c.tags),
    edits: copies.map(c => c.edit),
    favorites: copies.map(c => c.fav),
    createdAt: '2026-06-01T00:00:00.000Z',
    ...extra,
  }
}

/** QA 独立复算：非空串 length 之和（不调用被测函数） */
function sumNonEmpty(list: (string | undefined)[] | undefined): number {
  let s = 0
  for (const v of list ?? []) if (typeof v === 'string' && v.length > 0) s += v.length
  return s
}

/** 回收站保留期 30 天 ⇒ 测试种子必须用「此刻」，否则 load 时会被 purgeExpiredTrash 清掉 */
const NOW_ISO = () => new Date().toISOString()

/** 造一条回收站条目（软删单图） */
function qaTrashItem(date: string, c: QaCopy, index = 0): any {
  return {
    id: `qa_t_${qaSeq++}`,
    date,
    originalIndex: index,
    images: [c.image],
    thumbs: [c.thumb],
    captions: [c.caption],
    tags: [c.tags],
    edits: [c.edit],
    favorites: [c.fav],
    deletedAt: NOW_ISO(),
  }
}

/** 六数组硬不变量 */
function assertSixArrays(e: any, label: string) {
  const n = e.images.length
  expect(e.thumbs.length, `${label}: thumbs 等长`).toBe(n)
  expect(e.captions.length, `${label}: captions 等长`).toBe(n)
  expect(e.tags.length, `${label}: tags 等长`).toBe(n)
  expect(e.edits.length, `${label}: edits 等长`).toBe(n)
  if (e.favorites !== undefined) expect(e.favorites.length, `${label}: favorites 等长`).toBe(n)
}

// ============================================================
// A · photoDiaryUsage
// ============================================================
describe('QA-A · photoDiaryUsage 分项口径', () => {
  it('A1 2 天 × 3 图：分项精确值 + total=JSON.stringify 长度 + metaChars 差额', async () => {
    const { photoDiaryUsage } = await loadAnalytics()
    const c1 = [qaCopy('A'), qaCopy('B'), qaCopy('A')]
    const c2 = [qaCopy('C'), qaCopy('A')]
    const entries = [qaEntry('2026-06-01', c1), qaEntry('2026-06-02', c2)]

    const u = photoDiaryUsage(entries as any)

    // QA 独立复算（不调用被测函数）
    const expImages = sumNonEmpty(entries.flatMap((e: any) => e.images))
    const expThumbs = sumNonEmpty(entries.flatMap((e: any) => e.thumbs))
    const expTotal = JSON.stringify(entries).length

    expect(u.imagesChars).toBe(expImages)
    expect(u.thumbsChars).toBe(expThumbs)
    expect(u.totalChars).toBe(expTotal)
    expect(u.metaChars).toBe(expTotal - expImages - expThumbs)
    // 分项和非负：images + thumbs ≤ total
    expect(u.imagesChars + u.thumbsChars).toBeLessThanOrEqual(u.totalChars)
    expect(u.metaChars).toBeGreaterThanOrEqual(0)
    // 分项之和恒等于 total（meta 是差额，不是独立量）
    expect(u.imagesChars + u.thumbsChars + u.metaChars).toBe(u.totalChars)
  })

  it('A2 空库特化：photoDiaryUsage([]) ⇒ 全 0（不是 "[]".length=2）', async () => {
    const { photoDiaryUsage } = await loadAnalytics()
    const u = photoDiaryUsage([])
    expect(u).toEqual({
      imagesChars: 0, thumbsChars: 0, metaChars: 0, totalChars: 0,
      imagesBytes: 0, thumbsBytes: 0, metaBytes: 0, totalBytes: 0,
    })
    // 反证：若按 '[]' 计会是 2
    expect(u.totalChars).not.toBe('[]'.length)
  })

  it('A3 空串 images / thumbs 占位符不计入（不是照片）', async () => {
    const { photoDiaryUsage } = await loadAnalytics()
    const real = qaCopy('A')
    const entries = [
      {
        id: 'x1',
        date: '2026-06-03',
        images: ['', real.image, ''],
        thumbs: [real.thumb, '', ''],
        captions: ['', '', ''],
        tags: [[], [], []],
        edits: [null, null, null],
        favorites: [false, false, false],
        createdAt: '2026-06-03T00:00:00.000Z',
      },
    ]
    const u = photoDiaryUsage(entries as any)
    expect(u.imagesChars).toBe(real.image.length)
    expect(u.thumbsChars).toBe(real.thumb.length)
    expect(u.totalChars).toBe(JSON.stringify(entries).length)
    expect(u.metaChars).toBe(u.totalChars - u.imagesChars - u.thumbsChars)
    expect(u.metaChars).toBeGreaterThanOrEqual(0)
  })

  it('A4 逐副本归属可判定：分项随副本数线性增长', async () => {
    const { photoDiaryUsage } = await loadAnalytics()
    const one = [qaEntry('2026-06-04', [qaCopy('D')])]
    const two = [qaEntry('2026-06-04', [qaCopy('D'), qaCopy('D')])]
    const u1 = photoDiaryUsage(one as any)
    const u2 = photoDiaryUsage(two as any)
    // 第二份副本的 image/thumb 比第一份长（编号位数不同），故只断言严格单调递增
    expect(u2.imagesChars).toBeGreaterThan(u1.imagesChars)
    expect(u2.thumbsChars).toBeGreaterThan(u1.thumbsChars)
    expect(u2.totalChars).toBeGreaterThan(u1.totalChars)
  })
})

// ============================================================
// B · photoStorageDetail（store action）
// ============================================================
describe('QA-B · photoStorageDetail 实测快照', () => {
  it('B1 LS 后端：三字段精确值（kvStore 两键各自 stringify 取长，total=整串长）', async () => {
    await setup()
    const mock = await seedLS()
    const c = [qaCopy('A'), qaCopy('B')]
    const entry = qaEntry('2026-06-01', c)
    const trashItem = qaTrashItem('2026-06-01', c[0], 0)
    mock.setItem('heartflow:storage', JSON.stringify({ version: 10, kvStore: { [PD_KEY]: [entry], [TRASH_KEY]: [trashItem] }, sessions: [], crystals: [] }))
    await import('../../../engine/storage/core').then(c => c.invalidateCache())

    const { usePhotoDiary } = await loadDiary()
    const d = usePhotoDiary()
    d.load()
    // 保留期内（deletedAt = 此刻）⇒ 回收站必须活下来
    expect(d.trash.value.length).toBe(1)

    const det = d.photoStorageDetail()
    // QA 独立复算
    await flushQA()
    const raw = mock.getItem('heartflow:storage')
    const store = JSON.parse(raw).kvStore
    expect(det.backend).toBe('localStorage')
    expect(det.diaryChars).toBe(JSON.stringify(store[PD_KEY]).length)
    expect(det.trashChars).toBe(JSON.stringify(store[TRASH_KEY]).length)
    expect(det.totalChars).toBe(raw.length)
    // 整串 ≥ 两个分项之和（还含 version/sessions/crystals 等结构）
    expect(det.totalChars).toBeGreaterThan(det.diaryChars + det.trashChars)
  })

  it('B2 整串 JSON 损坏 ⇒ 字段级回退内存口径且不抛错，totalChars 归零', async () => {
    vi.resetModules()
    const mock = createMockStorage()
    mock.setItem('heartflow:storage', '{ 这不是 JSON ]]]')
    ;(globalThis as any).localStorage = mock
    await import('../../../engine/storage/core').then(c => c.invalidateCache())

    const { usePhotoDiary } = await loadDiary()
    const d = usePhotoDiary()
    expect(() => d.load()).not.toThrow()
    const c = [qaCopy('A')]
    d.addImages('2026-06-05', [c[0].image], '', [c[0].thumb], [c[0].caption])

    // ⚠️ 损坏必须在 addImages **之后**制造：addImages ⇒ save() ⇒ setKV 会重写
    //    heartflow:storage 为合法 JSON，先损坏会被写回覆盖（QA 自测踩坑留证）
    mock.setItem('heartflow:storage', '{ 这不是 JSON ]]]')

    let det: any
    expect(d.entries.value.length).toBe(1)
    expect(() => { det = d.photoStorageDetail() }).not.toThrow()
    expect(det.backend).toBe('localStorage')
    expect(det.totalChars).toBe(0)
    expect(det.diaryChars).toBe(JSON.stringify(d.entries.value).length)
    expect(det.trashChars).toBe(JSON.stringify(d.trash.value).length)
  })

  it('B3 kvStore 缺 photo_diary / photo_trash 键 ⇒ 回退内存序列化长度', async () => {
    await setup()
    const mock = await seedLS({ [PD_KEY]: [] }) // 只有日记键，没有回收站键
    await import('../../../engine/storage/core').then(c => c.invalidateCache())
    await flushQA()
    const raw = mock.getItem('heartflow:storage')
    expect(JSON.parse(raw).kvStore[TRASH_KEY]).toBeUndefined()

    const { usePhotoDiary } = await loadDiary()
    const d = usePhotoDiary()
    d.load()
    const det = d.photoStorageDetail()
    expect(det.backend).toBe('localStorage')
    expect(det.diaryChars).toBe(JSON.stringify(JSON.parse(raw).kvStore[PD_KEY]).length)
    expect(det.trashChars).toBe(JSON.stringify(d.trash.value).length)
    expect(det.totalChars).toBe(raw.length)
  })

  it('B4 非 LS 后端（heartflow:storage 不存在）⇒ backend=file 且 totalChars=0', async () => {
    vi.resetModules()
    const mock = createMockStorage()
    ;(globalThis as any).localStorage = mock
    await import('../../../engine/storage/core').then(c => c.invalidateCache())

    const { usePhotoDiary } = await loadDiary()
    const d = usePhotoDiary()
    d.load()
    const c = [qaCopy('A')]
    d.addImages('2026-06-06', [c[0].image], '', [c[0].thumb], [c[0].caption])
    expect(d.entries.value.length).toBe(1)

    // ⚠️ 删键必须在 addImages **之后**：save() 会重新创建 heartflow:storage
    //    （先删会被写回 ⇒ lsBackendActive 又变 true，QA 自测踩坑留证）
    mock.removeItem('heartflow:storage')
    await flushQA()
    expect(mock.getItem('heartflow:storage')).toBeNull()

    const det = d.photoStorageDetail()
    expect(det.backend).toBe('file')
    expect(det.totalChars).toBe(0)
    expect(det.diaryChars).toBe(JSON.stringify(d.entries.value).length)
    expect(det.diaryChars).toBeGreaterThan(0)
  })
})

// ============================================================
// C · 口径一致（save 之后）
// ============================================================
describe('QA-C · 纯函数口径与实测口径一致', () => {
  it('C1 save 后 photoStorageDetail().diaryChars === photoDiaryUsage(entries).totalChars', async () => {
    await setup()
    const mock = await seedLS()
    const { usePhotoDiary } = await loadDiary()
    const { photoDiaryUsage } = await loadAnalytics()
    const d = usePhotoDiary()
    d.load()

    const c1 = [qaCopy('A'), qaCopy('B')]
    const c2 = [qaCopy('C')]
    d.addImages('2026-06-07', c1.map(x => x.image), '', c1.map(x => x.thumb), c1.map(x => x.caption))
    d.addImages('2026-06-08', c2.map(x => x.image), '', c2.map(x => x.thumb), c2.map(x => x.caption))
    // 再造一个回收站条目，验证 trashChars 同样对得上
    d.trashImage('2026-06-07', 1)

    for (const e of d.entries.value) assertSixArrays(e, 'C1 写入后')

    const det = d.photoStorageDetail()
    const u = photoDiaryUsage(d.entries.value)
    expect(det.backend).toBe('localStorage')
    expect(det.diaryChars).toBe(u.totalChars)
    expect(det.trashChars).toBe(JSON.stringify(d.trash.value).length)
    // 实测串能被反解，且反解后的日记与内存 entries 深相等（不是近似）
    await flushQA()
    const store = JSON.parse(mock.getItem('heartflow:storage')).kvStore
    expect(store[PD_KEY]).toEqual(JSON.parse(JSON.stringify(d.entries.value)))
  })

  it('C2 空库：photoStorageDetail 与 photoDiaryUsage 同为 0 口径', async () => {
    await setup()
    await seedLS({ [PD_KEY]: [], [TRASH_KEY]: [] })
    const { usePhotoDiary } = await loadDiary()
    const { photoDiaryUsage } = await loadAnalytics()
    const d = usePhotoDiary()
    d.load()
    expect(d.entries.value.length).toBe(0)
    expect(photoDiaryUsage(d.entries.value).totalChars).toBe(0)
    const det = d.photoStorageDetail()
    expect(det.diaryChars).toBe('[]'.length) // 空数组落盘就是 '[]'（2）—— 存储侧无特化，UI 侧靠 usage 特化
  })
})

// ============================================================
// D · photoUsageLevel 分档边界
// ============================================================
describe('QA-D · photoUsageLevel 分档边界', () => {
  it('D1 全档边界（budget=1000）', async () => {
    const { photoUsageLevel } = await loadAnalytics()
    const B = 1000
    expect(photoUsageLevel(0, B)).toBe('safe')
    expect(photoUsageLevel(599, B)).toBe('safe')       // 59.9%
    expect(photoUsageLevel(600, B)).toBe('notice')     // 60% 闭区间下界
    expect(photoUsageLevel(849, B)).toBe('notice')     // 84.9%
    expect(photoUsageLevel(850, B)).toBe('warning')    // 85% 闭区间下界
    expect(photoUsageLevel(999, B)).toBe('warning')    // 99.9%
    expect(photoUsageLevel(1000, B)).toBe('critical')  // 100% 已超预算
    expect(photoUsageLevel(1200, B)).toBe('critical')  // 120%
  })

  it('D2 budget<=0 ⇒ critical（宁可误报，不可静默写满）', async () => {
    const { photoUsageLevel } = await loadAnalytics()
    expect(photoUsageLevel(0, 0)).toBe('critical')
    expect(photoUsageLevel(0, -1)).toBe('critical')
    expect(photoUsageLevel(999999, 0)).toBe('critical')
  })
})

// ============================================================
// E · formatPhotoBytes（1024 进制）
// ============================================================
describe('QA-E · formatPhotoBytes 三档与边界', () => {
  it('E1 边界：0 / 1023 / 1024 / 1048575 / 1048576', async () => {
    const { formatPhotoBytes } = await loadAnalytics()
    expect(formatPhotoBytes(0)).toBe('0 B')
    expect(formatPhotoBytes(1023)).toBe('1023 B')
    expect(formatPhotoBytes(1024)).toBe('1 KB')
    expect(formatPhotoBytes(1_048_575)).toBe('1024 KB') // Math.round(1048575/1024)=1024
    expect(formatPhotoBytes(1_048_576)).toBe('1.0 MB')
    expect(formatPhotoBytes(4_200_000)).toBe('4.0 MB')
  })

  it('E2 负值与小数为非崩（Math.max 兜底 + 四舍五入）', async () => {
    const { formatPhotoBytes } = await loadAnalytics()
    expect(formatPhotoBytes(-5)).toBe('0 B')
    expect(formatPhotoBytes(1.6)).toBe('2 B')
    expect(formatPhotoBytes(1536)).toBe('2 KB') // 1.5KB 四舍五入
  })
})

// ============================================================
// F · parseDataUrlMeta（T06-4）
// ============================================================
describe('QA-F · parseDataUrlMeta 格式/体积', () => {
  it('F1 五格式识别（大小写归一为大写）', async () => {
    const { parseDataUrlMeta } = await loadAnalytics()
    expect(parseDataUrlMeta('data:image/png;base64,AAAA').format).toBe('PNG')
    expect(parseDataUrlMeta('data:image/jpeg;base64,AAAA').format).toBe('JPEG')
    expect(parseDataUrlMeta('data:image/webp;base64,AAAA').format).toBe('WEBP')
    expect(parseDataUrlMeta('data:image/gif;base64,AAAA').format).toBe('GIF')
    expect(parseDataUrlMeta('data:image/bmp;base64,AAAA').format).toBe('BMP')
    expect(parseDataUrlMeta('data:image/PNG;base64,AAAA').format).toBe('PNG')
  })

  it('F2 padding 扣除正确性（base64 还原字节数）', async () => {
    const { parseDataUrlMeta } = await loadAnalytics()
    // QUJDRA== ⇒ 6 字符 2 padding ⇒ floor(6*3/4)=4 ⇒ 4-2 ... 实测口径见下
    expect(parseDataUrlMeta('data:image/png;base64,QUJDRA==').bytes).toBe(4) // 'ABCD' 4 字节
    expect(parseDataUrlMeta('data:image/png;base64,AAAA').bytes).toBe(3)     // 4 字符无 padding ⇒ 3 字节
    expect(parseDataUrlMeta('data:image/png;base64,AA==').bytes).toBe(1)     // 2 字符 + 2 padding ⇒ 1 字节
    expect(parseDataUrlMeta('data:image/png;base64,AAA=').bytes).toBe(2)     // 3 字符 + 1 padding ⇒ 2 字节
    expect(parseDataUrlMeta('data:image/png;base64,').bytes).toBe(0)         // 空负载
  })

  it('F3 全 padding 脏串不得为负（Math.max 兜底）', async () => {
    const { parseDataUrlMeta } = await loadAnalytics()
    expect(parseDataUrlMeta('data:image/gif;base64,====').bytes).toBe(0)
    expect(parseDataUrlMeta('data:image/gif;base64,A===').bytes).toBe(0)
    expect(parseDataUrlMeta('data:image/gif;base64,==').bytes).toBe(0)
  })

  it('F4 非 dataURL ⇒ UNKNOWN + 原串长度；空串 ⇒ UNKNOWN + 0', async () => {
    const { parseDataUrlMeta } = await loadAnalytics()
    const s = 'not-a-data-url'
    expect(parseDataUrlMeta(s)).toEqual({ format: 'UNKNOWN', bytes: s.length })
    expect(parseDataUrlMeta('')).toEqual({ format: 'UNKNOWN', bytes: 0 })
    // 缺 ;base64 段
    expect(parseDataUrlMeta('data:image/png,AAAA')).toEqual({ format: 'UNKNOWN', bytes: 'data:image/png,AAAA'.length })
    // 查看器 index 越界时父组件传 '' ⇒ 与空串同口径
    expect(parseDataUrlMeta('').format).toBe('UNKNOWN')
  })

  it('F5 多行 base64（s 标志）仍可解析且体积不为负', async () => {
    const { parseDataUrlMeta } = await loadAnalytics()
    const m = parseDataUrlMeta('data:image/png;base64,QUJD\nRA==')
    expect(m.format).toBe('PNG')
    expect(m.bytes).toBeGreaterThanOrEqual(0)
  })

  it('F6 【⚠️ 风险留证】svg+xml 一类带非 \\w 的 subtype 落 UNKNOWN（当前实现）', async () => {
    const { parseDataUrlMeta } = await loadAnalytics()
    // 正则用 (\w+) 匹配 subtype，'+' 不在 \w ⇒ svg+xml 无法识别。
    // 本用例记录当前行为（非崩溃），风险在报告中单列，不作为失败项。
    expect(parseDataUrlMeta('data:image/svg+xml;base64,AAAA').format).toBe('UNKNOWN')
  })
})

// ============================================================
// G · UI · PhotoStorageView 独立挂载
// ============================================================
describe('QA-G · PhotoStorageView 独立挂载', () => {
  async function mountStorage(usage: any, detail: any, trashCount: number, budgetMB?: number) {
    vi.resetModules()
    const mock = await seedLS()
    if (budgetMB !== undefined) mock.setItem(BUDGET_KEY, String(budgetMB))
    const mod = await import('../../../components/PhotoStorageView.vue')
    const wrapper = mount(mod.default, { props: { usage, detail, trashCount } })
    await wrapper.vm.$nextTick()
    return wrapper
  }

  const detailLS = (total = 123456) => ({ diaryChars: 100, trashChars: 20, totalChars: total, backend: 'localStorage' as const })
  const detailFile = () => ({ diaryChars: 100, trashChars: 0, totalChars: 0, backend: 'file' as const })

  it('G1 空库特化真的生效：usage 全 0 ⇒ 进度条 0% + 分档「安全」', async () => {
    const { photoDiaryUsage, photoUsageLevel } = await loadAnalytics()
    const usage = photoDiaryUsage([])
    expect(usage.totalChars).toBe(0)
    expect(photoUsageLevel(usage.totalChars, 4_200_000)).toBe('safe')

    const w = await mountStorage(usage, detailLS(), 0)
    expect(w.find('[data-test="pd-storage-pct"]').text()).toBe('0%')
    expect(w.find('[data-test="pd-storage-level"]').text()).toBe('安全')
    expect(w.find('[data-test="pd-storage-fill"]').attributes('style')).toContain('width: 0%')
    const segs = w.findAll('.pd-storage-seg')
    expect(segs.length).toBe(3)
    for (const s of segs) expect(s.attributes('style')).toContain('width: 0%')
    // 空库 + 无回收站 ⇒ 回收站占用显示「—」
    expect(w.find('[data-test="pd-storage-foot"]').text()).toContain('—')
  })

  it('G2 有数据 ⇒ 三段分项条宽度之和 ≈ 100% 且与分项占比一致', async () => {
    const { photoDiaryUsage } = await loadAnalytics()
    const c1 = [qaCopy('A'), qaCopy('B')]
    const c2 = [qaCopy('C')]
    const entries = [qaEntry('2026-06-01', c1), qaEntry('2026-06-02', c2)]
    const usage = photoDiaryUsage(entries as any)
    const w = await mountStorage(usage, detailLS(), 1)

    const widths = w.findAll('.pd-storage-seg').map(s => parseFloat((s.attributes('style') || '').replace(/[^0-9.]/g, '')))
    expect(widths.length).toBe(3)
    const sum = widths.reduce((a, b) => a + b, 0)
    expect(Math.abs(sum - 100)).toBeLessThan(0.5)
    // 分项占比与纯函数一致
    const legend = w.find('.pd-storage-legend').text()
    const pctImages = Math.round((usage.imagesChars / usage.totalChars) * 100)
    expect(legend).toContain(`${pctImages}%`)
  })

  it('G3 预算输入：改小并保存 ⇒ 落 localStorage 且百分比随之上升', async () => {
    const { photoDiaryUsage } = await loadAnalytics()
    const big = qaCopy('BIG')
    big.image = 'data:image/png;base64,' + 'Z'.repeat(200_000)
    big.thumb = 'data:image/png;base64,' + 'Y'.repeat(10_000)
    const entries = [qaEntry('2026-06-01', [big])]
    const usage = photoDiaryUsage(entries as any)

    // 默认预算 4.2 MB
    const w = await mountStorage(usage, detailLS(), 0)
    const before = parseInt(w.find('[data-test="pd-storage-pct"]').text())
    const budgetBefore = w.find('[data-test="pd-storage-budget"]').text()

    const input = w.find('[data-test="pd-storage-budget-input"]')
    await input.setValue(1)
    await w.find('[data-test="pd-storage-budget-save"]').trigger('click')
    await w.vm.$nextTick()

    // H4：预算已迁到统一 KV，裸 localStorage 键必须为空，值从 KV 读回
    expect((globalThis as any).localStorage.getItem(BUDGET_KEY)).toBeNull()
    expect((await import('../photo-diary')).readPhotoBudgetMB()).toBe(1)
    expect(w.find('[data-test="pd-storage-budget-ok"]').exists()).toBe(true)
    const after = parseInt(w.find('[data-test="pd-storage-pct"]').text())
    expect(after).toBeGreaterThan(before)
    // 预算文案随单位换算变化（4.2MB⇒4.0 MB；1MB⇒977 KB）
    expect(w.find('[data-test="pd-storage-budget"]').text()).not.toBe(budgetBefore)
  })

  it('G4 后端徽章：localStorage ⇒ 浏览器存储；file ⇒ 本地文件', async () => {
    const { photoDiaryUsage } = await loadAnalytics()
    const usage = photoDiaryUsage([qaEntry('2026-06-01', [qaCopy('A')])] as any)
    const w1 = await mountStorage(usage, detailLS(), 0)
    expect(w1.find('[data-test="pd-storage-backend"]').text()).toBe('浏览器存储')
    expect(w1.find('[data-test="pd-storage-foot"]').text()).toContain('5MB')

    const w2 = await mountStorage(usage, detailFile(), 0)
    expect(w2.find('[data-test="pd-storage-backend"]').text()).toBe('本地文件')
    expect(w2.find('[data-test="pd-storage-foot"]').text()).toContain('本地文件')
  })

  it('G5 emits：backup / empty-trash / refresh；回收站为空时清站按钮禁用', async () => {
    const { photoDiaryUsage } = await loadAnalytics()
    const usage = photoDiaryUsage([qaEntry('2026-06-01', [qaCopy('A')])] as any)
    const w = await mountStorage(usage, detailLS(), 2)
    await w.find('[data-test="pd-storage-backup"]').trigger('click')
    await w.find('[data-test="pd-storage-empty-trash"]').trigger('click')
    await w.find('[data-test="pd-storage-refresh"]').trigger('click')
    expect(w.emitted('backup')?.length).toBe(1)
    expect(w.emitted('empty-trash')?.length).toBe(1)
    expect(w.emitted('refresh')?.length).toBe(1)

    const w0 = await mountStorage(usage, detailLS(), 0)
    expect(w0.find('[data-test="pd-storage-empty-trash"]').attributes('disabled')).toBeDefined()
  })
})

// ============================================================
// H · UI · PhotoDiaryPanel 存储视图接线
// ============================================================
describe('QA-H · PhotoDiaryPanel 存储视图接线', () => {
  async function mountPanel(kvStore: Record<string, any> = {}, budgetMB?: number) {
    vi.resetModules()
    const mock = await seedLS(kvStore)
    if (budgetMB !== undefined) mock.setItem(BUDGET_KEY, String(budgetMB))
    const mod = await import('../../../components/PhotoDiaryPanel.vue')
    const wrapper = mount(mod.default, { global: { stubs: { Teleport: true } } })
    await wrapper.vm.$nextTick()
    return wrapper
  }

  const seedWithTrash = () => {
    const c = [qaCopy('A'), qaCopy('B')]
    const entry = qaEntry('2026-06-01', c)
    return { [PD_KEY]: [entry], [TRASH_KEY]: [qaTrashItem('2026-06-01', c[0], 0)] }
  }

  it('H1 切 pd-mode-storage ⇒ 存储视图渲染（进度条 + 分项条 + 预算区 + 后端徽章）', async () => {
    const w = await mountPanel(seedWithTrash())
    await w.find('[data-test="pd-mode-storage"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="pd-storage"]').exists()).toBe(true)
    expect(w.find('[data-test="pd-storage-bar"]').exists()).toBe(true)
    expect(w.find('[data-test="pd-storage-fill"]').attributes('style')).toMatch(/width:\s*[\d.]+%/)
    expect(w.findAll('.pd-storage-seg').length).toBe(3)
    expect(w.find('[data-test="pd-storage-budget-input"]').exists()).toBe(true)
    expect(w.find('[data-test="pd-storage-backend"]').text()).toBe('浏览器存储')
    // 有回收站 ⇒ 底部显示回收站占用与项数（不是「—」）
    const foot = w.find('[data-test="pd-storage-foot"]').text()
    expect(foot).toContain('1 项')
    expect(foot).not.toContain('回收站占用\n      —')
  })

  it('H2 预算保存后百分比变化（面板内闭环）', async () => {
    const big = qaCopy('BIG')
    big.image = 'data:image/png;base64,' + 'Z'.repeat(300_000)
    big.thumb = 'data:image/png;base64,' + 'Y'.repeat(20_000)
    const kv = { [PD_KEY]: [qaEntry('2026-06-01', [big])] }
    const w = await mountPanel(kv)
    await w.find('[data-test="pd-mode-storage"]').trigger('click')
    await w.vm.$nextTick()

    const before = parseInt(w.find('[data-test="pd-storage-pct"]').text())
    await w.find('[data-test="pd-storage-budget-input"]').setValue(1)
    await w.find('[data-test="pd-storage-budget-save"]').trigger('click')
    await w.vm.$nextTick()
    const after = parseInt(w.find('[data-test="pd-storage-pct"]').text())
    expect(after).toBeGreaterThan(before)
    // H4：预算落统一 KV，不再直写裸 localStorage 键
    expect((globalThis as any).localStorage.getItem(BUDGET_KEY)).toBeNull()
    expect((await import('../photo-diary')).readPhotoBudgetMB()).toBe(1)
  })

  it('H3 点「导出 zip 备份」⇒ 触发下载（jszip 异步，轮询等待）', async () => {
    const w = await mountPanel(seedWithTrash())
    await w.find('[data-test="pd-mode-storage"]').trigger('click')
    await w.vm.$nextTick()

    const origCreate = (URL as any).createObjectURL
    const origRevoke = (URL as any).revokeObjectURL
    const createSpy = vi.fn(() => 'blob:qa-fake')
    ;(URL as any).createObjectURL = createSpy
    ;(URL as any).revokeObjectURL = vi.fn()

    await w.find('[data-test="pd-storage-backup"]').trigger('click')
    const deadline = Date.now() + 5000
    while (createSpy.mock.calls.length === 0 && Date.now() < deadline) {
      await new Promise(r => setTimeout(r, 25))
    }
    await w.vm.$nextTick()
    expect(createSpy.mock.calls.length).toBeGreaterThan(0)
    ;(URL as any).createObjectURL = origCreate
    ;(URL as any).revokeObjectURL = origRevoke
  })

  it('H4 点「清理回收站」⇒ 回收站清空且徽章归零（window.confirm 桩为 true）', async () => {
    const w = await mountPanel(seedWithTrash())
    const origConfirm = (window as any).confirm
    ;(window as any).confirm = vi.fn(() => true)

    // 徽章（面板顶部回收站按钮）先有计数
    expect(w.find('[data-test="pd-trash-open"]').text()).toContain('(1)')

    await w.find('[data-test="pd-mode-storage"]').trigger('click')
    await w.vm.$nextTick()
    await w.find('[data-test="pd-storage-empty-trash"]').trigger('click')
    await w.vm.$nextTick()
    await w.vm.$nextTick()

    await flushQA()
    const saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    expect(saved.kvStore[TRASH_KEY]).toEqual([])
    expect(w.find('[data-test="pd-trash-open"]').text()).not.toContain('(1)')
    // 清理后视图仍在存储模式且按钮变禁用（trashCount=0）
    expect(w.find('[data-test="pd-storage"]').exists()).toBe(true)
    expect(w.find('[data-test="pd-storage-empty-trash"]').attributes('disabled')).toBeDefined()
    ;(window as any).confirm = origConfirm
  })

  it('H5 window.confirm 返回 false ⇒ 回收站不清空（防误删）', async () => {
    const w = await mountPanel(seedWithTrash())
    const origConfirm = (window as any).confirm
    ;(window as any).confirm = vi.fn(() => false)
    await w.find('[data-test="pd-mode-storage"]').trigger('click')
    await w.vm.$nextTick()
    await w.find('[data-test="pd-storage-empty-trash"]').trigger('click')
    await w.vm.$nextTick()
    await flushQA()
    const saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    expect(saved.kvStore[TRASH_KEY].length).toBe(1)
    ;(window as any).confirm = origConfirm
  })

  it('H6 空库（entries=[] 但有回收站）⇒ 进度条 0% 且分档「安全」', async () => {
    // ⚠️ 前置：模式栏 v-if="entries.length || trashCount > 0"，纯空库（无图无回收站）
    //    连「存储」按钮都不渲染 ⇒ 只能借「有回收站」路径验证空库 0% 档。
    const tOnly = { [PD_KEY]: [], [TRASH_KEY]: [qaTrashItem('2026-06-01', qaCopy('Z'), 0)] }
    const w = await mountPanel(tOnly)
    expect(w.find('[data-test="pd-mode-storage"]').exists()).toBe(true)
    await w.find('[data-test="pd-mode-storage"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="pd-storage-pct"]').text()).toBe('0%')
    expect(w.find('[data-test="pd-storage-level"]').text()).toBe('安全')
    expect(w.find('[data-test="pd-storage-fill"]').attributes('style')).toContain('width: 0%')
  })
})

// ============================================================
// I · UI · T06-4 详情抽屉（冒泡防御 / 归属正确）
// ============================================================
describe('QA-I · PhotoDiaryPanel 照片详情抽屉', () => {
  async function mountPanel(kvStore: Record<string, any> = {}) {
    vi.resetModules()
    await seedLS(kvStore)
    const mod = await import('../../../components/PhotoDiaryPanel.vue')
    const wrapper = mount(mod.default, { global: { stubs: { Teleport: true } } })
    await wrapper.vm.$nextTick()
    return wrapper
  }

  const seedAlbum = (albumId?: string) => {
    const copies = [qaCopy('A'), qaCopy('B')]
    const entry = qaEntry('2026-06-09', copies, albumId ? { albumId } : {})
    return {
      kv: {
        [PD_KEY]: [entry],
        [ALBUMS_KEY]: [{ id: 'qa_album_1', name: 'QA旅行册', createdAt: '2026-06-01T00:00:00.000Z' }],
      },
      copies,
    }
  }

  it('I1 打开查看器 ⇒ 点「ⓘ 详情」⇒ 抽屉渲染且归属日期/格式/体积/收藏/相册/标签齐全', async () => {
    const { kv, copies } = seedAlbum('qa_album_1')
    const w = await mountPanel(kv)
    await w.findAll('.pd-img')[0].trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="pd-detail-open"]').exists()).toBe(true)
    expect(w.find('[data-test="pd-detail"]').exists()).toBe(false)

    await w.find('[data-test="pd-detail-open"]').trigger('click')
    await w.vm.$nextTick()
    const d = w.find('[data-test="pd-detail"]')
    expect(d.exists()).toBe(true)
    expect(d.find('[data-test="pd-detail-date"]').text()).toContain('2026-06-09')
    expect(d.find('[data-test="pd-detail-format"]').text()).toContain('PNG')
    expect(d.find('[data-test="pd-detail-bytes"]').text()).toMatch(/\d+\s?(B|KB|MB)/)
    expect(d.find('[data-test="pd-detail-album"]').text()).toContain('QA旅行册')
    expect(d.find('[data-test="pd-detail-tags"]').text()).toContain(copies[0].tags[0])
    // 收藏态行存在（★/☆ 二选一）
    expect(d.find('[data-test="pd-detail-fav"]').text()).toMatch(/[★☆]/)
  })

  it('I2 未归入相册 ⇒ 显示「未归入相册」', async () => {
    const { kv } = seedAlbum()
    const w = await mountPanel(kv)
    await w.findAll('.pd-img')[0].trigger('click')
    await w.find('[data-test="pd-detail-open"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="pd-detail-album"]').text()).toContain('未归入相册')
  })

  it('I3 点 pd-detail-close ⇒ 只关抽屉、查看器仍在（冒泡防御）', async () => {
    const { kv } = seedAlbum('qa_album_1')
    const w = await mountPanel(kv)
    await w.findAll('.pd-img')[0].trigger('click')
    await w.find('[data-test="pd-detail-open"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="pd-detail"]').exists()).toBe(true)

    await w.find('[data-test="pd-detail-close"]').trigger('click')
    await w.vm.$nextTick()
    await w.vm.$nextTick()
    expect(w.find('[data-test="pd-detail"]').exists()).toBe(false)
    // ⚠️ 靶心：抽屉根元素 @click.stop 缺失时，这次点击会冒泡到 .pd-viewer 的
    //    @click="closeViewer" ⇒ 整个查看器被关掉
    expect(w.find('.pd-viewer').exists()).toBe(true)
    expect(w.find('[data-test="pd-viewer-stage"]').exists()).toBe(true)
  })

  it('I4 关闭查看器 ⇒ 抽屉一并收起（viewerDetailOpen 复位）', async () => {
    const { kv } = seedAlbum('qa_album_1')
    const w = await mountPanel(kv)
    await w.findAll('.pd-img')[0].trigger('click')
    await w.find('[data-test="pd-detail-open"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="pd-detail"]').exists()).toBe(true)

    const closeBtn = w.findAll('.pd-viewer-bar .pd-btn').find(b => b.text() === '关闭')!
    await closeBtn.trigger('click')
    await w.vm.$nextTick()
    expect(w.find('.pd-viewer').exists()).toBe(false)
    expect(w.find('[data-test="pd-detail"]').exists()).toBe(false)
  })

  it('I5 抽屉内切换「下一张」⇒ 元数据随图更新（caption 归属逐副本可判）', async () => {
    const { kv, copies } = seedAlbum('qa_album_1')
    const w = await mountPanel(kv)
    await w.findAll('.pd-img')[0].trigger('click')
    await w.find('[data-test="pd-detail-open"]').trigger('click')
    await w.vm.$nextTick()
    const cap0 = w.find('[data-test="pd-detail-caption"]').text()
    // 归属精确判定：抽屉里的说明必须逐字等于「第一张副本」的 caption
    expect(cap0).toContain(copies[0].caption)

    const next = w.findAll('.pd-viewer-bar .pd-btn').find(b => b.text().includes('下一张'))!
    await next.trigger('click')
    await w.vm.$nextTick()
    const cap1 = w.find('[data-test="pd-detail-caption"]').text()
    // 切到第二张 ⇒ 说明必须是「第二张副本」的 caption，而不是第一张
    expect(cap1).toContain(copies[1].caption)
    expect(cap1).not.toContain(copies[0].caption)
    // 标签同样随图更新
    expect(w.find('[data-test="pd-detail-tags"]').text()).toContain(copies[1].tags[0])
  })
})

// ============================================================
// J · UI · PhotoDetailPanel 独立挂载
// ============================================================
describe('QA-J · PhotoDetailPanel 独立挂载', () => {
  async function mountDetail(props: Record<string, any>) {
    vi.resetModules()
    await seedLS()
    const mod = await import('../../../components/PhotoDetailPanel.vue')
    const wrapper = mount(mod.default, { props: props as any })
    await wrapper.vm.$nextTick()
    return wrapper
  }
  const baseProps = {
    image: 'data:image/png;base64,AAAA',
    date: '2026-06-10',
    createdAt: '2026-06-10T08:30:00.000Z',
    format: 'PNG',
    bytes: 3,
    edits: null,
    tags: [] as string[],
    albumName: null,
    caption: '',
    favorite: false,
  }

  it('J1 无法解码尺寸 ⇒ 不得显示假尺寸「0 × 0 px」（应回退占位）', async () => {
    const w = await mountDetail({ ...baseProps })
    const t = w.find('[data-test="pd-detail-dims"]').text()
    // 规格：解码前/解码失败显示占位；拿到真尺寸才显示 N × M px，且 N/M 均 > 0。
    // 实测：happy-dom 的 Image 会触发 onload 但 naturalWidth=0 ⇒ 渲染出「0 × 0 px」假数值。
    expect(t).toMatch(/解码中…|[1-9]\d* × [1-9]\d* px/)
    // 不因解码失败而抛错 / 不渲染 NaN
    expect(w.text()).not.toContain('NaN')
    expect(w.text()).not.toContain('undefined')
  })

  it('J2 edits 为 null ⇒ 「原图未编辑」', async () => {
    const w = await mountDetail({ ...baseProps, edits: null })
    expect(w.find('[data-test="pd-detail-edits"]').text()).toContain('原图未编辑')
  })

  it('J3 edits 有旋转 + 翻转 + 滤镜 ⇒ 文案拼接正确', async () => {
    const w = await mountDetail({
      ...baseProps,
      edits: { rotateTurns: 1, flipped: true, filter: 'mono' },
    })
    const t = w.find('[data-test="pd-detail-edits"]').text()
    expect(t).toContain('旋转 90°')
    expect(t).toContain('已水平翻转')
    expect(t).toContain('滤镜：mono')
    expect(t).toContain(' · ')
  })

  it('J4 edits 全空转（rotateTurns=0 / flipped=false / filter=none）⇒ 仍「原图未编辑」', async () => {
    const w = await mountDetail({
      ...baseProps,
      edits: { rotateTurns: 0, flipped: false, filter: 'none' },
    })
    expect(w.find('[data-test="pd-detail-edits"]').text()).toContain('原图未编辑')
  })

  it('J5 收藏/未收藏与空标签占位', async () => {
    const w1 = await mountDetail({ ...baseProps, favorite: true })
    expect(w1.find('[data-test="pd-detail-fav"]').text()).toContain('★')
    const w2 = await mountDetail({ ...baseProps, favorite: false })
    expect(w2.find('[data-test="pd-detail-fav"]').text()).toContain('☆')
    expect(w2.find('[data-test="pd-detail-tags"]').text()).toContain('—')
  })

  it('J6 createdAt 非法 ⇒ 原样回退不崩', async () => {
    const w = await mountDetail({ ...baseProps, createdAt: '不是日期' })
    expect(w.find('[data-test="pd-detail-created"]').text()).toContain('不是日期')
    const w2 = await mountDetail({ ...baseProps, createdAt: '' })
    expect(w2.find('[data-test="pd-detail-created"]').text()).toContain('—')
  })

  it('J7 点 ✕ ⇒ emit close（父组件据此只关抽屉）', async () => {
    const w = await mountDetail({ ...baseProps })
    await w.find('[data-test="pd-detail-close"]').trigger('click')
    expect(w.emitted('close')?.length).toBe(1)
  })

  it('J8 【❌ 缺陷】切图后尺寸不重新解码（onMounted 只跑一次，无 watch）', async () => {
    // PhotoDetailPanel.vue L85-98：解码只在 onMounted 做一次，props.image 变化无 watch。
    // 父组件 PhotoDiaryPanel.vue L617 传的是 viewerEntry.images[viewer.index]
    // ⇒ 抽屉开着时点「下一张」，日期/体积/标签都跟着变，唯独「尺寸」仍是上一张的。
    const srcs: string[] = []
    const origImage = (globalThis as any).Image
    ;(globalThis as any).Image = class {
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      naturalWidth = 0
      naturalHeight = 0
      set src(v: string) { srcs.push(v) }
      get src() { return srcs[srcs.length - 1] ?? '' }
    }
    try {
      const w = await mountDetail({ ...baseProps, image: 'data:image/png;base64,AAA1' })
      expect(srcs).toContain('data:image/png;base64,AAA1')
      await w.setProps({ image: 'data:image/png;base64,BBB2' })
      await w.vm.$nextTick()
      // 规格期望：换了图就应重新解码新图 ⇒ srcs 应含新图
      expect(srcs).toContain('data:image/png;base64,BBB2')
    } finally {
      ;(globalThis as any).Image = origImage
    }
  })
})

// ============================================================
// K · ROUND 2 验收（原缺陷证据；工程师已修 D3 / D4，此处转为回归锁）
// ------------------------------------------------------------
// ⚠️ K2 口径由用户拍板（见报告 ROUND 2）：
//    默认预算 = PHOTO_SOFT_LIMIT_CHARS（4.2M 字符），1024 进制下 ≈4.0054 MB、展示「4.0 MB」。
//    动机：若按十进制 4.2 ⇒ budgetChars = 4.2e6 > 软上限，底层（photo-diary.ts
//    `<= PHOTO_SOFT_LIMIT_CHARS`）已经拒写，预算条却还在「即将写满」⇒ **预警晚于拦截**。
//    故这里锁的不只是「数字一致」，更是「预算条变红 ≤ 硬拦截点」这条真正的不变量。
// ============================================================
describe('QA-K · ROUND 2 验收（预算下限口径 / 单位统一 / 锚定硬拦截点）', () => {
  async function mountStorage(budgetMB?: number) {
    vi.resetModules()
    const mock = await seedLS()
    if (budgetMB !== undefined) mock.setItem(BUDGET_KEY, String(budgetMB))
    const { photoDiaryUsage } = await loadAnalytics()
    const usage = photoDiaryUsage([qaEntry('2026-06-01', [qaCopy('A')])] as any)
    const detail = { diaryChars: 100, trashChars: 0, totalChars: 123456, backend: 'localStorage' as const }
    const mod = await import('../../../components/PhotoStorageView.vue')
    const wrapper = mount(mod.default, { props: { usage, detail, trashCount: 0 } })
    await wrapper.vm.$nextTick()
    return wrapper
  }

  it('K1 【D3 回归锁】预算下限口径一致：0.0001 ≤ v < 1 存得进也读得回', async () => {
    // 规格：input min = 0.0001 ⇒ [0.0001, +∞) 都是合法预算。
    // 旧缺陷：readBudget() 用 `v >= 1` 过滤，与 saveBudget() 的 `v < 0.0001` 下限不一致
    //        ⇒ 存得进但读不回，重载后静默回退默认值。
    // 修复后：seed 0.5 ⇒ 输入框必须是 0.5（不是默认 4.0054）。
    const w = await mountStorage(0.5)
    const inputVal = (w.find('[data-test="pd-storage-budget-input"]').element as HTMLInputElement).value
    expect(Number(inputVal)).toBe(0.5)
    // 边界 0.0001 同样要读得回（与 input min / saveBudget 下限三方对齐）
    const w2 = await mountStorage(0.0001)
    expect(Number((w2.find('[data-test="pd-storage-budget-input"]').element as HTMLInputElement).value)).toBe(0.0001)
    // 但 0 / 负数 / NaN 仍须回退默认
    const w3 = await mountStorage(0)
    expect(Number((w3.find('[data-test="pd-storage-budget-input"]').element as HTMLInputElement).value)).toBeCloseTo(4.0054, 4)
  })

  it('K2 【D4 回归锁】单位统一 1024 进制：默认预算 4.0054 MB ⇒ 展示「预算 4.0 MB」', async () => {
    // 修复：MB = 1_048_576（与 formatPhotoBytes 同为 1024 进制）⇒ 输入数字与展示数字可对账。
    // 圆整到 step 精度（0.0001）只为输入框好看；真机原显示 4.00543212890625 太丑。
    const w = await mountStorage()
    const inputVal = Number((w.find('[data-test="pd-storage-budget-input"]').element as HTMLInputElement).value)
    expect(inputVal).toBeCloseTo(4.0054, 4)
    const label = w.find('[data-test="pd-storage-budget"]').text()
    expect(label).toContain('4.0')
  })

  it('K3 【不变量锁】默认预算锚定硬拦截点：budgetChars ≤ PHOTO_SOFT_LIMIT_CHARS', async () => {
    // 真正的靶心：预算条变红（>=100%）不得晚于底层拒绝写入（> PHOTO_SOFT_LIMIT_CHARS）。
    // 若 budgetChars > 软上限，则「还能加照片但已是已超预算」的反面 —— 用户会看到
    // 「即将写满」时其实一张都加不进去了 ⇒ 预警晚于拦截。
    const { PHOTO_SOFT_LIMIT_CHARS } = await loadDiary()
    const w = await mountStorage()
    const inputVal = Number((w.find('[data-test="pd-storage-budget-input"]').element as HTMLInputElement).value)
    const budgetChars = Math.round(inputVal * 1_048_576)
    expect(budgetChars).toBeLessThanOrEqual(PHOTO_SOFT_LIMIT_CHARS)
    // 也不能明显小于（误差 < 0.1%），否则预算条过早报警、白留余量
    expect(budgetChars).toBeGreaterThan(PHOTO_SOFT_LIMIT_CHARS * 0.999)
    // 分档：用量恰等于软上限时必须是 critical（与底层拒写同刻）
    const { photoUsageLevel } = await loadAnalytics()
    expect(photoUsageLevel(PHOTO_SOFT_LIMIT_CHARS, budgetChars)).toBe('critical')
  })
})

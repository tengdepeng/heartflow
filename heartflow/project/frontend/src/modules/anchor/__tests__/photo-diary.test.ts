// ============================================================
// 逐日心锚 · 图片日记 单元测试
// ============================================================
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createMockStorage } from '../../../engine/storage/__tests__/test-utils'
/** After vi.resetModules() a static import points at the old core instance. */
let flushDiaryStorage: () => Promise<void> = async () => {}

async function setup(kvStore: Record<string, any> = {}) {
  await flushDiaryStorage()
  vi.resetModules()
  const mock = createMockStorage()
  mock.setItem('heartflow:storage', JSON.stringify({ version: 10, kvStore, sessions: [], crystals: [] }))
  ;(globalThis as any).localStorage = mock
  const core = await import('../../../engine/storage/core')
  core.invalidateCache()
  flushDiaryStorage = core.flushStorage
  return mock
}

async function loadModule() {
  return await import('../photo-diary')
}

const IMG = 'data:image/jpeg;base64,AAAA'
const THUMB = 'data:image/jpeg;base64,BB'

beforeEach(() => {
  vi.restoreAllMocks()
})

describe('photo-diary 数据层', () => {
  it('新增图片时缩略图与展示图同序保存', async () => {
    await setup()
    const { usePhotoDiary, PHOTO_DIARY_KEY } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    const e = d.addImages('2026-09-26', [IMG, IMG], '两图', [THUMB, THUMB])
    expect(e).not.toBeNull()
    expect(e!.images.length).toBe(2)
    expect(e!.thumbs!.length).toBe(2)
    await flushDiaryStorage()
    const saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    expect(saved.kvStore[PHOTO_DIARY_KEY][0].thumbs.length).toBe(2)
  })

  it('删除图片时缩略图同步删除', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', [IMG, IMG, IMG], undefined, [THUMB, THUMB, THUMB])
    d.removeImage('2026-09-26', 1)
    const e = d.getByDate('2026-09-26')
    expect(e!.images.length).toBe(2)
    expect(e!.thumbs!.length).toBe(2)
  })

  it('同一日期追加图片会合并', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', [IMG], undefined, [THUMB])
    d.addImages('2026-09-26', [IMG], '追加', [THUMB])
    expect(d.getByDate('2026-09-26')!.images.length).toBe(2)
    expect(d.getByDate('2026-09-26')!.caption).toBe('追加')
  })

  it('导出后可导入且按 id 去重', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', [IMG], '备份', [THUMB])
    const json = d.exportJson()

    // 新环境导入
    await setup()
    const m2 = await loadModule()
    const d2 = m2.usePhotoDiary()
    d2.load()
    const r = d2.importJson(json)
    expect(r.added).toBe(1)
    expect(d2.getByDate('2026-09-26')!.caption).toBe('备份')

    // 再导入同一份 → 去重，不新增
    const r2 = d2.importJson(json)
    expect(r2.added).toBe(0)
  })

  it('容量不足时明确报错而非静默丢数据', async () => {
    // 主库已有 ~4.3MB 其它数据 → 超过软上限
    await setup({ pad: 'x'.repeat(4_300_000) })
    const { usePhotoDiary, photoDiaryError } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    const e = d.addImages('2026-09-26', [IMG], '超限', [THUMB])
    expect(e).toBeNull()
    expect(photoDiaryError.value).toContain('空间不足')
  })

  it('导入非法 JSON 返回错误', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    const r = d.importJson('{ not json')
    expect(r.added).toBe(0)
    expect(r.error).toBeTruthy()
  })
})

// ============================================================
// P1：单日上限 / 排序 / 逐图说明 / 归一化
// ============================================================
describe('photo-diary P1', () => {
  function imgs(n: number, tag = 'I') {
    return Array.from({ length: n }, (_, i) => `data:image/jpeg;base64,${tag}${i}`)
  }

  it('单日超过 9 张被截断，并给出非阻断提示', async () => {
    await setup()
    const { usePhotoDiary, photoDiaryNotice, photoDiaryError, PHOTO_MAX_PER_ENTRY } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    expect(PHOTO_MAX_PER_ENTRY).toBe(9)
    const e = d.addImages('2026-09-26', imgs(12), undefined, imgs(12, 'T'))
    expect(e).not.toBeNull()
    expect(e!.images.length).toBe(9)
    expect(e!.thumbs.length).toBe(9)
    expect(photoDiaryNotice.value).toContain('9')
    expect(photoDiaryNotice.value).toContain('仅写入前 9 张')
    expect(photoDiaryError.value).toBeNull()
  })

  it('单日已满 9 张时再添加直接报错且不写入', async () => {
    await setup()
    const { usePhotoDiary, photoDiaryError } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', imgs(9), undefined, imgs(9, 'T'))
    const before = Math.max(0, d.remainingSlots('2026-09-26'))
    expect(before).toBe(0)
    const e = d.addImages('2026-09-26', imgs(1), undefined, imgs(1, 'X'))
    expect(e).toBeNull()
    expect(photoDiaryError.value).toContain('单日最多 9 张')
    expect(d.getByDate('2026-09-26')!.images.length).toBe(9)
  })

  it('跨日追加时按当日剩余额度截断', async () => {
    await setup()
    const { usePhotoDiary, photoDiaryNotice } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', imgs(7), undefined, imgs(7, 'T'))
    expect(d.remainingSlots('2026-09-26')).toBe(2)
    const e = d.addImages('2026-09-26', imgs(5), undefined, imgs(5, 'U'))
    expect(e!.images.length).toBe(9)
    expect(photoDiaryNotice.value).toContain('仅写入前 2 张')
  })

  it('moveImage 同步搬移 images / thumbs / captions', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    const images = imgs(3, 'A')
    const thumbs = imgs(3, 'T')
    d.addImages('2026-09-26', images, undefined, thumbs, ['第一', '第二', '第三'])
    const e0 = d.getByDate('2026-09-26')!
    expect(e0.captions).toEqual(['第一', '第二', '第三'])

    // 0 → 2：整体左移，原首项落到末尾
    expect(d.moveImage('2026-09-26', 0, 2)).toBe(true)
    const e = d.getByDate('2026-09-26')!
    expect(e.images).toEqual([images[1], images[2], images[0]])
    expect(e.thumbs).toEqual([thumbs[1], thumbs[2], thumbs[0]])
    expect(e.captions).toEqual(['第二', '第三', '第一'])

    // 越界 / 原地不动 → false 且不变
    expect(d.moveImage('2026-09-26', 0, 0)).toBe(false)
    expect(d.moveImage('2026-09-26', 0, 9)).toBe(false)
    expect(d.moveImage('2099-01-01', 0, 1)).toBe(false)
    expect(d.getByDate('2026-09-26')!.images).toEqual([images[1], images[2], images[0]])
  })

  it('setImageCaption 按下标写入并持久化', async () => {
    await setup()
    const { usePhotoDiary, PHOTO_DIARY_KEY } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', imgs(2), undefined, imgs(2, 'T'))
    expect(d.setImageCaption('2026-09-26', 1, '  海边的云  ')).toBe(true)
    expect(d.setImageCaption('2026-09-26', 5, '越界')).toBe(false)
    const e = d.getByDate('2026-09-26')!
    expect(e.captions).toEqual(['', '海边的云'])
    await flushDiaryStorage()
    const saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    expect(saved.kvStore[PHOTO_DIARY_KEY][0].captions).toEqual(['', '海边的云'])
  })

  it('load 归一化老数据：补齐 thumbs / captions、截断超 9 张', async () => {
    await setup({
      'hf:anchor:photo_diary': [
        // 老数据：无 thumbs / captions，且多于 9 张
        { id: 'legacy', date: '2026-01-02', images: imgs(11, 'L'), createdAt: '2026-01-02T00:00:00.000Z' },
      ],
    })
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    const e = d.getByDate('2026-01-02')!
    expect(e.images.length).toBe(9)
    expect(e.thumbs.length).toBe(9)
    expect(e.captions.length).toBe(9)
    expect(e.thumbs.every(t => t === '')).toBe(true)
    expect(e.id).toBe('legacy')
  })

  it('removeImage 同步移除说明，删空则整条消失', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', imgs(2), undefined, imgs(2, 'T'), ['甲', '乙'])
    d.removeImage('2026-09-26', 0)
    expect(d.getByDate('2026-09-26')!.captions).toEqual(['乙'])
    d.removeImage('2026-09-26', 0)
    expect(d.getByDate('2026-09-26')).toBeUndefined()
    expect(d.entries.value.length).toBe(0)
  })

  it('importJson 归一化条目并跳过同日冲突', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', imgs(1), '本地已有', imgs(1, 'T'))

    const backup = JSON.stringify({
      entries: [
        { id: 'x1', date: '2026-09-26', images: imgs(2, 'B'), caption: '同日冲突' },
        { id: 'x2', date: '2026-09-20', images: imgs(12, 'C') },
      ],
    })
    const r = d.importJson(backup)
    expect(r.added).toBe(1)
    const imported = d.getByDate('2026-09-20')!
    expect(imported.images.length).toBe(9)
    expect(imported.captions.length).toBe(9)
    // 同日既有条目未被顶掉
    expect(d.getByDate('2026-09-26')!.caption).toBe('本地已有')
  })

  it('setEntryCaption 支持设置与清空', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', imgs(1), undefined, imgs(1, 'T'))
    expect(d.setEntryCaption('2026-09-26', '整条说明')).toBe(true)
    expect(d.getByDate('2026-09-26')!.caption).toBe('整条说明')
    d.setEntryCaption('2026-09-26', '   ')
    expect(d.getByDate('2026-09-26')!.caption).toBeUndefined()
    expect(d.setEntryCaption('2099-01-01', 'x')).toBe(false)
  })
})

// ============================================================
// 收藏册（相册）数据层
// ============================================================
describe('photo-diary 收藏册（相册）', () => {
  it('新建相册并持久化', async () => {
    await setup()
    const { usePhotoDiary, PHOTO_ALBUMS_KEY } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    const a = d.addAlbum('旅行')
    expect(a).not.toBeNull()
    expect(a!.name).toBe('旅行')
    expect(d.albums.value.length).toBe(1)
    await flushDiaryStorage()
    const saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    expect(saved.kvStore[PHOTO_ALBUMS_KEY][0].name).toBe('旅行')
  })

  it('空名不建相册', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    expect(d.addAlbum('   ')).toBeNull()
    expect(d.albums.value.length).toBe(0)
  })

  it('改名与删除', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    const a = d.addAlbum('旅行')!
    expect(d.renameAlbum(a.id, '远方')).toBe(true)
    expect(d.getAlbum(a.id)!.name).toBe('远方')
    expect(d.renameAlbum('nope', 'x')).toBe(false)
    expect(d.removeAlbum(a.id)).toBe(true)
    expect(d.albums.value.length).toBe(0)
  })

  it('把某日照片归入相册，并随删除相册解除归属（避免孤儿）', async () => {
    await setup()
    const { usePhotoDiary, PHOTO_DIARY_KEY } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', ['data:image/jpeg;base64,I1'], undefined, ['data:image/jpeg;base64,T1'])
    const a = d.addAlbum('旅行')!
    expect(d.setEntryAlbum('2026-09-26', a.id)).toBe(true)
    expect(d.getByDate('2026-09-26')!.albumId).toBe(a.id)
    await flushDiaryStorage()
    const saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    expect(saved.kvStore[PHOTO_DIARY_KEY][0].albumId).toBe(a.id)
    // 取消归类
    expect(d.setEntryAlbum('2026-09-26', null)).toBe(true)
    expect(d.getByDate('2026-09-26')!.albumId).toBeUndefined()
    // 删除相册清除归属
    d.setEntryAlbum('2026-09-26', a.id)
    expect(d.removeAlbum(a.id)).toBe(true)
    expect(d.getByDate('2026-09-26')!.albumId).toBeUndefined()
  })

  it('load 兼容无 albumId 老数据与独立相册存储', async () => {
    await setup({
      'hf:anchor:photo_diary': [{ id: 'legacy', date: '2026-01-02', images: ['data:image/jpeg;base64,L1'], createdAt: '2026-01-02T00:00:00.000Z' }],
      'hf:anchor:photo_albums': [{ id: 'al_x', name: '旧相册', createdAt: '2026-01-01T00:00:00.000Z' }],
    })
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    expect(d.getByDate('2026-01-02')!.albumId).toBeUndefined()
    expect(d.albums.value.length).toBe(1)
    expect(d.getAlbum('al_x')!.name).toBe('旧相册')
  })

  it('setAlbumCover 设置与清除封面并持久化', async () => {
    await setup()
    const { usePhotoDiary, PHOTO_ALBUMS_KEY } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', ['data:image/jpeg;base64,I1', 'data:image/jpeg;base64,I2'], undefined, ['data:image/jpeg;base64,T1', 'data:image/jpeg;base64,T2'])
    const a = d.addAlbum('旅行')!
    // 指定第 2 张（index 1）为封面
    expect(d.setAlbumCover(a.id, '2026-09-26', 1)).toBe(true)
    expect(d.getAlbum(a.id)!.coverDate).toBe('2026-09-26')
    expect(d.getAlbum(a.id)!.coverIndex).toBe(1)
    await flushDiaryStorage()
    const saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    expect(saved.kvStore[PHOTO_ALBUMS_KEY][0].coverDate).toBe('2026-09-26')
    expect(saved.kvStore[PHOTO_ALBUMS_KEY][0].coverIndex).toBe(1)
    // 清除封面
    expect(d.setAlbumCover(a.id, null, null)).toBe(true)
    expect(d.getAlbum(a.id)!.coverDate).toBeNull()
    expect(d.getAlbum(a.id)!.coverIndex).toBeNull()
  })

  it('setAlbumCover 对不存在的相册返回 false', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    expect(d.setAlbumCover('no-such', '2026-09-26', 0)).toBe(false)
  })

  it('setAlbumCover 自动首图回退：清除后仍可用首张', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', ['data:image/jpeg;base64,I1'], undefined, ['data:image/jpeg;base64,T1'])
    const a = d.addAlbum('旅行')!
    d.setEntryAlbum('2026-09-26', a.id)
    expect(d.setAlbumCover(a.id, '2026-09-26', 0)).toBe(true)
    expect(d.setAlbumCover(a.id, null, null)).toBe(true)
    // 清除后封面应回退到该相册首张（由 UI 计算，数据层仅清标记）
    expect(d.getAlbum(a.id)!.coverDate).toBeNull()
  })
})

// ============================================================
// G-C：语音记录（本地 MediaRecorder → dataURL 存本地，不上云）
// ============================================================
describe('photo-diary 语音（G-C）', () => {
  it('为已有日期写入语音并记录', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', [IMG], undefined, [THUMB])
    expect(d.addAudio('2026-09-26', 'data:audio/webm;base64,VOICE')).toBe(true)
    expect(d.getByDate('2026-09-26')!.audio).toBe('data:audio/webm;base64,VOICE')
  })

  it('无条目时写入纯语音日记条目', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    expect(d.addAudio('2026-09-27', 'data:audio/webm;base64,VOICE2')).toBe(true)
    const e = d.getByDate('2026-09-27')!
    expect(e.audio).toBe('data:audio/webm;base64,VOICE2')
    expect(e.images.length).toBe(0)
  })

  it('空 dataURL 不写入且返回 false', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    expect(d.addAudio('2026-09-26', '')).toBe(false)
  })

  it('移除语音', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addAudio('2026-09-26', 'data:audio/webm;base64,V')
    expect(d.getByDate('2026-09-26')!.audio).toBeTruthy()
    expect(d.removeAudio('2026-09-26')).toBe(true)
    expect(d.getByDate('2026-09-26')!.audio).toBeUndefined()
  })

  it('导出 JSON 含语音、导入后保留', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addAudio('2026-09-26', 'data:audio/webm;base64,VEXP')
    const json = d.exportJson()
    await setup()
    const m2 = await loadModule()
    const d2 = m2.usePhotoDiary()
    d2.load()
    const r = d2.importJson(json)
    expect(r.added).toBe(1)
    expect(d2.getByDate('2026-09-26')!.audio).toBe('data:audio/webm;base64,VEXP')
  })
})

// ============================================================
// 回收站（软删除）：移入 / 恢复 / 永久删除 / 清空 / 过期自动清理
// ============================================================
describe('photo-diary 回收站（软删除）', () => {
  it('删除单图移入回收站并从原条目移除，恢复后插回原位置', async () => {
    await setup()
    const { usePhotoDiary, PHOTO_TRASH_KEY } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', [IMG, IMG, IMG], undefined, [THUMB, THUMB, THUMB])
    expect(d.trashImage('2026-09-26', 1)).toBe(true)
    // 原条目剩 2 张
    expect(d.getByDate('2026-09-26')!.images.length).toBe(2)
    // 回收站 1 项，含被删的 1 张
    expect(d.trash.value.length).toBe(1)
    expect(d.trash.value[0].images.length).toBe(1)
    expect(typeof d.trash.value[0].originalIndex).toBe('number')
    // 恢复 → 插回索引 1
    const t = d.trash.value[0]
    expect(d.restoreTrashItem(t.id)).toBe(true)
    const e = d.getByDate('2026-09-26')!
    expect(e.images.length).toBe(3)
    expect(e.images[1]).toBe(IMG)
    expect(d.trash.value.length).toBe(0)
    await flushDiaryStorage()
    const saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    expect(saved.kvStore[PHOTO_TRASH_KEY].length).toBe(0)
  })

  it('删除整条日记移入回收站（originalIndex 为空），恢复后重建', async () => {
    await setup()
    const { usePhotoDiary, PHOTO_TRASH_KEY } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', [IMG, IMG], '整条', [THUMB, THUMB])
    const id = d.getByDate('2026-09-26')!.id
    expect(d.trashEntry(id)).toBe(true)
    expect(d.getByDate('2026-09-26')).toBeUndefined()
    expect(d.trash.value.length).toBe(1)
    expect(d.trash.value[0].originalIndex).toBeUndefined()
    expect(d.trash.value[0].caption).toBe('整条')
    expect(d.restoreTrashItem(d.trash.value[0].id)).toBe(true)
    const e = d.getByDate('2026-09-26')!
    expect(e.images.length).toBe(2)
    expect(e.caption).toBe('整条')
    expect(d.trash.value.length).toBe(0)
    await flushDiaryStorage()
    const saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    expect(saved.kvStore[PHOTO_TRASH_KEY].length).toBe(0)
  })

  it('删空仅剩的最后一张时按整条回收，保留说明/语音', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', [IMG], '仅一张', [THUMB])
    d.addAudio('2026-09-26', 'data:audio/webm;base64,V')
    expect(d.trashImage('2026-09-26', 0)).toBe(true)
    expect(d.getByDate('2026-09-26')).toBeUndefined()
    const t = d.trash.value[0]
    expect(t.originalIndex).toBeUndefined()
    expect(t.caption).toBe('仅一张')
    expect(t.audio).toBe('data:audio/webm;base64,V')
  })

  it('永久删除回收站单条与清空回收站', async () => {
    await setup()
    const { usePhotoDiary, PHOTO_TRASH_KEY } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', [IMG], undefined, [THUMB])
    d.addImages('2026-09-27', [IMG], undefined, [THUMB])
    const id1 = d.getByDate('2026-09-26')!.id
    const id2 = d.getByDate('2026-09-27')!.id
    d.trashEntry(id1)
    d.trashEntry(id2)
    expect(d.trash.value.length).toBe(2)
    expect(d.purgeTrashItem(d.trash.value[0].id)).toBe(true)
    expect(d.trash.value.length).toBe(1)
    d.emptyTrash()
    expect(d.trash.value.length).toBe(0)
    await flushDiaryStorage()
    const saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    expect(saved.kvStore[PHOTO_TRASH_KEY].length).toBe(0)
  })

  it('超过保留期的回收站条目在 load 时自动清理', async () => {
    await setup()
    const { usePhotoDiary, PHOTO_TRASH_KEY, PHOTO_TRASH_RETENTION_DAYS } = await loadModule()
    // 预置一条早已过期的回收站条目
    const oldDate = new Date(Date.now() - (PHOTO_TRASH_RETENTION_DAYS + 5) * 86_400_000).toISOString()
    const stale = [{ id: 'tr_old', date: '2026-01-01', images: [IMG], thumbs: [THUMB], captions: [''], deletedAt: oldDate }]
    await flushDiaryStorage()
    const m = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    m.kvStore[PHOTO_TRASH_KEY] = stale
    ;(globalThis as any).localStorage.setItem('heartflow:storage', JSON.stringify(m))
    const d = usePhotoDiary()
    d.load()
    expect(d.trash.value.length).toBe(0)
  })

  it('删除自定义封面所指图片时清除悬空封面', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', [IMG, IMG], undefined, [THUMB, THUMB])
    const a = d.addAlbum('封面测试')!
    d.setEntryAlbum('2026-09-26', a.id)
    expect(d.setAlbumCover(a.id, '2026-09-26', 0)).toBe(true)
    d.trashImage('2026-09-26', 0)
    expect(d.getAlbum(a.id)!.coverDate).toBeNull()
  })

  it('删除自定义封面之前的图片时封面 index 同步前移（不指向后一张）', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    // 当天 5 张，用可区分的图串以便断言封面到底指向哪张
    const imgs = Array.from({ length: 5 }, (_, i) => `data:image/jpeg;base64,A${i}`)
    const thumbs = imgs.map(s => s + '_t')
    d.addImages('2026-09-26', imgs, undefined, thumbs)
    const a = d.addAlbum('封面位移')!
    d.setEntryAlbum('2026-09-26', a.id)
    // 封面指向第 4 张（index 4）
    expect(d.setAlbumCover(a.id, '2026-09-26', 4)).toBe(true)
    // 删除 index 1（封面之前）⇒ 封面应下移到 3，仍指向原第 4 张
    d.trashImage('2026-09-26', 1)
    expect(d.getAlbum(a.id)!.coverIndex).toBe(3)
    expect(d.entries.value.find(e => e.date === '2026-09-26')!.images[3]).toBe('data:image/jpeg;base64,A4')
    // 再删 index 0（仍是封面之前）⇒ 封面应下移到 2
    d.trashImage('2026-09-26', 0)
    expect(d.getAlbum(a.id)!.coverIndex).toBe(2)
    expect(d.entries.value.find(e => e.date === '2026-09-26')!.images[2]).toBe('data:image/jpeg;base64,A4')
    // 删除封面本身（现 index 2）⇒ 回退自动首图（置空）
    d.trashImage('2026-09-26', 2)
    expect(d.getAlbum(a.id)!.coverDate).toBeNull()
    expect(d.getAlbum(a.id)!.coverIndex).toBeNull()
  })
})

// ============================================================
// ============================================================
// 收藏 / 最爱（A1 按图粒度：favorites 与 images 同序，2026-10-23 升级）
// ============================================================
describe('photo-diary 收藏（最爱）', () => {
  it('按图切换收藏并持久化；各图独立；越界返回 null', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', [IMG, IMG], undefined, [THUMB, THUMB])
    expect(d.toggleFavorite('2026-09-26', 0)).toBe(true)
    expect(d.getByDate('2026-09-26')!.favorites).toEqual([true, false])
    // 按图独立：切第二张不影响第一张（旧按天语义会互相干扰）
    expect(d.toggleFavorite('2026-09-26', 1)).toBe(true)
    expect(d.getByDate('2026-09-26')!.favorites).toEqual([true, true])
    // 再切第一张取消
    expect(d.toggleFavorite('2026-09-26', 0)).toBe(false)
    expect(d.getByDate('2026-09-26')!.favorites).toEqual([false, true])
    // 全部取消 ⇒ 省略不落盘（与 alignEntry 同一口径）
    expect(d.toggleFavorite('2026-09-26', 1)).toBe(false)
    expect(d.getByDate('2026-09-26')!.favorites).toBeUndefined()
    expect(d.toggleFavorite('2026-09-26', 99)).toBeNull()
    expect(d.toggleFavorite('2099-01-01', 0)).toBeNull()
  })

  it('A1 迁移：旧数据按天 favorite ⇒ load 时展开为按图 favorites 并一次性回写', async () => {
    await setup({
      'hf:anchor:photo_diary': [
        {
          id: 'legacy',
          date: '2026-01-02',
          images: ['A', 'B'],
          thumbs: ['', ''],
          captions: ['', ''],
          favorite: true,
          createdAt: '2026-01-02T00:00:00.000Z',
        },
      ],
    })
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    expect(d.getByDate('2026-01-02')!.favorites).toEqual([true, true])
    // 迁移已回写盘：旧字段消失，favorites 落盘（下次 load 不再触发迁移）
    // ⚠️ 持久化走 mock storage 的 heartflow:storage KV（与其它持久化断言同口径）
    await flushDiaryStorage()
    const raw = JSON.parse(localStorage.getItem('heartflow:storage') || '{}').kvStore['hf:anchor:photo_diary']
    expect(raw[0].favorites).toEqual([true, true])
    expect(raw[0].favorite).toBeUndefined()
    // 无收藏的旧数据不受影响：不产生 favorites 字段
    await setup({
      'hf:anchor:photo_diary': [
        { id: 'legacy2', date: '2026-01-03', images: ['A'], createdAt: '2026-01-03T00:00:00.000Z' },
      ],
    })
    const m2 = await loadModule()
    const d2 = m2.usePhotoDiary()
    d2.load()
    expect(d2.getByDate('2026-01-03')!.favorites).toBeUndefined()
  })

  it('收藏标记随导出/导入保留', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', [IMG], undefined, [THUMB])
    d.toggleFavorite('2026-09-26', 0)
    const json = d.exportJson()
    await setup()

    const m2 = await loadModule()
    const d2 = m2.usePhotoDiary()
    d2.load()
    d2.importJson(json)
    expect(d2.getByDate('2026-09-26')!.favorites).toEqual([true])
  })
})

// ============================================================
// P2 · T01 数据层：按图三字段（tags / edits / dailyPick）
// 铁律：tags / edits 与 images 严格同序等长；任何搬移/删除路径都要同步
// ============================================================
describe('photo-diary P2 · 按图字段归一化', () => {
  it('老数据无 tags / edits 时补齐为等长的空数组 / null', async () => {
    await setup({
      'hf:anchor:photo_diary': [
        { id: 'legacy', date: '2026-01-02', images: ['A', 'B', 'C'], createdAt: '2026-01-02T00:00:00.000Z' },
      ],
    })
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    const e = d.getByDate('2026-01-02')!
    expect(e.tags).toEqual([[], [], []])
    expect(e.edits).toEqual([null, null, null])
    expect(e.tags.length).toBe(e.images.length)
    expect(e.edits.length).toBe(e.images.length)
  })

  it('tags 缺失位补 []，edits 缺失位补 null（非字符串元素丢弃）', async () => {
    await setup({
      'hf:anchor:photo_diary': [
        {
          id: 'x', date: '2026-01-02',
          images: ['A', 'B', 'C'],
          tags: [['海'], 'not-array', ['山', 123, '云']],
          edits: [{ rotateTurns: 1, flipped: false, filter: 'none' }, null, 'bad'],
          createdAt: '2026-01-02T00:00:00.000Z',
        },
      ],
    })
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    const e = d.getByDate('2026-01-02')!
    expect(e.tags).toEqual([['海'], [], ['山', '云']])
    expect(e.edits[0]).toEqual({ rotateTurns: 1, flipped: false, filter: 'none' })
    expect(e.edits[1]).toBeNull()
    expect(e.edits[2]).toBeNull()
  })

  it('edits 归一：rotateTurns mod 4、非法 filter 归 none、空态存 null', async () => {
    await setup({
      'hf:anchor:photo_diary': [
        {
          id: 'x', date: '2026-01-02',
          images: ['A', 'B', 'C'],
          edits: [
            { rotateTurns: 5, flipped: 'yes', filter: 'unknown-filter' },
            { rotateTurns: 0, flipped: false, filter: 'none' },
            { rotateTurns: -1, flipped: true, filter: 'mono' },
          ],
          createdAt: '2026-01-02T00:00:00.000Z',
        },
      ],
    })
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    const e = d.getByDate('2026-01-02')!
    // 5 mod 4 = 1；flipped 非 boolean → false；未知 filter → none
    expect(e.edits[0]).toEqual({ rotateTurns: 1, flipped: false, filter: 'none' })
    // 空态（无任何操作）存 null 而非 {}
    expect(e.edits[1]).toBeNull()
    // -1 mod 4 = 3
    expect(e.edits[2]).toEqual({ rotateTurns: 3, flipped: true, filter: 'mono' })
  })

  it('dailyPick 越界 / 非法 → 降级为未选（读取时派生 index 0）', async () => {
    await setup({
      'hf:anchor:photo_diary': [
        { id: 'a', date: '2026-01-02', images: ['A', 'B'], dailyPick: 5, createdAt: '2026-01-02T00:00:00.000Z' },
        { id: 'b', date: '2026-01-03', images: ['A', 'B'], dailyPick: -1, createdAt: '2026-01-03T00:00:00.000Z' },
        { id: 'c', date: '2026-01-04', images: ['A', 'B'], dailyPick: 1, createdAt: '2026-01-04T00:00:00.000Z' },
        { id: 'd', date: '2026-01-05', images: ['A', 'B'], dailyPick: 'x', createdAt: '2026-01-05T00:00:00.000Z' },
      ],
    })
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    // 越界（含负数）→ null：曾设过但已失效，读取时降级 index 0
    expect(d.getByDate('2026-01-02')!.dailyPick).toBeNull()
    expect(d.getByDate('2026-01-03')!.dailyPick).toBeNull()
    // 合法值原样保留
    expect(d.getByDate('2026-01-04')!.dailyPick).toBe(1)
    // 非数字（类型非法）→ undefined：从未是合法值
    expect(d.getByDate('2026-01-05')!.dailyPick).toBeUndefined()
  })

  it('追加图片时 tags / edits 同步补位（新图空标签 / 无编辑态）', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', ['A', 'B'], undefined, ['a', 'b'], ['甲', '乙'])
    d.setImageTags('2026-09-26', 0, ['海'])
    expect(d.getByDate('2026-09-26')!.tags).toEqual([['海'], []])
    d.addImages('2026-09-26', ['C'], undefined, ['c'], ['丙'])
    const e = d.getByDate('2026-09-26')!
    expect(e.images.length).toBe(3)
    expect(e.tags).toEqual([['海'], [], []])
    expect(e.edits).toEqual([null, null, null])
    expect(e.tags.length).toBe(3)
    expect(e.edits.length).toBe(3)
  })

  // ---- QA BUG-2：畸形 images 造成五数组「等长但错位」 ----
  it('QA BUG-2：images 含畸形位时，兄弟数组按同一套下标取位（不错位）', async () => {
    await setup({
      'hf:anchor:photo_diary': [
        {
          id: 'x', date: '2026-01-02',
          // 第二位是空串 ⇒ 被丢弃；第三位才是 IMG#3
          images: ['IMG#0', '', 'IMG#3'],
          thumbs: ['TH#0', 'TH#1', 'TH#3'],
          captions: ['C#0', 'C#1', 'C#3'],
          tags: [['T#0'], ['T#1'], ['T#3']],
          edits: [
            { rotateTurns: 1, flipped: false, filter: 'none' },
            { rotateTurns: 2, flipped: false, filter: 'none' },
            { rotateTurns: 3, flipped: false, filter: 'none' },
          ],
          createdAt: '2026-01-02T00:00:00.000Z',
        },
      ],
    })
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    const e = d.getByDate('2026-01-02')!
    expect(e.images).toEqual(['IMG#0', 'IMG#3'])
    // 关键：第 2 张是 IMG#3，它的缩略图/说明/标签/编辑态必须来自源下标 2，而不是 1
    expect(e.thumbs).toEqual(['TH#0', 'TH#3'])
    expect(e.captions).toEqual(['C#0', 'C#3'])
    expect(e.tags).toEqual([['T#0'], ['T#3']])
    expect(e.edits[0]).toEqual({ rotateTurns: 1, flipped: false, filter: 'none' })
    expect(e.edits[1]).toEqual({ rotateTurns: 3, flipped: false, filter: 'none' })
  })

  it('QA BUG-2：指向被丢弃那张的 dailyPick 降级为 null', async () => {
    await setup({
      'hf:anchor:photo_diary': [
        {
          id: 'x', date: '2026-01-02',
          images: ['IMG#0', '', 'IMG#3'],
          thumbs: ['TH#0', 'TH#1', 'TH#3'],
          dailyPick: 1, // 指向被丢弃的那位
          createdAt: '2026-01-02T00:00:00.000Z',
        },
        {
          id: 'y', date: '2026-01-03',
          images: ['IMG#0', '', 'IMG#3'],
          thumbs: ['TH#0', 'TH#1', 'TH#3'],
          dailyPick: 2, // 指向幸存的那位（IMG#3）⇒ 应重映射为 1
          createdAt: '2026-01-03T00:00:00.000Z',
        },
      ],
    })
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    expect(d.getByDate('2026-01-02')!.dailyPick).toBeNull()
    expect(d.getByDate('2026-01-03')!.dailyPick).toBe(1)
  })
})

// ============================================================
// P2 · T01：全路径同步（重排 / 删除 / 软删 ↔ 还原）
// ============================================================
describe('photo-diary P2 · 全路径同步', () => {
  it('moveImage 同步搬移 tags / edits / dailyPick', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', ['A', 'B', 'C'], undefined, ['a', 'b', 'c'], ['甲', '乙', '丙'])
    d.setImageTags('2026-09-26', 0, ['海'])
    d.setImageTags('2026-09-26', 1, ['山'])
    d.setImageTags('2026-09-26', 2, ['云'])
    d.applyImageEdit('2026-09-26', 0, 'rotate')
    d.applyImageEdit('2026-09-26', 2, 'flip')
    d.setDailyPick('2026-09-26', 0)

    expect(d.moveImage('2026-09-26', 0, 2)).toBe(true)
    const e = d.getByDate('2026-09-26')!
    expect(e.images).toEqual(['B', 'C', 'A'])
    expect(e.tags).toEqual([['山'], ['云'], ['海']])
    expect(e.edits[0]).toBeNull()
    expect(e.edits[1]).toEqual({ rotateTurns: 0, flipped: true, filter: 'none' })
    expect(e.edits[2]).toEqual({ rotateTurns: 1, flipped: false, filter: 'none' })
    // dailyPick 跟随被选中的那张图移动（0 → 2）
    expect(e.dailyPick).toBe(2)
  })

  it('removeImage 同步移除 tags / edits，并降级 dailyPick', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', ['A', 'B', 'C'], undefined, ['a', 'b', 'c'])
    d.setImageTags('2026-09-26', 0, ['海'])
    d.setImageTags('2026-09-26', 1, ['山'])
    d.setImageTags('2026-09-26', 2, ['云'])
    d.applyImageEdit('2026-09-26', 1, 'rotate')
    d.setDailyPick('2026-09-26', 1)

    d.removeImage('2026-09-26', 1)
    const e = d.getByDate('2026-09-26')!
    expect(e.images).toEqual(['A', 'C'])
    expect(e.tags).toEqual([['海'], ['云']])
    expect(e.edits).toEqual([null, null])
    // 被删的正是选中那张 → dailyPick 降级
    expect(e.dailyPick).toBeNull()
  })

  it('removeImage 删掉选中图之前的图时 dailyPick 序号前移', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', ['A', 'B', 'C'], undefined, ['a', 'b', 'c'])
    d.setDailyPick('2026-09-26', 2)
    d.removeImage('2026-09-26', 0)
    expect(d.getByDate('2026-09-26')!.dailyPick).toBe(1)
  })

  it('trashImage 显式切片：删中间那张时回收站带走的是「那一张」的元数据', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', ['A', 'B', 'C'], undefined, ['a', 'b', 'c'])
    d.setImageTags('2026-09-26', 0, ['海'])
    d.setImageTags('2026-09-26', 1, ['山'])
    d.setImageTags('2026-09-26', 2, ['云'])
    d.applyImageEdit('2026-09-26', 1, 'rotate')
    d.applyImageEdit('2026-09-26', 2, 'flip')

    expect(d.trashImage('2026-09-26', 1)).toBe(true)
    const t = d.trash.value[0]
    // ⚠️ 关键断言：不能是 tags[0]（'海'），必须是 tags[1]（'山'）
    expect(t.tags).toEqual([['山']])
    expect(t.edits).toEqual([{ rotateTurns: 1, flipped: false, filter: 'none' }])
    expect(t.images).toEqual(['B'])

    // 原条目剩 2 张，tags / edits 同步删位
    const e = d.getByDate('2026-09-26')!
    expect(e.images).toEqual(['A', 'C'])
    expect(e.tags).toEqual([['海'], ['云']])
    expect(e.edits).toEqual([null, { rotateTurns: 0, flipped: true, filter: 'none' }])
  })

  it('软删单图 ↔ 还原：tags / edits 全部回来', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', ['A', 'B', 'C'], undefined, ['a', 'b', 'c'])
    d.setImageTags('2026-09-26', 0, ['海'])
    d.setImageTags('2026-09-26', 1, ['山'])
    d.setImageTags('2026-09-26', 2, ['云'])
    d.applyImageEdit('2026-09-26', 1, 'rotate')

    d.trashImage('2026-09-26', 1)
    expect(d.getByDate('2026-09-26')!.tags).toEqual([['海'], ['云']])

    d.restoreTrashItem(d.trash.value[0].id)
    const e = d.getByDate('2026-09-26')!
    expect(e.images).toEqual(['A', 'B', 'C'])
    expect(e.tags).toEqual([['海'], ['山'], ['云']])
    expect(e.edits).toEqual([null, { rotateTurns: 1, flipped: false, filter: 'none' }, null])
  })

  it('软删整天 ↔ 还原：favorites / tags / edits / dailyPick 全部回来', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', ['A', 'B'], '整条', ['a', 'b'])
    d.setImageTags('2026-09-26', 0, ['海'])
    d.setImageTags('2026-09-26', 1, ['山'])
    d.applyImageEdit('2026-09-26', 0, 'rotate')
    d.applyImageEdit('2026-09-26', 1, 'flip')
    d.setDailyPick('2026-09-26', 1)
    d.toggleFavorite('2026-09-26', 0)

    const id = d.getByDate('2026-09-26')!.id
    expect(d.trashEntry(id)).toBe(true)
    expect(d.getByDate('2026-09-26')).toBeUndefined()
    const t = d.trash.value[0]
    // A1 按图：回收站条目携带当天全部图的收藏态（与 images 同序）
    expect(t.favorites).toEqual([true, false])
    expect(t.tags).toEqual([['海'], ['山']])
    expect(t.edits).toEqual([{ rotateTurns: 1, flipped: false, filter: 'none' }, { rotateTurns: 0, flipped: true, filter: 'none' }])
    expect(t.dailyPick).toBe(1)

    expect(d.restoreTrashItem(t.id)).toBe(true)
    const e = d.getByDate('2026-09-26')!
    expect(e.favorites).toEqual([true, false])
    expect(e.tags).toEqual([['海'], ['山']])
    expect(e.edits).toEqual([{ rotateTurns: 1, flipped: false, filter: 'none' }, { rotateTurns: 0, flipped: true, filter: 'none' }])
    expect(e.dailyPick).toBe(1)
  })

  it('修既有缺陷：删除整天最爱条目 → 还原后最爱标记不再消失', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', ['A', 'B'], undefined, ['a', 'b'])
    d.toggleFavorite('2026-09-26', 0)
    expect(d.getByDate('2026-09-26')!.favorites).toEqual([true, false])

    const id = d.getByDate('2026-09-26')!.id
    d.trashEntry(id)
    expect(d.getByDate('2026-09-26')).toBeUndefined()

    d.restoreTrashItem(d.trash.value[0].id)
    expect(d.getByDate('2026-09-26')!.favorites).toEqual([true, false])
  })

  // ---- QA BUG-1：单图还原分支必须对称搬移 favorites / dailyPick ----
  it('QA BUG-1：单图还原分支也搬回 favorites（两分支对称）', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', ['A', 'B'], undefined, ['a', 'b'])
    d.toggleFavorite('2026-09-26', 0)

    // 先软删第一张 → 回收站条目 #1 携带该张的收藏态
    expect(d.trashImage('2026-09-26', 0)).toBe(true)
    const single = d.trash.value[0]
    expect(single.originalIndex).toBe(0)
    expect(single.favorites).toEqual([true])

    // 再删掉当天最后一张 → 走整条回收，当天条目消失
    expect(d.trashImage('2026-09-26', 0)).toBe(true)
    expect(d.getByDate('2026-09-26')).toBeUndefined()

    // 先还原「单图」那条 → 当天条目是新建空壳，收藏态仍须回来
    expect(d.restoreTrashItem(single.id)).toBe(true)
    expect(d.getByDate('2026-09-26')!.favorites).toEqual([true])
  })

  it('QA BUG-1：单图还原时回收站带来的 dailyPick 也能回到当天', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', ['A', 'B'], undefined, ['a', 'b'])
    d.setDailyPick('2026-09-26', 1)
    expect(d.trashImage('2026-09-26', 0)).toBe(true)
    const single = d.trash.value[0]
    expect(d.trashImage('2026-09-26', 0)).toBe(true)
    expect(d.getByDate('2026-09-26')).toBeUndefined()
    expect(d.restoreTrashItem(single.id)).toBe(true)
    // 还原后当天有一张图，指针应落在它身上（0）或未选，均不得越界
    const pick = d.getByDate('2026-09-26')!.dailyPick
    expect(pick == null || (pick >= 0 && pick < d.getByDate('2026-09-26')!.images.length)).toBe(true)
  })

  it('删除当天最后一张图（整条回收）时 favorites 也被带走并还原', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', ['A'], undefined, ['a'])
    d.toggleFavorite('2026-09-26', 0)
    expect(d.trashImage('2026-09-26', 0)).toBe(true)
    expect(d.getByDate('2026-09-26')).toBeUndefined()
    expect(d.trash.value[0].favorites).toEqual([true])
    d.restoreTrashItem(d.trash.value[0].id)
    expect(d.getByDate('2026-09-26')!.favorites).toEqual([true])
  })

  it('整天还原到「当日已有新图」的条目：dailyPick 索引按追加量偏移', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-27', ['A', 'B', 'C'], undefined, ['a', 'b', 'c'])
    d.setDailyPick('2026-09-27', 2)
    const id = d.getByDate('2026-09-27')!.id
    d.trashEntry(id)

    // 整条被回收期间，同日又有了新图
    d.addImages('2026-09-27', ['NEW'], undefined, ['new'])
    d.restoreTrashItem(d.trash.value[0].id)

    const e = d.getByDate('2026-09-27')!
    expect(e.images).toEqual(['NEW', 'A', 'B', 'C'])
    // 回收站带来的 dailyPick 原本指 C（回收站内 index 2），追加后应偏移到 index 3
    expect(e.dailyPick).toBe(3)
    expect(e.images[e.dailyPick!]).toBe('C')
  })

  it('导出 / 导入往返：tags / edits / dailyPick 全部保留', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', ['A', 'B'], undefined, ['a', 'b'])
    d.setImageTags('2026-09-26', 0, ['海'])
    d.applyImageEdit('2026-09-26', 1, 'rotate')
    d.setDailyPick('2026-09-26', 1)
    const json = d.exportJson()

    await setup()
    const m2 = await loadModule()
    const d2 = m2.usePhotoDiary()
    d2.load()
    d2.importJson(json)
    const e = d2.getByDate('2026-09-26')!
    expect(e.tags).toEqual([['海'], []])
    expect(e.edits).toEqual([null, { rotateTurns: 1, flipped: false, filter: 'none' }])
    expect(e.dailyPick).toBe(1)
  })
})

// ============================================================
// P2 · T01：标签 / 编辑 / 每日一瞬的写入 API
// ============================================================
describe('photo-diary P2 · 标签 / 编辑 / 每日一瞬 API', () => {
  it('setImageTags 去空白 / 去重 / 截断超长标签 / 限量 8 个', async () => {
    await setup()
    const { usePhotoDiary, PHOTO_TAG_MAX_LEN, PHOTO_TAG_MAX_COUNT } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', ['A'], undefined, ['a'])
    expect(d.setImageTags('2026-09-26', 0, ['  海 ', '海', '', '   ', '山'])).toBe(true)
    expect(d.getByDate('2026-09-26')!.tags[0]).toEqual(['海', '山'])

    // 超长标签被截断到 12 字
    const long = 'x'.repeat(40)
    d.setImageTags('2026-09-26', 0, [long])
    expect(d.getByDate('2026-09-26')!.tags[0][0].length).toBe(PHOTO_TAG_MAX_LEN)

    // 超过 8 个只留前 8 个
    d.setImageTags('2026-09-26', 0, Array.from({ length: 12 }, (_, i) => `t${i}`))
    expect(d.getByDate('2026-09-26')!.tags[0].length).toBe(PHOTO_TAG_MAX_COUNT)

    // 越界 index 返回 false
    expect(d.setImageTags('2026-09-26', 9, ['x'])).toBe(false)
    expect(d.setImageTags('2099-01-01', 0, ['x'])).toBe(false)
  })

  it('toggleImageTag 增删标签；条目/索引不存在返回 null', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', ['A'], undefined, ['a'])
    expect(d.toggleImageTag('2026-09-26', 0, '海')).toEqual(['海'])
    expect(d.getByDate('2026-09-26')!.tags[0]).toEqual(['海'])
    // 再点一次 → 移除
    expect(d.toggleImageTag('2026-09-26', 0, '海')).toEqual([])
    expect(d.getByDate('2026-09-26')!.tags[0]).toEqual([])
    expect(d.toggleImageTag('2026-09-26', 9, '海')).toBeNull()
    expect(d.toggleImageTag('2099-01-01', 0, '海')).toBeNull()
    expect(d.toggleImageTag('2026-09-26', 0, '   ')).toBeNull()
  })

  it('allTags 统计全库标签，按 count 降序', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', ['A', 'B'], undefined, ['a', 'b'])
    d.addImages('2026-09-27', ['C'], undefined, ['c'])
    d.setImageTags('2026-09-26', 0, ['海', '山'])
    d.setImageTags('2026-09-26', 1, ['海'])
    d.setImageTags('2026-09-27', 0, ['海'])
    expect(d.allTags()).toEqual([
      { tag: '海', count: 3 },
      { tag: '山', count: 1 },
    ])
  })

  it('applyImageEdit 支持 rotate / flip / filter / reset；未知 op 与越界返回 false', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', ['A'], undefined, ['a'])

    expect(d.applyImageEdit('2026-09-26', 0, 'rotate')).toBe(true)
    expect(d.getByDate('2026-09-26')!.edits[0]).toEqual({ rotateTurns: 1, flipped: false, filter: 'none' })
    expect(d.applyImageEdit('2026-09-26', 0, 'flip')).toBe(true)
    expect(d.getByDate('2026-09-26')!.edits[0]).toEqual({ rotateTurns: 1, flipped: true, filter: 'none' })
    expect(d.applyImageEdit('2026-09-26', 0, 'filter', 'mono')).toBe(true)
    expect(d.getByDate('2026-09-26')!.edits[0]).toEqual({ rotateTurns: 1, flipped: true, filter: 'mono' })

    // reset → 回到未编辑（null）
    expect(d.resetImageEdit('2026-09-26', 0)).toBe(true)
    expect(d.getByDate('2026-09-26')!.edits[0]).toBeNull()

    expect(d.applyImageEdit('2026-09-26', 9, 'rotate')).toBe(false)
    expect(d.applyImageEdit('2099-01-01', 0, 'rotate')).toBe(false)
  })

  it('applyImageEdit 未知滤镜 id 归一到 none', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', ['A'], undefined, ['a'])
    d.applyImageEdit('2026-09-26', 0, 'filter', 'no-such-filter')
    expect(d.getByDate('2026-09-26')!.edits[0]).toBeNull()
  })

  it('refreshThumb 回写重烘后的缩略图', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', ['A'], undefined, ['a'])
    expect(d.refreshThumb('2026-09-26', 0, 'NEW_THUMB')).toBe(true)
    expect(d.getByDate('2026-09-26')!.thumbs[0]).toBe('NEW_THUMB')
    expect(d.refreshThumb('2026-09-26', 9, 'X')).toBe(false)
    expect(d.refreshThumb('2026-09-26', 0, '')).toBe(false)
  })

  it('setDailyPick 选定 / 取消；越界返回 false', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', ['A', 'B'], undefined, ['a', 'b'])
    expect(d.setDailyPick('2026-09-26', 1)).toBe(true)
    expect(d.getByDate('2026-09-26')!.dailyPick).toBe(1)
    expect(d.setDailyPick('2026-09-26', null)).toBe(true)
    expect(d.getByDate('2026-09-26')!.dailyPick).toBeNull()
    expect(d.setDailyPick('2026-09-26', 5)).toBe(false)
    expect(d.setDailyPick('2099-01-01', 0)).toBe(false)
  })

  // ---- QA BUG-4：importJson 导入两条同 date 条目 ⇒ 永久孤儿 ----
  it('QA BUG-4：importJson 拒绝同批次内重复 date 的条目（不产生孤儿）', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    const backup = JSON.stringify({
      entries: [
        { id: 'x1', date: '2026-09-26', images: ['A'], thumbs: ['a'], captions: [''] },
        { id: 'x2', date: '2026-09-26', images: ['B'], thumbs: ['b'], captions: [''] },
      ],
    })
    const r = d.importJson(backup)
    // 同 date 只应进一条
    expect(r.added).toBe(1)
    expect(d.entries.value.filter(e => e.date === '2026-09-26').length).toBe(1)
    // allDates 不得返重复 date
    expect(new Set(d.allDates()).size).toBe(d.allDates().length)
  })

  // ---- QA BUG-5：回收站还原遇上限 ⇒ 不得静默丢图（部分还原 / 拒绝二选一，本实现选部分还原） ----
  it('QA BUG-5：还原后超单日上限 ⇒ 部分还原（能放下的先放），放不下的留回收站（不丢图）', async () => {
    await setup()
    const { usePhotoDiary, photoDiaryNotice } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    // 当天已有 8 张
    d.addImages('2026-09-26', Array.from({ length: 8 }, (_, i) => `I${i}`))
    // 另建一天 3 张并整条回收
    d.addImages('2026-09-27', ['A', 'B', 'C'])
    const id = d.getByDate('2026-09-27')!.id
    d.trashEntry(id)
    const t = d.trash.value[0]
    // 让回收站这条与当天同 date ⇒ 还原会超上限
    t.date = '2026-09-26'

    const before = d.trash.value[0].images.length // 3
    // 部分还原：当天 8 + 单日上限 9 ⇒ 仅能放 1 张，返回 true（放不下的留回收站）
    expect(d.restoreTrashItem(t.id)).toBe(true)
    // 关键：库内 8 → 9（多还原 1 张），回收站剩下 2 张（数据没丢）
    expect(d.getByDate('2026-09-26')!.images.length).toBe(9)
    expect(d.trash.value.find(x => x.id === t.id)!.images.length).toBe(2)
    // 守恒律：9（库）+ 2（回收站）== 原始 8 + 3 = 11，一张都不少
    expect(
      d.getByDate('2026-09-26')!.images.length + d.trash.value.find(x => x.id === t.id)!.images.length,
    ).toBe(8 + before)
    // 明确提示剩余留在回收站
    expect(photoDiaryNotice.value, '部分还原必须提示剩余仍在回收站').toBeTruthy()
  })

  it('QA BUG-5：超限时拒绝还原后，腾出位置再还原即可成功', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', Array.from({ length: 9 }, (_, i) => `I${i}`))
    d.addImages('2026-09-27', ['A', 'B', 'C'])
    const id = d.getByDate('2026-09-27')!.id
    d.trashEntry(id)
    const t = d.trash.value[0]
    t.date = '2026-09-26'

    expect(d.restoreTrashItem(t.id)).toBe(false)
    // 腾出 3 个位置（9 → 6），再还原 3 张正好到上限
    d.removeImage('2026-09-26', 0)
    d.removeImage('2026-09-26', 0)
    d.removeImage('2026-09-26', 0)
    expect(d.getByDate('2026-09-26')!.images.length).toBe(6)
    expect(d.restoreTrashItem(t.id)).toBe(true)
    expect(d.getByDate('2026-09-26')!.images.length).toBe(9)
    expect(d.trash.value.length).toBe(0)
  })
})

// ============================================================
// T06-2 · 重复照片清理（purgeDuplicates：复用 trashImage 软删唯一入口）
// ------------------------------------------------------------
// 守恒对抗是重点：库 + 回收站张数守恒；六数组对称；同日降序删除不移位。
// ============================================================
describe('photo-diary T06-2 purgeDuplicates', () => {
  const A = 'data:image/jpeg;base64,AAAA'
  const B = 'data:image/jpeg;base64,BBBB'
  const C = 'data:image/jpeg;base64,CCCC'

  /** 库内总张数 */
  const libCount = (d: any) => d.entries.value.reduce((s: number, e: any) => s + e.images.length, 0)
  /** 回收站总张数（各 item images 长度之和） */
  const trashCount = (d: any) => d.trash.value.reduce((s: number, t: any) => s + t.images.length, 0)

  it('同日 [A, B, A, C]：清理后库剩 [A, B, C]（副本 index 2 被清，顺序保持）', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const { findDuplicatePhotos } = await import('../photo-diary-analytics')
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', [A, B, A, C])
    const groups = findDuplicatePhotos(d.entries.value)
    expect(groups.length).toBe(1)
    expect(groups[0].keep.index).toBe(0)
    expect(groups[0].dupes.map((h: any) => h.index)).toEqual([2])

    expect(d.purgeDuplicates(groups)).toBe(1)
    expect(d.getByDate('2026-09-26')!.images).toEqual([A, B, C])
    // 持久化同步（mock storage KV 口径）
    await flushDiaryStorage()
    const saved = JSON.parse(localStorage.getItem('heartflow:storage') || '{}')
    expect(saved.kvStore['hf:anchor:photo_diary'][0].images).toEqual([A, B, C])
    expect(saved.kvStore['hf:anchor:photo_trash'].length).toBe(1)
  })

  it('同日 [A, B, A, A, C]：两个副本必须降序删除，不移位不错删', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const { findDuplicatePhotos } = await import('../photo-diary-analytics')
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', [A, B, A, A, C])
    const groups = findDuplicatePhotos(d.entries.value)
    expect(groups[0].dupes.map((h: any) => h.index)).toEqual([2, 3])

    expect(d.purgeDuplicates(groups)).toBe(2)
    // 若误用升序：先删 2 ⇒ [A,B,A,C]，再删「3」实际删掉 C ⇒ [A,B,A]（错）
    expect(d.getByDate('2026-09-26')!.images).toEqual([A, B, C])
  })

  it('守恒：purge 前库总张数 == purge 后（库 + 回收站各 item images 长度总和）', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const { findDuplicatePhotos } = await import('../photo-diary-analytics')
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', [A, B, A, A, C]) // A ×3（09-26 内）；C 在 index 4
    d.addImages('2026-09-27', [C, C]) // C ×2 ⇒ C 组共 3 张（跨天）
    const before = libCount(d)
    expect(before).toBe(7)

    // ⚠️ addImages 新日期前插存储 ⇒ 扫描序 09-27 在前：
    // C 组 keep = 09-27#0，dupes = 09-26#4 / 09-27#1；A 组 keep = 09-26#0，dupes = 09-26#2 / 09-26#3
    const groups = findDuplicatePhotos(d.entries.value)
    expect(groups.map((g: any) => g.image)).toEqual([C, A])
    expect(groups[0].keep.date).toBe('2026-09-27')
    expect(groups[1].keep.date).toBe('2026-09-26')
    expect(d.purgeDuplicates(groups)).toBe(4)
    expect(libCount(d) + trashCount(d)).toBe(before)
    // 逐条核对：库 3 张（09-26 剩 [A, B]，09-27 剩 [C]）+ 回收站 4 项各 1 张
    expect(libCount(d)).toBe(3)
    expect(d.getByDate('2026-09-26')!.images).toEqual([A, B])
    expect(d.getByDate('2026-09-27')!.images).toEqual([C])
    expect(d.trash.value.length).toBe(4)
    expect(d.trash.value.every((t: any) => t.images.length === 1)).toBe(true)
  })

  it('favorites 对称：被删重复张 favorites=true ⇒ 回收站 item favorites=[true]', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const { findDuplicatePhotos } = await import('../photo-diary-analytics')
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', [A, A])
    d.toggleFavorite('2026-09-26', 1) // 收藏的是副本张（index 1）
    expect(d.getByDate('2026-09-26')!.favorites).toEqual([false, true])

    const groups = findDuplicatePhotos(d.entries.value)
    expect(d.purgeDuplicates(groups)).toBe(1)
    expect(d.trash.value[0].favorites, '软删必须携带被删那张的收藏态').toEqual([true])
  })

  it('keep 可传：手工构造 group 把 keep 换成另一张 ⇒ 删的是原 keep 那张', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    // 同图不同 thumb ⇒ 库内留下 / 回收站带走 的是哪一张可区分
    const TH0 = 'data:image/jpeg;base64,TH0'
    const TH1 = 'data:image/jpeg;base64,TH1'
    d.addImages('2026-09-26', [A, A], undefined, [TH0, TH1])
    const hit = (index: number) => ({
      date: '2026-09-26',
      index,
      thumb: index === 0 ? TH0 : TH1,
      caption: '',
      favorite: false,
      edited: false,
    })
    // 用户手动把 keep 换成 index 1 ⇒ dupes 是原 keep（index 0）
    const group = { image: A, count: 2, keep: hit(1), dupes: [hit(0)] }

    expect(d.purgeDuplicates([group])).toBe(1)
    // 库内留下的是新 keep（原 index 1）
    expect(d.getByDate('2026-09-26')!.images).toEqual([A])
    expect(d.getByDate('2026-09-26')!.thumbs).toEqual([TH1])
    // 回收站带走的是原 keep 那张（thumb TH0）
    expect(d.trash.value[0].images).toEqual([A])
    expect(d.trash.value[0].thumbs).toEqual([TH0])
  })

  it('purgeDuplicates([]) ⇒ 返回 0 且无任何副作用', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    d.addImages('2026-09-26', [A, B])
    const before = JSON.stringify(d.entries.value)
    expect(d.purgeDuplicates([])).toBe(0)
    expect(d.trash.value.length).toBe(0)
    expect(JSON.stringify(d.entries.value)).toBe(before)
  })

  it('某天全是重复图全删 ⇒ entry 消失、trash item 携带当天 caption/albumId（整条回收路径）', async () => {
    await setup()
    const { usePhotoDiary } = await loadModule()
    const { findDuplicatePhotos } = await import('../photo-diary-analytics')
    const d = usePhotoDiary()
    d.load()
    // 09-25 后添加 ⇒ 前插存储 ⇒ 扫描序在前 ⇒ A 的 keep 落在 09-25；
    // 09-26 两张 A 全是副本 ⇒ 清完后天条消失
    d.addImages('2026-09-26', [A, A], '整天说明')
    const album = d.addAlbum('旅行')!
    d.setEntryAlbum('2026-09-26', album.id)
    d.addImages('2026-09-25', [A])

    const groups = findDuplicatePhotos(d.entries.value)
    expect(groups[0].keep.date).toBe('2026-09-25')
    expect(d.purgeDuplicates(groups)).toBe(2)
    // 删空当天 ⇒ 整条回收，entry 消失（keep 所在的天仍在）
    expect(d.getByDate('2026-09-26')).toBeUndefined()
    expect(d.getByDate('2026-09-25')!.images).toEqual([A])
    // 整条回收的那一项（originalIndex 为空）必须携带当天 caption / albumId
    const whole = d.trash.value.find((t: any) => t.originalIndex === undefined)!
    expect(whole, '应存在一条整条回收项').toBeTruthy()
    expect(whole.date).toBe('2026-09-26')
    expect(whole.caption).toBe('整天说明')
    expect(whole.albumId).toBe(album.id)
    // 守恒仍在：库 1 张 + 回收站 2 项各 1 张
    expect(libCount(d) + trashCount(d)).toBe(3)
  })
})

// ============================================================
// T06-3 · 存储用量实测快照（photoStorageDetail）
// ------------------------------------------------------------
// LS 后端：读 heartflow:storage 整串实测（kvStore 口径，与纯函数
// photoDiaryUsage 互为印证）；非 LS 后端：回退内存序列化长度，totalChars = 0。
// ============================================================
describe('photo-diary T06-3 photoStorageDetail', () => {
  const diarySeed = [
    {
      id: 'e1',
      date: '2026-09-26',
      images: [IMG, IMG],
      thumbs: [THUMB, THUMB],
      captions: ['', ''],
      tags: [[], []],
      edits: [null, null],
      createdAt: '2026-09-26T08:00:00.000Z',
    },
  ]
  const trashSeed = [
    {
      id: 't1',
      date: '2026-09-25',
      images: [IMG],
      thumbs: [THUMB],
      captions: [''],
      // ⚠️ 必须用相对当前时间：写死历史日期会在 PHOTO_TRASH_RETENTION_DAYS(30) 到期后
      //    被 load() 里的 purgeExpiredTrash()「正确地」清退 ⇒ 该断言会周期性变红（日期定时炸弹）。
      deletedAt: new Date().toISOString(),
    },
  ]

  it('LS 后端：diaryChars/trashChars 取 kvStore 实测，totalChars = 整串长度', async () => {
    await setup({ 'hf:anchor:photo_diary': diarySeed, 'hf:anchor:photo_trash': trashSeed })
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()

    const detail = d.photoStorageDetail()
    expect(detail.backend).toBe('localStorage')
    expect(detail.diaryChars).toBe(JSON.stringify(diarySeed).length)
    expect(detail.trashChars).toBe(JSON.stringify(trashSeed).length)
    await flushDiaryStorage()
    expect(detail.totalChars).toBe(localStorage.getItem('heartflow:storage')!.length)
    // 整串一定大于两键之和（还含 version / sessions / crystals 等外壳）
    expect(detail.totalChars).toBeGreaterThan(detail.diaryChars + detail.trashChars)
  })

  it('非 LS 后端（无 heartflow:storage）⇒ backend=file，回退内存串行化，totalChars=0', async () => {
    await setup({ 'hf:anchor:photo_diary': diarySeed, 'hf:anchor:photo_trash': trashSeed })
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    // 移除整库键 ⇒ lsBackendActive() 为 false（模拟 Tauri 文件后端）
    ;(globalThis as any).localStorage.removeItem('heartflow:storage')
    const reloadCore = await import('../../../engine/storage/core')
    reloadCore.invalidateCache()

    const detail = d.photoStorageDetail()
    expect(detail.backend).toBe('file')
    expect(detail.totalChars).toBe(0)
    expect(detail.diaryChars).toBe(JSON.stringify(d.entries.value).length)
    expect(detail.trashChars).toBe(JSON.stringify(d.trash.value).length)
  })

  it('LS 后端但整库被加密信封包裹（无 kvStore）⇒ totalChars=0，UI 显「—」', async () => {
    await setup({ 'hf:anchor:photo_diary': diarySeed, 'hf:anchor:photo_trash': trashSeed })
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    // 模拟加密态：heartflow:storage 是加密信封（__hf_enc 标记），不再是明文 kvStore
    ;(globalThis as any).localStorage.setItem(
      'heartflow:storage',
      JSON.stringify({ version: 10, __hf_enc: 1, primary: 'x', device: 'y' }),
    )
    const detail = d.photoStorageDetail()
    expect(detail.backend).toBe('localStorage')
    // 密文体积不可解读为用户数据体积 ⇒ 归零（UI 走 detail.totalChars ? … : '—' 显「—」）
    expect(detail.totalChars).toBe(0)
    // diaryChars/trashChars 回退内存串行化（仍可用）
    expect(detail.diaryChars).toBe(JSON.stringify(d.entries.value).length)
    expect(detail.trashChars).toBe(JSON.stringify(d.trash.value).length)
  })
})

describe('G5 · 回收站保留期可配置', () => {
  const item = (id: string, daysAgo: number) => ({
    id,
    date: '2026-11-01',
    images: [IMG],
    thumbs: [THUMB],
    deletedAt: new Date(Date.now() - daysAgo * 86_400_000).toISOString(),
  })

  it('缺省 30 天、脏值回落；设置后落盘并立即清掉过期项', async () => {
    await setup()
    const clean = await loadModule()
    expect(clean.getTrashRetentionDays()).toBe(30)

    await setup({
      'hf:anchor:photo_trash_retention': 'bad',
      'hf:anchor:photo_trash': [item('old', 15), item('fresh', 1)],
    })
    const m = await loadModule()
    expect(m.getTrashRetentionDays()).toBe(30)
    const d = m.usePhotoDiary()
    d.load()
    expect(d.trash.value).toHaveLength(2)

    expect(m.setTrashRetentionDays(7)).toBe(7)
    expect(d.trash.value.map(t => t.id)).toEqual(['fresh'])
    expect(m.getTrashRetentionDays()).toBe(7)
    expect(m.setTrashRetentionDays(999)).toBe(365)
    await flushDiaryStorage()
    const saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    expect(saved.kvStore['hf:anchor:photo_trash_retention']).toBe(365)
  })
})

describe('G4 · 离线同步包落地', () => {
  it('mergeSyncEntries 保留 updatedAt，二次导出不丢新旧口径', async () => {
    await setup()
    const { usePhotoDiary, PHOTO_DIARY_KEY } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    const updatedAt = '2026-12-06T12:00:00.000Z'
    const r = d.mergeSyncEntries([{
      id: 'sync-1',
      date: '2026-12-06',
      images: [IMG],
      thumbs: [THUMB],
      captions: ['同步'],
      tags: [[]],
      edits: [null],
      createdAt: '2026-12-06T08:00:00.000Z',
      updatedAt,
    }])
    expect(r.added).toBe(1)
    expect(d.getByDate('2026-12-06')?.updatedAt).toBe(updatedAt)
    expect(d.getByDate('2026-12-06')?.createdAt).toBe('2026-12-06T08:00:00.000Z')
    expect(d.getByDate('2026-12-06')?.thumbs).toEqual([THUMB])
    await flushDiaryStorage()
    const saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
    expect(saved.kvStore[PHOTO_DIARY_KEY][0].updatedAt).toBe(updatedAt)
    expect(saved.kvStore[PHOTO_DIARY_KEY][0].createdAt).toBe('2026-12-06T08:00:00.000Z')
  })

  it('更新同步条目不误删本机 idb: 附件引用', async () => {
    const attachment = {
      id: 'idb:att-1',
      kind: 'pdf' as const,
      mime: 'application/pdf',
      name: 'note.pdf',
      size: 12,
      addedAt: '2026-12-06T07:00:00.000Z',
    }
    await setup({
      'hf:anchor:photo_diary': [{
        id: 'sync-2',
        date: '2026-12-06',
        images: [IMG],
        thumbs: [THUMB],
        captions: ['旧'],
        tags: [[]],
        edits: [null],
        createdAt: '2026-12-06T08:00:00.000Z',
        attachments: [attachment],
      }],
    })
    const { usePhotoDiary } = await loadModule()
    const d = usePhotoDiary()
    d.load()
    const r = d.mergeSyncEntries([{
      id: 'sync-2',
      date: '2026-12-06',
      images: [IMG],
      thumbs: [THUMB],
      captions: ['新'],
      tags: [[]],
      edits: [null],
      createdAt: '2026-12-06T08:00:00.000Z',
      updatedAt: '2026-12-06T12:00:00.000Z',
    }])
    expect(r.updated).toBe(1)
    expect(d.getByDate('2026-12-06')?.captions[0]).toBe('新')
    expect(d.getByDate('2026-12-06')?.attachments).toEqual([attachment])
  })
})


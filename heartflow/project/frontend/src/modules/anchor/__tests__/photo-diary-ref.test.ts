// ============================================================
// 逐日心锚 · 照片引用解析（抗下标漂移）单元测试
// ------------------------------------------------------------
// 修既有缺陷：photoRef 存的是 {date,index} 下标指针，
// 删图 / 重排序后必然错位 ⇒ 用 imageKey（dataURL 身份）兜住。
// ============================================================
import { describe, it, expect } from 'vitest'
import { resolvePhotoRef } from '../photo-diary-ref'
import type { PhotoEntry } from '../photo-diary'

function entry(over: Partial<PhotoEntry> = {}): PhotoEntry {
  return {
    id: 'pd_1',
    date: '2026-08-20',
    images: ['FULL_A', 'FULL_B', 'FULL_C'],
    thumbs: ['THUMB_A', 'THUMB_B', 'THUMB_C'],
    captions: ['甲', '乙', '丙'],
    tags: [[], [], []],
    edits: [null, null, null],
    caption: '整条说明',
    createdAt: '2026-08-20T12:00:00.000Z',
    ...over,
  }
}

const entries = [entry()]

describe('resolvePhotoRef 引用解析', () => {
  it('imageKey 命中 → 返回该图真实下标（不按下标猜）', () => {
    const r = resolvePhotoRef(entries, { date: '2026-08-20', index: 0, imageKey: 'FULL_C' })
    expect(r).not.toBeNull()
    expect(r!.index).toBe(2)
    expect(r!.image).toBe('FULL_C')
    expect(r!.thumb).toBe('THUMB_C')
    expect(r!.caption).toBe('丙')
    expect(r!.date).toBe('2026-08-20')
  })

  it('imageKey 与 index 冲突时以 imageKey 为准（抗下标漂移）', () => {
    // 假设图片被删了一张，旧引用仍指 index 0，但真实身份是 FULL_C
    const r = resolvePhotoRef(entries, { date: '2026-08-20', index: 0, imageKey: 'FULL_C' })
    expect(r!.index).toBe(2)
  })

  it('imageKey 命中缩略图也能定位', () => {
    const r = resolvePhotoRef(entries, { date: '2026-08-20', index: 0, imageKey: 'THUMB_B' })
    expect(r!.index).toBe(1)
  })

  it('无 imageKey → 退回 index', () => {
    const r = resolvePhotoRef(entries, { date: '2026-08-20', index: 1 })
    expect(r!.index).toBe(1)
    expect(r!.image).toBe('FULL_B')
  })

  it('imageKey 未命中 → 退回 index 并越界钳制', () => {
    const r = resolvePhotoRef(entries, { date: '2026-08-20', index: 99, imageKey: 'GONE' })
    expect(r!.index).toBe(2)
    const r2 = resolvePhotoRef(entries, { date: '2026-08-20', index: -5 })
    expect(r2!.index).toBe(0)
  })

  it('日期不存在 → null（UI 优雅降级，不显示破图）', () => {
    expect(resolvePhotoRef(entries, { date: '2099-01-01', index: 0 })).toBeNull()
  })

  it('当天一张图都没有 → null', () => {
    const empty = [entry({ images: [], thumbs: [], captions: [], tags: [], edits: [] })]
    expect(resolvePhotoRef(empty, { date: '2026-08-20', index: 0 })).toBeNull()
  })

  it('ref 非法（无日期）→ null', () => {
    expect(resolvePhotoRef(entries, { date: '', index: 0 })).toBeNull()
  })

  it('缩略图缺失时回退到展示图', () => {
    const noThumb = [entry({ thumbs: ['', '', ''] })]
    const r = resolvePhotoRef(noThumb, { date: '2026-08-20', index: 1 })
    expect(r!.thumb).toBe('FULL_B')
  })
})

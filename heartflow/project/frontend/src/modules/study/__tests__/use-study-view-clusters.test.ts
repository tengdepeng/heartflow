// Study.vue 独立逻辑簇抽出 — 每日偶遇 + 备份导入（功能守恒）
import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

vi.mock('../../../composables/useDataBackup', () => ({ restoreFromBackup: vi.fn() }))
vi.mock('../../../utils/time', () => ({ getLocalDateKey: vi.fn((d?: Date) => d ? d.toISOString().slice(0, 10) : '2026-12-01') }))

import { dailySeed, seededRandom, useStudySerendipity } from '../use-study-serendipity'
import { useStudyImport } from '../use-study-import'
import { restoreFromBackup } from '../../../composables/useDataBackup'

function note(id: string, createdAt: string) {
  return { id, title: `笔记${id}`, content: '', tags: [], createdAt, updatedAt: createdAt, isAtomic: false, archived: false, deletedAt: undefined }
}

describe('useStudySerendipity 每日偶遇', () => {
  it('日期种子稳定、同种子序列一致', () => {
    expect(dailySeed('2026-12-01')).toBe(dailySeed('2026-12-01'))
    expect(dailySeed('2026-12-01')).not.toBe(dailySeed('2026-12-02'))
    const r1 = seededRandom(42), r2 = seededRandom(42)
    expect([r1(), r1(), r1()]).toEqual([r2(), r2(), r2()])
    expect(r1()).toBeGreaterThanOrEqual(0)
    expect(r1()).toBeLessThanOrEqual(1)
  })

  it('默认排除今天、每天同组；刷新换种子换组', () => {
    const notes = ref<any>([
      note('today', '2026-12-01T08:00:00.000Z'),
      note('old1', '2026-11-28T08:00:00.000Z'),
      note('old2', '2026-11-27T08:00:00.000Z'),
      note('old3', '2026-11-26T08:00:00.000Z'),
    ])
    const s = useStudySerendipity(notes, ref(false))
    const first = s.dailySerendipity.value.map(n => n.id)
    expect(first).not.toContain('today')
    expect(first.length).toBe(3)
    expect(s.dailySerendipity.value.map(n => n.id)).toEqual(first)
    s.refreshSerendipity()
    const second = s.dailySerendipity.value.map(n => n.id)
    expect(second).toHaveLength(3)
  })

  it('只有今天的笔记时返回空', () => {
    const s = useStudySerendipity(ref<any>([note('today', '2026-12-01T08:00:00.000Z')]), ref(false))
    expect(s.dailySerendipity.value).toEqual([])
  })
})

describe('useStudyImport 备份导入', () => {
  it('默认全选 10 域，toggleAll 全选/全不选', () => {
    const s = useStudyImport()
    expect(Object.values(s.importDomains.value).every(Boolean)).toBe(true)
    expect(Object.keys(s.importDomains.value)).toHaveLength(10)
    s.toggleAllDomains(false)
    expect(Object.values(s.importDomains.value).some(Boolean)).toBe(false)
    s.toggleAllDomains(true)
    expect(Object.values(s.importDomains.value).every(Boolean)).toBe(true)
  })

  it('导入成功/取消/失败三态反馈', async () => {
    const s = useStudyImport()
    ;(restoreFromBackup as any).mockResolvedValueOnce({ fileName: 'bak.json', counts: { notes: 3, emotions: 0 } })
    await s.runImport()
    expect(s.importResult.value).toContain('导入成功')
    expect(s.importResult.value).toContain('notes=3')
    expect(s.importOpen.value).toBe(false)
    ;(restoreFromBackup as any).mockResolvedValueOnce(null)
    await s.runImport()
    expect(s.importResult.value).toBe('用户取消')
    ;(restoreFromBackup as any).mockRejectedValueOnce(new Error('坏文件'))
    await s.runImport()
    expect(s.importResult.value).toContain('导入失败')
  })

  it('取消勾选的域作为 false 传入（默认全选传 undefined）', async () => {
    const s = useStudyImport()
    ;(restoreFromBackup as any).mockResolvedValueOnce({ fileName: 'b', counts: {} })
    s.importDomains.value.notes = false
    await s.runImport()
    expect(restoreFromBackup).toHaveBeenCalledWith({ notes: false })
  })
})

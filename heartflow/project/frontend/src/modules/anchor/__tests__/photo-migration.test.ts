// A3：第三方备份迁移（Takeout / Day One / Apple），全部本地解析
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { clearAll } from '../../../engine/storage/core'

const { downscale } = vi.hoisted(() => ({ downscale: vi.fn() }))
vi.mock('../../../utils/image', () => ({ fileToDownscaledDataUrl: downscale }))

import {
  migrateThirdParty,
  parseApple,
  parseDayOne,
  parseTakeout,
} from '../photo-migration'

function fileOf(name: string, text = '', lastModified = Date.UTC(2026, 11, 3)): File {
  return {
    name,
    webkitRelativePath: name,
    size: text.length || 1,
    lastModified,
    text: async () => text,
  } as unknown as File
}

beforeEach(() => {
  clearAll()
  downscale.mockReset()
  downscale.mockImplementation(async (f: File, dim: number) => `${dim}:${f.name}`)
})

describe('photo-migration · 解析', () => {
  it('Takeout 按 title 关联图片，缺图逐条跳过并出报告', async () => {
    const manifest = fileOf('photos.json', JSON.stringify([
      { id: 'p1', title: 'IMG_001.jpg', description: '海边', photoTakenTime: { timestamp: 1764710400 } },
      { id: 'p2', title: 'missing.jpg', description: '缺失', photoTakenTime: { timestamp: 1764710400 } },
    ]))
    const result = await parseTakeout([manifest, fileOf('IMG_001.jpg')])
    expect(result.photos).toHaveLength(1)
    expect(result.photos[0].date).toMatch(/^2025-12-0/)
    expect(result.photos[0].caption).toBe('海边')
    expect(result.failures[0]).toContain('missing.jpg')
  })

  it('Day One 支持 entries[]，按 entry.photos[].filename 关联', async () => {
    const manifest = fileOf('Journal.json', JSON.stringify({
      entries: [{
        uuid: 'uuid-1',
        createDate: '2026-12-02T08:00:00Z',
        text: '晨间',
        photos: [{ filename: 'dayone.jpg' }],
      }],
    }))
    const result = await parseDayOne([manifest, fileOf('dayone.jpg')])
    expect(result.photos).toHaveLength(1)
    expect(result.photos[0]).toMatchObject({ date: '2026-12-02', caption: '晨间', sourceId: 'uuid-1' })
  })

  it('Apple 从 IMG_YYYYMMDD 文件名推日期，非图片忽略', async () => {
    const result = await parseApple([
      fileOf('IMG_20251203_120000.JPG'),
      fileOf('notes.txt'),
    ])
    expect(result.photos).toHaveLength(1)
    expect(result.photos[0].date).toBe('2025-12-03')
    expect(result.photos[0].caption).toBe('IMG_20251203_120000')
  })

  it('缺清单时返回明确的失败报告而不是静默空导入', async () => {
    const r = await parseTakeout([fileOf('IMG_001.jpg')])
    expect(r.photos).toEqual([])
    expect(r.failures.join('')).toContain('photos.json')
  })
})

describe('photo-migration · 编排', () => {
  it('迁移按日期分组写入既有 addImages，并汇总跳过项', async () => {
    const addImages = vi.fn()
    const report = await migrateThirdParty(
      'apple',
      [fileOf('IMG_20251203_120000.JPG'), fileOf('IMG_20251204_090000.JPG')],
      '2026-12-03',
      addImages,
    )
    expect(report.total).toBe(2)
    expect(report.imported).toBe(2)
    expect(report.grouped).toBe(2)
    expect(addImages).toHaveBeenCalledTimes(2)
    expect(addImages.mock.calls[0][0]).toBe('2025-12-03')
    expect(downscale).toHaveBeenCalledTimes(4)
  })
})

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  PHOTO_FULL_DIM,
  PHOTO_MAX_PER_ENTRY,
  PHOTO_THUMB_DIM,
  type usePhotoDiary,
} from '../photo-diary'
import { usePhotoDiaryUpload } from '../use-photo-diary-upload'
import { savePhotoUploadSettings } from '../photo-upload-settings'
import { loadPhotoImportIndex } from '../photo-import-index'
import { clearAll } from '../../../engine/storage/core'

const { downscale, toDataUrl } = vi.hoisted(() => ({ downscale: vi.fn(), toDataUrl: vi.fn() }))
vi.mock('../../../utils/image', () => ({
  fileToDownscaledDataUrl: downscale,
  fileToDataUrl: toDataUrl,
}))

type TDiaryApi = ReturnType<typeof usePhotoDiary>

function fileOf(name: string): File {
  return { name } as unknown as File
}

function folderFileOf(path: string, size: number): File {
  return { name: path.split('/').pop(), webkitRelativePath: path, size } as unknown as File
}

function setup(ctx: { date?: string; caption?: string; count?: number } = {}) {
  const date = ctx.date ?? '2026-12-01'
  let caption = ctx.caption ?? '当日说明'
  let count = ctx.count ?? 0
  const errors: Array<string | null> = []
  const addImages = vi.fn((_date: string, images: string[], _caption?: string, _thumbs?: string[]) => {
    count += images.length
    return { images: Array.from({ length: count }) }
  })
  const diary = {
    getByDate: vi.fn(() => (count ? { images: Array.from({ length: count }) } : undefined)),
    addImages,
  } as unknown as TDiaryApi
  const api = usePhotoDiaryUpload({
    diary,
    getDate: () => date,
    getCaption: () => caption,
    clearCaption: () => { caption = '' },
    setError: (m) => errors.push(m),
  })
  return { api, errors, addImages, getCaption: () => caption }
}

function asInput(files: File[]): Event {
  return { target: { files } } as unknown as Event
}

describe('usePhotoDiaryUpload', () => {
  beforeEach(() => {
    clearAll()
    downscale.mockReset()
    toDataUrl.mockReset()
    downscale.mockImplementation(async (f: File, dim: number) =>
      dim === PHOTO_FULL_DIM ? `full:${f.name}` : `thumb:${f.name}`,
    )
    toDataUrl.mockImplementation(async (f: File) => `origin:${f.name}`)
  })

  it('remaining 按当日已有照片计算（无条目时为单日上限）', () => {
    expect(setup().api.remaining.value).toBe(PHOTO_MAX_PER_ENTRY)
    expect(setup({ count: 2 }).api.remaining.value).toBe(PHOTO_MAX_PER_ENTRY - 2)
  })

  it('onFiles 收集所选文件并清除错误', () => {
    const { api, errors } = setup()
    errors.push('旧错误')
    const files = [fileOf('a.jpg'), fileOf('b.jpg')]
    api.onFiles(asInput(files))
    expect(api.pendingFiles.value).toEqual(files)
    expect(errors[errors.length - 1]).toBeNull()
  })

  it('无待上传文件时 confirmUpload 直接返回，不落盘也不翻转 uploading', async () => {
    const { api, addImages } = setup()
    await api.confirmUpload()
    expect(addImages).not.toHaveBeenCalled()
    expect(api.uploading.value).toBe(false)
  })

  it('confirmUpload 生成展示图与缩略图后落盘，并清空草稿与输入框', async () => {
    const { api, addImages, getCaption } = setup()
    const input = { value: 'C:\\fakepath\\a.jpg' } as HTMLInputElement
    api.fileInput.value = input
    api.onFiles(asInput([fileOf('a.jpg'), fileOf('b.jpg')]))
    await api.confirmUpload()
    expect(downscale).toHaveBeenCalledTimes(4)
    expect(downscale).toHaveBeenCalledWith(expect.anything(), PHOTO_FULL_DIM, 0.82)
    expect(downscale).toHaveBeenCalledWith(expect.anything(), PHOTO_THUMB_DIM, 0.72)
    expect(addImages).toHaveBeenCalledWith(
      '2026-12-01',
      ['full:a.jpg', 'full:b.jpg'],
      '当日说明',
      ['thumb:a.jpg', 'thumb:b.jpg'],
    )
    expect(api.pendingFiles.value).toEqual([])
    expect(getCaption()).toBe('')
    expect(api.uploading.value).toBe(false)
    expect(input.value).toBe('')
  })

  it('超出单日上限时按剩余额度截断并提示', async () => {
    const { api, addImages, errors } = setup({ count: PHOTO_MAX_PER_ENTRY - 1 })
    api.onFiles(asInput([fileOf('a.jpg'), fileOf('b.jpg'), fileOf('c.jpg')]))
    await api.confirmUpload()
    expect(addImages).toHaveBeenCalledTimes(1)
    expect(addImages.mock.calls[0][1]).toEqual(['full:a.jpg'])
    expect(errors).toContain(`单日上限 ${PHOTO_MAX_PER_ENTRY} 张，本日还可放 1 张，多余已忽略`)
  })

  it('压缩失败的图片跳过，成功项照常落盘并提示', async () => {
    const { api, addImages, errors } = setup()
    downscale.mockImplementation(async (f: File, dim: number) => {
      if (f.name === 'bad.jpg') throw new Error('decode failed')
      return dim === PHOTO_FULL_DIM ? `full:${f.name}` : `thumb:${f.name}`
    })
    api.onFiles(asInput([fileOf('good.jpg'), fileOf('bad.jpg')]))
    await api.confirmUpload()
    expect(addImages).toHaveBeenCalledWith('2026-12-01', ['full:good.jpg'], '当日说明', ['thumb:good.jpg'])
    expect(errors).toContain('1 张图片无法读取，已跳过')
    expect(api.pendingFiles.value).toEqual([])
  })

  it('caption 为空白时不写入说明', async () => {
    const { api, addImages } = setup({ caption: '   ' })
    api.onFiles(asInput([fileOf('a.jpg')]))
    await api.confirmUpload()
    expect(addImages.mock.calls[0][2]).toBeUndefined()
  })

  it('A1 默认仍为 9 张，配置后可提升到 12 张', () => {
    expect(setup().api.remaining.value).toBe(PHOTO_MAX_PER_ENTRY)
    savePhotoUploadSettings({ maxPerEntry: 12 })
    expect(setup().api.remaining.value).toBe(12)
  })

  it('A1 原图模式保留原始字节，不调用压缩，同时仍生成缩略图', async () => {
    savePhotoUploadSettings({ mode: 'original' })
    const { api, addImages } = setup()
    api.onFiles(asInput([fileOf('raw.jpg')]))
    await api.confirmUpload()
    expect(toDataUrl).toHaveBeenCalledTimes(1)
    expect(downscale).toHaveBeenCalledTimes(1) // 仅缩略图
    expect(addImages.mock.calls[0][1]).toEqual(['origin:raw.jpg'])
    expect(addImages.mock.calls[0][3]).toEqual(['thumb:raw.jpg'])
  })

  it('A1 参数经 normalize 后落 KV，压缩参数可被上传簇读取', async () => {
    savePhotoUploadSettings({ fullDim: 1920, fullQuality: 0.9 })
    const { api, addImages } = setup()
    api.onFiles(asInput([fileOf('a.jpg')]))
    await api.confirmUpload()
    expect(downscale).toHaveBeenCalledWith(expect.anything(), 1920, 0.9)
    expect(api.settings.value.fullDim).toBe(1920)
    expect(addImages).toHaveBeenCalledTimes(1)
  })

  it('A2 文件夹导入 dry-run 显示重复/新增，落库后写指纹', async () => {
    const files = [
      folderFileOf('旅行/a.jpg', 100),
      folderFileOf('旅行/a.jpg', 100),
      folderFileOf('旅行/b.jpg', 200),
    ]
    const { api, addImages, errors } = setup()
    api.onFolderFiles(asInput(files))
    expect(api.preview.value).toMatchObject({ total: 3, duplicate: 1, fresh: 2 })
    await api.confirmUpload()
    expect(addImages).toHaveBeenCalledTimes(1)
    expect(addImages.mock.calls[0][1]).toEqual(['full:a.jpg', 'full:b.jpg'])
    expect(errors.some(e => e?.includes('重复'))).toBe(true)
    expect(loadPhotoImportIndex().entries.map(e => e.key)).toEqual(['旅行/a.jpg|100', '旅行/b.jpg|200'])
  })

  it('A2 二次导入同一目录不再写入（增量合并）', async () => {
    const first = setup()
    first.api.onFolderFiles(asInput([folderFileOf('旅行/a.jpg', 100)]))
    await first.api.confirmUpload()

    const second = setup()
    second.api.onFolderFiles(asInput([folderFileOf('旅行/a.jpg', 100), folderFileOf('旅行/c.jpg', 300)]))
    expect(second.api.preview.value).toMatchObject({ total: 2, duplicate: 1, fresh: 1 })
    await second.api.confirmUpload()
    expect(second.addImages).toHaveBeenCalledTimes(1)
    expect(second.addImages.mock.calls[0][1]).toEqual(['full:c.jpg'])
  })

  it('A2 超出单日上限时只记已落库指纹，未写入的不误标已导入', async () => {
    savePhotoUploadSettings({ maxPerEntry: 1 })
    const { api, addImages, errors } = setup()
    api.onFolderFiles(asInput([folderFileOf('x/a.jpg', 1), folderFileOf('x/b.jpg', 2)]))
    await api.confirmUpload()
    expect(addImages.mock.calls[0][1]).toHaveLength(1)
    expect(errors.some(e => e?.includes('单日上限'))).toBe(true)
    expect(loadPhotoImportIndex().entries.map(e => e.key)).toEqual(['x/a.jpg|1'])
  })
})

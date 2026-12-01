import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  PHOTO_FULL_DIM,
  PHOTO_MAX_PER_ENTRY,
  PHOTO_THUMB_DIM,
  type usePhotoDiary,
} from '../photo-diary'
import { usePhotoDiaryUpload } from '../use-photo-diary-upload'

const { downscale } = vi.hoisted(() => ({ downscale: vi.fn() }))
vi.mock('../../../utils/image', () => ({ fileToDownscaledDataUrl: downscale }))

type TDiaryApi = ReturnType<typeof usePhotoDiary>

function fileOf(name: string): File {
  return { name } as unknown as File
}

function setup(ctx: { date?: string; caption?: string; count?: number } = {}) {
  const date = ctx.date ?? '2026-12-01'
  let caption = ctx.caption ?? '当日说明'
  const errors: Array<string | null> = []
  const addImages = vi.fn()
  const diary = {
    getByDate: vi.fn(() => (ctx.count ? { images: Array.from({ length: ctx.count }) } : undefined)),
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
    downscale.mockReset()
    downscale.mockImplementation(async (f: File, dim: number) =>
      dim === PHOTO_FULL_DIM ? `full:${f.name}` : `thumb:${f.name}`,
    )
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
})

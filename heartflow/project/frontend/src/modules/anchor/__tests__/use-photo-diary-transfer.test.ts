import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ref, type Ref } from 'vue'
import { usePhotoDiaryTransfer } from '../use-photo-diary-transfer'
import type { usePhotoDiary } from '../photo-diary'
import type { PhotoEntry } from '../photo-diary'
import { buildAlbumZip, buildPrintHtml, openPrintWindow, downloadBlob } from '../photo-diary-export'

type TDiaryApi = ReturnType<typeof usePhotoDiary>

vi.mock('../photo-diary-export', () => ({
  buildAlbumZip: vi.fn(async () => new Blob(['zip'])),
  buildPrintHtml: vi.fn(() => '<html>photos</html>'),
  openPrintWindow: vi.fn(() => true),
  downloadBlob: vi.fn(),
}))

function entry(albumId: string | null = 'a1'): PhotoEntry {
  return {
    id: 'e1', date: '2026-12-01', albumId, images: ['i1', 'i2'],
    captions: ['c1', 'c2'], tags: [['t1'], []], edits: [null, null],
    favorites: [true, false], caption: '整条说明', audio: '', createdAt: '2026-12-01',
  } as unknown as PhotoEntry
}

function setup(entries = [entry()]) {
  const e = entries[0]
  const inputClick = vi.fn()
  const importInput = ref({ click: inputClick, value: 'picked.json' }) as unknown as Ref<HTMLInputElement | null>
  const setError = vi.fn()
  const diary = {
    entries: { value: entries },
    exportJson: vi.fn(() => '{"ok":1}'),
    getByDate: vi.fn((d: string) => (d === e.date ? e : undefined)),
    importJson: vi.fn(() => ({ added: 1, error: null })),
  } as unknown as TDiaryApi
  const api = usePhotoDiaryTransfer({ diary, importInput, setError })
  return { api, diary, importInput, inputClick, setError, e }
}

describe('usePhotoDiaryTransfer', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(buildAlbumZip).mockImplementation(async () => new Blob(['zip']))
    vi.mocked(openPrintWindow).mockReturnValue(true)
    Object.defineProperty(URL, 'createObjectURL', { value: vi.fn(() => 'blob:backup'), configurable: true })
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true })
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('exportBackup 以 JSON blob 下载当日备份', () => {
    const { api, diary } = setup()
    api.exportBackup()
    expect(diary.exportJson).toHaveBeenCalledTimes(1)
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1)
    const blob = vi.mocked(URL.createObjectURL).mock.calls[0][0] as Blob
    expect(blob.type).toBe('application/json')
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(1)
    expect(URL.revokeObjectURL).not.toHaveBeenCalled()
  })

  it('pickImport 委托隐藏 file input 的 click', () => {
    const { api, inputClick } = setup()
    api.pickImport()
    expect(inputClick).toHaveBeenCalledTimes(1)
  })

  it('gatherEntries 按相册过滤并桥接全部字段', () => {
    const { api, e } = setup([entry('a1'), entry('a2')])
    expect(api.gatherEntries()).toHaveLength(2)
    expect(api.gatherEntries('a1')).toEqual([{
      date: e.date, images: e.images, captions: e.captions, tags: e.tags,
      edits: e.edits, favorites: e.favorites, caption: e.caption,
    }])
  })

  it('onExportZip 成功时按 full/album 命名下载', async () => {
    const { api } = setup()
    await api.onExportZip()
    expect(buildAlbumZip).toHaveBeenCalledWith(api.gatherEntries())
    expect(vi.mocked(downloadBlob).mock.calls[0][1]).toMatch(/^heartflow-photos-\d{4}-\d{2}-\d{2}-full\.zip$/)
    await api.onExportZip('a1')
    expect(vi.mocked(downloadBlob).mock.calls[1][1]).toMatch(/-album\.zip$/)
  })

  it('onExportZip 失败时提示错误且不下载', async () => {
    const { api, setError } = setup()
    vi.mocked(buildAlbumZip).mockRejectedValueOnce(new Error('boom'))
    await api.onExportZip()
    expect(setError).toHaveBeenCalledWith('导出 zip 失败，请稍后重试。')
    expect(downloadBlob).not.toHaveBeenCalled()
  })

  it('onExportPdf 生成打印 HTML，弹窗被拦截时提示', async () => {
    const { api, setError } = setup()
    await api.onExportPdf('a1')
    expect(buildPrintHtml).toHaveBeenCalledWith(api.gatherEntries('a1'))
    expect(openPrintWindow).toHaveBeenCalledWith('<html>photos</html>')
    vi.mocked(openPrintWindow).mockReturnValueOnce(false)
    await api.onExportPdf()
    expect(setError).toHaveBeenCalledWith('打印窗口被浏览器拦截，请允许弹出窗口后重试。')
  })

  it('onExportSingle 只导出指定那张，无图时早退', async () => {
    const { api } = setup()
    await api.onExportSingle('1999-01-01', 0)
    expect(buildAlbumZip).not.toHaveBeenCalled()
    await api.onExportSingle('2026-12-01', 1)
    const [single] = vi.mocked(buildAlbumZip).mock.calls[0]
    expect(single).toHaveLength(1)
    expect(single[0].images).toEqual(['i2'])
    expect(vi.mocked(downloadBlob).mock.calls[0][1]).toBe('heartflow-photo-2026-12-01-02.zip')
  })

  function importEvent(text: string): Event {
    const file = { text: vi.fn(async () => text) } as unknown as File
    return { target: { files: [file], value: 'picked.json' } } as unknown as Event
  }

  it('onImport 成功导入后清空错误与 input', async () => {
    const { api, diary, importInput, setError } = setup()
    // 真实 DOM 中事件 target 就是 importInput ref 指向的 input
    const target = importInput.value as unknown as { files: File[]; value: string }
    target.files = [{ text: vi.fn(async () => '{"ok":1}') } as unknown as File]
    await api.onImport({ target } as unknown as Event)
    expect(diary.importJson).toHaveBeenCalledWith('{"ok":1}')
    expect(setError).toHaveBeenCalledWith(null)
    expect(target.value).toBe('')
    expect(setError).not.toHaveBeenCalledWith('没有新的条目可导入')
  })

  it('onImport 区分数据层错误 / 无新增 / 读取失败', async () => {
    const a = setup()
    vi.mocked(a.diary.importJson).mockReturnValueOnce({ added: 0, restored: 0, error: '格式不对' })
    await a.api.onImport(importEvent('bad'))
    expect(a.setError).toHaveBeenLastCalledWith('格式不对')

    const b = setup()
    vi.mocked(b.diary.importJson).mockReturnValueOnce({ added: 0, restored: 0, error: undefined })
    await b.api.onImport(importEvent('none'))
    expect(b.setError).toHaveBeenLastCalledWith('没有新的条目可导入')

    const c = setup()
    await c.api.onImport({ target: { files: [{ text: async () => { throw new Error('x') } }], value: 'p' } } as unknown as Event)
    expect(c.setError).toHaveBeenLastCalledWith('备份文件读取失败')
  })

  it('onImport 无选中文件时早退', async () => {
    const { api, diary, setError } = setup()
    await api.onImport({ target: { files: [], value: '' } } as unknown as Event)
    expect(diary.importJson).not.toHaveBeenCalled()
    expect(setError).not.toHaveBeenCalled()
  })
})

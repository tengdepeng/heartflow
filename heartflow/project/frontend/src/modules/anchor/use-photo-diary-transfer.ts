import type { Ref } from 'vue'
import { getLocalDateKey } from '../../utils/time'
import { clearPhotoDiaryMessages, todayKey, type usePhotoDiary } from './photo-diary'
import {
  buildAlbumZip,
  buildPrintHtml,
  openPrintWindow,
  downloadBlob,
  type IExportEntry,
} from './photo-diary-export'

type TDiaryApi = ReturnType<typeof usePhotoDiary>

export interface ITransferDeps {
  diary: TDiaryApi
  /** 隐藏的 file input（模板 ref 由视图注入） */
  importInput: Ref<HTMLInputElement | null>
  /** 错误提示收敛到视图的 localError（null = 清空） */
  setError: (msg: string | null) => void
}

/**
 * 照片日记「备份导入 / 多格式导出」逻辑。从 PhotoDiaryPanel.vue 逐字迁移，零行为变化。
 * 全部本地完成，不触云（§8.1-5）。
 */
export function usePhotoDiaryTransfer(deps: ITransferDeps) {
  const { diary, importInput, setError } = deps

  function exportBackup() {
    const json = diary.exportJson()
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `photo-diary-backup-${todayKey()}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  function pickImport() {
    importInput.value?.click()
  }

  /** 把数据层条目映射为导出层结构化条目（本面板负责桥接，导出模块不感知数据层） */
  function gatherEntries(albumId?: string | null): IExportEntry[] {
    const list = albumId ? diary.entries.value.filter(e => e.albumId === albumId) : diary.entries.value
    return list.map(e => ({
      date: e.date,
      images: e.images,
      captions: e.captions,
      tags: e.tags,
      edits: e.edits,
      favorites: e.favorites,
      caption: e.caption,
    }))
  }

  /** 导出整组（或某相册）为 zip 并下载 */
  async function onExportZip(albumId?: string | null) {
    try {
      const blob = await buildAlbumZip(gatherEntries(albumId))
      const tag = albumId ? 'album' : 'full'
      downloadBlob(blob, `heartflow-photos-${getLocalDateKey()}-${tag}.zip`)
    } catch {
      setError('导出 zip 失败，请稍后重试。')
    }
  }

  /** 生成自包含打印 HTML 并唤起打印窗口；被拦截则降级提示 */
  async function onExportPdf(albumId?: string | null) {
    const html = buildPrintHtml(gatherEntries(albumId))
    const ok = openPrintWindow(html)
    if (!ok) setError('打印窗口被浏览器拦截，请允许弹出窗口后重试。')
  }

  /** 查看器「导出此张」：只导出当前这一张 */
  async function onExportSingle(date: string, index: number) {
    const e = diary.getByDate(date)
    if (!e || !e.images[index]) return
    try {
      const single: IExportEntry[] = [
        {
          date: e.date,
          images: [e.images[index]],
          captions: [e.captions[index] ?? ''],
          tags: [e.tags[index] ?? []],
          edits: [e.edits[index] ?? null],
          favorites: [e.favorites?.[index] === true],
          caption: e.caption,
        },
      ]
      const blob = await buildAlbumZip(single)
      downloadBlob(blob, `heartflow-photo-${e.date}-${String(index + 1).padStart(2, '0')}.zip`)
    } catch {
      setError('导出此张失败，请稍后重试。')
    }
  }

  async function onImport(e: Event) {
    const input = e.target as HTMLInputElement
    const file = input.files?.[0]
    if (!file) return
    setError(null)
    clearPhotoDiaryMessages()
    try {
      const text = await file.text()
      const r = diary.importJson(text)
      if (r.error) setError(r.error)
      else if (r.added === 0 && !(r.restored > 0)) setError('没有新的条目可导入')
    } catch {
      setError('备份文件读取失败')
    }
    input.value = ''
  }

  return {
    exportBackup,
    pickImport,
    gatherEntries,
    onExportZip,
    onExportPdf,
    onExportSingle,
    onImport,
  }
}

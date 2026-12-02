import { ref, type ComputedRef, type Ref } from 'vue'
import type { DeskSpace } from './types'
import type { DeskSpaceShareFormat } from './share'
import { downloadSpaceShare, parseSpaceShare, copySpaceShare, readClipboardText } from './share'

export interface TDeskShareDeps {
  current: ComputedRef<DeskSpace | undefined>
  open: (id: string) => void
  showStyle: Ref<boolean>
  importSpaceShare: (share: DeskSpaceShareFormat) => DeskSpace
}

/** 主题分享：本地 JSON 导出/导入 + 剪贴板复制粘贴（全链路不联网） */
export function useDeskShare(deps: TDeskShareDeps) {
  const { current, open, showStyle, importSpaceShare } = deps
  const shareHint = ref('')
  const fileInput = ref<HTMLInputElement | null>(null)

  function shareOut() {
    const cur = current.value
    if (!cur) return
    downloadSpaceShare(cur)
    shareHint.value = '已导出到本地下载目录'
  }
  function shareIn() {
    shareHint.value = ''
    fileInput.value?.click()
  }
  async function onShareFile(ev: Event) {
    const input = ev.target as HTMLInputElement
    const file = input.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const share = parseSpaceShare(text)
      if (!share) {
        shareHint.value = '导入失败：文件格式不正确或含不安全内容'
        return
      }
      const created = importSpaceShare(share)
      shareHint.value = `已导入空间「${created.name}」，失效的房间/应用已自动跳过`
      open(created.id)
      showStyle.value = true
    } catch {
      shareHint.value = '导入失败：无法读取该文件'
    } finally {
      input.value = ''
    }
  }
  async function copyShare() {
    const cur = current.value
    if (!cur) return
    shareHint.value = await copySpaceShare(cur)
      ? '已复制主题 JSON 到剪贴板（纯本地）'
      : '复制失败：浏览器未开放剪贴板，请用「导出」'
  }
  async function pasteShare() {
    shareHint.value = ''
    const text = await readClipboardText()
    if (!text) {
      shareHint.value = '读取剪贴板失败：请用「导入」选择本地 JSON 文件'
      return
    }
    const share = parseSpaceShare(text.trim())
    if (!share) {
      shareHint.value = '粘贴失败：内容不是有效的空间主题 JSON'
      return
    }
    const created = importSpaceShare(share)
    shareHint.value = `已从剪贴板导入空间「${created.name}」，失效项已跳过`
    open(created.id)
    showStyle.value = true
  }

  return { shareHint, fileInput, shareOut, shareIn, onShareFile, copyShare, pasteShare }
}

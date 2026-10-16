// ============================================================
// 思绪书房 · 文件拖入自动导入
// 借鉴来源：OneNote SharingActivity / Clipper
//
// 全局 useGlobalFileDrop 在 window 上 emit 'hf://files-dropped' 事件，
// detail = { files: DroppedFile[], fileObjects: File[], isAllSupported }。
// 本 composable onMounted 自动监听，把拖入的文件入库：
//   - md/txt/csv/json/yaml → FileReader.readAsText → 正文直写
//   - html/xml             → 读全文 → 标题从 <title> 或文件名派生
//   - 图片                  → 仅存路径占位
//   - pdf/epub/docx        → 暂仅存路径提示（后续接 pdf.js）
//
// 自动加 #drop-import 标签标记来源；空文件/不支持扩展名静默跳过。
// ============================================================

import { onMounted, onUnmounted } from 'vue'
import { useStudy } from './index'
import type { DroppedFile } from '../../composables/useGlobalFileDrop'

/** 可完整读取为文本的扩展名 */
const TEXT_EXTS = new Set(['md', 'markdown', 'txt', 'text', 'log', 'csv', 'html', 'htm', 'json', 'xml', 'yaml', 'yml'])

/** 可直接引用的图片扩展名（不读内容，存路径占位） */
const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'])

/** 可识别但暂不读全文的扩展名 */
const PARTIAL_EXTS = new Set(['pdf', 'epub', 'docx', 'doc'])

/** 从 File 对象读全文（Web FileReader API） */
function readText(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => resolve(null)
    reader.readAsText(file)
  })
}

/** 从 html 内容中抽 <title>（粗粒度：首个标签内文本） */
function extractTitleFromHtml(html: string): string | null {
  const m = html.match(/<title[^>]*>([^<]+)<\/title>/i)
  return m?.[1]?.trim() || null
}

/** 单文件入库 */
async function importOne(
  file: DroppedFile,
  fileObj: File | undefined,
  create: (title: string, content: string, tags?: string[]) => unknown,
): Promise<boolean> {
  const title = file.name.replace(/\.[^.]+$/, '')
  const ext = file.ext

  // ---- 文本类：读全文 ----
  if (TEXT_EXTS.has(ext)) {
    let text: string | null = null
    if (fileObj) text = await readText(fileObj)

    if (!text) {
      create(title, `> 拖入文件但读取失败：${file.name}\n`, ['drop-import'])
      return true
    }

    let finalTitle = title
    let body = text
    if ((ext === 'html' || ext === 'htm') && fileObj) {
      const extracted = extractTitleFromHtml(text)
      if (extracted) finalTitle = extracted
      body = text
    } else if (ext === 'md' || ext === 'markdown') {
      body = text
    } else {
      body = `# ${title}\n\n${text}`
    }
    create(finalTitle, body, ['drop-import', ext])
    return true
  }

  // ---- 图片：存路径占位 ----
  if (IMAGE_EXTS.has(ext)) {
    const location = file.path ?? file.name
    create(title, `# ${title}\n\n![${title}](${location})\n\n> 拖入图片（${file.size} bytes）\n`, ['drop-import', 'image'])
    return true
  }

  // ---- PDF / EPUB / DOCX：占位 ----
  if (PARTIAL_EXTS.has(ext)) {
    const location = file.path ?? file.name
    create(title, `# ${title}\n\n> 拖入 ${ext.toUpperCase()} 文件（${(file.size / 1024).toFixed(1)} KB）\n> 路径：\`${location}\`\n\n<!-- 后续接 pdf.js 全文解析 -->\n`, ['drop-import', ext])
    return true
  }

  return false
}

/** window CustomEvent detail 类型（与 useGlobalFileDrop.FilesDroppedPayload 对齐） */
interface _EventDetail {
  files: DroppedFile[]
  fileObjects: File[]
  isAllSupported?: boolean
}

export function useDropImport() {
  const { create } = useStudy()

  async function onFilesDropped(e: Event) {
    const custom = e as CustomEvent
    const detail = custom.detail as _EventDetail | undefined
    if (!detail?.files?.length) return

    const results = await Promise.all(
      detail.files.map((f, i) => importOne(f, detail.fileObjects?.[i], create)),
    )
    const success = results.filter(Boolean).length
    if (success > 0) {
      console.log(`[useDropImport] 拖入 ${detail.files.length} → 入库 ${success}`)
    }
  }

  onMounted(() => {
    window.addEventListener('hf://files-dropped', onFilesDropped)
  })

  onUnmounted(() => {
    window.removeEventListener('hf://files-dropped', onFilesDropped)
  })

  return {
    /** 手动导入（供 UI 拖入按钮调用） */
    async importFiles(list: FileList | File[]) {
      const arr = Array.from(list)
      const dropped: DroppedFile[] = arr.map(f => ({
        name: f.name,
        ext: f.name.includes('.') ? f.name.split('.').pop()!.toLowerCase() : '',
        size: f.size,
        type: f.type || '',
        path: (f as File & { path?: string }).path,
      }))
      await Promise.all(dropped.map((f, i) => importOne(f, arr[i], create)))
    },
  }
}

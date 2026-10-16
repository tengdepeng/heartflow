// ============================================================
// 全局文件拖入监听（借鉴来源：OneNote SharingActivity）
//
// 桌面端（Tauri + 普通 Web）：
//   - window dragover → preventDefault（允许 drop）
//   - window drop → 读取 DataTransfer.files → emit 'hf://files-dropped' 事件
//   - Vue 组件用 useEventListener('hf://files-dropped', handler) 接收
//
// 思绪书房（study 模块）挂载时监听此事件，把拖入的 .md/.txt/.pdf/图片
// 文件直接入库（跳过手动"新建笔记"步骤）。
//
// Tauri 移动端暂不支持原生文件拖入（Android/iOS 无此交互）。
// ============================================================

import { onMounted, onUnmounted } from 'vue'

/** 拖入文件的精简描述 */
export interface DroppedFile {
  /** 文件名（含扩展名） */
  name: string
  /** 扩展名（不含点，小写），如 md / txt / pdf */
  ext: string
  /** 文件大小（字节） */
  size: number
  /** MIME 类型（可能为空） */
  type: string
  /** 完整路径（Tauri 桌面端有值，Web 端空） */
  path?: string
}

/** 文件拖入事件 payload */
export interface FilesDroppedPayload {
  files: DroppedFile[]
  /** 原始 File 对象数组（与 files 一一对应，供 FileReader 读全文） */
  fileObjects: File[]
  /** 是否全部是受支持的文本/笔记格式 */
  isAllSupported: boolean
}

/** 受支持的扩展名 */
const SUPPORTED_EXTS = new Set([
  'md', 'markdown', 'txt', 'text', 'log', 'csv',
  'pdf', 'epub', 'docx', 'doc',
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp',
  'html', 'htm', 'json', 'xml', 'yaml', 'yml',
])

function extractExt(name: string): string {
  const dot = name.lastIndexOf('.')
  if (dot < 0) return ''
  return name.slice(dot + 1).toLowerCase()
}

function toDroppedFile(file: File): DroppedFile {
  const name = file.name
  const ext = extractExt(name)
  // Tauri 桌面端 File 对象有 .path 属性（WebView2 实现）
  const f = file as File & { path?: string }
  return {
    name,
    ext,
    size: file.size,
    type: file.type || '',
    path: f.path,
  }
}

export function useGlobalFileDrop() {
  function handleDragOver(e: DragEvent) {
    // 关键：preventDefault() 才能让浏览器允许 drop
    e.preventDefault()
  }

  function handleDrop(e: DragEvent) {
    e.preventDefault()
    if (!e.dataTransfer) return

    const files: DroppedFile[] = []
    const fileObjects: File[] = []
    for (const file of Array.from(e.dataTransfer.files)) {
      files.push(toDroppedFile(file))
      fileObjects.push(file)
    }

    if (files.length === 0) return

    const isAllSupported = files.every(f => SUPPORTED_EXTS.has(f.ext))
    const payload: FilesDroppedPayload = { files, fileObjects, isAllSupported }

    // emit 给所有监听组件（study 模块在 onMounted 时 listen 此事件）
    window.dispatchEvent(new CustomEvent('hf://files-dropped', { detail: payload }))
  }

  onMounted(() => {
    window.addEventListener('dragover', handleDragOver)
    window.addEventListener('drop', handleDrop)
  })

  onUnmounted(() => {
    window.removeEventListener('dragover', handleDragOver)
    window.removeEventListener('drop', handleDrop)
  })

  /** 手动注册（供 App.vue 显式调用） */
  function register() {
    window.addEventListener('dragover', handleDragOver)
    window.addEventListener('drop', handleDrop)
  }

  function unregister() {
    window.removeEventListener('dragover', handleDragOver)
    window.removeEventListener('drop', handleDrop)
  }

  return { register, unregister, SUPPORTED_EXTS }
}

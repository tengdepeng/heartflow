// ============================================================
// 外部书籍导入桥（Android “打开方式” / 系统分享文件）
//
// MainActivity 把 content:// / file:// 文件落到应用目录 +
// SharedPreferences 队列；前端通过 JS 桥 window.HeartflowNative
// 主动拉取（冷启动不会丢事件），解析成书 → 入书架 → 自动打开阅读器。
// ============================================================

import { onMounted, onUnmounted } from 'vue'
import { showToast } from '../toast'
import { getTauriInvoke } from '../../engine/tauri-invoke'
import { isTauriRuntime } from '../../utils/platform'
import { parseBookFile } from './book-import'
import { saveBookStructure } from './book-content'
import { useReadingHall } from './hall'
import { normalizeBookForReader, structureText } from './book-structure'
import { requestOpenBook } from './reading-content'
import type { Book } from './types'

/** 原生桥返回的单条待导入文件（与 DroppedFile payload 兼容） */
export interface NativePendingImport {
  name?: string
  type?: string
  size?: number
  dataUrl?: string
  /** v1.19：Android 原生已把文件流式落盘，只传私有目录绝对路径，前端经 Tauri fs 读取 */
  path?: string
  direct?: boolean
}

interface NativeBridge {
  takePendingImports?: () => string
  takePendingError?: () => string
  ackPendingImport?: (path: string) => void
}

const MIME_EXTENSIONS: Record<string, string> = {
  'application/pdf': 'pdf',
  'application/epub+zip': 'epub',
  'text/plain': 'txt',
  'text/markdown': 'md',
  'text/x-markdown': 'md',
  'text/html': 'html',
  'multipart/related': 'mht',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/x-fictionbook+xml': 'fb2',
  'application/fb2': 'fb2',
  'application/zip': 'zip',
  'application/x-zip-compressed': 'zip',
  'application/vnd.comicbook+zip': 'cbz',
}

const EXTENSION_MIMES: Record<string, string> = {
  pdf: 'application/pdf',
  epub: 'application/epub+zip',
  txt: 'text/plain',
  md: 'text/markdown',
  markdown: 'text/markdown',
  html: 'text/html',
  htm: 'text/html',
  mht: 'multipart/related',
  mhtml: 'multipart/related',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  fb2: 'application/x-fictionbook+xml',
  zip: 'application/zip',
  cbz: 'application/vnd.comicbook+zip',
}

function mimeForFileName(name: string, mime: string): string {
  const m = (mime || '').toLowerCase()
  if (m && m !== 'application/octet-stream') return m
  const ext = name.toLowerCase().split('.').pop() ?? ''
  return EXTENSION_MIMES[ext] ?? (m || 'application/octet-stream')
}

function getNativeBridge(): NativeBridge | null {
  if (typeof window === 'undefined') return null
  const w = window as Window & { HeartflowNative?: NativeBridge }
  return w.HeartflowNative ?? null
}

export function hasNativeImportBridge(): boolean {
  const bridge = getNativeBridge()
  return !!bridge && typeof bridge.takePendingImports === 'function'
}

/** 文件名缺扩展名时按 MIME 补上，保证 parseBookFile 走对解析器 */
export function ensureBookFileName(rawName: string, mime: string): string {
  const name = (rawName || '').trim() || '未命名书籍'
  const baseName = name.split(/[\\/]/).pop() || name
  const dot = baseName.lastIndexOf('.')
  if (dot > 0 && dot < baseName.length - 1) return baseName
  const ext = MIME_EXTENSIONS[(mime || '').toLowerCase()] ?? ''
  return ext ? `${baseName}.${ext}` : baseName
}

function decodeBase64(b64: string): Uint8Array {
  const binary = atob(b64)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i)
  return out
}

/** dataUrl → File（纯字节还原，不依赖 fetch） */
export function dataUrlToNativeFile(item: NativePendingImport): File | null {
  const dataUrl = item.dataUrl ?? ''
  const comma = dataUrl.indexOf(',')
  if (!dataUrl.startsWith('data:') || comma < 0) return null
  const header = dataUrl.slice(0, comma)
  const payload = dataUrl.slice(comma + 1)
  const headerMime = /^data:([^;,]+)/i.exec(header)?.[1] ?? ''
  const mime = mimeForFileName(item.name ?? '', (item.type || headerMime || 'application/octet-stream').toLowerCase())
  const name = ensureBookFileName(item.name ?? '未命名书籍', mime)
  try {
    let blob: Blob
    if (/;base64/i.test(header)) {
      const bytes = decodeBase64(payload)
      blob = new Blob([bytes], { type: mime })
    } else {
      blob = new Blob([decodeURIComponent(payload)], { type: mime })
    }
    return new File([blob], name, { type: mime })
  } catch (err) {
    console.error('[native-import] dataUrl 解码失败', err)
    return null
  }
}

/** 单次原生读取分块（4MiB）：把几百 MB 拆成小块返回，避开 Android 单次 IPC 内存峰值 */
const NATIVE_READ_CHUNK_BYTES = 4 * 1024 * 1024

function chunkResponseToBytes(res: unknown): Uint8Array {
  if (res instanceof Uint8Array) return res
  if (res instanceof ArrayBuffer) return new Uint8Array(res)
  if (Array.isArray(res)) return Uint8Array.from(res as number[])
  return new Uint8Array(0)
}

/** 经 Rust 命令按区间分块读源文件（不改文件、无总大小上限；EOF 返回空块） */
async function readNativeFileChunked(
  invoke: <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>,
  path: string,
): Promise<Uint8Array[]> {
  const parts: Uint8Array[] = []
  let offset = 0
  while (true) {
    const res = await invoke<ArrayBuffer | Uint8Array | number[]>('cmd_read_file_chunk', {
      path,
      offset,
      len: NATIVE_READ_CHUNK_BYTES,
    })
    const bytes = chunkResponseToBytes(res)
    if (!bytes.byteLength) break
    // 复制到独立 ArrayBuffer，避免底层复用缓冲；分块 4MiB，总量即文件大小
    const copy = new Uint8Array(new ArrayBuffer(bytes.byteLength))
    copy.set(bytes)
    parts.push(copy)
    offset += bytes.byteLength
    if (bytes.byteLength < NATIVE_READ_CHUNK_BYTES) break
  }
  return parts
}

/**
 * Android v1.19+：原生只返回私有缓存路径（direct:true），文件已流式落盘。
 * Tauri 端优先用 cmd_read_file_chunk 分块读取（无大小上限、避免单次超大 IPC）；
 * 非 Tauri / 旧运行环境回退 plugin-fs readFile；Web/单测走 mock。
 */
export async function directPathToNativeFile(item: NativePendingImport): Promise<File | null> {
  const path = item.path ?? ''
  if (!path) return null
  const mime = mimeForFileName(item.name ?? '', (item.type || 'application/octet-stream').toLowerCase())
  const name = ensureBookFileName(item.name ?? '未命名书籍', mime)
  try {
    const invoke = await getTauriInvoke()
    let parts: Uint8Array[]
    if (invoke && isTauriRuntime()) {
      parts = await readNativeFileChunked(invoke, path)
    } else {
      const { readFile } = await import('@tauri-apps/plugin-fs')
      const raw = await readFile(path)
      const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw as unknown as ArrayBuffer)
      const buffer = bytes.buffer instanceof ArrayBuffer && bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
        ? bytes.buffer
        : bytes.slice().buffer
      parts = [new Uint8Array(buffer)]
    }
    if (!parts.length) return null
    return new File(parts as unknown as BlobPart[], name, { type: mime })
  } catch (err) {
    console.error('[native-import] 读取原生缓存文件失败', path, err)
    return null
  }
}

/** 统一取文件：优先 direct path（流式落盘，无大小/Base64 问题），兼容旧版 dataUrl */
export async function nativePendingToFile(item: NativePendingImport): Promise<File | null> {
  if (item.path) return directPathToNativeFile(item)
  return dataUrlToNativeFile(item)
}

/** 把一个已解析格式的 File 入书架并保存真实目录 */
export async function importBookFileToShelf(file: File): Promise<Book | null> {
  const parsed = await parseBookFile(file)
  const rawText = (parsed.text ?? '').trim()
  // 提前释放解析结果里的大字符串引用，规范化时少留一份几百 MB 副本
  parsed.text = ''
  if (!rawText) return null
  const title = (parsed.title || file.name.replace(/\.[^.]+$/, '')).trim() || '未命名书籍'
  const author = (parsed.author ?? '').trim()
  // 超长无换行段在这里切到 ≤1200 字并重映射目录，避免阅读器一次渲染整本几十 MB 文本节点
  const norm = normalizeBookForReader(rawText, parsed.chapters ?? [], title)
  const text = norm.text
  if (!text) return null
  const pages = Math.max(1, norm.paragraphCount)
  const hall = useReadingHall()
  const chapters = norm.chapters?.length
    ? norm.chapters
    : structureText(text, title).chapters
  // 小书内联 KV；超大书在 Tauri 走 AppData 分块、Web 走 OPFS/IndexedDB 分块
  let book: Book
  try {
    book = await hall.addBookFromTextAsync(title, author, pages, text, [], { normalized: true })
  } catch (err) {
    console.error('[native-import] 保存大书正文失败', title, err)
    throw err
  }
  saveBookStructure(book.id, chapters)
  return book
}

/** 从原生桥拉取所有待导入文件 → 入书架 → 请求打开第一本 */
export async function pullNativePendingImports(): Promise<Book[]> {
  const bridge = getNativeBridge()
  if (!bridge || typeof bridge.takePendingImports !== 'function') return []

  // 先清掉可能残留的上次错误，避免旧提示反复弹
  try {
    const pendingError = bridge.takePendingError?.() ?? ''
    if (pendingError) showToast(pendingError, 'error')
  } catch { /* 忽略 */ }

  let raw = '[]'
  try {
    raw = bridge.takePendingImports() || '[]'
  } catch (err) {
    console.error('[native-import] 读取原生队列失败', err)
    return []
  }

  let items: NativePendingImport[] = []
  try {
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) items = parsed as NativePendingImport[]
  } catch (err) {
    console.error('[native-import] 原生队列 JSON 解析失败', err)
    return []
  }
  if (!items.length) return []

  const imported: Book[] = []
  let failed = 0
  for (const item of items) {
    try {
      if ((item.size ?? 0) > 32 * 1024 * 1024) {
        const mb = Math.max(1, Math.round((item.size ?? 0) / 1048576))
        showToast(`正在导入大文件（${mb}MB），请稍候…`, 'info')
        // 让提示先绘制一帧，再进入同步解析
        await new Promise((resolve) => setTimeout(resolve, 30))
      }
      const file = await nativePendingToFile(item)
      if (!file) { failed++; continue }
      try {
        const book = await importBookFileToShelf(file)
        if (book) imported.push(book)
        else failed++
      } catch (err) {
        console.error('[native-import] 解析文件失败', file.name, err)
        failed++
      }
    } finally {
      // 无论成功/解析失败都确认消费，避免同一缓存文件反复重试；原生只按队列登记路径删除
      if (item.path) {
        try { bridge.ackPendingImport?.(item.path) } catch (err) {
          console.warn('[native-import] ack 原生缓存失败', item.path, err)
        }
      }
    }
  }

  if (!imported.length) {
    showToast('未识别到可读内容，换一个文件试试', 'error')
    return []
  }

  const first = imported[0]
  requestOpenBook(first.id)
  if (typeof window !== 'undefined') {
    const baseHash = window.location.hash.split('?')[0]
    if (baseHash !== '#/reading') window.location.hash = '#/reading'
  }
  if (imported.length === 1) {
    showToast(`已导入《${first.title}》`)
  } else {
    showToast(`已导入 ${imported.length} 本到书架${failed ? `（${failed} 个失败）` : ''}`)
  }
  return imported
}

/** App 级挂载：监听原生就绪事件 + 启动主动拉取一次（冷启动兜底） */
export function useNativeBookImport() {
  let pulling = false

  async function pull() {
    if (pulling) return
    pulling = true
    try {
      await pullNativePendingImports()
    } finally {
      pulling = false
    }
  }

  function onReady() { void pull() }

  function onNativeError(e: Event) {
    const detail = (e as CustomEvent).detail as { message?: string } | undefined
    const msg = detail?.message || '文件导入失败'
    showToast(msg, 'error')
    // 清掉原生持久化的错误副本，避免下一次 pull 再次弹出
    try { getNativeBridge()?.takePendingError?.() } catch { /* 忽略 */ }
  }

  onMounted(() => {
    window.addEventListener('hf://native-import-ready', onReady)
    window.addEventListener('hf://native-import-error', onNativeError as EventListener)
    // 冷启动：页面加载时原生可能已经入队并提前派发过事件，这里主动拉一次
    void pull()
  })

  onUnmounted(() => {
    window.removeEventListener('hf://native-import-ready', onReady)
    window.removeEventListener('hf://native-import-error', onNativeError as EventListener)
  })

  return { pull }
}
import { ref, type Ref } from 'vue'
import { showToast } from '../toast'
import {
  getBookContent, getBookFileMeta, getBookStructure, loadBookContent, normalizeBookForReader, parseBookFile,
  saveBookStructure, structureText, useReading, useReadingHall,
  type BookChapter, type NormalizedReaderBook,
} from './index'

type TReading = ReturnType<typeof useReading>
type THall = ReturnType<typeof useReadingHall>

const ACTIVE_BOOK_KEY = 'hf:reading:active-book'

function readSavedActiveBookId(): string {
  try { return window.localStorage.getItem(ACTIVE_BOOK_KEY) || '' } catch { return '' }
}
function rememberActiveBookId(id: string): void {
  try {
    if (id) window.localStorage.setItem(ACTIVE_BOOK_KEY, id)
    else window.localStorage.removeItem(ACTIVE_BOOK_KEY)
  } catch {
    // 存储不可用时只影响下次冷启动自动续读，不阻断阅读
  }
}

export interface TReadingTextDeps {
  hall: THall
  reading: TReading
  activeTab: Ref<string>
  readingText: Ref<string>
  activeBookId: Ref<string>
  activeBookTitle: Ref<string>
  activeChapters?: Ref<BookChapter[]>
  pendingText: Ref<string>
}

/** 书卷续读定位 + 文本载入/登记簇（由宿主注入共享状态，避免跨簇重复持有 ref） */
export function useReadingText(deps: TReadingTextDeps) {
  const { hall, reading, activeTab, readingText, activeBookId, activeBookTitle, pendingText } = deps
  const activeChapters = deps.activeChapters ?? ref<BookChapter[]>([])

  const pastedText = ref('')
  const resumeParagraph = ref(0)
  const resumeChunkOffset = ref(0)
  const resumeChunkRatio = ref(0)
  const resumeToken = ref(0)
  const ttsFollow = ref(false)

  function deriveTitle(text: string): string {
    // 只取开头一小段，避免对 25MB 全文 split 一份大数组
    const head = text.length > 2000 ? text.slice(0, 2000) : text
    const firstLine = head.split(/\n+/).map(p => p.trim()).find(p => p) ?? ''
    return firstLine ? firstLine.slice(0, 40) : '粘贴文本'
  }
  function adoptRegisteredBook(book: ReturnType<THall['addBook']>, normalized: BookChapter[]): void {
    saveBookStructure(book.id, normalized)
    activeChapters.value = normalized
    activeBookId.value = book.id
    activeBookTitle.value = book.title
    rememberActiveBookId(book.id)
    // 逐书正文已落 hf:reading:content:<id> 或分块存储，不再镜像一份到 hf:reading_text
    reading.clearSavedText()
    requestResume(book.lastPosition ?? 0, book.lastChunkOffset ?? 0, book.lastChunkRatio ?? 0)
  }
  function registerActiveBook(text: string, preferredTitle?: string, chapters?: BookChapter[]): NormalizedReaderBook {
    const title = preferredTitle?.trim() || deriveTitle(text)
    const norm = normalizeBookForReader(text, chapters, title)
    const book = hall.addBookFromText(title, '', Math.max(1, norm.paragraphCount), norm.text)
    const normalized = norm.chapters.length ? norm.chapters : structureText(norm.text, title).chapters
    adoptRegisteredBook(book, normalized)
    return norm
  }
  async function registerActiveBookAsync(text: string, preferredTitle?: string, chapters?: BookChapter[]): Promise<NormalizedReaderBook> {
    const title = preferredTitle?.trim() || deriveTitle(text)
    const norm = normalizeBookForReader(text, chapters, title)
    const normalized = norm.chapters.length ? norm.chapters : structureText(norm.text, title).chapters
    // 已按阅读器规则完成长段切分与目录重映射；大书异步落盘成功后打开无需二次规范化
    const book = await hall.addBookFromTextAsync(title, '', Math.max(1, norm.paragraphCount), norm.text, [], { normalized: true })
    adoptRegisteredBook(book, normalized)
    return norm
  }
  function requestResume(idx: number, chunkOffset = 0, chunkRatio = 0) {
    resumeParagraph.value = Math.max(0, idx)
    resumeChunkOffset.value = Math.max(0, chunkOffset)
    resumeChunkRatio.value = Math.min(1, Math.max(0, chunkRatio))
    resumeToken.value += 1
  }
  let lastProgressSave = 0
  function onReaderProgress(idx: number) {
    if (!activeBookId.value) return
    if (ttsFollow.value) return
    const now = Date.now()
    if (now - lastProgressSave > 800) {
      lastProgressSave = now
      hall.setBookProgress(activeBookId.value, idx, 0)
    }
  }
  function onTtsProgress(paragraphIndex: number, chunkOffset: number, chunkRatio: number) {
    if (activeBookId.value) hall.setBookProgress(activeBookId.value, paragraphIndex, chunkOffset, chunkRatio)
    if (ttsFollow.value) requestResume(paragraphIndex, chunkOffset, chunkRatio)
  }
  let openBookToken = 0
  async function openBookForReading(bookId: string): Promise<boolean> {
    const book = hall.books.value.find(b => b.id === bookId)
    if (!book) return false
    const token = ++openBookToken
    const meta = getBookFileMeta(bookId)
    let content = ''
    if (meta) {
      if (meta.chars > 4_000_000) {
        showToast(`正在载入《${book.title}》…`, 'info')
        await new Promise((resolve) => setTimeout(resolve, 30))
      }
      try {
        content = await loadBookContent(bookId)
      } catch (err) {
        console.error('[ReadingHall] 读取大书正文失败', bookId, err)
        showToast('正文读取失败，请检查存储空间', 'error')
        return false
      }
    } else {
      content = getBookContent(bookId)
    }
    if (token !== openBookToken) return false
    if (!content) return false
    const stored = getBookStructure(bookId)
    let finalText = content
    let finalChapters: BookChapter[] = []
    if (meta?.normalized && stored?.length) {
      // 大书导入时已规范化（长段已切、目录已重映射），打开时不再对整本几十 MB 做二次 split
      finalChapters = stored
    } else {
      // 旧书可能把几十 MB 塞在一个无换行段落里；打开时在内存里规范化并把目录下标重映射，不改磁盘原正文
      const norm = normalizeBookForReader(content, stored ?? [], book.title)
      finalText = norm.text
      finalChapters = norm.chapters?.length
        ? norm.chapters
        : structureText(finalText, book.title).chapters
    }
    if (token !== openBookToken) return false
    activeTab.value = 'book'
    readingText.value = finalText
    reading.clearSavedText()
    activeBookId.value = book.id
    activeBookTitle.value = book.title
    rememberActiveBookId(book.id)
    // 优先用导入时保存的真实目录；旧书没有结构数据则按正文标题派生兜底
    activeChapters.value = finalChapters
    requestResume(book.lastPosition ?? 0, book.lastChunkOffset ?? 0, book.lastChunkRatio ?? 0)
    return true
  }

  /** 冷启动按 hf:reading:active-book 直接载入逐书正文（支持分块文件大书异步载入） */
  async function restoreLastActiveBook(): Promise<boolean> {
    const savedId = readSavedActiveBookId()
    if (!savedId) return false
    if (!hall.books.value.some(b => b.id === savedId)) return false
    if (!getBookFileMeta(savedId) && !getBookContent(savedId)) return false
    return openBookForReading(savedId)
  }

  /**
   * 冷启动恢复上次在读书：先认持久化的 activeBookId，再按「书名出现在正文首段开头」匹配。
   * 旧逻辑要求 title === deriveTitle(正文首 40 字)，PDF 抽取的书名短、首段长，必然失配，
   * 导致顶栏变「阅读/正文」、目录退回单章、续读与记账全断。
   */
  function restoreActiveBookForText(text: string): boolean {
    const raw = String(text ?? '')
    if (!raw.trim()) return false
    const savedId = readSavedActiveBookId()
    let match = savedId ? hall.books.value.find(b => b.id === savedId) : undefined
    if (match && getBookContent(match.id) !== raw) match = undefined
    if (!match) {
      const derived = deriveTitle(raw)
      const normalizedFirst = derived.replace(/\s+/g, '')
      match = hall.books.value.find((b) => {
        const t = b.title.trim()
        if (!t) return false
        if (t === derived) return true
        if (normalizedFirst.startsWith(t.replace(/\s+/g, ''))) return true
        const savedContent = getBookContent(b.id)
        return !!savedContent && savedContent === raw
      })
    }
    if (!match) {
      const norm = normalizeBookForReader(raw, undefined, '正文')
      readingText.value = norm.text
      activeChapters.value = norm.chapters
      return false
    }
    activeBookId.value = match.id
    activeBookTitle.value = match.title
    rememberActiveBookId(match.id)
    const stored = getBookStructure(match.id)
    const norm = normalizeBookForReader(raw, stored ?? [], match.title)
    readingText.value = norm.text
    activeChapters.value = norm.chapters?.length ? norm.chapters : structureText(norm.text, match.title).chapters
    // 旧版把整本正文镜像到 hf:reading_text；确认命中逐书正文后清掉镜像，避免 25MB 存两份
    reading.clearSavedText()
    // 旧书第一次恢复出真实目录时顺手落盘，后续冷启动不再重复解析
    if (!stored?.length && activeChapters.value.length) saveBookStructure(match.id, activeChapters.value)
    requestResume(match.lastPosition ?? 0, match.lastChunkOffset ?? 0, match.lastChunkRatio ?? 0)
    return true
  }
  function loadPastedText() {
    if (!pastedText.value.trim()) return
    const raw = pastedText.value
    pastedText.value = ''
    const norm = registerActiveBook(raw)
    readingText.value = norm.text
  }
  async function handleFileUpload(e: Event) {
    const input = e.target as HTMLInputElement
    const file = input?.files?.[0]
    input.value = ''
    if (!file) return
    try {
      const { title, text, chapters } = await parseBookFile(file)
      if (!text) return
      if (file.size > 4 * 1024 * 1024) showToast(`正在导入《${title || file.name}》…`, 'info')
      const norm = await registerActiveBookAsync(text, title, chapters)
      readingText.value = norm.text
    } catch (err) {
      console.error('[ReadingHall] 解析或保存书籍失败', err)
      showToast(`书籍导入失败：${err instanceof Error ? err.message : '未知错误'}`, 'error')
    }
  }
  function clearReadingText() {
    readingText.value = ''
    pendingText.value = ''
    activeBookId.value = ''
    activeBookTitle.value = ''
    activeChapters.value = []
    rememberActiveBookId('')
    reading.saveText()
  }

  return {
    pastedText, resumeParagraph, resumeChunkOffset, resumeChunkRatio, resumeToken,
    ttsFollow, deriveTitle, registerActiveBook, registerActiveBookAsync, requestResume, restoreActiveBookForText,
    restoreLastActiveBook, onReaderProgress, onTtsProgress, openBookForReading, loadPastedText,
    handleFileUpload, clearReadingText,
  }
}

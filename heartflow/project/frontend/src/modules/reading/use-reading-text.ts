import { ref, type Ref } from 'vue'
import { getBookContent, parseBookFile, useReading, useReadingHall } from './index'

type TReading = ReturnType<typeof useReading>
type THall = ReturnType<typeof useReadingHall>

export interface TReadingTextDeps {
  hall: THall
  reading: TReading
  activeTab: Ref<string>
  readingText: Ref<string>
  activeBookId: Ref<string>
  activeBookTitle: Ref<string>
  pendingText: Ref<string>
}

/** 书卷续读定位 + 文本载入/登记簇（由宿主注入共享状态，避免跨簇重复持有 ref） */
export function useReadingText(deps: TReadingTextDeps) {
  const { hall, reading, activeTab, readingText, activeBookId, activeBookTitle, pendingText } = deps

  const pastedText = ref('')
  const resumeParagraph = ref(0)
  const resumeChunkOffset = ref(0)
  const resumeChunkRatio = ref(0)
  const resumeToken = ref(0)
  const ttsFollow = ref(false)

  function deriveTitle(text: string): string {
    const firstLine = text.split(/\n+/).map(p => p.trim()).find(p => p) ?? ''
    return firstLine ? firstLine.slice(0, 40) : '粘贴文本'
  }
  function estimatePages(text: string): number {
    return Math.max(1, text.split(/\n+/).filter(p => p.trim()).length)
  }
  function registerActiveBook(text: string, preferredTitle?: string) {
    const title = preferredTitle?.trim() || deriveTitle(text)
    const book = hall.addBookFromText(title, '', estimatePages(text), text)
    activeBookId.value = book.id
    activeBookTitle.value = book.title
    requestResume(book.lastPosition ?? 0, book.lastChunkOffset ?? 0, book.lastChunkRatio ?? 0)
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
  function openBookForReading(bookId: string) {
    const book = hall.books.value.find(b => b.id === bookId)
    if (!book) return
    const content = getBookContent(bookId)
    if (!content) return
    activeTab.value = 'book'
    readingText.value = content
    reading.saveText()
    activeBookId.value = book.id
    activeBookTitle.value = book.title
    requestResume(book.lastPosition ?? 0, book.lastChunkOffset ?? 0, book.lastChunkRatio ?? 0)
  }
  function loadPastedText() {
    if (!pastedText.value.trim()) return
    readingText.value = pastedText.value
    pastedText.value = ''
    reading.saveText()
    registerActiveBook(readingText.value)
  }
  function handleFileUpload(e: Event) {
    const input = e.target as HTMLInputElement
    const file = input?.files?.[0]
    input.value = ''
    if (!file) return
    parseBookFile(file)
      .then(({ title, text }) => {
        if (!text) return
        readingText.value = text
        reading.saveText()
        registerActiveBook(text, title)
      })
      .catch((err) => {
        console.error('[ReadingHall] 解析书籍文件失败', err)
      })
  }
  function clearReadingText() {
    readingText.value = ''
    pendingText.value = ''
    activeBookId.value = ''
    activeBookTitle.value = ''
    reading.saveText()
  }

  return {
    pastedText, resumeParagraph, resumeChunkOffset, resumeChunkRatio, resumeToken,
    ttsFollow, deriveTitle, registerActiveBook, requestResume,
    onReaderProgress, onTtsProgress, openBookForReading, loadPastedText,
    handleFileUpload, clearReadingText,
  }
}

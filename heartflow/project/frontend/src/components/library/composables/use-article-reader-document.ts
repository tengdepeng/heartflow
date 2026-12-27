// 阅读层文档管线：正文加载/回退、图片本地化、相关推荐、划线与想法。
// 三簇合一避免 loadContent → annotations/related 的循环注入依赖。
import { nextTick, ref, type Ref } from 'vue'
import { markdownToText, renderMarkdown, resolveHtmlAssets } from '../../../engine/library/markdown'
import {
  applyHighlights,
  currentSelectionOffsets,
  type HighlightTarget,
} from '../../../engine/library/highlight'
import type { Article, ArticleAnnotation, RelatedArticle } from '../../../engine/library/types'

export interface IReaderDocDeps {
  article: () => Article
  contentEl: Ref<HTMLElement | null>
  renderedText: Ref<string>
  stopTts: () => void
  api: typeof import('../../../engine/library/api')
}

export function decodeFileTextPayload(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  const trimmed = raw.trim()
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      const parsed = JSON.parse(trimmed)
      if (typeof parsed === 'string') return parsed
    } catch {
      // 不是合法 JSON 字符串就按原文返回（桌面端 Rust 返回裸正文）
    }
  }
  return raw
}

/** 正文 Markdown 若以与文章标题相同的 H1 开头，去掉重复标题（阅读面自带大标题） */
export function stripLeadingDuplicateTitle(markdown: string, title: string): string {
  const target = (title ?? '').replace(/\s+/g, ' ').trim()
  if (!markdown || !target) return markdown
  const lines = markdown.split(/\r?\n/)
  let i = 0
  while (i < lines.length && !lines[i].trim()) i++
  if (i >= lines.length) return markdown
  const m = lines[i].trim().match(/^#\s+(.+?)\s*#*$/)
  if (!m) return markdown
  const heading = m[1].replace(/\s+/g, ' ').trim()
  if (heading !== target) return markdown
  const rest = lines.slice(i + 1)
  while (rest.length && !rest[0].trim()) rest.shift()
  return rest.join('\n')
}

export function useArticleReaderDocument(deps: IReaderDocDeps) {
  const rawMd = ref('')
  const html = ref('')
  const loadError = ref('')
  const retryBusy = ref(false)
  const retryError = ref('')
  const plainText = ref('')

  const annotations = ref<ArticleAnnotation[]>([])
  const annoError = ref('')
  const annoWarn = ref('')
  /** 待保存的选区 */
  const pending = ref<{ start: number; end: number; text: string } | null>(null)
  /** 选区浮层位置（视口坐标，fixed 定位） */
  const pendingPos = ref({ x: 0, y: 0 })
  const noteDraft = ref('')
  const editingAnnoId = ref<string | null>(null)
  const editingNote = ref('')

  const related = ref<RelatedArticle[]>([])
  const relatedBusy = ref(false)
  const relatedError = ref('')

  /** 把渲染结果里的相对图片地址改写为可加载的本地 asset URL */
  async function resolveAssets(): Promise<void> {
    html.value = await resolveHtmlAssets(html.value)
  }

  /** 朗读用的纯文本（优先取落盘的 txt，退回 Markdown 抽纯文本） */
  async function loadPlainText(a: Article): Promise<void> {
    plainText.value = ''
    if (a.contentTextPath) {
      const r = await deps.api.readTextFile(a.contentTextPath)
      if (r.success && r.data) {
        plainText.value = decodeFileTextPayload(r.data)
        return
      }
    }
    plainText.value = markdownToText(rawMd.value)
  }

  async function loadRelated(): Promise<void> {
    related.value = []
    relatedError.value = ''
    relatedBusy.value = true
    try {
      const r = await deps.api.relatedArticles(deps.article().id, 6)
      if (r.success && r.data) {
        related.value = r.data
      } else if (!r.success) {
        relatedError.value = r.error ?? '相关阅读加载失败'
      }
    } finally {
      relatedBusy.value = false
    }
  }

  async function loadAnnotations(): Promise<void> {
    const r = await deps.api.listAnnotations(deps.article().id)
    if (r.success && r.data) {
      annotations.value = r.data
    } else {
      annotations.value = []
    }
  }

  /** 把已存的划线回放到正文上 */
  async function refreshHighlights(): Promise<void> {
    await nextTick()
    const el = deps.contentEl.value
    if (!el) return
    // 朗读文本 = 渲染后的可见文本（与画面一致，句块因此是渲染文本的子串）
    deps.renderedText.value = el.textContent ?? ''
    const targets: HighlightTarget[] = annotations.value.map((a) => ({
      id: a.id,
      startOffset: a.startOffset,
      endOffset: a.endOffset,
      quotedText: a.quotedText,
      color: a.color,
    }))
    const res = applyHighlights(el, targets)
    annoWarn.value = res.skipped > 0 ? `${res.skipped} 条划线与当前正文对不上，未显示` : ''
  }

  async function loadContent(a: Article): Promise<void> {
    loadError.value = ''
    rawMd.value = ''
    html.value = ''
    pending.value = null
    annotations.value = []
    annoWarn.value = ''
    annoError.value = ''
    deps.stopTts()
    if (!a.contentMdPath) {
      // 未抓取正文时退回摘要，保证阅读层不空白
      html.value = renderMarkdown(a.excerpt || '_（这篇文章还没有正文）_')
      await resolveAssets()
      await loadPlainText(a)
      await refreshHighlights()
      return
    }
    const r = await deps.api.readMarkdown(a.contentMdPath)
    if (!r.success || r.data == null) {
      loadError.value = r.error ?? '读取正文失败'
      html.value = renderMarkdown(a.excerpt || '')
    } else {
      // 网页端本地后端把正文 JSON 编码返回，桌面端 Rust 返回裸字符串；统一解成正文
      const md = stripLeadingDuplicateTitle(decodeFileTextPayload(r.data), a.title)
      rawMd.value = md
      html.value = renderMarkdown(md)
    }
    await resolveAssets()
    await loadPlainText(a)
    await loadAnnotations()
    await refreshHighlights()
    await loadRelated()
  }

  /** 「仅摘要」条目：回源重抓全文，成功后同步本地来源标记并刷新正文 */
  async function retryFetchFullText(): Promise<void> {
    if (retryBusy.value) return
    retryBusy.value = true
    retryError.value = ''
    try {
      const res = await deps.api.retryFetch(deps.article().id)
      if (!res.success || !res.data) {
        retryError.value = res.error ?? '重新抓取失败'
        return
      }
      // 后端 fetch_and_store 已把 feed_items.content_source 同步为 fetched；
      // 这里改同一个 article 对象，返回列表后角标也会立即消失。
      deps.article().contentSource = 'fetched'
      await loadContent(deps.article())
    } catch (e) {
      retryError.value = e instanceof Error ? e.message : String(e)
    } finally {
      retryBusy.value = false
    }
  }

  /** 鼠标抬起时捕获选区（等浏览器更新完选区再取） */
  function onContentMouseUp(): void {
    window.setTimeout(() => {
      const el = deps.contentEl.value
      if (!el) return
      const sel = typeof window !== 'undefined' ? window.getSelection() : null
      if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
        pending.value = null
        return
      }
      const off = currentSelectionOffsets(el)
      if (!off) {
        pending.value = null
        return
      }
      pending.value = off
      noteDraft.value = ''
      try {
        const rect = sel.getRangeAt(0).getBoundingClientRect()
        pendingPos.value = { x: rect.left + rect.width / 2, y: rect.top }
      } catch {
        pendingPos.value = { x: 0, y: 0 }
      }
    }, 0)
  }

  async function saveHighlight(color: string): Promise<void> {
    const p = pending.value
    if (!p) return
    annoError.value = ''
    const r = await deps.api.addAnnotation({
      articleId: deps.article().id,
      startOffset: p.start,
      endOffset: p.end,
      quotedText: p.text,
      color,
      note: noteDraft.value.trim(),
    })
    if (!r.success) {
      annoError.value = r.error ?? '保存划线失败'
      return
    }
    pending.value = null
    noteDraft.value = ''
    await loadAnnotations()
    await refreshHighlights()
  }

  async function removeHighlight(id: string): Promise<void> {
    annoError.value = ''
    const r = await deps.api.deleteAnnotation(id)
    if (!r.success) {
      annoError.value = r.error ?? '删除划线失败'
      return
    }
    await loadAnnotations()
    await refreshHighlights()
  }

  function startEditNote(a: ArticleAnnotation): void {
    editingAnnoId.value = a.id
    editingNote.value = a.note
  }

  async function saveNote(a: ArticleAnnotation): Promise<void> {
    const r = await deps.api.updateAnnotation(a.id, { note: editingNote.value })
    if (!r.success) {
      annoError.value = r.error ?? '保存想法失败'
      return
    }
    editingAnnoId.value = null
    editingNote.value = ''
    await loadAnnotations()
  }

  /** 点击划线条目 → 滚动到正文对应位置 */
  function scrollToHighlight(a: ArticleAnnotation): void {
    const el = deps.contentEl.value
    if (!el) return
    const mark = el.querySelector(`mark[data-anno-id="${a.id}"]`)
    if (mark && typeof (mark as HTMLElement).scrollIntoView === 'function') {
      ;(mark as HTMLElement).scrollIntoView({ block: 'center', behavior: 'smooth' })
    }
  }

  return {
    rawMd,
    html,
    loadError,
    retryBusy,
    retryError,
    plainText,
    annotations,
    annoError,
    annoWarn,
    pending,
    pendingPos,
    noteDraft,
    editingAnnoId,
    editingNote,
    related,
    relatedBusy,
    relatedError,
    loadContent,
    retryFetchFullText,
    loadAnnotations,
    refreshHighlights,
    onContentMouseUp,
    saveHighlight,
    removeHighlight,
    startEditNote,
    saveNote,
    scrollToHighlight,
  }
}

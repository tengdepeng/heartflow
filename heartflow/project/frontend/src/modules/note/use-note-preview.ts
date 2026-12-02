// 笔记编辑器 · G5 待办勾选 + G7 块引用内联嵌入（默认关，本地持久化）
// 从 NoteEditor.vue 抽出；正文读写/notes getter/emit 注入，零隐式耦合。
import { ref, computed, watch, type Ref } from 'vue'
import { storage } from '../../engine/storage'
import { renderMarkdown } from '../../utils/markdown'
import { escapeHtml } from '../../utils/html'
import { resolveTargetId, splitBlockRef, getBlockContent } from '../study/note-links'
import type { Note } from '../../types'

const TASK_CHECK_KEY = 'hf:note:task-check'
const BLOCK_EMBED_KEY = 'hf:note:block-embed'

/** 把渲染后的任务清单 checkbox 变为可点击（去掉 disabled，带上源文序号） */
export function decorateTaskCheckboxes(html: string): string {
  let idx = 0
  return html.replace(
    /<li class="task-item( done)?">\s*<input type="checkbox" disabled( checked)?>/g,
    (match: string, doneCls: string, checked: string) => {
      void match
      const i = idx++
      const cls = doneCls ? ' done' : ''
      const chk = checked ? ' checked' : ''
      return `<li class="task-item${cls}" data-task-index="${i}"><input type="checkbox" class="task-cb" data-task-index="${i}"${chk}>`
    },
  )
}

/** 按渲染顺序切换第 i 个任务行的勾选状态（跳过围栏代码块） */
export function toggleTaskByIndex(i: number, getContent: () => string, setContent: (v: string) => void): void {
  const lines = getContent().split('\n')
  let count = -1
  let inFence = false
  for (let li = 0; li < lines.length; li++) {
    const trimmed = lines[li].trim()
    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
      inFence = !inFence
      continue
    }
    if (inFence) continue
    const m = lines[li].match(/^[-*+]\s+\[([ xX])\]\s/)
    if (!m) continue
    count++
    if (count === i) {
      const isChecked = m[1].toLowerCase() === 'x'
      const mark = isChecked ? '[ ]' : '[x]'
      lines[li] = lines[li].replace(/^([-*+]\s+)\[[ xX]\](\s)/, `$1${mark}$2`)
      break
    }
  }
  setContent(lines.join('\n'))
}

/** 安全渲染嵌入块正文（剥离内层 ![[ 防递归） */
function renderEmbedContent(content: string): string {
  const stripped = content.replace(/!\[\[[^\]]+\]\]/g, '⟦嵌入块⟧')
  return renderMarkdown(stripped)
}

/** 将正文中的 ![[token]] 替换为只读内联嵌入块（找不到则降级提示） */
export function transformBlockEmbeds(md: string, notes: Note[]): string {
  return md.replace(/!\[\[([^\]]+)\]\]/g, (match: string, raw: string) => {
    void match
    const token = raw.trim()
    const { ref: refToken, blockId } = splitBlockRef(token)
    const id = resolveTargetId(refToken, notes)
    if (!id) {
      return `<div class="hf-block-embed hf-block-embed--missing">⚠ 未找到引用：${escapeHtml(token)}</div>`
    }
    const note = notes.find((n) => n.id === id)
    if (!note) {
      return `<div class="hf-block-embed hf-block-embed--missing">⚠ 引用已失效：${escapeHtml(token)}</div>`
    }
    const block = blockId ? getBlockContent(note.content, blockId) : note.content
    if (!block) {
      return `<div class="hf-block-embed hf-block-embed--missing">⚠ 块未找到：${escapeHtml(token)}</div>`
    }
    const body = renderEmbedContent(block)
    return (
      `<div class="hf-block-embed" data-embed-note="${escapeHtml(id)}" data-embed-block="${escapeHtml(blockId || '')}">` +
      `<div class="hf-block-embed__head">▸ ${escapeHtml(note.title || '未命名笔记')}</div>` +
      `<div class="hf-block-embed__body">${body}</div></div>`
    )
  })
}

export interface INotePreviewCtx {
  getContent: () => string
  setContent: (v: string) => void
  notes: Ref<Note[]>
  emit: (event: 'open' | 'openBlock', ...args: unknown[]) => void
}

export function useNotePreview(ctx: INotePreviewCtx) {
  const { getContent, setContent, notes, emit } = ctx
  const taskCheck = ref<boolean>(storage.getKV(TASK_CHECK_KEY, false))
  const blockEmbed = ref<boolean>(storage.getKV(BLOCK_EMBED_KEY, false))
  watch(taskCheck, (v) => storage.setKV(TASK_CHECK_KEY, v))
  watch(blockEmbed, (v) => storage.setKV(BLOCK_EMBED_KEY, v))

  /** 预览 HTML（G5/G7 增强后的最终产物） */
  const previewHtml = computed<string>(() => {
    const md = blockEmbed.value ? transformBlockEmbeds(getContent(), notes.value) : getContent()
    const html = renderMarkdown(md)
    return taskCheck.value ? decorateTaskCheckboxes(html) : html
  })

  /** 预览区点击：G5 待办勾选优先；否则既有内联双链打开 */
  function onPreviewClick(e: MouseEvent) {
    if (taskCheck.value) {
      const hit = (e.target as HTMLElement).closest('[data-task-index]')
      if (hit) {
        const raw = hit.getAttribute('data-task-index')
        const i = raw == null ? NaN : Number(raw)
        if (!Number.isNaN(i)) {
          toggleTaskByIndex(i, getContent, setContent)
          return
        }
      }
    }
    const target = e.target as HTMLElement | null
    const link = target?.closest('.wikilink') as HTMLElement | null
    if (!link) return
    const token = link.getAttribute('data-wikilink')
    if (!token) return
    const id = resolveTargetId(token, notes.value)
    if (!id) return
    const blockId = link.getAttribute('data-blockid')
    if (blockId) emit('openBlock', id, blockId)
    else emit('open', id)
  }

  return { taskCheck, blockEmbed, previewHtml, onPreviewClick }
}

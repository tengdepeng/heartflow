// 笔记编辑器 · G1 打字机滚动（默认关，本地持久化 hf:note:typewriter）
// 从 NoteEditor.vue 抽出；contentRef / 正文 getter 注入，零隐式耦合。
import { ref, watch, nextTick, type Ref } from 'vue'
import { storage } from '../../engine/storage'

const TYPEWRITER_KEY = 'hf:note:typewriter'

/** 读取 textarea 单行像素高度（兼容 line-height 为 normal 的情况） */
export function getLineHeightPx(el: HTMLTextAreaElement): number {
  const style = getComputedStyle(el)
  const lh = parseFloat(style.lineHeight)
  if (!Number.isNaN(lh) && lh > 0) return lh
  const fs = parseFloat(style.fontSize) || 16
  return fs * 1.7
}

export interface INoteTypewriterCtx {
  contentRef: Ref<HTMLTextAreaElement | null>
  getContent: () => string
}

export function useNoteTypewriter(ctx: INoteTypewriterCtx) {
  const { contentRef, getContent } = ctx
  const typewriter = ref<boolean>(storage.getKV(TYPEWRITER_KEY, false))

  /** 让当前光标行对齐到视口约 1/3 高度 */
  function updateTypewriterScroll(): void {
    const ta = contentRef.value
    if (!ta || !typewriter.value) return
    const caret = ta.selectionStart ?? 0
    const lineIndex = getContent().slice(0, caret).split('\n').length - 1
    const lineHeight = getLineHeightPx(ta)
    const target = lineIndex * lineHeight - ta.clientHeight / 3
    ta.scrollTop = Math.max(0, target)
  }

  watch(typewriter, (v) => {
    storage.setKV(TYPEWRITER_KEY, v)
    if (v && contentRef.value) void nextTick(() => updateTypewriterScroll())
  })

  return { typewriter, updateTypewriterScroll, getLineHeightPx }
}

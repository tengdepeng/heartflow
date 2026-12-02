// ============================================================
// 沉浸阅读器 · 查词弹层 + 工具条可勾选项簇（欧路①②）
// 从 ImmersiveReaderPanel.vue 抽出（prefs / setPref / emit 注入）
// ============================================================
import { nextTick, ref, type Ref } from 'vue'
import type { ReaderPrefs, ReaderToolbarItemId } from './immersive-reader'

interface IDictionaryCtx {
  prefs: Ref<ReaderPrefs>
  setPref: <K extends keyof ReaderPrefs>(key: K, value: ReaderPrefs[K]) => void
  onTextSelect: () => void
  onParagraphClick: (idx: number, text: string) => void
}

export function useReaderDictionary(ctx: IDictionaryCtx) {
  const { prefs, setPref, onTextSelect, onParagraphClick: emitParagraphClick } = ctx

  const wordPopup = ref<{ query: string; x: number; y: number } | null>(null)
  const dictInputOpen = ref(false)
  const dictInputText = ref('')
  const dictBtnRef = ref<HTMLButtonElement | null>(null)
  const dictInputRef = ref<HTMLInputElement | null>(null)

  function setToolbarItem(id: ReaderToolbarItemId, val: boolean): void {
    const next = { ...prefs.value.toolbarItems }
    next[id] = val
    setPref('toolbarItems', next)
  }

  function onSurfaceMouseUp(): void {
    onTextSelect()
    captureSelection()
  }

  function captureSelection(): void {
    const sel = window.getSelection?.()
    const text = sel?.toString().trim() ?? ''
    if (!text || text.length > 30) return
    const rect = sel && sel.rangeCount > 0 ? sel.getRangeAt(0).getBoundingClientRect() : null
    if (!rect || (rect.width === 0 && rect.height === 0)) return
    showWordPopup(text, rect.left, rect.bottom + 8)
  }

  function showWordPopup(query: string, x: number, y: number): void {
    const vw = window.innerWidth
    const vh = window.innerHeight
    const px = Math.min(Math.max(8, x), vw - 272)
    const py = Math.min(Math.max(8, y), vh - 40)
    wordPopup.value = { query, x: px, y: py }
  }

  function closeWordPopup(): void {
    wordPopup.value = null
  }

  function openDictFromToolbar(): void {
    if (dictInputText.value.trim()) {
      const r = dictBtnRef.value?.getBoundingClientRect()
      showWordPopup(dictInputText.value.trim(), r?.left ?? 80, (r?.top ?? 80) - 8)
      dictInputText.value = ''
      dictInputOpen.value = false
    } else {
      dictInputOpen.value = !dictInputOpen.value
      if (dictInputOpen.value) void nextTick(() => dictInputRef.value?.focus())
    }
  }

  function onDictInputBlur(): void {
    dictInputOpen.value = false
  }

  // 点击弹层以外的区域关闭查词弹层
  function onDocMouseDown(e: MouseEvent): void {
    if (!wordPopup.value) return
    const el = e.target as HTMLElement | null
    if (el && el.closest('.rwp')) return
    closeWordPopup()
  }

  function onParagraphClick(idx: number, text: string): void {
    emitParagraphClick(idx, text)
  }

  return {
    wordPopup,
    dictInputOpen,
    dictInputText,
    dictBtnRef,
    dictInputRef,
    setToolbarItem,
    onSurfaceMouseUp,
    captureSelection,
    showWordPopup,
    closeWordPopup,
    openDictFromToolbar,
    onDictInputBlur,
    onDocMouseDown,
    onParagraphClick,
  }
}

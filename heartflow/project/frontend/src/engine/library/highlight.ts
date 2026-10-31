// ============================================================
// 文章划线 · DOM 辅助（与 UI 解耦、可单测）
//
// 锚点模型：正文渲染后的**可见文本字符偏移** [start, end) + 引文双重校验。
//  - 偏移相对「渲染容器」的 textContent 累计长度计算；
//  - 保存时把选中文字一并存下，回放时对不上就跳过（正文被编辑后不硬套）。
//  - 包裹高亮按文本节点切分（不用 surroundContents，避免跨元素边界抛错）。
// ============================================================

export interface TextRangeOffsets {
  start: number
  end: number
  text: string
}

export interface HighlightTarget {
  id: string
  startOffset: number
  endOffset: number
  quotedText: string
  color: string
}

export interface ApplyResult {
  applied: number
  skipped: number
}

/** 收集容器内所有文本节点（文档序） */
function collectTextNodes(container: Node): Text[] {
  const out: Text[] = []
  const doc = container.ownerDocument ?? document
  if (typeof doc.createTreeWalker !== 'function') return out
  const walker = doc.createTreeWalker(container, 4 /* NodeFilter.SHOW_TEXT */)
  let n: Node | null = walker.nextNode()
  while (n) {
    if (n.nodeType === 3) out.push(n as Text)
    n = walker.nextNode()
  }
  return out
}

/** 取容器内 [start, end) 区间的可见文本 */
export function textBetweenOffsets(
  container: HTMLElement,
  start: number,
  end: number,
): string {
  const nodes = collectTextNodes(container)
  let pos = 0
  let out = ''
  for (const t of nodes) {
    const len = t.textContent?.length ?? 0
    const s = Math.max(start, pos)
    const e = Math.min(end, pos + len)
    if (e > s) out += (t.textContent ?? '').slice(s - pos, e - pos)
    pos += len
  }
  return out
}

/** 定位某节点/偏移在容器文本流中的绝对位置 */
function offsetOfPoint(
  container: HTMLElement,
  node: Node,
  offset: number,
): number | null {
  const nodes = collectTextNodes(container)
  let pos = 0
  for (const t of nodes) {
    const len = t.textContent?.length ?? 0
    if (t === node) return pos + offset
    pos += len
  }
  // 元素节点：offset 是子节点下标 → 落到该子节点的首个文本节点
  if (node.nodeType === 1) {
    const child = node.childNodes[offset]
    if (child) {
      let p = 0
      for (const t of nodes) {
        if (t === child || child.contains(t)) return p
        p += t.textContent?.length ?? 0
      }
    }
  }
  return null
}

/**
 * 计算一个 Range 相对容器的字符偏移。
 * 跨容器或无法定位时返回 null（调用方据此放弃本次划线）。
 */
export function computeRangeOffsets(
  container: HTMLElement,
  range: Range | null | undefined,
): TextRangeOffsets | null {
  if (!range || range.collapsed) return null
  if (!container.contains(range.startContainer) || !container.contains(range.endContainer)) {
    return null
  }
  const start = offsetOfPoint(container, range.startContainer, range.startOffset)
  const end = offsetOfPoint(container, range.endContainer, range.endOffset)
  if (start === null || end === null || end <= start) return null
  return { start, end, text: range.toString() }
}

/** 取当前选区（浏览器 window.getSelection）相对容器的偏移 */
export function currentSelectionOffsets(
  container: HTMLElement,
): TextRangeOffsets | null {
  const sel = typeof window !== 'undefined' ? window.getSelection() : null
  if (!sel || sel.rangeCount === 0) return null
  const range = sel.getRangeAt(0)
  return computeRangeOffsets(container, range)
}

/** 移除已有的高亮标记（把 mark 还原成纯文本，保持文字不变） */
export function restoreHighlights(container: HTMLElement): void {
  const doc = container.ownerDocument ?? document
  const marks = Array.from(container.querySelectorAll('mark[data-anno-id]'))
  for (const m of marks) {
    const parent = m.parentNode
    if (!parent) continue
    const text = doc.createTextNode(m.textContent ?? '')
    parent.replaceChild(text, m)
    parent.normalize?.()
  }
}

/** 把 [start,end) 区间的文本节点片段包进 <mark> */
function wrapRange(
  container: HTMLElement,
  start: number,
  end: number,
  className: string,
  annoId: string,
): boolean {
  const doc = container.ownerDocument ?? document
  const nodes = collectTextNodes(container)
  const targets: Array<{ node: Text; from: number; to: number }> = []
  let pos = 0
  for (const t of nodes) {
    const len = t.textContent?.length ?? 0
    const s = Math.max(start, pos)
    const e = Math.min(end, pos + len)
    if (e > s) targets.push({ node: t, from: s - pos, to: e - pos })
    pos += len
  }
  if (!targets.length) return false
  // 从后往前切分，避免前面的 DOM 改动影响后面的偏移
  for (const tg of targets.reverse()) {
    const t = tg.node
    const text = t.textContent ?? ''
    const mid = text.slice(tg.from, tg.to)
    const rest = text.slice(tg.to)
    const head = text.slice(0, tg.from)
    const mark = doc.createElement('mark')
    mark.className = className
    mark.setAttribute('data-anno-id', annoId)
    mark.textContent = mid
    const parent = t.parentNode
    if (!parent) return false
    t.textContent = head
    parent.insertBefore(mark, t.nextSibling)
    if (rest) {
      parent.insertBefore(doc.createTextNode(rest), mark.nextSibling)
    }
  }
  return true
}

/**
 * 在容器可见文本中定位一段文字（跟读高亮用）。
 * 从 from 往后找，找不到则从头找；再不行用前 8 个字符兜底。
 * 返回相对容器的字符区间，定位不到返回 null。
 */
export function locateText(
  container: HTMLElement,
  needle: string,
  from = 0,
): { start: number; end: number } | null {
  const text = container.textContent ?? ''
  const q = needle.trim()
  if (!q) return null
  let idx = text.indexOf(q, Math.max(0, from))
  if (idx < 0) idx = text.indexOf(q)
  if (idx >= 0) return { start: idx, end: idx + q.length }
  // 兜底：用前 8 个字符定位（长句被切分时更稳）
  const head = q.slice(0, 8)
  if (!head) return null
  idx = text.indexOf(head, Math.max(0, from))
  if (idx < 0) idx = text.indexOf(head)
  if (idx < 0) return null
  return { start: idx, end: idx + head.length }
}

/** 清掉活动高亮（跟读游标），保留文字不变 */
export function clearLiveHighlight(container: HTMLElement): void {
  const doc = container.ownerDocument ?? document
  const marks = Array.from(container.querySelectorAll('mark[data-live="1"]'))
  for (const m of marks) {
    const parent = m.parentNode
    if (!parent) continue
    parent.replaceChild(doc.createTextNode(m.textContent ?? ''), m)
    parent.normalize?.()
  }
}

/** 在指定区间套一个「正在朗读」的活动高亮（不参与划线还原） */
export function applyLiveHighlight(
  container: HTMLElement,
  start: number,
  end: number,
): boolean {
  clearLiveHighlight(container)
  if (end <= start) return false
  const doc = container.ownerDocument ?? document
  const nodes = collectTextNodes(container)
  const targets: Array<{ node: Text; from: number; to: number }> = []
  let pos = 0
  for (const t of nodes) {
    const len = t.textContent?.length ?? 0
    const s = Math.max(start, pos)
    const e = Math.min(end, pos + len)
    if (e > s) targets.push({ node: t, from: s - pos, to: e - pos })
    pos += len
  }
  if (!targets.length) return false
  for (const tg of targets.reverse()) {
    const t = tg.node
    const text = t.textContent ?? ''
    const mid = text.slice(tg.from, tg.to)
    const rest = text.slice(tg.to)
    const head = text.slice(0, tg.from)
    const mark = doc.createElement('mark')
    mark.className = 'arp-hl-live'
    mark.setAttribute('data-live', '1')
    mark.textContent = mid
    const parent = t.parentNode
    if (!parent) return false
    t.textContent = head
    parent.insertBefore(mark, t.nextSibling)
    if (rest) parent.insertBefore(doc.createTextNode(rest), mark.nextSibling)
  }
  return true
}

/**
 * 回放高亮：按锚点把对应区间包成 <mark>。
 * 引文与当前正文对不上的锚点会被跳过（正文被改过），并计入 skipped。
 */
export function applyHighlights(
  container: HTMLElement,
  targets: HighlightTarget[],
): ApplyResult {
  restoreHighlights(container)
  let applied = 0
  let skipped = 0
  const sorted = [...targets].sort((a, b) => a.startOffset - b.startOffset)
  for (const t of sorted) {
    if (t.endOffset <= t.startOffset) {
      skipped++
      continue
    }
    const actual = textBetweenOffsets(container, t.startOffset, t.endOffset)
    if (t.quotedText && actual.trim() !== t.quotedText.trim()) {
      skipped++
      continue
    }
    const ok = wrapRange(
      container,
      t.startOffset,
      t.endOffset,
      `arp-hl arp-hl--${t.color || 'mark'}`,
      t.id,
    )
    if (ok) applied++
    else skipped++
  }
  return { applied, skipped }
}

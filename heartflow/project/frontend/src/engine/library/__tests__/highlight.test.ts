// ============================================================
// 文章划线 · DOM 辅助单测（highlight.ts）
// 覆盖：偏移计算 / 高亮回放 / 引文对不上时跳过 / 还原不丢字
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  applyHighlights,
  applyLiveHighlight,
  clearLiveHighlight,
  computeRangeOffsets,
  currentSelectionOffsets,
  locateText,
  restoreHighlights,
  textBetweenOffsets,
  type HighlightTarget,
} from '../highlight'

function makeContainer(html: string): HTMLElement {
  const div = document.createElement('div')
  div.innerHTML = html
  document.body.appendChild(div)
  return div
}

function target(over: Partial<HighlightTarget> = {}): HighlightTarget {
  return {
    id: 'anno_1',
    startOffset: 0,
    // '第一段' 是 3 个字，偏移区间必须与引文长度一致，否则引文校验会正确地跳过
    endOffset: 3,
    quotedText: '第一段',
    color: 'mark',
    ...over,
  }
}

describe('highlight.ts', () => {
  it('textBetweenOffsets 按可见文本累计取区间', () => {
    const el = makeContainer('<p>第一段</p><p>第二段</p>')
    expect(textBetweenOffsets(el, 0, 3)).toBe('第一段')
    expect(textBetweenOffsets(el, 3, 6)).toBe('第二段')
    expect(textBetweenOffsets(el, 0, 6)).toBe('第一段第二段')
  })

  it('computeRangeOffsets 把选区换算成字符偏移', () => {
    const el = makeContainer('<p>第一段</p><p>第二段</p>')
    const textNode = el.querySelector('p')!.firstChild as Text
    const range = document.createRange()
    range.setStart(textNode, 0)
    range.setEnd(textNode, 3)
    const off = computeRangeOffsets(el, range)
    expect(off).not.toBeNull()
    expect(off!.start).toBe(0)
    expect(off!.end).toBe(3)
    expect(off!.text).toBe('第一段')
  })

  it('空选区 / 跨容器选区返回 null', () => {
    const el = makeContainer('<p>第一段</p>')
    const outside = document.createElement('p')
    outside.textContent = '别处'
    document.body.appendChild(outside)
    const range = document.createRange()
    range.setStart(outside.firstChild as Text, 0)
    range.setEnd(outside.firstChild as Text, 2)
    expect(computeRangeOffsets(el, range)).toBeNull()
    expect(computeRangeOffsets(el, null)).toBeNull()
    const collapsed = document.createRange()
    collapsed.setStart(el.querySelector('p')!.firstChild as Text, 1)
    collapsed.collapse(true)
    expect(computeRangeOffsets(el, collapsed)).toBeNull()
  })

  it('applyHighlights 包裹区间并保留文字', () => {
    const el = makeContainer('<p>第一段</p><p>第二段</p>')
    const res = applyHighlights(el, [target()])
    expect(res.applied).toBe(1)
    expect(res.skipped).toBe(0)
    const mark = el.querySelector('mark[data-anno-id="anno_1"]')
    expect(mark).not.toBeNull()
    expect(mark!.textContent).toBe('第一段')
    expect(el.textContent).toBe('第一段第二段')
  })

  it('引文与正文对不上时跳过（正文被改过不硬套）', () => {
    const el = makeContainer('<p>第一段</p><p>第二段</p>')
    const res = applyHighlights(el, [target({ quotedText: '完全不同的引文' })])
    expect(res.applied).toBe(0)
    expect(res.skipped).toBe(1)
    expect(el.querySelector('mark')).toBeNull()
  })

  it('restoreHighlights 还原后文字不变', () => {
    const el = makeContainer('<p>第一段</p><p>第二段</p>')
    applyHighlights(el, [target()])
    restoreHighlights(el)
    expect(el.querySelector('mark')).toBeNull()
    expect(el.textContent).toBe('第一段第二段')
  })

  it('多条划线按偏移分别包裹', () => {
    const el = makeContainer('<p>第一段</p><p>第二段</p>')
    const res = applyHighlights(el, [
      target({ id: 'a1', startOffset: 0, endOffset: 3, quotedText: '第一段' }),
      target({ id: 'a2', startOffset: 3, endOffset: 6, quotedText: '第二段', color: 'green' }),
    ])
    expect(res.applied).toBe(2)
    expect(el.querySelectorAll('mark').length).toBe(2)
    expect(el.querySelector('mark.arp-hl--green')).not.toBeNull()
    expect(el.textContent).toBe('第一段第二段')
  })

  it('currentSelectionOffsets 在无选区时返回 null', () => {
    const el = makeContainer('<p>第一段</p>')
    window.getSelection()?.removeAllRanges()
    expect(currentSelectionOffsets(el)).toBeNull()
  })

  it('locateText 从游标往后定位句块', () => {
    const el = makeContainer('<p>第一段</p><p>第一段</p>')
    // 第一次应命中第一处
    expect(locateText(el, '第一段')).toEqual({ start: 0, end: 3 })
    // 带游标时应命中第二处
    expect(locateText(el, '第一段', 3)).toEqual({ start: 3, end: 6 })
    // 定位不到返回 null
    expect(locateText(el, '不存在的句子')).toBeNull()
  })

  it('applyLiveHighlight 标出当前朗读句块且文字不变', () => {
    const el = makeContainer('<p>第一段</p><p>第二段</p>')
    const ok = applyLiveHighlight(el, 3, 6)
    expect(ok).toBe(true)
    const live = el.querySelector('mark[data-live="1"]')
    expect(live).not.toBeNull()
    expect(live!.textContent).toBe('第二段')
    expect(el.textContent).toBe('第一段第二段')
  })

  it('clearLiveHighlight 移除活动高亮但保留文字', () => {
    const el = makeContainer('<p>第一段</p><p>第二段</p>')
    applyLiveHighlight(el, 3, 6)
    clearLiveHighlight(el)
    expect(el.querySelector('mark[data-live="1"]')).toBeNull()
    expect(el.textContent).toBe('第一段第二段')
  })

  it('活动高亮不影响划线高亮共存', () => {
    const el = makeContainer('<p>第一段</p><p>第二段</p>')
    applyHighlights(el, [target()])
    applyLiveHighlight(el, 3, 6)
    expect(el.querySelectorAll('mark').length).toBe(2)
    expect(el.textContent).toBe('第一段第二段')
  })
})

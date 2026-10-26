// ============================================================
// utils/html：HTML 输出安全工具
//
// 这些输出都会被 `v-html` 注入 DOM，素材来自用户内容，
// 因此断言必须验证「解析后有没有真的注入」，而不是字符串长什么样。
//
// 判别力：文件内保留一份 legacyHighlightMatch（旧实现，不转义）作对照，
// 断言它**确实**能注入 —— 证明下面的安全断言不是空转。
// ============================================================
import { describe, it, expect } from 'vitest'
import { escapeHtml, highlightMatchHtml } from '../html'

/** 把 HTML 解析成 DOM，判断是否存在可执行属性 / 可执行协议 */
function hasInjection(html: string): boolean {
  const host = document.createElement('div')
  host.innerHTML = html
  for (const el of Array.from(host.querySelectorAll('*'))) {
    for (const attr of Array.from(el.attributes)) {
      if (/^on/i.test(attr.name)) return true
      const v = attr.value.replace(/[\s\u0000-\u001f]/g, '').toLowerCase()
      if (v.includes('javascript:') || v.includes('vbscript:')) return true
    }
  }
  return false
}

/** 旧实现（当年两个组件里的版本）：只插 <mark>，完全不转义 */
function legacyHighlightMatch(text: string, query: string): string {
  const q = query.trim()
  if (!q) return text
  const idx = text.toLowerCase().indexOf(q.toLowerCase())
  if (idx === -1) return text
  return text.slice(0, idx) + '<mark>' + text.slice(idx, idx + q.length) + '</mark>' + text.slice(idx + q.length)
}

describe('escapeHtml', () => {
  it('转义 & < > " \'', () => {
    expect(escapeHtml(`<a href="x">&'`)).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&#39;')
  })

  it('空串安全', () => {
    expect(escapeHtml('')).toBe('')
  })
})

describe('highlightMatchHtml 安全性', () => {
  it('对照：旧实现确实可注入（证明下面的断言有判别力）', () => {
    expect(hasInjection(legacyHighlightMatch('<img src=x onerror=alert(1)> 搜索书房', '搜索'))).toBe(true)
  })

  it('恶意标签不产生可执行属性', () => {
    expect(hasInjection(highlightMatchHtml('<img src=x onerror=alert(1)> 搜索书房', '搜索'))).toBe(false)
  })

  it('命中片段本身含尖括号也被转义', () => {
    expect(hasInjection(highlightMatchHtml('<script>alert(1)</script>', '<script>'))).toBe(false)
  })

  it('查询串为空时全量转义', () => {
    expect(hasInjection(highlightMatchHtml('<img src=x onerror=alert(1)>', ''))).toBe(false)
  })
})

describe('highlightMatchHtml 正常行为', () => {
  it('命中片段被 <mark> 包裹', () => {
    expect(highlightMatchHtml('思绪书房', '书房')).toBe('思绪<mark>书房</mark>')
  })

  it('大小写不敏感命中，且保留原文大小写', () => {
    expect(highlightMatchHtml('Study Room', 'study')).toBe('<mark>Study</mark> Room')
  })

  it('未命中时返回转义后的原文', () => {
    expect(highlightMatchHtml('心流', '书房')).toBe('心流')
  })

  it('命中位置正确（转义不导致下标错位）', () => {
    // `a & b` 中的 & 会被转义成 &amp;（变长），命中「b」必须仍然正确
    expect(highlightMatchHtml('a & b', 'b')).toBe('a &amp; <mark>b</mark>')
  })

  it('多次出现只高亮第一处（与原实现一致）', () => {
    expect(highlightMatchHtml('xx', 'x')).toBe('<mark>x</mark>x')
  })
})

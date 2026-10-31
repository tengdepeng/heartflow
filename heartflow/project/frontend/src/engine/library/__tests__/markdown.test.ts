import { describe, it, expect } from 'vitest'
import { renderMarkdown, markdownToText, sanitizeUrl, resolveLibraryAsset } from '../markdown'

describe('markdown 子集渲染', () => {
  it('渲染标题与段落', () => {
    const html = renderMarkdown('# 标题\n\n正文段落')
    expect(html).toContain('<h1>标题</h1>')
    expect(html).toContain('<p>正文段落</p>')
  })

  it('渲染多级标题', () => {
    const html = renderMarkdown('## 二级\n\n### 三级')
    expect(html).toContain('<h2>二级</h2>')
    expect(html).toContain('<h3>三级</h3>')
  })

  it('渲染粗体、斜体、行内代码', () => {
    const html = renderMarkdown('**粗体** 与 *斜体* 与 `code`')
    expect(html).toContain('<strong>粗体</strong>')
    expect(html).toContain('<em>斜体</em>')
    expect(html).toContain('<code>code</code>')
  })

  it('渲染列表', () => {
    const html = renderMarkdown('- a\n- b')
    expect(html).toContain('<ul>')
    expect(html).toContain('<li>a</li>')
    expect(html).toContain('<li>b</li>')
  })

  it('渲染引用与分割线', () => {
    const html = renderMarkdown('> 引用内容\n\n---')
    expect(html).toContain('<blockquote>引用内容</blockquote>')
    expect(html).toContain('<hr>')
  })

  it('渲染链接并清洗危险协议', () => {
    const ok = renderMarkdown('[百度](https://baidu.com)')
    expect(ok).toContain('<a href="https://baidu.com"')
    const bad = renderMarkdown('[x](javascript:alert(1))')
    expect(bad).not.toContain('javascript:')
    expect(bad).toContain('href="#"')
  })

  it('渲染图片并清洗危险协议', () => {
    const ok = renderMarkdown('![图](assets/1.jpg)')
    expect(ok).toContain('<img src="assets/1.jpg"')
    const bad = renderMarkdown('![x](javascript:alert(1))')
    expect(bad).not.toContain('javascript:')
  })

  it('转义 HTML 特殊字符', () => {
    const html = renderMarkdown('a < b & c > d')
    expect(html).toContain('&lt;')
    expect(html).toContain('&amp;')
    expect(html).toContain('&gt;')
  })
})

describe('markdownToText 纯文本抽取', () => {
  it('去除常见语法', () => {
    const t = markdownToText('# 标题\n\n**粗** 和 [链接](http://x.com)')
    expect(t).toContain('标题')
    expect(t).toContain('粗')
    expect(t).toContain('链接')
    expect(t).not.toContain('#')
    expect(t).not.toContain('http://x.com')
  })

  it('空输入返回空', () => {
    expect(markdownToText('')).toBe('')
  })
})

describe('sanitizeUrl 安全过滤', () => {
  it('放行安全协议', () => {
    expect(sanitizeUrl('https://x.com')).toBe('https://x.com')
    expect(sanitizeUrl('asset://x')).toBe('asset://x')
    expect(sanitizeUrl('data:image/png;base64,xxx')).toBe('data:image/png;base64,xxx')
    expect(sanitizeUrl('/relative/path')).toBe('/relative/path')
  })
  it('拦截危险协议', () => {
    expect(sanitizeUrl('javascript:alert(1)')).toBe('#')
  })
})

describe('resolveLibraryAsset', () => {
  it('非 Tauri 环境返回原相对路径', async () => {
    const r = await resolveLibraryAsset('articles/26/art_1.md')
    expect(r).toBe('articles/26/art_1.md')
  })
})

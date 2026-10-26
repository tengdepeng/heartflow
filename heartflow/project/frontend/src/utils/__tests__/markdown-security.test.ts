// ============================================================
// markdown 渲染的安全性（XSS / 协议注入）
//
// 背景：renderMarkdown 的输出直接经 `v-html` 注入 DOM
// （NoteEditor / CanvasNotes / NoteSticky / NoteSearchPanel 等），
// 而笔记内容来自用户输入（含从外部粘贴的内容）→ 这是一条真实的注入面。
//
// 断言方式：不靠字符串匹配（转义后的 `&quot;` 会造成误判），
// 而是把输出真正解析成 DOM，检查**解析后**的真实属性与协议。
// 这才是攻击者能不能得手的判据。
//
// 判别力：修复前这些断言必须为红，否则测试没守住任何东西。
// ============================================================
import { describe, it, expect } from 'vitest'
import { renderMarkdown } from '../markdown'

/** 把渲染结果解析成 DOM，返回所有元素 */
function elementsOf(html: string): Element[] {
  const host = document.createElement('div')
  host.innerHTML = html
  return Array.from(host.querySelectorAll('*'))
}

/** 断言解析后不存在可执行属性 / 可执行协议 */
function expectNoInjection(html: string) {
  for (const el of elementsOf(html)) {
    for (const attr of Array.from(el.attributes)) {
      // 事件处理属性：引号未转义时，注入的 onerror/onclick 会真的成为属性
      expect(attr.name.toLowerCase()).not.toMatch(/^on/)
      const value = attr.value.replace(/[\s\u0000-\u001f]/g, '').toLowerCase()
      expect(value).not.toContain('javascript:')
      expect(value).not.toContain('vbscript:')
    }
  }
}

describe('renderMarkdown 安全性', () => {
  it('图片 URL 中的引号不能闭合 src 注入 onerror', () => {
    expectNoInjection(renderMarkdown('![x](a" onerror="alert(1))'))
  })

  it('链接 URL 中的引号不能闭合 href 注入 onclick', () => {
    expectNoInjection(renderMarkdown('[点我](a" onclick="alert(1))'))
  })

  it('链接的 javascript: 协议被拒', () => {
    expectNoInjection(renderMarkdown('[点我](javascript:alert(1))'))
  })

  it('图片的 javascript: 协议被拒', () => {
    expectNoInjection(renderMarkdown('![x](javascript:alert(1))'))
  })

  it('大小写混写的 JaVaScRiPt: 协议被拒', () => {
    expectNoInjection(renderMarkdown('[点我](JaVaScRiPt:alert(1))'))
  })

  it('带前导空白的 javascript: 协议被拒', () => {
    expectNoInjection(renderMarkdown('[点我](  javascript:alert(1))'))
  })

  it('data:text/html 协议被拒（可执行 HTML）', () => {
    expectNoInjection(renderMarkdown('[点我](data:text/html,<script>alert(1)</script>)'))
  })

  it('正文中的裸 <script> 被转义成文本', () => {
    const html = renderMarkdown('<script>alert(1)</script>')
    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;script&gt;')
  })

  it('正文中的双引号被转义（不留属性闭合能力）', () => {
    expect(renderMarkdown('他说"你好"')).toContain('&quot;')
  })

  it('不安全链接降级为纯文本而不是丢弃内容', () => {
    const html = renderMarkdown('[点我](javascript:alert(1))')
    expect(html).toContain('点我')
    expect(html).not.toContain('href')
  })
})

describe('renderMarkdown 正常语法不受安全修复影响', () => {
  it('https 链接与图片仍可渲染', () => {
    expect(renderMarkdown('[官网](https://example.com)')).toContain('href="https://example.com"')
    expect(renderMarkdown('![图](https://example.com/a.png)')).toContain('src="https://example.com/a.png"')
  })

  it('http 链接仍可渲染', () => {
    expect(renderMarkdown('[站](http://example.com)')).toContain('href="http://example.com"')
  })

  it('相对路径链接仍可渲染', () => {
    expect(renderMarkdown('[本页](/study)')).toContain('href="/study"')
  })

  it('mailto 链接仍可渲染', () => {
    expect(renderMarkdown('[写信](mailto:a@b.com)')).toContain('href="mailto:a@b.com"')
  })

  it('Tauri asset 协议图片仍可渲染', () => {
    expect(renderMarkdown('![本地](asset://localhost/a.png)')).toContain('src="asset://localhost/a.png"')
  })

  it('data:image 内联图仍可渲染', () => {
    expect(renderMarkdown('![内嵌](data:image/png;base64,AAAA)')).toContain('src="data:image/png;base64,AAAA"')
  })

  it('行内代码中的尖括号仍被转义且不参与语法', () => {
    expect(renderMarkdown('用 `<div>` 包一层')).toContain('<code>&lt;div&gt;</code>')
  })

  it('加粗/斜体/删除线正常', () => {
    const html = renderMarkdown('**粗** *斜* ~~删~~')
    expect(html).toContain('<strong>粗</strong>')
    expect(html).toContain('<em>斜</em>')
    expect(html).toContain('<del>删</del>')
  })
})

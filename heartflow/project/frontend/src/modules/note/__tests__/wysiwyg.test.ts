// ============================================================
// G2 · 所见即所得编辑引擎测试（默认关，Markdown 原文唯一真源）
// ============================================================
import { describe, it, expect, beforeEach } from 'vitest'
import { clearAll } from '../../../engine/storage/core'
import {
  commitWysiwygBlocks,
  htmlToMarkdown,
  inlineHtmlToMarkdown,
  isWysiwygEnabled,
  renderWysiwygBlocks,
  setWysiwygEnabled,
  splitMarkdownBlocks,
} from '../wysiwyg'

beforeEach(() => clearAll())

describe('所见即所得块级渲染', () => {
  it('默认关，持久化开关可切换', () => {
    expect(isWysiwygEnabled()).toBe(false)
    expect(setWysiwygEnabled(true)).toBe(true)
    expect(isWysiwygEnabled()).toBe(true)
    expect(setWysiwygEnabled(false)).toBe(false)
  })

  it('分块保留围栏代码块内部空行', () => {
    const md = '# 标题\n\n第一段\n\n```js\nconst a = 1\n\nconst b = 2\n```\n\n- [x] 完成'
    const blocks = splitMarkdownBlocks(md)
    expect(blocks).toHaveLength(4)
    expect(blocks[2]).toContain('const a = 1\n\nconst b = 2')
  })

  it('渲染块级 HTML 并保留双链 / 任务清单 / 引用', () => {
    const blocks = renderWysiwygBlocks('# 标题\n\n**加粗** 与 [[双链]]\n\n- [x] 已完成')
    expect(blocks[0].html).toBe('<h1>标题</h1>')
    expect(blocks[1].html).toContain('<strong>加粗</strong>')
    expect(blocks[1].html).toContain('wikilink')
    expect(blocks[2].html).toContain('task-item')
  })
})

describe('所见即所得回写 Markdown', () => {
  it('未编辑块原样保留 source，不丢字符', () => {
    const md = '# 标题\n\n原文 **保持** 不变\n\n> 引用'
    const blocks = renderWysiwygBlocks(md).map(b => ({ ...b, currentHtml: b.html }))
    expect(commitWysiwygBlocks(blocks)).toBe(md)
  })

  it('编辑块确定性回转（标题/加粗/斜体/代码/双链/待办）', () => {
    expect(htmlToMarkdown('<h2>新标题</h2>')).toBe('## 新标题')
    expect(htmlToMarkdown('<p><strong>粗</strong> <em>斜</em> <code>x</code> [[节点]]</p>'))
      .toBe('**粗** *斜* `x` [[节点]]')
    expect(htmlToMarkdown('<blockquote>摘一句</blockquote>')).toBe('> 摘一句')
    expect(inlineHtmlToMarkdown('<a href="https://example.com">链接</a>')).toBe('[链接](https://example.com)')
    expect(htmlToMarkdown('<ul><li class="task-item done"><input type="checkbox" class="task-cb" checked>写完了</li></ul>'))
      .toBe('- [x] 写完了')
    expect(htmlToMarkdown('<pre><code class="lang-js">const a = 1</code></pre>'))
      .toBe('```js\nconst a = 1\n```')
  })

  it('仅改动块回转，其余原文逐字保留', () => {
    const source = '# 原文标题\n\n untouched  **Markdown**  #^anchor'
    const blocks = renderWysiwygBlocks(source)
    const next = commitWysiwygBlocks([
      { ...blocks[0], currentHtml: '<h1>改后的标题</h1>' },
      { ...blocks[1], currentHtml: blocks[1].html },
    ])
    expect(next).toBe('# 改后的标题\n\n untouched  **Markdown**  #^anchor')
  })
})

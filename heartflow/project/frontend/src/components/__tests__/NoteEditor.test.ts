import { describe, it, expect, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import NoteEditor from '../NoteEditor.vue'
import type { Note } from '../../types'

function makeNote(over: Partial<Note> = {}): Note {
  return {
    id: 'note-a',
    title: '笔记A',
    content: '正文',
    tags: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    archived: false,
    isAtomic: false,
    ...over,
  }
}

// 编辑器整体用 <Teleport to="body"> 包裹，按钮与浮层会被 portal 到 document.body，
// 故用 document 全局查询而非 wrapper.find。每例后在 afterEach 卸载并清理 body 残留。
let wrapper: ReturnType<typeof mount> | null = null

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.querySelectorAll('.modal-overlay, .link-picker-overlay').forEach(el => el.remove())
})

function findBtn(text: string): HTMLButtonElement | undefined {
  return Array.from(document.querySelectorAll('button')).find(b => (b.textContent || '').includes(text))
}

describe('NoteEditor 双向链接插入 UI', () => {
  it('渲染「插入双链」按钮', () => {
    wrapper = mount(NoteEditor, {
      props: { visible: true, editing: true, note: makeNote() },
      attachTo: document.body,
    })
    expect(findBtn('插入双链')).toBeTruthy()
  })

  it('点击「插入双链」弹出链接选择浮层', async () => {
    wrapper = mount(NoteEditor, {
      props: { visible: true, editing: true, note: makeNote() },
      attachTo: document.body,
    })
    const btn = findBtn('插入双链')!
    expect(btn).toBeTruthy()
    btn.click()
    await flushPromises()
    await new Promise(r => setTimeout(r, 0))
    // 浮层根节点 + 搜索框
    expect(document.querySelector('.link-picker')).toBeTruthy()
    expect(document.querySelector('.lp-search')).toBeTruthy()
  })

  it('插入块锚点按钮与插入双链按钮并存（编辑态工具区完整）', () => {
    wrapper = mount(NoteEditor, {
      props: { visible: true, editing: true, note: makeNote() },
      attachTo: document.body,
    })
    const texts = Array.from(document.querySelectorAll('.editor-tools .tool-btn')).map(b => (b.textContent || '').trim())
    expect(texts.some(t => t.includes('插入双链'))).toBe(true)
    expect(texts.some(t => t.includes('插入块锚点'))).toBe(true)
  })

  it('G2 所见即所得默认关；切换后块级就地渲染，失焦回写 Markdown 原文', async () => {
    wrapper = mount(NoteEditor, {
      props: { visible: false, editing: true, note: makeNote({ content: '# 标题\n\n原文 **加粗** 保留' }) },
      attachTo: document.body,
    })
    await wrapper.setProps({ visible: true })
    await flushPromises()
    expect(document.querySelector('.wysiwyg-area')).toBeNull()
    const toggle = findBtn('所见即所得')!
    toggle.click()
    await flushPromises()
    const area = document.querySelector('.wysiwyg-area')!
    expect(area).toBeTruthy()
    const blocks = area.querySelectorAll('.wysi-block')
    expect(blocks).toHaveLength(2)
    expect(blocks[1].textContent).toContain('加粗')

    // 改动首块后失焦回写，末块 untouched 原文逐字保留
    blocks[0].innerHTML = '<h1>改后的标题</h1>'
    blocks[0].dispatchEvent(new FocusEvent('blur', { bubbles: true }))
    await flushPromises()
    expect(wrapper.emitted('save')).toBeUndefined()
    expect((wrapper.vm as any).form.content).toBe('# 改后的标题\n\n原文 **加粗** 保留')
  })

  it('K30 纸张模板默认空白，切换横线后正文区叠加纯 CSS 底纹且不改保存内容', async () => {
    const { storage } = await import('../../engine/storage')
    const { PAPER_TEMPLATE_KEY } = await import('../../modules/note/paper-template')
    storage.setKV(PAPER_TEMPLATE_KEY, 'blank')
    storage.setKV('hf:note:wysiwyg', false)
    wrapper = mount(NoteEditor, {
      props: { visible: false, editing: true, note: makeNote({ content: '正文不变' }) },
      attachTo: document.body,
    })
    await wrapper.setProps({ visible: true })
    await flushPromises()
    const select = document.querySelector('[data-test="paper-template-select"]') as HTMLSelectElement
    expect(select).toBeTruthy()
    expect(select.value).toBe('blank')
    const area = document.querySelector('textarea.content-area') as HTMLTextAreaElement
    expect(area.style.backgroundImage).toBe('none')

    select.value = 'lined'
    select.dispatchEvent(new Event('change'))
    await flushPromises()
    expect(area.classList.contains('paper-lined')).toBe(true)
    expect(area.style.backgroundImage).toContain('repeating-linear-gradient')
    expect((wrapper.vm as any).form.content).toBe('正文不变')
  })

  it('K31 标签组合模板默认收起，套用合并去重、存为组合后持久化', async () => {
    const { storage } = await import('../../engine/storage')
    const { TAG_TEMPLATES_KEY } = await import('../../modules/note/tag-templates')
    storage.setKV(TAG_TEMPLATES_KEY, [])
    storage.setKV('hf:note:wysiwyg', false)
    wrapper = mount(NoteEditor, {
      props: { visible: false, editing: true, note: makeNote({ tags: ['阅读'] }) },
      attachTo: document.body,
    })
    await wrapper.setProps({ visible: true })
    await flushPromises()
    expect(document.querySelector('[data-test="tag-tpl-pop"]')).toBeNull()

    const toggle = document.querySelector('[data-test="tag-tpl-toggle"]') as HTMLButtonElement
    toggle.click()
    await flushPromises()
    expect(document.querySelector('[data-test="tag-tpl-builtin_reading"]')).toBeTruthy()
    ;(document.querySelector('[data-test="tag-tpl-builtin_reading"]') as HTMLButtonElement).click()
    await flushPromises()
    expect((wrapper.vm as any).form.tags).toEqual(['阅读', '摘录', '待复盘'])
    expect(document.querySelector('[data-test="tag-tpl-pop"]')).toBeNull()

    toggle.click()
    await flushPromises()
    ;(document.querySelector('[data-test="tag-tpl-save"]') as HTMLButtonElement).click()
    await flushPromises()
    expect((wrapper.vm as any).customTagTemplates.length).toBe(1)
  })
})

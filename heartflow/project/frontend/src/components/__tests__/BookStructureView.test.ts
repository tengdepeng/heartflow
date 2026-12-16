import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import BookStructureView from '../BookStructureView.vue'
import { newBlock, type BookBlock, type HeadingBlock, type ParagraphBlock } from '../../modules/reading/book-blocks'

function heading(text: string): HeadingBlock {
  const b = newBlock('heading') as HeadingBlock
  b.text = text
  b.level = 2
  return b
}
function paragraph(text: string): ParagraphBlock {
  const b = newBlock('paragraph') as ParagraphBlock
  b.text = text
  return b
}

const blocks: BookBlock[] = [
  heading('第一节 诗经与楚辞'),
  paragraph('诗经与楚辞并称。诗经与楚辞都影响后世文学。'),
  paragraph('楚辞源于南方，诗经源于北方。'),
]

describe('BookStructureView 双视图', () => {
  it('空正文诚实提示，不画示例节点', () => {
    const w = mount(BookStructureView, {
      props: { bookId: 'b_empty', title: '空书', blocks: [], mode: 'mind' },
    })
    expect(w.find('[data-test="bsv-empty"]').exists()).toBe(true)
    expect(w.find('[data-test="bsv-mind"]').exists()).toBe(false)
    expect(w.find('[data-test="bsv-graph"]').exists()).toBe(false)
  })

  it('导图视图按真实标题生成层级节点', () => {
    const w = mount(BookStructureView, {
      props: { bookId: 'b1', title: '中国传统文学', blocks, mode: 'mind' },
    })
    expect(w.find('[data-test="bsv-mind"]').exists()).toBe(true)
    expect(w.find('[data-test="bsv-mind-count"]').text()).toContain('节点')
    const level1 = w.findAll('[data-test="bsv-node-1"]')
    expect(level1.length).toBeGreaterThan(0)
    expect(level1[0].text()).toContain('第一节 诗经与楚辞')
  })

  it('一键切到图谱：真实实体、关系与证据同时出现', async () => {
    const w = mount(BookStructureView, {
      props: { bookId: 'b1', title: '中国传统文学', blocks, mode: 'mind' },
    })
    await w.find('[data-test="bsv-mode-graph"]').trigger('click')
    expect(w.emitted('update:mode')?.[0]).toEqual(['graph'])

    await w.setProps({ mode: 'graph' })
    expect(w.find('[data-test="bsv-mind"]').exists()).toBe(false)
    expect(w.find('[data-test="bsv-graph"]').exists()).toBe(true)
    const count = w.find('[data-test="bsv-graph-count"]').text()
    expect(count).toContain('实体')
    expect(count).toContain('关系')
    expect(w.findAll('[data-test="bsv-evidence"] li').length).toBeGreaterThan(0)
  })
})

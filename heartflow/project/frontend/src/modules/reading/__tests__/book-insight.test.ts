import { describe, expect, it } from 'vitest'
import { buildBookInsight } from '../book-insight'
import { newBlock, type BookBlock, type HeadingBlock, type ParagraphBlock } from '../book-blocks'

function heading(text: string, level: 2 | 3 | 4 = 2): HeadingBlock {
  const b = newBlock('heading') as HeadingBlock
  b.text = text
  b.level = level
  return b
}
function paragraph(text: string): ParagraphBlock {
  const b = newBlock('paragraph') as ParagraphBlock
  b.text = text
  return b
}

describe('book-insight 只读投影', () => {
  it('空块不造实体/关系，也不把书名当正文', () => {
    const r = buildBookInsight('b_empty', '中国传统文学', [])
    expect(r.hasContent).toBe(false)
    expect(r.doc.title).toBe('中国传统文学')
    expect(r.doc.origin).toBe('book:b_empty')
    expect(r.artifacts.entities).toEqual([])
    expect(r.artifacts.relations).toEqual([])
  })

  it('无说明的本地图片/视频不算正文，避免占位词被抽成实体', () => {
    const blocks: BookBlock[] = [
      { id: 'i1', type: 'image', imageRef: 'idb:i1' },
      { id: 'v1', type: 'video', videoRef: 'idb:v1' },
    ]
    const r = buildBookInsight('b_media', '图册', blocks)
    expect(r.hasContent).toBe(false)
    expect(r.artifacts.entities).toEqual([])
  })

  it('用真实标题与重复概念产出大纲/实体/关系，关系带证据', () => {
    const blocks: BookBlock[] = [
      heading('第一节 诗经与楚辞'),
      paragraph('诗经与楚辞并称。诗经与楚辞都影响后世文学。'),
      paragraph('楚辞源于南方，诗经源于北方。'),
    ]
    const r = buildBookInsight('b1', '中国传统文学', blocks)
    expect(r.hasContent).toBe(true)
    expect(r.artifacts.outline.some(o => o.text === '第一节 诗经与楚辞')).toBe(true)
    const names = r.artifacts.entities.map(e => e.name)
    expect(names).toContain('诗经')
    expect(names).toContain('楚辞')
    expect(r.artifacts.relations.length).toBeGreaterThan(0)
    expect(r.artifacts.relations.every(x => x.evidence.length > 0)).toBe(true)
  })
})

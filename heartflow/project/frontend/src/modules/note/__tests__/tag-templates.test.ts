import { describe, it, expect } from 'vitest'
import {
  BUILTIN_TAG_TEMPLATES,
  normalizeTagTemplates,
  applyTagTemplate,
  upsertTagTemplate,
  removeTagTemplate,
  allTagTemplates,
} from '../tag-templates'

describe('K31 标签组合模板', () => {
  it('内置 4 组常用标签组合', () => {
    expect(BUILTIN_TAG_TEMPLATES.length).toBe(4)
    expect(BUILTIN_TAG_TEMPLATES.every(t => t.builtin)).toBe(true)
    expect(allTagTemplates([]).length).toBe(4)
  })

  it('归一化过滤非法项、空标签与内置前缀覆盖', () => {
    const out = normalizeTagTemplates([
      null,
      { name: '  ', tags: ['a'] },
      { name: '空标签', tags: ['  '] },
      { id: 'builtin_reading', name: '伪造内置', tags: ['x'] },
      { id: 'c1', name: '周报', tags: ['周报', ' 周报 ', '总结'] },
    ])
    expect(out).toEqual([{ id: 'c1', name: '周报', tags: ['周报', '总结'] }])
  })

  it('套用模板合并去重且不改原数组', () => {
    const src = ['阅读', '自写']
    const out = applyTagTemplate(src, BUILTIN_TAG_TEMPLATES[0])
    expect(out).toEqual(['阅读', '自写', '摘录', '待复盘'])
    expect(src).toEqual(['阅读', '自写'])
    expect(applyTagTemplate(src, undefined)).toEqual(src)
  })

  it('新增/覆盖与删除仅作用于自定义模板', () => {
    let list = upsertTagTemplate([], '周报', ['周报', '总结'])
    expect(list).toHaveLength(1)
    list = upsertTagTemplate(list, '周报', ['周报', '下周'])
    expect(list).toHaveLength(1)
    expect(list[0].tags).toEqual(['周报', '下周'])
    expect(upsertTagTemplate(list, '空', [])).toEqual(list)
    expect(removeTagTemplate(list, 'builtin_reading')).toEqual(list)
    expect(removeTagTemplate(list, list[0].id)).toEqual([])
  })
})
